import { t } from '/scripts/i18n.js';

const keyboardStep = 12;
const charactersPerSecond = 120;
const minRevealSeconds = 0.25;
const maxRevealSeconds = 4.5;

function preparePortrait(image) {
    const portrait = image.closest('body > .zoomed_avatar[forchar]');
    if (!portrait || !image.naturalHeight || document.body.classList.contains('movingUI')) return;
    const ratio = image.naturalWidth / image.naturalHeight;
    portrait.style.setProperty('--portrait-ratio', String(ratio));
    if (portrait.querySelector('.eden-portrait-resize')) return;

    image.tabIndex = 0;
    image.title = image.alt = t`Drag or use arrow keys to move the portrait`;
    const close = portrait.querySelector('.dragClose');
    close.tabIndex = 0;
    close.setAttribute('role', 'button');
    close.title = t`Close portrait`;
    close.setAttribute('aria-label', close.title);
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'eden-portrait-resize fa-solid fa-up-right-and-down-left-from-center';
    handle.title = t`Drag or use + and − to resize the portrait`;
    handle.setAttribute('aria-label', handle.title);
    portrait.append(handle);

    // Keep the upper right corner anchored while resizing from the lower left.
    function move(rect, dx, dy) {
        const offset = window.visualViewport?.offsetTop ?? 0;
        portrait.style.setProperty('--portrait-right', `${innerWidth - rect.right - dx}px`);
        portrait.style.setProperty('--portrait-y', `${rect.top - offset + dy}px`);
    }

    function resize(width) {
        portrait.style.setProperty('--portrait-size', `${width}px`);
    }

    let dragged = false;
    portrait.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button || close.contains(event.target) || document.body.classList.contains('movingUI')) return;
        event.preventDefault();
        const resizing = handle.contains(event.target);
        const capture = resizing ? handle : portrait;
        const rect = portrait.getBoundingClientRect();
        dragged = false;
        capture.setPointerCapture(event.pointerId);
        const onMove = next => {
            if (next.pointerId !== event.pointerId) return;
            const dx = next.clientX - event.clientX;
            const dy = next.clientY - event.clientY;
            if (!dragged && Math.hypot(dx, dy) < 3) return;
            dragged = true;
            if (resizing) {
                // Project the pointer movement onto the diagonal to keep the image proportions.
                resize(rect.width + (dy - dx * ratio) * ratio / (1 + ratio * ratio));
            } else {
                move(rect, dx, dy);
            }
        };
        capture.addEventListener('pointermove', onMove);
        capture.addEventListener('lostpointercapture', () => capture.removeEventListener('pointermove', onMove), { once: true });
    });
    handle.addEventListener('click', event => {
        if (!dragged || !event.detail) portrait.style.removeProperty('--portrait-size');
    });
    portrait.addEventListener('keydown', event => {
        if (event.ctrlKey || event.metaKey || event.altKey || document.body.classList.contains('movingUI')) return;
        const rect = portrait.getBoundingClientRect();
        switch (event.key) {
            case 'ArrowLeft': move(rect, -keyboardStep, 0); break;
            case 'ArrowRight': move(rect, keyboardStep, 0); break;
            case 'ArrowUp': move(rect, 0, -keyboardStep); break;
            case 'ArrowDown': move(rect, 0, keyboardStep); break;
            case '+': case '=': resize(rect.width + keyboardStep); break;
            case '-': resize(rect.width - keyboardStep); break;
            case 'Enter': case ' ':
                if (event.target !== close) return;
                close.click();
                break;
            default: return;
        }
        event.preventDefault();
        event.stopPropagation();
    });
}

// Measure the typing edge in the formatted message. Keep the actual text, links,
// syntax highlighting and the saved reply intact throughout the animation.
function showThrough(element, offset) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (offset > node.length) {
            offset -= node.length;
            continue;
        }
        const caret = document.createRange();
        caret.setStart(node, offset);
        caret.collapse(true);
        const rect = caret.getBoundingClientRect();
        if (!rect.height) return false;
        const box = element.getBoundingClientRect();
        element.style.setProperty('--writing-edge', `${rect.left - box.left}px`);
        element.style.setProperty('--writing-row', `${rect.top - box.top}px`);
        const height = `${Math.ceil(rect.bottom - box.top) + 2}px`;
        if (height === element.style.getPropertyValue('--writing-height')) return false;
        element.style.setProperty('--writing-height', height);
        return true;
    }
    return false;
}

