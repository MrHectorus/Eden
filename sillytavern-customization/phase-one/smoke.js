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
        for (const slot of shell.querySelectorAll('.eden-add-character')) {
            const rect = slot.getBoundingClientRect();
            const gallery = slot.closest('.eden-portraits').getBoundingClientRect();
            if (!rect.width || rect.left < gallery.left || rect.right > gallery.right || rect.top < 0 || rect.bottom > innerHeight) continue;
            assert(holes.some(hole => Math.abs(hole.x.baseVal.value - rect.x) < 1 && Math.abs(hole.y.baseVal.value - rect.y) < 1
                && Math.abs(hole.width.baseVal.value - rect.width) < 1 && Math.abs(hole.height.baseVal.value - rect.height) < 1), 'Star mask misses an empty card');
        }
    }
    assert((getComputedStyle(background).backgroundImage === 'none') === (mode === 'flat'), 'Incorrect background fill');
    assert(shell.querySelector('[data-background-mode][aria-checked=true]')?.dataset.backgroundMode === mode, 'Incorrect background in the theme menu');
    const dashboard = shell.hasAttribute('data-dashboard');
    if (dashboard) {
        assert(!shell.querySelector('.st-shell-desktop').getClientRects().length, 'Home still shows the desktop header');
        assert(shell.querySelector('#eden-characters .eden-actions #st-shell-theme-trigger')?.offsetWidth, 'Home is missing the design picker');
        assert(!shell.querySelector('.eden-toolbar .eden-search').getAnimations({ subtree: true }).length, 'The search field should be static');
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
    assert(settings.open && settings.offsetWidth === innerWidth && settings.offsetHeight === innerHeight, 'Settings did not fill the viewport');
    assert(settings.querySelector('input[name=eden-theme]:checked')?.value === document.body.dataset.edenTheme, 'Wrong theme selected in Preferences');
    assert(settings.querySelector('input[name=eden-background]:checked')?.value === mode, 'Wrong background selected in Preferences');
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
    }
    settings.querySelector('.eden-return').click();
    assert(!settings.open, 'Could not leave Settings');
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
