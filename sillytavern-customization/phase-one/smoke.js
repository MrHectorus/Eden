// Browser-side smoke check, executed by the Phase 1 CDP test.
(() => {
    const assert = (ok, why) => { if (!ok) throw new Error(why); };
    const shell = document.querySelector('#st-shell');
    const mobile = shell.dataset.layout === 'mobile';
    const trigger = document.querySelector(mobile ? '#st-shell-mobile-menu' : '#st-shell-desktop-menu');
    assert(trigger && trigger.getClientRects().length, 'Expected a separate, visible navigation trigger for this viewport');
    const stock = document.querySelector('#ai-config-button > .drawer-toggle');
    assert(stock && !stock.getClientRects().length, 'Sidebar replaces the response settings toolbar icon');
    if (!shell.hasAttribute('data-open')) trigger.click();
    const drawer = document.querySelector('#st-shell-drawer');
    assert(trigger.getAttribute('aria-expanded') === 'true' && drawer && !drawer.inert, 'Drawer did not open');
    const labels = [...drawer.querySelectorAll('button[data-route]')].map(x => x.textContent.trim() || x.title);
    for (const label of ['Home', 'Worlds', 'Settings', 'New conversation', 'Search conversations', 'Character manager', 'Personas', 'Lorebooks', 'Media and backgrounds', 'Conversation history', 'Model configuration', 'Extensions', 'Application settings']) {
        assert(labels.includes(label), `Navigation is missing ${label}`);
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
})()
