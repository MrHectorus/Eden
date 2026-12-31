// Browser-side smoke check, executed by the Phase 1 CDP test.
(() => {
    const assert = (ok, why) => { if (!ok) throw new Error(why); };
    const shell = document.querySelector('#st-shell');
    const mobile = shell.dataset.layout === 'mobile';
    const background = shell.querySelector('#eden-background');
    assert(background?.offsetWidth === innerWidth && background.offsetHeight === innerHeight, 'Background does not fill the viewport');
    assert(getComputedStyle(background).pointerEvents === 'none', 'Background intercepts input');
    const reduced = document.querySelector('#reduced_motion').checked;
    const mode = document.body.dataset.edenBackground;
    const trails = background.getAnimations({ subtree: true }).some(animation => animation.playState === 'running');
    assert(trails === (mode === 'animated' && !reduced), 'Trail motion does not match Preferences');
    assert(shell.querySelectorAll('[data-background-mode]')[1]?.dataset.backgroundMode === 'pixels', 'Pixel stars should follow Animated');
    assert(shell.querySelectorAll('input[name=eden-background]')[1]?.value === 'pixels', 'Pixel stars should follow Animated in Preferences');
    if (mode === 'animated' || mode === 'pixels') {
        const canvas = background.querySelector('canvas');
        assert(canvas.width && canvas.height, 'Star canvas has no drawing area');
        assert(getComputedStyle(canvas.parentElement).maskImage.includes('eden-star-mask'), 'Star mask is missing');
        const holes = [...background.querySelectorAll('#eden-star-mask g rect')];
        for (const element of shell.querySelectorAll('.eden-add-character, #eden-characters .eden-toolbar :is(.eden-search, [data-do=favorites], .eden-select-trigger)')) {
            const rect = element.getBoundingClientRect();
            if (!rect.width || rect.right <= 0 || rect.left >= innerWidth || rect.bottom <= 0 || rect.top >= innerHeight) continue;
            const masked = holes.some(hole => Math.abs(hole.x.baseVal.value - rect.x) < 1 && Math.abs(hole.y.baseVal.value - rect.y) < 1
                && Math.abs(hole.width.baseVal.value - rect.width) < 1 && Math.abs(hole.height.baseVal.value - rect.height) < 1);
            assert(masked === !element.classList.contains('eden-add-character'), `Unexpected star mask on ${element.className}`);
        }
    }
    const starGradient = shell.querySelector('#eden-star-gradient').checked;
    assert(shell.querySelector('#eden-gradient-menu').getAttribute('aria-checked') === String(starGradient), 'Gradient controls disagree');
    const hasFill = mode === 'gradient' || (mode !== 'flat' && starGradient);
    assert((getComputedStyle(background).backgroundImage !== 'none') === hasFill, 'Incorrect background fill');
    assert(shell.querySelector('[data-background-mode][aria-checked=true]')?.dataset.backgroundMode === mode, 'Incorrect background in the theme menu');
    const dashboard = shell.hasAttribute('data-dashboard');
    if (dashboard) {
        assert(!shell.querySelector('.st-shell-desktop').getClientRects().length, 'Home still shows the desktop header');
        assert(shell.querySelector('#eden-characters .eden-actions #st-shell-theme-trigger')?.offsetWidth, 'Home is missing the design picker');
        assert(!shell.querySelector('.eden-toolbar .eden-search').getAnimations({ subtree: true }).length, 'The search field should be static');
        const emptyCards = shell.querySelectorAll('.eden-add-character:not(:hover, :focus-visible, [aria-expanded=true])');
        const shades = Array.from(emptyCards, card => {
            const style = getComputedStyle(card);
            return [style.background, style.borderColor, getComputedStyle(card.querySelector('.eden-add-plus')).opacity].join('|');
        });
        assert(new Set(shades).size <= 1, 'Empty character cards have different shades');
        for (const stat of shell.querySelectorAll('.eden-activity > span')) {
            assert(getComputedStyle(stat).textAlign === 'center', 'Character statistics are off center');
        }
    }
    const useEdge = !mobile && dashboard && !shell.hasAttribute('data-open');
    const trigger = document.querySelector(useEdge ? '#st-shell-resize' : mobile ? '#st-shell-mobile-menu' : '#st-shell-desktop-menu');
    assert(trigger && trigger.getClientRects().length, 'Expected a separate, visible navigation trigger for this viewport');
    const stock = document.querySelector('#ai-config-button > .drawer-toggle');
    assert(stock && !stock.getClientRects().length, 'Sidebar replaces the response settings toolbar icon');
    if (!shell.hasAttribute('data-open')) trigger.click();
    const drawer = document.querySelector('#st-shell-drawer');
    assert(shell.hasAttribute('data-open') && drawer && !drawer.inert, 'Drawer did not open');
    if (!useEdge) assert(trigger.getAttribute('aria-expanded') === 'true', 'Navigation trigger did not expand');
    const labels = [...shell.querySelectorAll('button[data-route], #eden-settings nav h2')].map(x => x.textContent.trim() || x.title);
    for (const label of ['Home', 'Worlds', 'Settings', 'New conversation', 'Conversation history', 'Character manager', 'Personas', 'Lorebooks', 'Media and backgrounds', 'Model configuration', 'Extensions', 'Application settings']) {
        assert(labels.includes(label), `Navigation is missing ${label}`);
    }
    drawer.querySelector('[data-route=tools]').click();
    const settings = shell.querySelector('#eden-settings');
    const scroll = settings.querySelector('.eden-pref-scroll');
    const themeActions = document.getElementById('ui_preset_import_button').parentElement;
    const originalTitle = themeActions.parentElement;
    assert(settings.open && settings.offsetWidth === innerWidth && settings.offsetHeight === innerHeight, 'Settings did not fill the viewport');
    assert(settings.querySelector('input[name=eden-theme]:checked')?.value === document.body.dataset.edenTheme, 'Wrong theme selected in Preferences');
    assert(settings.querySelector('input[name=eden-background]:checked')?.value === mode, 'Wrong background selected in Preferences');
    assert(settings.querySelector('[data-control=auto_scroll_chat_to_bottom] input').checked === document.querySelector('#auto_scroll_chat_to_bottom').checked, 'Auto-scroll preferences disagree');
    assert(scroll.scrollWidth <= scroll.clientWidth, 'Preferences overflows horizontally');
    const panels = {
        settings: 'user-settings-block',
        extensions: 'rm_extensions_block',
        connections: 'rm_api_block',
        response: 'left-nav-panel',
        format: 'AdvancedFormatting',
    };
    for (const [route, id] of Object.entries(panels)) {
        const link = settings.querySelector(`#eden-settings-nav [data-route="${route}"]`);
        if (!link.getClientRects().length) settings.querySelector('header [aria-controls]').click();
        link.click();
        assert(settings.open && link.getAttribute('aria-current') === 'page', `Did not stay in Settings on ${route}`);
        assert(settings.querySelector(`.eden-settings-content #${id}`)?.offsetWidth, `Missing controls for ${route}`);
        assert(scroll.scrollWidth <= scroll.clientWidth, `Horizontal overflow in ${route}`);
        if (route === 'settings') {
            const toolbar = settings.querySelector('#themes').parentElement;
            assert(toolbar.contains(themeActions), 'UI Theme actions are separate from the selector');
            const actions = [...toolbar.querySelectorAll('.menu_button')];
            assert(actions.length >= 5 && actions.every(action => action.offsetWidth), 'Missing UI Theme action');
            assert(new Set(actions.map(action => Math.round(action.getBoundingClientRect().top))).size === 1, 'UI Theme toolbar split across rows');
        }
        if (route === 'settings' || route === 'format') {
            const sections = settings.querySelector('.eden-section-links');
            const picker = sections.querySelector('select');
            const buttons = sections.querySelectorAll('button');
            assert(Boolean(picker.offsetWidth) !== Boolean(buttons[0].offsetWidth), 'Expected one section selector');
            assert(buttons[picker.selectedIndex].getAttribute('aria-pressed') === 'true', 'Section selectors disagree');
        }
    }
    settings.querySelector('.eden-return').click();
    assert(!settings.open, 'Could not leave Settings');
    assert(themeActions.parentElement === originalTitle, 'Did not restore UI Theme actions');
    for (const id of Object.values(panels)) {
        assert(document.querySelector(`#top-settings-holder #${id}`), `Did not restore ${id}`);
    }
    assert(document.documentElement.scrollWidth <= innerWidth, 'Horizontal document overflow');
    if (shell.hasAttribute('data-docked')) {
        const home = document.querySelector('#eden-home');
        const composer = document.querySelector('#send_form');
        const surface = home.clientWidth ? home : composer;
        assert(drawer.getBoundingClientRect().right <= surface.getBoundingClientRect().left + 1, 'Sidebar overlaps the workspace');
        if (home.clientWidth) assert(!composer.getClientRects().length, 'Composer is visible on Home');
    }
    return { mobile, labels };
})();
