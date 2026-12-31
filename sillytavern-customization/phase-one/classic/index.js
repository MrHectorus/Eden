import { t } from '/scripts/i18n.js';
import { gsap } from '../lib/gsap/index.js';

const $ = (selector, root = document) => root.querySelector(selector);
const desktopDock = matchMedia('(min-width: 1100px)');
const dockMaxScale = 1.15;
const dockSnapScale = .8;
const dockCollapseScale = .6;
const dockClosingOpacity = .15;
const dockKeyboardStep = 12;

/**
 * Attach Classic navigation and its desktop and touch gestures.
 * @param {HTMLElement} root Eden shell.
 * @param {object} actions Shared controls and live layout state.
 */
export function mountNavigation(root, { state, drawer, setOpen, updateDocking, scheduleTitleScroll, pulse, isMotionReduced, sidebarShortcut, triggers, mobileBar, themeWrap, library }) {
    const resizeHandle = $('#st-shell-resize', root);
    const rootStyle = getComputedStyle(document.documentElement);
    const standardWidth = parseFloat(rootStyle.getPropertyValue('--st-sidebar-standard-width'));
    const barInset = parseFloat(rootStyle.getPropertyValue('--st-desktop-bar-inset'));
    const maxWidth = standardWidth * dockMaxScale;
    const snapWidth = standardWidth * dockSnapScale;
    const collapseWidth = standardWidth * dockCollapseScale;
    resizeHandle.setAttribute('aria-valuemax', String(Math.round(maxWidth)));
    const edge = $('.st-shell-edge', root);
    const desktopBar = $('.st-shell-desktop', root);
    const drawerHead = $('.st-shell-drawer-head', root);
    const scroller = $('.st-shell-scroller', root);
    const drawerContent = [drawerHead, $('.eden-destinations', root), scroller, $('.st-shell-footer', root)];
    const desktopMenuBtn = triggers[1];
    const desktopBackBtn = $('#st-shell-desktop-back', root);
    const desktopActions = $('.st-shell-desktop-actions', root);
    const desktopTitleSlot = $('.st-shell-desktop-title', root);
    const desktopTitle = $('#st-shell-desktop-title', root);
    const titleInset = 8;
    const dockState = { width: 0, drawerWidth: standardWidth, padStart: 58, contentOpacity: 0 };
    const homeTitle = $('.eden-character-title', library.element);
    const homeActions = $('.eden-actions', library.element);
    let dockWidth = standardWidth, dockDrag;
    const brandHome = $('#st-shell-brand-home', root);
    let sidebarTl = null, drag, clickBlockedUntil = 0;

    function applyDockFrame(visibleW, contentOpacity, padStart, drawerW = dockState.drawerWidth || dockWidth || standardWidth) {
        const clampedVisible = Math.max(0, visibleW);
        const realDrawerW = Math.max(standardWidth * dockCollapseScale, drawerW);
        const drawerX = Math.min(0, clampedVisible - realDrawerW);
        dockState.width = clampedVisible;
        dockState.drawerWidth = realDrawerW;
        dockState.contentOpacity = contentOpacity;
        dockState.padStart = padStart;
        document.body.style.setProperty('--st-dock-width', `${clampedVisible}px`);
        document.body.style.setProperty('--st-sidebar-width', `${clampedVisible}px`);
        root.style.setProperty('--st-drawer-width', `${realDrawerW}px`);
        root.style.setProperty('--st-drawer-x', `${drawerX}px`);
        root.style.setProperty('--st-desktop-bar-pad-start', `${padStart}px`);
        for (const el of drawerContent) el.style.opacity = String(contentOpacity);
        resizeHandle.setAttribute('aria-valuenow', String(Math.round(clampedVisible)));
    }

    function computeNavToggleCoords(isOpen, widthOverride = null) {
        const btnSize = desktopMenuBtn.offsetWidth || 38;
        if (isOpen) {
            const w = widthOverride !== null ? widthOverride : (root.hasAttribute('data-docked') ? (dockWidth || standardWidth) : (drawer.offsetWidth || standardWidth));
            const rightPad = root.hasAttribute('data-docked') ? Math.min(14, w / 8) : 16;
            const headH = drawerHead.offsetHeight || 65;
            return {
                x: Math.max(barInset, Math.round(w - rightPad - btnSize)),
                y: Math.round((headH - btnSize) / 2),
            };
        }
        const barEl = desktopBar.offsetHeight ? desktopBar : $('#top-bar');
        const barRect = barEl ? barEl.getBoundingClientRect() : { top: 5, height: 66 };
        const barTop = barRect.height ? barRect.top : 5;
        const barH = barRect.height || 66;
        return {
            x: barInset,
            y: Math.max(5, Math.round(barTop + (barH - btnSize) / 2)),
        };
    }

    function computeTitleLayout(targetOpen, targetW, targetPadStart) {
        const backVisible = desktopBackBtn.getClientRects().length > 0;
        const backOffset = backVisible ? desktopBackBtn.offsetWidth + 8 : 0;
        const actionsW = desktopActions.offsetWidth ? desktopActions.offsetWidth + 8 : 0;
        const viewW = window.innerWidth;
        const barW = Math.max(0, viewW - targetW);
        const slotLeft = targetW + targetPadStart + backOffset + titleInset;
        const slotRight = Math.max(slotLeft, viewW - barInset - actionsW - titleInset);
        const slotW = Math.max(0, slotRight - slotLeft);
        const titleW = Math.min(desktopTitle.scrollWidth, slotW);
        let targetScreenX = slotLeft;
        if (!targetOpen && titleW > 0 && slotW > 0) {
            const desiredLeft = targetW + (barW - titleW) / 2;
            targetScreenX = Math.max(slotLeft, Math.min(slotRight - titleW, desiredLeft));
        }
        return { slotLeft, targetScreenX, backOffset };
    }

    function syncDesktopTitlePosition() {
        if (state.mode !== 'desktop' || !desktopTitle.textContent) {
            desktopTitle.style.setProperty('--st-title-shift', '0px');
            return;
        }
        const docked = root.hasAttribute('data-docked');
        const w = docked ? dockState.width : 0;
        const { slotLeft, targetScreenX } = computeTitleLayout(state.open, w, dockState.padStart);
        desktopTitle.style.setProperty('--st-title-shift', `${Math.max(0, targetScreenX - slotLeft)}px`);
    }

    function syncDesktopSidebar({ animate = true, targetWidth = null } = {}) {
        if (state.mode !== 'desktop') return;
        const docked = root.hasAttribute('data-docked');
        const toOpen = state.open;
        const toW = docked ? (toOpen ? (targetWidth ?? dockWidth) : 0) : 0;
        const toPad = toOpen ? 16 : 58;
        const toOp = toOpen ? 1 : 0;
        const { x: toBtnX, y: toBtnY } = computeNavToggleCoords(toOpen, docked ? toW : null);
        const label = toOpen ? t`Close navigation (${sidebarShortcut})` : t`Open navigation (${sidebarShortcut})`;
        desktopMenuBtn.setAttribute('aria-label', label);
        desktopMenuBtn.title = label;

        const hasTitle = Boolean(desktopTitle.textContent && desktopTitleSlot.clientWidth);
        // Home's extra inset follows the drawer in CSS. Exclude it from the title animation.
        const extraInset = hasTitle ? parseFloat(getComputedStyle(desktopTitleSlot).paddingInlineStart) - titleInset : 0;
        const fromTitleScreenX = hasTitle ? desktopTitle.getBoundingClientRect().left - extraInset : 0;
        const { slotLeft: toSlotLeft, targetScreenX: toTitleScreenX, backOffset } = computeTitleLayout(toOpen, toW, toPad);

        sidebarTl?.kill();
        sidebarTl = null;

        const toDrawerW = toOpen ? (targetWidth ?? dockWidth) : (dockWidth || standardWidth);
        if (!animate || isMotionReduced()) {
            root.removeAttribute('data-animating');
            applyDockFrame(toW, toOp, toPad, toDrawerW);
            if (!docked) {
                for (const el of drawerContent) el.style.opacity = '1';
            }
            gsap.set(desktopMenuBtn, { x: toBtnX, y: toBtnY });
            desktopTitle.style.setProperty('--st-title-shift', `${hasTitle ? Math.max(0, toTitleScreenX - toSlotLeft) : 0}px`);
            return;
        }

        root.setAttribute('data-animating', '');

        const duration = 0.333;
        const ease = 'power2.inOut';
        const fromDrawerW = dockState.drawerWidth || toDrawerW;
        const proxy = {
            w: dockState.width,
            drawerW: fromDrawerW,
            pad: dockState.padStart,
            tx: fromTitleScreenX,
        };

        const tl = gsap.timeline({
            defaults: { overwrite: 'auto' },
            onComplete: () => {
                if (sidebarTl !== tl) return;
                sidebarTl = null;
                root.removeAttribute('data-animating');
                applyDockFrame(toW, docked ? toOp : 1, toPad, toDrawerW);
                syncDesktopTitlePosition();
                scheduleTitleScroll();
            },
        });
        sidebarTl = tl;

        // 1. Coordinated sidebar translateX travel across its full width, chat/top-bar offset, and title glide.
        tl.to(proxy, {
            w: toW,
            drawerW: toDrawerW,
            pad: toPad,
            tx: toTitleScreenX,
            duration,
            ease,
            onUpdate: () => {
                const visibleW = Math.max(0, proxy.w);
                const drawerX = Math.min(0, visibleW - proxy.drawerW);
                dockState.width = visibleW;
                dockState.drawerWidth = proxy.drawerW;
                dockState.padStart = proxy.pad;
                document.body.style.setProperty('--st-dock-width', `${visibleW}px`);
                document.body.style.setProperty('--st-sidebar-width', `${visibleW}px`);
                root.style.setProperty('--st-drawer-width', `${proxy.drawerW}px`);
                root.style.setProperty('--st-drawer-x', `${drawerX}px`);
                root.style.setProperty('--st-desktop-bar-pad-start', `${proxy.pad}px`);
                resizeHandle.setAttribute('aria-valuenow', String(Math.round(visibleW)));
                if (hasTitle) {
                    const liveSlotLeft = visibleW + proxy.pad + backOffset + titleInset;
                    desktopTitle.style.setProperty('--st-title-shift', `${proxy.tx - liveSlotLeft}px`);
                }
            },
        }, 0);

        // 2. Keep the menu content visible during the slide.
        if (docked) {
            tl.to(drawerContent, {
                opacity: toOpen ? 1 : dockClosingOpacity,
                duration,
                ease,
                onUpdate: () => { dockState.contentOpacity = parseFloat(drawerHead.style.opacity) || 0; },
            }, 0);
        } else {
            for (const el of drawerContent) el.style.opacity = '1';
        }

        // 3. Move the navigation control with the drawer.
        tl.to(desktopMenuBtn, { x: toBtnX, y: toBtnY, duration, ease }, 0);
    }

    function canDock() {
        return state.mode === 'desktop' && desktopDock.matches && !document.body.matches('.movingUI, .waifuMode');
    }

    function navigationTrigger() {
        if (state.mode === 'mobile') return triggers[0];
        return !state.open && root.hasAttribute('data-dashboard') ? resizeHandle : desktopMenuBtn;
    }

    function commitDockWidth(width, { animate = true } = {}) {
        if (width <= collapseWidth) width = 0;
        if (width > 0) dockWidth = width;
        const targetOp = width > 0 ? 1 : 0;
        const needsSnap = Math.abs(width - dockState.width) > 1
            || Math.abs(dockState.contentOpacity - targetOp) > 0.05
            || (width > 0) !== state.open;
        setOpen(width > 0, false, { animate: animate && needsSnap, targetWidth: width });
        if (!sidebarTl) applyDockFrame(width, targetOp, width > 0 ? 16 : 58);
    }

    function widthAtPointer(event) {
        return Math.max(0, Math.min(maxWidth, dockDrag.width + event.clientX - dockDrag.x));
    }

    function previewDockDrag(width) {
        // Hold the close preview at the threshold and let opening follow the pointer.
        const effectiveW = state.open ? Math.max(collapseWidth, width) : Math.min(collapseWidth, width);
        const fadeDistance = Math.max(1, Math.min(dockDrag.width || snapWidth, snapWidth) - collapseWidth);
        const openRatio = Math.min(1, effectiveW / standardWidth);
        const contentOpacity = state.open
            ? Math.max(dockClosingOpacity, Math.min(1, (width - collapseWidth) / fadeDistance))
            : openRatio;
        const padStart = 58 + (16 - 58) * openRatio;
        applyDockFrame(effectiveW, contentOpacity, padStart, effectiveW > 0 ? effectiveW : (dockWidth || standardWidth));
        const { x, y } = computeNavToggleCoords(state.open, state.open ? effectiveW : null);
        gsap.set(desktopMenuBtn, { x, y });
        if (desktopTitle.textContent) {
            const { slotLeft } = computeTitleLayout(true, effectiveW, padStart);
            const targetScreenX = state.open ? slotLeft : computeTitleLayout(false, 0, 58).targetScreenX;
            desktopTitle.style.setProperty('--st-title-shift', `${Math.max(0, targetScreenX - slotLeft)}px`);
        }
    }

    function releaseDockDrag() {
        const { id } = dockDrag;
        dockDrag = null;
        root.removeAttribute('data-resizing');
        if (resizeHandle.hasPointerCapture(id)) resizeHandle.releasePointerCapture(id);
    }

    function openDockFromDrag() {
        if (state.open) return false;
        const apple = $('img', brandHome).getBoundingClientRect();
        const appleClearance = 5;
        const appleVisible = apple.width ? apple.left >= appleClearance : dockState.width >= collapseWidth;
        if (!appleVisible) return false;
        releaseDockDrag();
        setOpen(true, false);
        return true;
    }

    function finishDockResize(event) {
        if (!dockDrag || (event && event.pointerId !== dockDrag.id)) return;
        if (!state.open && root.hasAttribute('data-dashboard') && event?.type === 'pointerup' && Math.abs(event.clientX - dockDrag.x) < 4) {
            releaseDockDrag();
            setOpen(true);
            return;
        }
        let width = state.open ? dockDrag.width : 0;
        if (event?.type === 'pointerup' && event.clientX !== dockDrag.x) {
            const pointerWidth = widthAtPointer(event);
            if (state.open) {
                width = pointerWidth >= snapWidth && pointerWidth < standardWidth ? standardWidth : pointerWidth;
            } else {
                previewDockDrag(pointerWidth);
                if (openDockFromDrag()) return;
            }
        }
        releaseDockDrag();
        commitDockWidth(width, { animate: true });
    }

    resizeHandle.addEventListener('click', event => {
        // A docked pointer click was already handled when the drag ended.
        if ((!canDock() || event.detail === 0) && !state.open && root.hasAttribute('data-dashboard')) setOpen(true);
    });
    resizeHandle.addEventListener('pointerdown', event => {
        if (dockDrag || !event.isPrimary || event.button !== 0 || !canDock()) return;
        event.preventDefault();
        resizeHandle.focus({ preventScroll: true });
        sidebarTl?.kill();
        sidebarTl = null;
        root.removeAttribute('data-animating');
        dockDrag = { id: event.pointerId, x: event.clientX, width: dockState.width };
        resizeHandle.setPointerCapture(event.pointerId);
        root.setAttribute('data-resizing', '');
        previewDockDrag(dockDrag.width);
    });
    resizeHandle.addEventListener('pointermove', event => {
        if (dockDrag?.id !== event.pointerId) return;
        previewDockDrag(widthAtPointer(event));
        openDockFromDrag();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        resizeHandle.addEventListener(type, finishDockResize);
    }
    resizeHandle.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (!canDock()) {
            if (!['ArrowLeft', 'Home'].includes(event.key)) setOpen(true);
            return;
        }
        finishDockResize();
        const current = state.open ? dockWidth : 0;
        let width;
        switch (event.key) {
            case 'Home': width = 0; break;
            case 'End': width = maxWidth; break;
            case ' ':
            case 'Enter': width = state.open ? 0 : dockWidth; break;
            case 'ArrowLeft':
                width = Math.max(0, current - dockKeyboardStep);
                if (width >= snapWidth && width < standardWidth) width = Math.ceil(snapWidth) - 1;
                break;
            case 'ArrowRight':
                width = state.open ? Math.min(maxWidth, current + dockKeyboardStep) : standardWidth;
                if (width >= snapWidth && width < standardWidth) width = standardWidth;
                break;
        }
        commitDockWidth(width);
    });

    function startDrag(event) {
        if (state.mode !== 'mobile' || event.pointerType !== 'touch' || !event.isPrimary || drag) return;
        if (event.currentTarget === edge && root.hasAttribute('data-native-panel')) return;
        if (event.target.closest('input, select, textarea')) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now(), wasOpen: state.open, tracking: false, ratio: state.open ? 1 : 0, over: state.open, width: drawer.offsetWidth };
    }
    function moveDrag(event) {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (!drag.tracking) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
            if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
            if (drag.wasOpen ? dx > 0 : dx < 0) { drag = null; return; }
            drag.tracking = true;
            root.setAttribute('data-dragging', '');
        }
        const shifted = Math.max(0, Math.min(drag.width, (drag.wasOpen ? drag.width : 0) + dx));
        drag.ratio = shifted / drag.width;
        if ((drag.ratio >= .5) !== drag.over) { drag.over = !drag.over; pulse(7); }
        // Only compositor properties change during the gesture; no layout reads here.
        root.style.setProperty('--st-drag-x', `${shifted - drag.width}px`);
        root.style.setProperty('--st-drag-dim', String(drag.ratio));
    }
    function finishDrag(cancelled, event) {
        if (!drag || (event && drag.id !== event.pointerId)) return;
        const current = drag;
        drag = null;
        if (!current.tracking) return;
        const dx = (event?.clientX ?? current.x) - current.x;
        const flick = Math.abs(dx) > 35 && Math.abs(dx) / Math.max(1, performance.now() - current.at) > .5;
        const next = cancelled ? current.wasOpen : flick ? dx > 0 : current.ratio >= .5;
        root.style.setProperty('--st-drag-x', `${(current.ratio - 1) * current.width}px`);
        root.style.setProperty('--st-drag-dim', String(current.ratio));
        // Commit the last tracked frame before switching back to the snapping transition.
        void drawer.offsetWidth;
        root.removeAttribute('data-dragging');
        root.style.removeProperty('--st-drag-x');
        root.style.removeProperty('--st-drag-dim');
        clickBlockedUntil = performance.now() + 280;
        setOpen(next);
    }

    edge.addEventListener('pointerdown', startDrag, { passive: true });
    drawer.addEventListener('pointerdown', startDrag, { passive: true });
    window.addEventListener('pointermove', moveDrag, { passive: true });
    window.addEventListener('pointerup', event => finishDrag(false, event), { passive: true });
    window.addEventListener('pointercancel', event => finishDrag(true, event), { passive: true });
    desktopDock.addEventListener('change', updateDocking);
    $('#reduced_motion')?.addEventListener('input', () => {
        if (sidebarTl && isMotionReduced()) syncDesktopSidebar({ animate: false });
    });
    window.addEventListener('resize', () => syncDesktopSidebar({ animate: false }), { passive: true });
    document.fonts?.ready.then(() => { if (!sidebarTl) syncDesktopTitlePosition(); });
    return {
        trigger: navigationTrigger,
        canDock,
        finishDockResize,
        get resizing() { return Boolean(dockDrag); },
        get animating() { return Boolean(sidebarTl); },
        get blockClick() { return performance.now() < clickBlockedUntil; },
        reset() {
            finishDockResize();
            finishDrag(true);
            sidebarTl?.kill();
            sidebarTl = null;
            root.removeAttribute('data-animating');
        },
        layout() {
            if (state.mode === 'mobile') {
                for (const el of drawerContent) el.style.removeProperty('opacity');
            } else syncDesktopSidebar({ animate: false });
        },
        sync: syncDesktopSidebar,
        snap(animate, targetWidth) {
            const opacity = state.open ? 1 : 0;
            if (targetWidth !== null && (Math.abs(targetWidth - dockState.width) > 0.5 || Math.abs(dockState.contentOpacity - opacity) > 0.05)) {
                syncDesktopSidebar({ animate, targetWidth });
            }
        },
        dashboard(dashboard) {
            (dashboard ? homeActions : desktopActions).append(themeWrap);
            (dashboard ? homeTitle : mobileBar).prepend(triggers[0]);
        },
        update() {
            if (sidebarTl) return;
            if (state.mode === 'desktop' && !state.open) gsap.set(desktopMenuBtn, computeNavToggleCoords(false));
            syncDesktopTitlePosition();
        },
        fontsReady() { if (!sidebarTl) syncDesktopTitlePosition(); },
    };
}