function mountReplies(conversation) {
    const { eventSource, eventTypes, powerUserSettings } = SillyTavern.getContext();
    let active;
    let start = 0;
    let skip = false;
    const atBottom = () => conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 5;
    function follow() {
        if (powerUserSettings.auto_scroll_chat_to_bottom && !powerUserSettings.waifuMode) {
            conversation.scrollTop = conversation.scrollHeight;
        }
    }

    function finish() {
        if (!active) return;
        const { element, frame } = active;
        cancelAnimationFrame(frame);
        active = null;
        const pinned = atBottom();
        element.removeAttribute('data-eden-writing');
        for (const name of ['--writing-edge', '--writing-row', '--writing-height']) element.style.removeProperty(name);
        if (pinned && element.isConnected) follow();
    }

    function skipReply() {
        skip = true;
        finish();
    }

    function tick(now) {
        const { element, last, complete } = active;
        if (!element.isConnected || element.querySelector('.edit_textarea') || powerUserSettings.reduced_motion || document.hidden) {
            return skipReply();
        }
        const length = element.textContent.length;
        const added = Math.max(0, length - start);
        const duration = Math.max(minRevealSeconds, Math.min(maxRevealSeconds, added / charactersPerSecond));
        const elapsed = Math.max(0, now - last) / 1000;
        active.last = now;
        const next = Math.min(length, active.position + elapsed * added / duration);
        if (complete && next >= length) return skipReply();
        if (Math.floor(next) > Math.floor(active.position)) {
            const pinned = atBottom();
            const lineChanged = showThrough(element, Math.floor(next));
            if (pinned && lineChanged) follow();
        }
        active.position = Math.max(next, start);
        active.frame = requestAnimationFrame(tick);
    }

    function reveal(element, complete) {
        if (!element || skip || powerUserSettings.reduced_motion || document.hidden) return;
        if (active?.element === element) {
            active.complete = complete;
            return;
        }
        finish();
        if (start) showThrough(element, start);
        element.setAttribute('data-eden-writing', '');
        active = { element, complete, position: start, last: performance.now(), frame: requestAnimationFrame(tick) };
    }

    eventSource.on(eventTypes.GENERATION_AFTER_COMMANDS, (type, options, dryRun) => {
        if (dryRun || type === 'quiet' || type === 'impersonate') return;
        finish();
        skip = false;
        start = type === 'continue' ? conversation.querySelector('.last_mes .mes_text')?.textContent.length ?? 0 : 0;
    });
    eventSource.on(eventTypes.STREAM_TOKEN_RECEIVED, () => {
        if (skip || (active && !active.complete) || powerUserSettings.reduced_motion) return;
        const stream = SillyTavern.getContext().streamingProcessor;
        if (stream?.messageDom?.matches('[is_user="false"][is_system="false"]')) reveal(stream.messageTextDom, false);
    });
    eventSource.on(eventTypes.CHARACTER_MESSAGE_RENDERED, (id, type) => {
        if (!['normal', 'regenerate', 'swipe', 'continue', 'append', 'appendFinal'].includes(type)) return;
        reveal(conversation.querySelector(`.last_mes[mesid="${id}"][is_user="false"][is_system="false"] .mes_text`), true);
    });
    eventSource.on(eventTypes.GENERATION_ENDED, () => {
        if (active) active.complete = true;
    });
    eventSource.on(eventTypes.GENERATION_STOPPED, skipReply);
    for (const event of [eventTypes.CHAT_CHANGED, eventTypes.MESSAGE_DELETED, eventTypes.MESSAGE_SWIPED]) {
        eventSource.on(event, finish);
    }
    conversation.addEventListener('click', event => {
        if (active?.element.contains(event.target) && document.getSelection()?.isCollapsed) skipReply();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && active) skipReply();
    });
}

/**
 * Enhance native chat portraits and incoming messages.
 * @param {HTMLElement} conversation Chat scroll container.
 */
export function mountChat(conversation) {
    mountReplies(conversation);
    document.addEventListener('load', event => {
        if (event.target instanceof HTMLImageElement && event.target.matches('.zoomed_avatar_img')) {
            preparePortrait(event.target);
        }
    }, true);
}
