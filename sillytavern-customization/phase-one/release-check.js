// Focused release regressions, executed in the live SillyTavern page via CDP.
(() => {
    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    const assert = (ok, why) => { if (!ok) throw new Error(why); };
    const root = () => document.querySelector('#st-shell');
    const trigger = () => {
        if (root().dataset.layout === 'mobile') return document.querySelector('#st-shell-mobile-menu');
        return document.querySelector(root().matches('[data-dashboard]:not([data-open])') ? '#st-shell-resize' : '#st-shell-desktop-menu');
    };
    const openShell = async () => {
        if (!root().hasAttribute('data-open')) trigger().click();
        await wait(400);
        assert(root().hasAttribute('data-open'), 'Drawer did not open');
        for (let i = 0; i < 30 && Math.abs(document.querySelector('#st-shell-drawer').getBoundingClientRect().left) > 1; i++) await wait(100);
        assert(Math.abs(document.querySelector('#st-shell-drawer').getBoundingClientRect().left) <= 1, 'Drawer did not finish opening');
    };
    const openRoute = async (route) => {
        await openShell();
        const button = root().querySelector(`[data-route=${route}]`);
        if (button.closest('#eden-settings')) {
            root().querySelector('[data-route=tools]').click();
            if (!button.getClientRects().length) root().querySelector('#eden-settings [aria-controls]').click();
        }
        button.click();
        await wait(500);
    };
    const luminance = (rgb) => {
        const values = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
    };
    const contrast = (a, b) => {
        const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (values[0] + 0.05) / (values[1] + 0.05);
    };

    window.phaseOneReleaseCheck = async (name) => {
        if (name === 'sidebar-motion') {
            assert(matchMedia('(prefers-reduced-motion: reduce)').matches, 'Emulate reduced motion for this check');
            assert(root().hasAttribute('data-docked'), 'Use the docked desktop layout for this check');
            const setting = document.querySelector('#reduced_motion');
            assert(!setting.disabled && !setting.checked, 'Expected the default, editable motion setting');
            const trails = document.querySelector('#eden-background').getAnimations({ subtree: true });
            assert(trails.some(animation => animation.playState === 'running'), 'Expected the background to animate by default');
            assert(parseFloat(getComputedStyle(document.querySelector('#eden-history-popup')).transitionDuration) > 0, 'Expected the history dialog to fade by default');
            const drawer = document.querySelector('#st-shell-drawer');
            const readWidth = () => drawer.getBoundingClientRect().right;
            const durations = [];
            for (const opening of [false, true]) {
                assert(root().hasAttribute('data-open') !== opening, 'Unexpected starting sidebar state');
                const startWidth = readWidth();
                const started = performance.now();
                trigger().click();
                assert(root().hasAttribute('data-animating'), 'Expected an active sidebar animation');
                let sawMovement = false;
                let elapsed = 0;
                while (root().hasAttribute('data-animating') && elapsed < 1500) {
                    await new Promise(resolve => requestAnimationFrame(resolve));
                    const toggle = document.querySelector('#st-shell-desktop-menu');
                    if (toggle.offsetWidth) {
                        assert(toggle.querySelectorAll('path').length === 2 && toggle.querySelector('.st-nav-chevrons').getBoundingClientRect().width, 'Sidebar chevrons disappeared during the transition');
                    }
                    const width = readWidth();
                    sawMovement ||= opening ? width > startWidth && width < 200 : width > 50 && width < startWidth;
                    elapsed = performance.now() - started;
                }
                assert(sawMovement, 'Expected an intermediate sidebar frame');
                assert(elapsed >= 210 && elapsed <= 500, `Expected a 250 ms sidebar animation, measured ${Math.round(elapsed)} ms`);
                assert(opening ? readWidth() > 200 : readWidth() < 1, 'Sidebar did not reach its target position');
                durations.push(Math.round(elapsed));
            }
            return { closeMs: durations[0], openMs: durations[1] };
        }

        if (name === 'desktop-modal') {
            await openShell();
            const drawer = document.querySelector('#st-shell-drawer').getBoundingClientRect();
            const overlaps = [...document.querySelectorAll('#top-settings-holder .drawer-toggle, #send_textarea')].some(node => {
                const r = node.getBoundingClientRect();
                return node.getClientRects().length && Math.min(drawer.right, r.right) > Math.max(drawer.left, r.left) && Math.min(drawer.bottom, r.bottom) > Math.max(drawer.top, r.top);
            });
            assert(root().hasAttribute('data-modal'), 'Desktop drawer did not use the modal fallback');
            assert(document.querySelector('#top-settings-holder').inert && document.querySelector('#sheld').inert, 'Modal background is not inert');
            assert(document.querySelector('#st-shell-drawer').getAttribute('aria-modal') === 'true', 'Modal semantics are missing');
            assert(getComputedStyle(document.querySelector('.st-shell-backdrop')).visibility === 'visible', 'Modal scrim is not visible');
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            await wait(350);
            assert(!root().hasAttribute('data-open'), 'Escape did not dismiss the desktop drawer');
            assert(document.activeElement === trigger(), 'Desktop focus did not return to the trigger');
            return { overlaps, modal: true };
        }

        if (name === 'desktop-docked') {
            await openShell();
            const drawer = document.querySelector('#st-shell-drawer').getBoundingClientRect();
            const overlaps = [...document.querySelectorAll('#top-settings-holder .drawer-toggle, #send_textarea')].some(node => {
                const r = node.getBoundingClientRect();
                return node.getClientRects().length && Math.min(drawer.right, r.right) > Math.max(drawer.left, r.left) && Math.min(drawer.bottom, r.bottom) > Math.max(drawer.top, r.top);
            });
            assert(!overlaps, 'Docked drawer overlaps native controls');
            assert(root().hasAttribute('data-docked'), 'The wide desktop sidebar did not dock');
            assert(!document.querySelector('#top-settings-holder').inert && !document.querySelector('#sheld').inert, 'Docked navigation incorrectly blocks the workspace');
            return { docked: true, overlaps };
        }

        if (name === 'native-focus') {
            await openRoute('characters');
            const panel = document.querySelector('#rightNavHolder > .drawer-content');
            assert(panel.classList.contains('openDrawer'), 'Native panel did not open');
            for (let i = 0; i < 30 && !panel.contains(document.activeElement); i++) await wait(100);
            assert(panel.contains(document.activeElement), `Focus stayed outside the native panel: ${document.activeElement.id || document.activeElement.tagName}`);
            return { focusInsidePanel: true };
        }

        if (name === 'mobile-swipe') {
            await openRoute('characters');
            await openShell();
            const drawer = document.querySelector('#st-shell-drawer');
            drawer.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: 330, clientY: 400 }));
            window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: 240, clientY: 402 }));
            window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: 80, clientY: 403 }));
            window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: 80, clientY: 403 }));
            await wait(400);
            assert(!root().hasAttribute('data-open'), 'Swipe-to-close failed over a native panel');
            return { swipeClosed: true };
        }

        if (name === 'chat-portrait') {
            const avatar = document.querySelector('#chat .mes[is_user="false"][is_system="false"] .avatar');
            const selector = 'body > .zoomed_avatar[forchar]';
            assert(avatar && !document.querySelector(selector), 'Open a character chat with no portrait displayed');
            avatar.click();
            const portrait = document.querySelector(selector);
            assert(portrait, 'Avatar click did not open a portrait');
            const image = portrait.querySelector('img');
            const key = value => image.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
            try {
                await image.decode();
                for (let i = 0; i < 50 && !portrait.querySelector('.eden-portrait-resize'); i++) await wait(50);
                const initial = portrait.getBoundingClientRect();
                assert(initial.right > innerWidth - 32 && initial.top < innerHeight / 3, 'Portrait did not open at the upper right');
                const hit = document.elementFromPoint(initial.left + initial.width / 2, initial.top + initial.height / 2);
                assert(portrait.contains(hit), 'Chat obscures the portrait');
                key('+');
                assert(portrait.offsetWidth > initial.width, 'Portrait did not grow');
                key('-');
                assert(Math.abs(portrait.offsetWidth - initial.width) < 1, 'Portrait did not shrink');
                for (let i = 0; i < innerWidth / 10; i++) key('ArrowLeft');
                const left = portrait.getBoundingClientRect().left;
                const edge = root().hasAttribute('data-docked') ? document.querySelector('#st-shell-drawer').getBoundingClientRect().right : 0;
                assert(left >= edge && left < edge + 32, 'Portrait did not stop at the edge of the chat');
                return { width: initial.width, height: initial.height, left };
            } finally {
                portrait.querySelector('.dragClose').click();
            }
        }

        if (name === 'chat-reply') {
            const chat = document.querySelector('#chat');
            const text = chat.querySelector('.last_mes[is_user="false"] .mes_text[data-eden-writing]');
            assert(text, 'Start this check during a multi-line reply with motion and auto-scroll enabled');
            const initialHeight = text.offsetHeight;
            const started = performance.now();
            while (text.hasAttribute('data-eden-writing') && performance.now() - started < 15000) {
                await new Promise(resolve => requestAnimationFrame(resolve));
            }
            assert(text.isConnected && text.offsetHeight > initialHeight, 'Reply did not grow as it appeared');
            assert(getComputedStyle(text).maskImage === 'none' && text.scrollHeight <= text.clientHeight + 1, 'Finished reply is clipped');
            assert(Math.abs(chat.scrollHeight - chat.scrollTop - chat.clientHeight) < 5, 'Chat lost the bottom of the reply');
            const marker = chat.querySelector('.lastInContext');
            assert(!marker || !parseFloat(getComputedStyle(marker).borderTopWidth), 'Context boundary is visible');
            return { initialHeight, height: text.offsetHeight };
        }

        if (name === 'chat-history') {
            await openShell();
            const trigger = document.querySelector('#eden-search');
            assert(trigger.title === 'Conversation history', 'Conversation history tooltip is missing');
            const { characterId, groupId, chatId } = SillyTavern.getContext();
            trigger.click();
            const backdrop = document.querySelector('#eden-history-popup');
            const search = backdrop.querySelector('#st-shell-search input');
            for (let i = 0; i < 50 && document.activeElement !== search; i++) await wait(100);
            assert(backdrop.offsetWidth && document.activeElement === search, 'Chat History did not open with search focused');
            const current = SillyTavern.getContext();
            assert(current.characterId === characterId && current.groupId === groupId && current.chatId === chatId, 'Opening Chat History switched chats');
            assert(root().hasAttribute('data-open'), 'Opening Chat History closed the sidebar');
            const sidebar = getComputedStyle(document.querySelector('#st-shell-drawer'));
            const popup = getComputedStyle(backdrop);
            assert(popup.backgroundImage === sidebar.backgroundImage && popup.backgroundColor === sidebar.backgroundColor, 'History background differs from the sidebar');
            const home = getComputedStyle(document.querySelector('#eden-characters [data-do=create]'));
            for (const button of backdrop.querySelectorAll('.eden-history-toolbar button')) {
                const style = getComputedStyle(button);
                assert(style.backgroundColor === home.backgroundColor && style.borderColor === home.borderColor && style.color === home.color, 'History button differs from Home');
            }
            for (let i = 0; i < 50 && backdrop.querySelector('[aria-busy=true]'); i++) await wait(100);
            if (backdrop.querySelector('.st-shell-result')) {
                const owner = backdrop.querySelector('.eden-history-owner[open]');
                assert(owner, 'History did not group chats under an expanded character or group');
                const summary = owner.querySelector('summary');
                const chat = owner.querySelector('.st-shell-result');
                assert(chat?.offsetWidth, 'Expanded history has no visible chats');
                const expandedHeight = owner.offsetHeight;
                summary.click();
                for (let i = 0; i < 50 && owner.offsetHeight >= summary.offsetHeight + chat.offsetHeight; i++) await wait(25);
                assert(!owner.open && owner.offsetHeight < expandedHeight, 'Collapsing a character left its chats visible');
                summary.click();
                for (let i = 0; i < 50 && owner.offsetHeight !== expandedHeight; i++) await wait(25);
                assert(owner.open && owner.offsetHeight === expandedHeight, 'Expanding a character did not restore its chats');
            }
            search.click();
            await wait(400);
            assert(backdrop.offsetWidth, 'Clicking inside dismissed Chat History');
            backdrop.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 1, clientY: 1 }));
            backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 1, clientY: 1 }));
            for (let i = 0; i < 50 && backdrop.offsetWidth; i++) await wait(100);
            assert(!backdrop.offsetWidth, 'Clicking outside did not dismiss Chat History');
            return { dismissed: true };
        }

        if (name === 'search-invalidation') {
            await openRoute('history');
            for (let i = 0; i < 50 && !document.querySelector('.st-shell-result'); i++) await wait(100);
            const input = document.querySelector('#st-shell-search input');
            assert(document.querySelectorAll('.st-shell-result').length > 0, 'Search fixture returned no rows');
            input.value = 'no-such-conversation-zzz';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            const enabled = [...document.querySelectorAll('.st-shell-result')].filter(row => !row.disabled).length;
            assert(enabled === 0, `${enabled} stale search rows remained actionable during debounce`);
            assert(document.querySelector('.st-shell-more').hidden, 'Pagination remained available during debounce');
            return { staleRows: enabled };
        }

        if (name === 'pagination-focus') {
            const originalFetch = window.fetch;
            const fixtures = Array.from({ length: 60 }, (_, i) => ({ file_name: `fixture-${i}.jsonl`, preview_message: 'Fixture' }));
            window.fetch = async (url, options) => {
                if (url !== '/api/chats/recent') return originalFetch(url, options);
                const max = JSON.parse(options.body).max;
                return new Response(JSON.stringify(fixtures.slice(0, max)), { status: 200, headers: { 'Content-Type': 'application/json' } });
            };
            try {
                await openRoute('history');
                const more = document.querySelector('.st-shell-more');
                assert(!more.hidden, 'Pagination fixture did not produce a Show more button');
                more.click();
                for (let i = 0; i < 50 && document.querySelectorAll('.st-shell-result').length < 60; i++) await wait(100);
                const rows = document.querySelectorAll('.st-shell-result');
                assert(rows.length === 60, `Pagination produced ${rows.length} rows instead of 60`);
                assert(more.hidden, 'Pagination fixture did not exhaust results on the second page');
                assert(document.activeElement === rows[30], `Focus was not moved to the first new row: ${document.activeElement.id || document.activeElement.tagName}`);
                return { focusRestored: true, rows: rows.length };
            } finally {
                window.fetch = originalFetch;
            }
        }

        if (name === 'contrast') {
            const form = document.querySelector('#st-shell-search');
            const style = getComputedStyle(form);
            const drawerBg = getComputedStyle(document.querySelector('#st-shell-drawer')).backgroundColor;
            assert(parseFloat(style.borderTopWidth) >= 1, 'Search field has no visible boundary');
            const outer = contrast(style.borderTopColor, drawerBg);
            const inner = contrast(style.borderTopColor, style.backgroundColor);
            assert(outer >= 3 && inner >= 3, `Search boundary contrast is ${outer.toFixed(2)} outer / ${inner.toFixed(2)} inner`);
            return { outer, inner };
        }

        throw new Error(`Unknown release check: ${name}`);
    };
})();
