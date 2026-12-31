import { applyLocale, t } from '/scripts/i18n.js';

export { mountGallery as mountPresentation } from './gallery.js';

/**
 * Keep Eden's chat and design controls live as the user moves between pages.
 * @param {HTMLElement} root Eden shell.
 * @param {object} actions Navigation and controls from the shared shell.
 */
export function mountNavigation(root, { activate, goHome, setOpen, settings, closeNativePanel, svg, themeWrap, drawer, chatButton, historyTrigger, sidebarShortcut }) {
    const bar = document.createElement('header');
    bar.id = 'eden-topbar';
    bar.innerHTML = applyLocale(`
        <button type="button" class="lab-brand" data-page="home" title="Open home screen" data-i18n="[title]Open home screen">
            Eden<img src="img/logo.svg" width="32" height="32" alt="">
        </button>
        <nav class="eden-destinations" aria-label="Application navigation" data-i18n="[aria-label]Application navigation">
            <button type="button" data-route="home" data-i18n="Characters">Characters</button>
            <button type="button" data-route="worlds" data-i18n="Worlds">Worlds</button>
            <button type="button" data-route="personas" data-i18n="Personas">Personas</button>
            <button type="button" id="lab-chats" aria-controls="st-shell-drawer" aria-expanded="false">
                <span data-i18n="Chats">Chats</span>${svg('next')}
            </button>
        </nav>
        <div class="lab-current" hidden>
            <img width="30" height="30" alt=""><strong></strong>
        </div>
        <button type="button" class="lab-back" title="Back to conversation" data-i18n="[title]Back to conversation" hidden>
            ${svg('back')}<span></span>
        </button>
        <div class="lab-actions">
            <button type="button" class="lab-compose" aria-haspopup="dialog" aria-controls="eden-character-picker"
                aria-label="New conversation" title="New conversation" data-i18n="[aria-label]New conversation;[title]New conversation">
                ${svg('compose')}<span data-i18n="New Chat">New Chat</span>
            </button>
            <button type="button" class="lab-settings" aria-controls="eden-settings" aria-haspopup="dialog" aria-expanded="false"
                aria-label="Settings" title="Settings" data-i18n="[aria-label]Settings;[title]Settings">${svg('settings')}</button>
        </div>
    `);
    root.prepend(bar);
    const chats = bar.querySelector('#lab-chats');
    const current = bar.querySelector('.lab-current');
    const image = current.querySelector('img');
    const back = bar.querySelector('.lab-back');
    const tools = bar.querySelector('.lab-settings');
    const compose = bar.querySelector('.lab-compose');
    tools.before(themeWrap);
    current.append(chatButton);
    drawer.querySelector('#st-shell-close').before(historyTrigger);
    drawer.setAttribute('aria-label', t`Conversations`);
    chats.setAttribute('aria-keyshortcuts', sidebarShortcut);
    const categories = settings.page.querySelector('[aria-controls="eden-settings-nav"]');
    categories.querySelector('svg').outerHTML = svg('next');
    const categoryLabel = categories.querySelector('span');
    categoryLabel.dataset.i18n = 'All settings';
    categoryLabel.textContent = t`All settings`;

    function place() {
        const { left, width } = chats.getBoundingClientRect();
        drawer.style.setProperty('--anchor', (left + width / 2) + 'px');
    }

    function dismiss(event) {
        if (!drawer.inert && !drawer.contains(event.target) && !chats.contains(event.target)
            && !event.target.closest('dialog, #eden-chat-menu')) setOpen(false, false);
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    window.addEventListener('resize', place, { passive: true });

    bar.addEventListener('click', async event => {
        const button = event.target.closest('button');
        if (!button || themeWrap.contains(button) || current.contains(button)) return;
        const leavingSettings = settings.page.open;
        if (leavingSettings) settings.close();
        if (button === tools && leavingSettings) return;
        if (button !== chats) setOpen(false, false);
        const destination = button.dataset.route || button.dataset.page;
        if (destination) return goHome(destination);
        if (!back.hidden) await closeNativePanel();
        if (button === compose) return activate('new', compose);
        if (button === tools) {
            tools.setAttribute('aria-expanded', 'true');
            return activate('tools', tools);
        }
        if (button === chats) setOpen(drawer.inert);
    });
    settings.page.addEventListener('close', () => tools.setAttribute('aria-expanded', 'false'));
    bar.addEventListener('keydown', event => {
        if (event.key === 'Escape' && settings.page.open && !event.defaultPrevented) {
            event.preventDefault();
            settings.close();
            tools.focus();
        }
    });

    return {
        trigger: () => chats,
        canDock: () => false,
        popover: true,
        historyTitle: t`Recent chats`,
        setOpen(open) {
            chats.setAttribute('aria-expanded', String(open));
            if (open) place();
        },
        update({ panel, details, activeChat }) {
            current.hidden = !activeChat;
            back.hidden = !panel;
            if (panel) back.querySelector('span').textContent = panel.label;
            if (activeChat) {
                chats.setAttribute('aria-current', 'page');
                current.querySelector('strong').textContent = details.characterName;
                image.hidden = !details.avatarImgURL;
                if (details.avatarImgURL) image.src = details.avatarImgURL;
            } else {
                chats.removeAttribute('aria-current');
            }
        },
    };
}
