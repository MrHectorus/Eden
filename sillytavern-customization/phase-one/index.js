import {
    doNavbarIconClick, getCurrentChatDetails, getCurrentChatId, selectCharacterById, newAssistantChat,
    openCharacterChat, setActiveCharacter, setActiveGroup, saveSettingsDebounced, isChatSaving, closeCurrentChat,
    deleteCharacterChatByName, isChatLoading, importCharacterChat, saveChatConditional, default_avatar, doNewChat, renameGroupOrCharacterChat,
} from '/script.js';
import { renderTemplateAsync } from '/scripts/templates.js';
import { createNewGroupChat, deleteGroupChatByName, getGroupAvatar, importGroupChat, openGroupById, openGroupChat } from '/scripts/group-chats.js';
import { BackupsBrowser } from '/scripts/chat-backups.js';
import { Popup, POPUP_RESULT, POPUP_TYPE } from '/scripts/popup.js';
import { fadeOutDialog } from '/scripts/dialog-fade.js';
import { accountStorage } from '/scripts/util/AccountStorage.js';
import { download, getFileExtension, timestampToMoment } from '/scripts/utils.js';
import { getPermanentAssistantAvatar } from '/scripts/welcome-screen.js';
import { mountSettings } from './settings.js';
import { mountHome } from './home.js';
import { mountChat } from './chat.js';
import { paletteIcon, plusIcon, uploadIcon } from './dashboard-icons.js';
import { mountPixelStars } from './pixel-stars.js';
import {
    BACKGROUND_MODES, THEMES, applyEdenTheme, getSavedBackgroundMode, getSavedStarGradient, getSavedThemeId,
    saveBackgroundMode, saveStarGradient, saveThemeId,
} from './themes.js';
import { applyLocale, t, translate } from '/scripts/i18n.js';

const context = SillyTavern.getContext;
const appName = 'Eden';
// A fragment leaves upstream jQuery UI fragment-only tabs on the same origin and path.
const $ = (selector, root = document) => root.querySelector(selector);
const icons = {
    home: '<path d="m3 10 9-7 9 7v10H15v-7H9v7H3Z"/>',
    worlds: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
    menu: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9 5v14m-3-10h.01m0 3h.01m0 3h.01"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>', back: '<path d="m14 6-6 6 6 6"/>', next: '<path d="m9 6 6 6-6 6"/>',
    more: '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>',
    pin: '<path d="M16 3H8v2l1 2v4l-3 3v2h12v-2l-3-3V7l1-2V3Zm-4 13v5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    trash: '<path d="M4 6h16M9 6V3h6v3m3 0-1 14H7L6 6m4 4v6m4-6v6"/>',
    compose: '<path d="M13 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7m-9 3 1-4 7-7 3 3-7 7-4 1Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    history: '<path d="M3 11a9 9 0 1 1 2.6 7.4M3 5v6h6m3-4v5l3 2"/>',
    characters: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1m1-15a3 3 0 0 1 0 6m5 9v-1a5 5 0 0 0-4-4.9"/>',
    persona: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="2.5"/><path d="M7 18v-.5c0-2 2-3.5 5-3.5s5 1.5 5 3.5v.5"/>',
    book: '<path d="M12 6C9 4 6 4 3 5v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13"/>',
    media: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m4 17 4-4 3 3 4-5 5 6"/>',
    model: '<path d="M4 7h16M4 12h16M4 17h16"/><path d="M8 5v4m8 1v4m-5 1v4"/>',
    plug: '<path d="M9 3v5m6-5v5M7 8h10v2a5 5 0 0 1-5 5 5 5 0 0 1-5-5V8Zm5 7v6"/>',
    type: '<path d="M5 7V5h14v2M12 5v14m-3 0h6"/>',
    extensions: '<path d="M4 5h6a2 2 0 1 1 4 0h5v5a2 2 0 1 1 0 4v5h-5a2 2 0 1 0-4 0H4v-5a2 2 0 1 0 0-4V5Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 3 2 2-1 4 3 2 3-1 2 4 3-1 1-3 3-1 2-3-2-2 1-4-3-2-3 1-2-3H9Z"/>',
};
const svg = (key) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${icons[key]}</svg>`;
const optionalMedia = { gallery: '#show_gallery_wand_button', attachments: '#manageAttachments' };
const native = {
    characters: ['rightNavHolder', 'Characters'], personas: ['persona-management-button', 'Personas'],
    lore: ['WI-SP-button', 'Lorebooks'], backgrounds: ['backgrounds-button', 'Backgrounds'],
    connections: ['sys-settings-button', 'API connections'], response: ['ai-config-button', 'Response settings'],
    format: ['advanced-formatting-button', 'Response formatting'], extensions: ['extensions-settings-button', 'Extensions'],
    settings: ['user-settings-button', 'Application settings'],
};
const row = ([key, label, icon]) => `<button type="button" class="st-shell-row" data-route="${key}">${svg(icon)}<span data-i18n="${label}">${label}</span>${key === 'tools' ? svg('next') : ''}</button>`;
const iconButton = (id, icon, label) => `<button type="button" id="${id}" class="st-shell-icon" aria-label="${label}" title="${label}" data-i18n="[aria-label]${label};[title]${label}">${svg(icon)}</button>`;
const chatMenuButton = (header = false) => `<button type="button" class="st-shell-chat-actions${header ? ' st-shell-header-action' : ''}" aria-haspopup="menu" aria-expanded="false" aria-controls="eden-chat-menu" title="Open conversation menu" aria-label="Open conversation menu" data-i18n="[title]Open conversation menu;[aria-label]Open conversation menu">${svg('more')}</button>`;
const chatPinsKey = 'edenNavigationChatPins';
const chatFilename = (entry) => entry.file_name.replace(/\.jsonl$/i, '');
const chatKey = (entry) => JSON.stringify([entry.group ? 'group' : 'character', entry.group ? String(entry.group) : entry.avatar, chatFilename(entry)]);
const sidebarShortcut = '§';
const homeShortcut = 'h';
const isMotionReduced = () => context().powerUserSettings.reduced_motion;
const size = matchMedia('(max-width: 760px), (max-width: 1024px) and (pointer: coarse)');
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function bindFadingDialog(dialog, closeButton) {
    const close = () => fadeOutDialog(dialog, () => dialog.close());
    const requestClose = () => {
        if (!dialog.hasAttribute('aria-busy')) void close();
    };
    closeButton.addEventListener('click', requestClose);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        requestClose();
    });

    const outside = event => {
        if (event.target !== dialog) return false;
        const bounds = dialog.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX >= bounds.right
            || event.clientY < bounds.top || event.clientY >= bounds.bottom;
    };
    let pressedBackdrop = false;
    dialog.addEventListener('pointerdown', event => { pressedBackdrop = outside(event); });
    dialog.addEventListener('click', event => {
        if (!dialog.hasAttribute('data-dialog-fade-closing')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, { capture: true });
    dialog.addEventListener('click', event => {
        if (pressedBackdrop && outside(event)) requestClose();
        pressedBackdrop = false;
    });
    return close;
}

function pairComposerAsterisk(event) {
    if (event.defaultPrevented || !event.cancelable || event.isComposing || event.inputType !== 'insertText' || event.data !== '*') return;

    const textarea = event.currentTarget;
    const { selectionStart: start, selectionEnd: end, selectionDirection: direction, value } = textarea;
    const backslashes = value.slice(0, start).match(/\\+$/)?.[0];
    if (backslashes && backslashes.length % 2 === 1) return;

    event.preventDefault();
    const replacement = '*' + value.slice(start, end) + '*';
    // Use a native edit to keep the textarea's undo history.
    const inserted = document.execCommand('insertText', false, replacement);
    if (!inserted) textarea.setRangeText(replacement, start, end, 'end');
    textarea.setSelectionRange(start + 1, end + 1, direction);
    if (!inserted) textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Mount one interface for the lifetime of the page.
 * @param {object} variant Navigation and optional presentation hooks for the selected interface.
 * @param {object} boot Device preferences and interface switcher.
 */
export function mountShell(variant, boot) {
    const storageKey = boot.layoutKey;
    const stock = $('#top-settings-holder');
    const chat = $('#sheld');
    const targets = Object.fromEntries(Object.entries(native).map(([key, [id, label]]) => [key, {
        toggle: $(`#${id} > .drawer-toggle`), panel: $(`#${id} > .drawer-content`), label,
    }]));
    if (!stock || !chat || Object.values(targets).some(x => !x.toggle || !x.panel) || $('#st-shell')) return;

    const root = document.createElement('div');
    root.id = 'st-shell';
    root.innerHTML = applyLocale(`
        <div id="eden-background" aria-hidden="true">
            <svg width="100%" height="100%">
                <mask id="eden-star-mask">
                    <rect width="100%" height="100%" fill="white"/>
                    <g fill="black"></g>
                </mask>
            </svg>
            <div id="eden-stars"><canvas id="eden-home-stars"></canvas></div>
        </div>
        <header class="st-shell-mobile" aria-label="Conversation controls">
            ${iconButton('st-shell-mobile-menu', 'menu', 'Open navigation')}
            ${iconButton('st-shell-native-back', 'back', 'Back to conversation')}
            <div class="st-shell-mobile-title"><span id="st-shell-title">${appName}</span><small id="st-shell-subtitle"></small></div>
            ${chatMenuButton(true)}
            ${iconButton('st-shell-mobile-new', 'compose', 'New conversation')}
        </header>
        <div class="st-shell-desktop">
            ${iconButton('st-shell-desktop-back', 'back', 'Back to conversation')}
            <div class="st-shell-desktop-title">
                <span id="st-shell-desktop-title"></span>
            </div>
            ${chatMenuButton(true)}
            <div class="st-shell-desktop-actions">
                <button type="button" class="st-shell-header-action" id="st-shell-temporary">
                    <i class="fa-solid fa-comment-dots" aria-hidden="true"></i><span data-i18n="Temporary Chat">Temporary Chat</span>
                </button>
                <div class="st-shell-theme-wrap">
                    <button type="button" class="st-shell-header-action eden-action" id="st-shell-theme-trigger"
                        aria-label="Theme and background" title="Theme and background" data-i18n="[aria-label]Theme and background;[title]Theme and background"
                        aria-haspopup="menu" aria-expanded="false" aria-controls="st-shell-theme-menu">
                        <span class="eden-face">${paletteIcon}</span>
                    </button>
                    <div id="st-shell-theme-menu" class="st-shell-theme-menu" role="menu" aria-labelledby="st-shell-theme-trigger" hidden>
                        <button type="button" id="eden-gradient-menu" role="menuitemcheckbox" tabindex="-1">
                            <span data-i18n="Gradient behind stars">Gradient behind stars</span>
                            <span class="eden-switch" aria-hidden="true"></span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <div class="st-shell-edge" aria-hidden="true"></div><div class="st-shell-backdrop" aria-hidden="true"></div>
        <div id="st-shell-resize" role="separator" aria-orientation="vertical" aria-controls="st-shell-drawer"
            aria-valuemin="0" aria-valuenow="0" tabindex="0" aria-label="Resize navigation sidebar" title="Resize navigation sidebar"
            data-i18n="[aria-label]Resize navigation sidebar;[title]Resize navigation sidebar"></div>
        <aside id="st-shell-drawer" role="navigation" aria-label="Application navigation" inert>
            <div class="st-shell-drawer-head">
                ${iconButton('st-shell-view-back', 'back', 'Back to navigation')}
                <button type="button" class="st-shell-home st-shell-brand" id="st-shell-brand-home"
                    title="Open home screen" data-i18n="[title]Open home screen">
                    <span>${appName}</span>
                    <img src="img/logo.svg" width="31" height="31" alt="">
                </button>
                <h2 id="st-shell-view-title" hidden></h2>
                ${iconButton('st-shell-close', 'close', 'Close navigation')}
            </div>
            <nav data-view="main" class="eden-destinations">
                ${row(['home', 'Home', 'home'])}
                ${row(['worlds', 'Worlds', 'worlds'])}
                ${row(['personas', 'Personas', 'persona'])}
                <div class="eden-history-head">
                    <span data-i18n="Conversations">Conversations</span>
                    ${iconButton('eden-search', 'history', 'Conversation history')}
                    ${iconButton('eden-new', 'compose', 'New conversation')}
                </div>
            </nav>
            <div class="st-shell-scroller">
                <section data-view="conversations" hidden aria-label="Saved conversations" data-i18n="[aria-label]Saved conversations">
                    <form id="st-shell-search" role="search" hidden>${svg('search')}<input type="search" aria-label="Search saved conversations" placeholder="Search saved conversations" data-i18n="[aria-label]Search saved conversations;[placeholder]Search saved conversations" autocomplete="off" enterkeyhint="search" spellcheck="false"></form>
                    <div class="st-shell-list" aria-label="Conversations"></div>
                    <div class="st-shell-status" role="status" aria-live="polite"></div>
                    <button class="st-shell-more" type="button" hidden></button>
                    <button class="st-shell-manage" type="button" data-action="manage" data-i18n="Manage chat files">Manage chat files</button>
                </section>
            </div>
            <footer class="st-shell-footer" data-view="main">${row(['tools', 'Settings', 'settings'])}</footer>
        </aside>
        <dialog id="eden-history-popup" class="eden-large-dialog large-dialog-fade" aria-labelledby="eden-history-title">
            <header>
                <h2 id="eden-history-title" data-i18n="Conversation history">Conversation history</h2>
                ${iconButton('eden-history-close', 'close', 'Close')}
            </header>
            <div class="eden-history-toolbar">
                <button type="button" class="menu_button menu_button_icon" id="eden-history-new">${plusIcon}<span data-i18n="New Chat">New Chat</span></button>
                <button type="button" class="menu_button menu_button_icon" id="eden-history-import">${uploadIcon}<span data-i18n="Import Chat">Import Chat</span></button>
                <input type="file" id="eden-history-files" accept=".json,.jsonl" multiple hidden>
            </div>
            <div class="eden-history-results"></div>
        </dialog>
        <dialog id="eden-character-picker" class="eden-large-dialog large-dialog-fade" aria-labelledby="eden-character-picker-title">
            <header>
                <h2 id="eden-character-picker-title" data-i18n="New Chat">New Chat</h2>
                ${iconButton('eden-character-picker-close', 'close', 'Close')}
            </header>
            <label class="eden-picker-search">
                ${svg('search')}
                <input id="eden-character-picker-search" class="text_pole" type="search" autocomplete="off" autofocus
                    placeholder="Search characters" aria-label="Search characters" data-i18n="[placeholder]Search characters;[aria-label]Search characters">
            </label>
            <div class="eden-character-picker-results">
                <ul></ul>
                <p class="st-shell-status" role="status" data-i18n="No characters found." hidden>No characters found.</p>
            </div>
        </dialog>
        <div id="eden-chat-menu" popover="manual" role="menu" aria-label="Conversation actions" data-i18n="[aria-label]Conversation actions">
            <button type="button" role="menuitem" tabindex="-1" data-chat-action="pin">${svg('pin')}<span></span></button>
            <button type="button" role="menuitem" tabindex="-1" data-chat-action="export">${svg('download')}<span data-i18n="Export">Export</span></button>
            <button type="button" role="menuitem" tabindex="-1" data-chat-action="delete">${svg('trash')}<span data-i18n="Delete">Delete</span></button>
        </div>
        <button type="button" id="st-shell-desktop-menu" class="st-shell-icon st-shell-nav-toggle"
            aria-label="Toggle navigation sidebar" title="Toggle navigation sidebar">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
                <g class="st-nav-chevrons">
                    <path d="M11.5 7.5 7 12l4.5 4.5"/>
                    <path d="M17 7.5 12.5 12l4.5 4.5"/>
                </g>
            </svg>
        </button>`);
    document.body.append(root);
    let stopStars;
    const drawer = $('#st-shell-drawer', root);
    const conversation = $('#chat', chat);
    mountChat(conversation);
    variant.enhanceChat?.(conversation);
    const composerArea = $('#form_sheld', chat);
    if (composerArea) {
        $('#send_but', composerArea)?.classList.replace('fa-paper-plane', 'fa-arrow-up');
        $('#send_textarea', composerArea)?.addEventListener('beforeinput', pairComposerAsterisk);
        let composerHeight = -1;
        const composerResize = new ResizeObserver(() => {
            const height = composerArea.offsetHeight;
            if (height === composerHeight) return;
            composerHeight = height;
            const atBottom = conversation.scrollHeight - conversation.clientHeight - conversation.scrollTop <= 2;
            chat.style.setProperty('--st-composer-clearance', height ? `calc(${height}px + var(--st-composer-bottom))` : '0px');
            if (atBottom && !document.body.matches('.movingUI, .waifuMode') && context().powerUserSettings.auto_scroll_chat_to_bottom) {
                conversation.scrollTo({ top: conversation.scrollHeight, behavior: 'instant' });
            }
        });
        chat.classList.add('st-floating-composer');
        composerResize.observe(composerArea, { box: 'border-box' });
    }
    const triggers = [$('#st-shell-mobile-menu', root), $('#st-shell-desktop-menu', root)];
    const brandHome = $('#st-shell-brand-home', root);
    const homeButton = $('[data-route=home]', drawer);
    homeButton.setAttribute('aria-keyshortcuts', homeShortcut);
    const viewTitle = $('#st-shell-view-title', root);
    const settings = mountSettings(root, { boot, row, svg, activate, selectTheme, selectBackground, optionalMedia, targets, exitShortcut: sidebarShortcut });
    const layouts = $('#st-shell-layout', settings.page);
    const settingsButton = $('[data-route=tools]', drawer);
    settingsButton.setAttribute('aria-haspopup', 'dialog');
    settingsButton.setAttribute('aria-controls', settings.page.id);
    const scroller = $('.st-shell-scroller', root);
    const backdrop = $('.st-shell-backdrop', root);
    const form = $('#st-shell-search', root);
    const input = $('input', form);
    const list = $('.st-shell-list', root);
    const status = $('.st-shell-status', root);
    const more = $('.st-shell-more', root);
    const viewBack = $('#st-shell-view-back', root);
    const closeButton = $('#st-shell-close', root);
    const mobileBar = $('.st-shell-mobile', root);
    const desktopBar = $('.st-shell-desktop', root);
    const headerChatButtons = [mobileBar, desktopBar].map(bar => $('.st-shell-chat-actions', bar));
    const chatMenu = $('#eden-chat-menu', root);
    const chatMenuItems = [...chatMenu.querySelectorAll('button')];
    const chatActionTemplate = document.createElement('template');
    chatActionTemplate.innerHTML = applyLocale(chatMenuButton());
    const historyActionTemplate = document.createElement('template');
    historyActionTemplate.innerHTML = applyLocale(`
        <div class="eden-history-row-actions">
            <button type="button" class="st-shell-icon" data-history-action="rename" title="Rename chat file"
                aria-label="Rename chat file" data-i18n="[title]Rename chat file;[aria-label]Rename chat file"><i class="fa-solid fa-pencil" aria-hidden="true"></i></button>
            <button type="button" class="st-shell-icon" data-history-action="jsonl" title="Export JSONL chat file"
                aria-label="Export JSONL chat file" data-i18n="[title]Export JSONL chat file;[aria-label]Export JSONL chat file"><i class="fa-solid fa-file-export" aria-hidden="true"></i></button>
            <button type="button" class="st-shell-icon" data-history-action="txt" title="Download chat as plain text document"
                aria-label="Download chat as plain text document" data-i18n="[title]Download chat as plain text document;[aria-label]Download chat as plain text document"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></button>
            <button type="button" class="st-shell-icon" data-history-action="delete" title="Delete chat file"
                aria-label="Delete chat file" data-i18n="[title]Delete chat file;[aria-label]Delete chat file">${svg('trash')}</button>
        </div>`);
    const historyTrigger = $('#eden-search', root);
    historyTrigger.dataset.route = 'manage';
    historyTrigger.setAttribute('aria-haspopup', 'dialog');
    historyTrigger.setAttribute('aria-controls', 'eden-history-popup');
    const compose = $('#eden-new', root);
    const mobileCompose = $('#st-shell-mobile-new', root);
    compose.dataset.route = 'new';
    for (const button of [compose, mobileCompose]) {
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', 'eden-character-picker');
    }

    const characterPicker = $('#eden-character-picker', root);
    const characterSearch = $('#eden-character-picker-search', characterPicker);
    const characterList = $('ul', characterPicker);
    // The picker fits four full rows and part of a fifth.
    const eagerPortraitCount = 5;
    const pickerArrow = $('#st-shell-desktop-menu svg', root).cloneNode(true);
    pickerArrow.classList.add('eden-picker-arrow');
    const noCharacters = $('[role=status]', characterPicker);
    const closeCharacterPicker = bindFadingDialog(characterPicker, $('#eden-character-picker-close', characterPicker));

    const historyBackdrop = $('#shadow_select_chat_popup');
    historyBackdrop.classList.add('large-dialog-fade');
    const historyDialog = $('#select_chat_popup');
    const historyClose = $('#select_chat_cross');
    const globalHistory = $('#eden-history-popup', root);
    const historyResults = $('.eden-history-results', globalHistory);
    const historyFiles = $('#eden-history-files', globalHistory);
    const conversationSection = $('[data-view=conversations]', scroller);
    const historyBackups = new BackupsBrowser({ importBackup: file => importHistoryFiles([file]) });
    historyBackups.renderButton(historyFiles);
    historyBackups.renderBackupsList(historyResults);
    historyClose.classList.add('interactable');
    historyClose.setAttribute('role', 'button');
    historyClose.title = t`Close`;
    historyClose.setAttribute('aria-label', historyClose.title);
    historyDialog.setAttribute('role', 'dialog');
    historyDialog.setAttribute('aria-modal', 'true');
    historyDialog.setAttribute('aria-labelledby', 'selectChatPopupHeaderText');
    $('#select_chat_search').setAttribute('aria-label', t`Search saved conversations`);
    $('#select_chat_div').dataset.empty = t`No matching conversations.`;

    // A drag that starts inside the dialog can end with a click on the backdrop.
    let pressedInside = false;
    historyBackdrop.addEventListener('pointerdown', event => {
        pressedInside = historyDialog.contains(event.target);
    });
    historyBackdrop.addEventListener('click', event => {
        if (event.target === historyBackdrop && !pressedInside) historyClose.click();
        pressedInside = false;
    });
    historyDialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const controls = [...historyDialog.querySelectorAll('a[href], button, input, [tabindex="0"]')]
            .filter(control => !control.disabled && control.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        }
    });
    let historyScrollTop = 0;
    let historyPageSize = 30;
    const expandedHistory = new Map();
    const closeGlobalHistory = bindFadingDialog(globalHistory, $('#eden-history-close', globalHistory));
    globalHistory.addEventListener('close', () => {
        if (globalHistory.open) return;
        historyBackups.closeBackups();
        closeChatMenu();
        scroller.append(conversationSection);
        input.value = '';
        form.hidden = view !== 'history';
        pageSize = historyPageSize;
        cancelSearch();
        if (open) void loadConversations().then(loaded => {
            if (loaded && !globalHistory.open) scroller.scrollTop = historyScrollTop;
        });
    });

    const desktopMenuBtn = triggers[1];
    const themeWrap = $('.st-shell-theme-wrap', root);
    const themeTrigger = $('#st-shell-theme-trigger', root);
    const themeMenu = $('#st-shell-theme-menu', root);
    const gradientOption = $('#eden-gradient-menu', themeMenu);
    const gradientSwitch = $('#eden-star-gradient', settings.page);
    const desktopTitle = $('#st-shell-desktop-title', root);
    const introNameSelector = ':scope > .mes[mesid="0"][is_user="false"][is_system="false"]:not([type="assistant_message"]) .name_text';
    let mode, open = false, view = 'main', previousFocus;
    let activeThemeId = getSavedThemeId(context), themeMenuOpen = false;
    let entries = [], pageSize = 30, searchTimer, request, requestKey = 0;
    let viewportFrame = 0, titleScrollFrame = 0, nativeNavigation = 0;
    let openingChat = false;
    let deletingChat = false, chatMenuAnchor, chatMenuEntry;
    const chatPins = new Map();
    try {
        for (const entry of JSON.parse(accountStorage.getItem(chatPinsKey) ?? '[]')) chatPins.set(chatKey(entry), entry);
    } catch (error) {
        console.warn('Could not read Eden conversation pins:', error);
    }
    const library = mountHome(root, { activate, goHome, openCharacter, mountPresentation: variant.mountPresentation });
    const navigation = variant.mountNavigation(root, {
        state: { get mode() { return mode; }, get open() { return open; } },
        drawer, setOpen, updateDocking, scheduleTitleScroll, pulse, isMotionReduced, sidebarShortcut,
        triggers, mobileBar, themeWrap, library, activate, goHome, settings, closeNativePanel, svg,
        chatButton: headerChatButtons[1], historyTrigger,
    });
    try { layouts.value = localStorage.getItem(storageKey) || 'auto'; } catch { layouts.value = 'auto'; }
    if (!layouts.value) layouts.value = 'auto';
    for (const button of triggers) {
        button.setAttribute('aria-controls', drawer.id);
        button.setAttribute('aria-keyshortcuts', sidebarShortcut);
    }
    triggers[1].title = t`Toggle navigation sidebar (${sidebarShortcut})`;

    function pulse(ms = 9) {
        if (!isMotionReduced() && mode === 'mobile' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
    }

    function syncIntroTitleVisibility() {
        if (root.hasAttribute('data-native-panel')) {
            root.removeAttribute('data-title-hidden');
            return;
        }
        const introName = conversation.querySelector(introNameSelector);
        if (!introName || !introName.getClientRects().length) {
            root.removeAttribute('data-title-hidden');
            return;
        }
        const headerEl = mode === 'mobile' ? mobileBar : desktopBar;
        const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
        root.toggleAttribute('data-title-hidden', introName.getBoundingClientRect().bottom > headerBottom);
    }

    function scheduleTitleScroll() {
        if (titleScrollFrame) return;
        titleScrollFrame = requestAnimationFrame(() => {
            titleScrollFrame = 0;
            syncIntroTitleVisibility();
        });
    }

    function currentConversation() {
        const ctx = context();
        const name = getCurrentChatId();
        const owner = ctx.groupId ? { group: String(ctx.groupId) } : { avatar: ctx.characters[ctx.characterId]?.avatar };
        return name && (owner.group || owner.avatar) ? { ...owner, file_name: `${name}.jsonl` } : null;
    }

    function updateHeader() {
        const panel = Object.values(targets).findLast(x => x.panel.classList.contains('openDrawer'));
        if (root.hasAttribute('data-native-panel') && !panel && library.active()) library.refresh();
        root.toggleAttribute('data-native-panel', Boolean(panel));
        const details = getCurrentChatDetails();
        const inLibrary = library.active();
        const pageTitle = inLibrary ? library.title() : '';
        const destination = library.element.dataset.edenView;
        const dashboard = !panel && (!destination || (inLibrary && destination === 'home'));
        if (root.hasAttribute('data-dashboard') !== dashboard) {
            // Keep one live picker and navigation trigger across the dashboard, panels and chats.
            setThemeMenuOpen(false);
            root.toggleAttribute('data-dashboard', dashboard);
            navigation.dashboard?.(dashboard);
            const label = dashboard ? 'Pick design' : 'Theme and background';
            themeTrigger.dataset.i18n = `[aria-label]${label};[title]${label}`;
            themeTrigger.title = translate(label);
            themeTrigger.setAttribute('aria-label', themeTrigger.title);
        }
        $('#st-shell-title', root).textContent = panel?.label || pageTitle || details.characterName || appName;
        $('#st-shell-subtitle', root).textContent = !panel && details.sessionName && details.characterName ? t`Conversation` : '';
        desktopTitle.textContent = pageTitle || details.characterName || '';
        const activeChat = !panel && !pageTitle ? currentConversation() : null;
        for (const button of headerChatButtons) button.hidden = !activeChat;
        if (headerChatButtons.includes(chatMenuAnchor) && (!activeChat || chatKey(activeChat) !== chatKey(chatMenuEntry))) closeChatMenu();
        triggers[0].setAttribute('aria-label', panel ? 'Open navigation from ' + panel.label : 'Open navigation');
        syncIntroTitleVisibility();
        navigation.update({ panel, details, activeChat });
        scheduleTitleScroll();
    }

    function menuGroup(title) {
        const group = document.createElement('div');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', title);
        const heading = document.createElement('div');
        heading.className = 'st-shell-theme-heading';
        heading.setAttribute('aria-hidden', 'true');
        heading.textContent = title;
        group.append(heading);
        return group;
    }

    function menuOption(name, swatch) {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'st-shell-theme-option';
        option.setAttribute('role', 'menuitemradio');
        option.tabIndex = -1;
        swatch.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.className = 'st-shell-theme-label';
        label.textContent = translate(name);
        const check = document.createElement('i');
        check.className = 'fa-solid fa-check st-shell-theme-check';
        check.setAttribute('aria-hidden', 'true');
        option.append(swatch, label, check);
        return option;
    }

    function renderThemeMenu() {
        const themes = menuGroup(t`Theme`);
        for (const theme of THEMES) {
            const swatch = document.createElement('span');
            swatch.className = 'st-shell-theme-swatch';
            swatch.textContent = 'Aa';
            if (theme.preview?.bg) swatch.style.setProperty('--st-swatch-bg', theme.preview.bg);
            if (theme.preview?.surface) swatch.style.setProperty('--st-swatch-surface', theme.preview.surface);
            if (theme.preview?.accent) swatch.style.setProperty('--st-swatch-accent', theme.preview.accent);
            if (theme.preview?.highlight) swatch.style.setProperty('--st-swatch-highlight', theme.preview.highlight);
            if (theme.preview?.text) swatch.style.setProperty('--st-swatch-text', theme.preview.text);
            if (theme.preview?.border) swatch.style.setProperty('--st-swatch-border', theme.preview.border);
            if (theme.preview?.fontWeight) swatch.style.setProperty('--st-swatch-weight', theme.preview.fontWeight);
            if (theme.fonts?.display || theme.fonts?.body) {
                swatch.style.setProperty('--st-swatch-font', theme.fonts.display || theme.fonts.body);
            }

            const option = menuOption(theme.name, swatch);
            option.dataset.themeId = theme.id;
            themes.append(option);
        }
        const backgrounds = menuGroup(t`Background`);
        for (const mode of BACKGROUND_MODES) {
            const swatch = document.createElement('span');
            swatch.className = 'eden-background-swatch';
            swatch.dataset.preview = mode.id;
            const option = menuOption(mode.name, swatch);
            option.dataset.backgroundMode = mode.id;
            backgrounds.append(option);
        }
        themeMenu.replaceChildren(themes, backgrounds, gradientOption);
    }

    function setThemeMenuOpen(next, { focus = false } = {}) {
        const value = Boolean(next);
        if (value === themeMenuOpen) return;
        themeMenuOpen = value;
        themeMenu.hidden = !themeMenuOpen;
        themeTrigger.setAttribute('aria-expanded', String(themeMenuOpen));
        if (themeMenuOpen) {
            if (focus) {
                const current = themeMenu.querySelector('[aria-checked="true"]') || themeMenu.querySelector('.st-shell-theme-option');
                current?.focus();
            }
        } else if (focus) {
            themeTrigger.focus({ preventScroll: true });
        }
    }

    function selectTheme(id, { persist = true } = {}) {
        const applied = applyEdenTheme(id, {
            onFontsReady: () => navigation.fontsReady?.(),
        });
        activeThemeId = applied.id;
        if (persist) saveThemeId(context, saveSettingsDebounced, applied.id);
        for (const option of themeMenu.querySelectorAll('[data-theme-id]')) {
            option.setAttribute('aria-checked', String(option.dataset.themeId === activeThemeId));
        }
    }

    function selectBackground(mode, { persist = true } = {}) {
        if (document.body.dataset.edenBackground === mode) return;
        document.body.dataset.edenBackground = mode;
        stopStars?.();
        stopStars = mode === 'animated' || mode === 'pixels'
            ? mountPixelStars($('#eden-home-stars', root), mode, isMotionReduced)
            : undefined;
        for (const option of themeMenu.querySelectorAll('[data-background-mode]')) {
            option.setAttribute('aria-checked', String(option.dataset.backgroundMode === mode));
        }
        for (const radio of settings.page.querySelectorAll('input[name="eden-background"]')) {
            radio.checked = radio.value === mode;
        }
        if (persist) saveBackgroundMode(context, saveSettingsDebounced, mode);
    }

    function selectStarGradient(enabled, { persist = true } = {}) {
        document.body.dataset.edenStarGradient = String(enabled);
        gradientSwitch.checked = enabled;
        gradientOption.setAttribute('aria-checked', String(enabled));
        if (persist) saveStarGradient(context, saveSettingsDebounced, enabled);
    }

    function applyLayout() {
        const next = layouts.value === 'auto' ? (size.matches ? 'mobile' : 'desktop') : layouts.value;
        if (next === mode) return;
        closeChatMenu();
        setThemeMenuOpen(false);
        navigation.reset?.();
        if (open) setOpen(false, false, { animate: false });
        mode = next;
        document.body.dataset.stShell = mode;
        root.dataset.layout = mode;
        syncModal();
        if (root.hasAttribute('data-docked')) setOpen(true, false, { animate: false });
        updateHeader();
        navigation.layout?.();
        scheduleViewport();
    }

    function scheduleViewport() {
        if (viewportFrame) return;
        viewportFrame = requestAnimationFrame(() => {
            viewportFrame = 0;
            const vv = window.visualViewport;
            const active = document.activeElement;
            const editing = active?.matches('textarea, input:not([type=button]):not([type=checkbox]):not([type=range]), [contenteditable=true]');
            const keyboard = mode === 'mobile' && vv && editing && Math.abs(vv.scale - 1) < .02 && document.documentElement.clientHeight - vv.height > 100;
            document.body.style.setProperty('--st-shell-viewport', keyboard ? `${Math.round(vv.height)}px` : '100dvh');
            document.body.style.setProperty('--st-shell-offset', keyboard ? `${Math.round(vv.offsetTop)}px` : '0px');
            root.toggleAttribute('data-keyboard', Boolean(keyboard));
            document.body.toggleAttribute('data-st-shell-keyboard', Boolean(keyboard));
        });
    }

    function syncModal() {
        const docked = navigation.canDock();
        const modal = open && !navigation.popover && !docked;
        root.toggleAttribute('data-docked', docked);
        root.toggleAttribute('data-modal', modal);
        if (modal) {
            drawer.setAttribute('role', 'dialog');
            drawer.setAttribute('aria-modal', 'true');
        } else {
            drawer.setAttribute('role', 'navigation');
            drawer.removeAttribute('aria-modal');
        }
        for (const node of [stock, chat, library.element, $('.st-shell-mobile', root), $('.st-shell-desktop', root)]) {
            if (modal && !node.inert) { node.inert = true; node.dataset.stShellInert = ''; }
            if (!modal && node.hasAttribute('data-st-shell-inert')) { node.inert = false; delete node.dataset.stShellInert; }
        }
    }

    function updateDocking() {
        if (mode !== 'desktop') return;
        const wasDocked = root.hasAttribute('data-docked');
        const docked = navigation.canDock();
        if (wasDocked && !docked) {
            navigation.finishDockResize?.();
            if (open) setOpen(false, drawer.contains(document.activeElement), { animate: false });
        }
        syncModal();
        if (!navigation.animating || wasDocked !== docked || isMotionReduced()) navigation.sync?.({ animate: false });
    }

    function setOpen(value, focus = true, { animate = true, targetWidth = null } = {}) {
        const resizing = root.hasAttribute('data-resizing');
        if (value === open) {
            if (!resizing) navigation.snap?.(animate, targetWidth);
            return;
        }
        open = value;
        closeChatMenu();
        root.toggleAttribute('data-open', open);
        drawer.inert = !open;
        navigation.setOpen?.(open);
        for (const button of triggers) button.setAttribute('aria-expanded', String(open));
        if (open) {
            setThemeMenuOpen(false);
            previousFocus = document.activeElement;
            showView(navigation.popover ? 'history' : 'main');
            syncModal();
            const first = navigation.popover ? input : mode === 'mobile' ? closeButton : homeButton;
            if (focus) first.focus({ preventScroll: true });
        } else {
            cancelSearch();
            syncModal();
            if (focus) {
                const restoreHeader = !root.hasAttribute('data-dashboard') && previousFocus instanceof HTMLElement && previousFocus.closest('.st-shell-mobile, .st-shell-desktop');
                const target = restoreHeader ? previousFocus : navigation.trigger();
                setTimeout(() => target.focus({ preventScroll: true }), 0);
            } else if (document.activeElement?.closest('#st-shell-drawer')) document.activeElement.blur();
        }
        if (!resizing) navigation.sync?.({ animate, targetWidth });
    }

    function cancelSearch() {
        clearTimeout(searchTimer);
        request?.abort();
        requestKey++;
    }

    function clearConversationResults() {
        if (list.contains(chatMenuAnchor)) closeChatMenu();
        list.replaceChildren();
        entries = [];
        more.hidden = true;
        list.removeAttribute('aria-busy');
        status.textContent = '';
    }

    function hasHistoryTarget() {
        const ctx = context();
        return Boolean(ctx.groupId || ctx.characters[ctx.characterId]);
    }

    async function importHistoryFiles(files) {
        const supported = files.filter(file => ['json', 'jsonl'].includes(getFileExtension(file)));
        if (supported.length !== files.length) toastr.warning(t`Only JSON and JSONL files are supported for chat imports.`);
        if (!supported.length) return;
        const ctx = context();
        const characters = ctx.characters.filter(character => character.avatar);
        const groups = supported.every(file => getFileExtension(file) === 'jsonl') ? ctx.groups : [];
        if (!characters.length && !groups.length) {
            toastr.info(t`Create a character before importing a chat.`);
            return;
        }

        const label = document.createElement('label');
        label.textContent = t`Import to`;
        const select = document.createElement('select');
        select.className = 'text_pole';
        const destinations = [...characters, ...groups];
        const addOptions = (items, title) => {
            if (!items.length) return;
            const options = document.createElement('optgroup');
            options.label = title;
            for (const item of items) {
                options.append(new Option(item.name, String(destinations.indexOf(item))));
            }
            select.append(options);
        };
        addOptions(characters, t`Characters`);
        addOptions(groups, t`Groups`);
        const active = ctx.groupId ? groups.find(group => group.id === ctx.groupId) : ctx.characters[ctx.characterId];
        const target = active || characters.find(character => character.avatar === getPermanentAssistantAvatar());
        if (target) select.value = String(destinations.indexOf(target));
        label.append(select);
        const result = await new Popup(label, POPUP_TYPE.CONFIRM, '', {
            okButton: t`Import Chat`,
            cancelButton: t`Cancel`,
        }).show();
        if (result !== POPUP_RESULT.AFFIRMATIVE) return;
        const destination = destinations[Number(select.value)];
        const isGroup = groups.includes(destination);
        let imported = 0;
        for (const file of supported) {
            const formData = new FormData();
            formData.set('file_type', getFileExtension(file));
            formData.set('avatar', file);
            formData.set('user_name', ctx.name1);
            formData.set('character_name', destination.name);
            if (!isGroup) formData.set('avatar_url', destination.avatar);
            try {
                const names = isGroup
                    ? await importGroupChat(formData, { groupId: destination.id, refresh: false })
                    : await importCharacterChat(formData, { refresh: false });
                imported += names.length;
                if (!names.length) toastr.error(t`Could not import ${file.name}.`);
            } catch (error) {
                console.error('Could not import chat:', error);
                toastr.error(t`Could not import ${file.name}.`);
            }
        }
        if (imported) {
            toastr.success(t`Successfully imported ${imported} chat(s).`);
            if (open || globalHistory.open) void loadConversations(true);
        }
    }

    function showView(next) {
        closeChatMenu();
        cancelSearch();
        view = next;
        const conversations = ['main', 'history'].includes(view);
        for (const node of drawer.querySelectorAll('[data-view]')) node.hidden = node.dataset.view === 'conversations' ? !conversations : node.dataset.view !== view;
        $('.st-shell-manage', drawer).hidden = view !== 'history' || !hasHistoryTarget();
        viewBack.hidden = view === 'main';
        brandHome.hidden = view !== 'main';
        viewTitle.hidden = view === 'main';
        viewTitle.textContent = view === 'history' ? (navigation.historyTitle || t`Conversation history`) : '';
        scroller.scrollTop = 0;
        if (conversations) {
            form.hidden = view !== 'history';
            input.value = '';
            pageSize = 30;
            if (open) void loadConversations();
        }
    }

    function conversationAvatar(entry, entity, getThumbnailUrl) {
        const avatar = entry.group && entity ? getGroupAvatar(entity)[0] : document.createElement('img');
        if (avatar instanceof HTMLImageElement) {
            avatar.src = entity?.avatar ? getThumbnailUrl('avatar', entity.avatar) : 'img/logo.svg';
            avatar.alt = '';
            avatar.loading = 'lazy';
        }
        avatar.classList.add('eden-chat-avatar');
        return avatar;
    }

    function renderHistorySections(ownerOf, makeRow, searching) {
        const rows = document.createDocumentFragment();
        const sections = new Map();
        const { getThumbnailUrl } = context();
        const focusedOwner = document.activeElement?.closest('.eden-history-owner')?.dataset.owner;
        const current = currentConversation();
        const active = current && ownerOf(current);
        for (const [index, entry] of entries.entries()) {
            const entity = ownerOf(entry);
            const key = entry.group ? `group:${entry.group}` : `character:${entry.avatar}`;
            if (!sections.has(key)) sections.set(key, { key, entity, chats: [] });
            sections.get(key).chats.push({ index, entry });
        }
        const ordered = [...sections.values()];
        const first = ordered.find(section => active && section.entity === active) || ordered[0];
        for (const { key, entity, chats } of ordered) {
            const details = document.createElement('details');
            details.className = 'eden-history-owner';
            details.dataset.owner = key;
            const summary = document.createElement('summary');
            const name = document.createElement('strong');
            name.textContent = entity?.name || t`Conversation`;
            const count = document.createElement('span');
            count.textContent = chats.length === 1 ? t`1 chat` : t`${chats.length} chats`;
            const arrow = document.createElement('i');
            arrow.className = 'fa-solid fa-chevron-right';
            arrow.setAttribute('aria-hidden', 'true');
            summary.append(conversationAvatar(chats[0].entry, entity, getThumbnailUrl), name, count, arrow);
            const branch = document.createElement('div');
            branch.className = 'eden-history-branch';
            details.append(summary, branch);
            // A collapsed character can own hundreds of chats. Build those rows only on first expansion.
            const populate = () => {
                if (branch.childElementCount) return;
                for (const { index, entry } of chats) branch.append(makeRow(index, entry, entity));
            };
            details.open = searching || (expandedHistory.get(key) ?? key === first.key);
            if (details.open) populate();
            details.addEventListener('toggle', () => {
                if (!details.isConnected) return;
                if (!searching) expandedHistory.set(key, details.open);
                if (details.open) populate();
            });
            if (key === first.key) rows.prepend(details);
            else rows.append(details);
        }
        list.replaceChildren(rows);
        if (focusedOwner) {
            const section = [...list.children].find(owner => owner.dataset.owner === focusedOwner);
            (section?.firstElementChild || input).focus({ preventScroll: true });
        }
    }

    async function loadConversations(keepRows = false) {
        cancelSearch();
        const key = requestKey;
        const grouped = globalHistory.open;
        if (grouped) clearTimeout(historyTimer);
        const searchActive = grouped || view === 'history';
        const query = searchActive ? input.value.trim() : '';
        if (!keepRows) clearConversationResults();
        more.hidden = true;
        status.textContent = keepRows ? '' : t`Loading conversations…`;
        list.setAttribute('aria-busy', 'true');
        request = new AbortController();
        try {
            // A page of recent files can split one character's history across several pages.
            const search = grouped || Boolean(query);
            const params = search ? { all: true, query } : { pinned: [...chatPins.values()] };
            if (!grouped) params.max = pageSize + 1;
            const r = await fetch(search ? '/api/chats/search' : '/api/chats/recent', {
                method: 'POST', headers: context().getRequestHeaders(),
                body: JSON.stringify(params),
                signal: request.signal,
            });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            let data = await r.json();
            if (key !== requestKey) return false;
            if (search) data = data.map(entry => ({ ...entry, file_name: `${entry.file_name}.jsonl` }));
            if (list.contains(chatMenuAnchor)) closeChatMenu(true);
            const focusedAction = list.contains(document.activeElement) && document.activeElement.dataset.chatActionIndex;
            const focusedEntry = entries[focusedAction];
            const pinned = item => chatPins.has(chatKey(item));
            const unpinned = search ? data : data.filter(item => !pinned(item));
            entries = grouped ? data : [...(search ? [] : data.filter(pinned)), ...unpinned.slice(0, pageSize)];
            entries.sort((a, b) =>
                Number(pinned(b)) - Number(pinned(a)) || (timestampToMoment(b.last_mes).valueOf() || 0) - (timestampToMoment(a.last_mes).valueOf() || 0));
            const ctx = context();
            const characters = new Map(ctx.characters.map(c => [c.avatar, c]));
            const groups = new Map(ctx.groups.map(g => [String(g.id), g]));
            const ownerOf = entry => entry.group ? groups.get(String(entry.group)) : characters.get(entry.avatar);
            function makeRow(i, entry, entity) {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.chatIndex = String(i);
                button.className = 'st-shell-result';
                if (!grouped) button.append(conversationAvatar(entry, entity, ctx.getThumbnailUrl));
                const filename = chatFilename(entry);
                button.title = filename;
                if (entity && filename === getCurrentChatId() && (entry.group ? String(entry.group) === String(ctx.groupId) : entity === ctx.characters[ctx.characterId])) {
                    button.setAttribute('aria-current', 'page');
                }
                const title = document.createElement('strong');
                title.textContent = (!grouped && entity?.name) || filename || t`Conversation`;
                const sub = document.createElement('span');
                const preview = entry.match_message || entry.preview_message || entry.mes;
                const showPreview = query || entry.group || filename.startsWith(entity?.name + ' - ');
                sub.textContent = ((showPreview || grouped) && !entry.is_empty && preview)
                    || (!grouped && filename) || t`No messages yet`;
                button.append(title, sub);
                if (grouped) {
                    const date = timestampToMoment(entry.last_mes);
                    const info = document.createElement('span');
                    info.className = 'eden-history-info';
                    const count = entry.message_count ?? entry.chat_items;
                    info.textContent = [date.isValid() && date.format('lll'), entry.file_size, Number.isInteger(count) && `${count} 💬`].filter(Boolean).join(' · ');
                    button.append(info);
                }
                const row = document.createElement('div');
                row.className = 'st-shell-chat-row';
                row.append(button);
                if (!grouped) {
                    const actions = chatActionTemplate.content.firstElementChild.cloneNode(true);
                    actions.dataset.chatActionIndex = String(i);
                    row.append(actions);
                } else if (entity) {
                    const historyActions = historyActionTemplate.content.firstElementChild.cloneNode(true);
                    historyActions.dataset.historyIndex = String(i);
                    row.append(historyActions);
                }
                return row;
            }
            if (grouped) {
                renderHistorySections(ownerOf, makeRow, Boolean(query));
            } else {
                const rows = document.createDocumentFragment();
                const today = timestampToMoment(new Date().setHours(0, 0, 0, 0));
                let lastDay;
                for (const [i, entry] of entries.entries()) {
                    const date = timestampToMoment(entry.last_mes);
                    const days = today.diff(date.clone().startOf('day'), 'days');
                    const day = pinned(entry) ? t`Pinned` : !date.isValid() ? t`Undated` : days === 0 ? t`Today` : days === 1 ? t`Yesterday` : date.format(today.year() === date.year() ? 'MMM D' : 'LL');
                    if (day !== lastDay) {
                        const heading = document.createElement('h3');
                        heading.textContent = day;
                        rows.append(heading);
                        lastDay = day;
                    }
                    rows.append(makeRow(i, entry, ownerOf(entry)));
                }
                list.replaceChildren(rows);
            }
            if (focusedEntry) {
                const index = entries.findIndex(entry => chatKey(entry) === chatKey(focusedEntry));
                ($(`[data-chat-action-index="${index}"]`, list) || (searchActive ? input : viewBack.hidden ? brandHome : viewBack)).focus({ preventScroll: true });
            }
            status.textContent = entries.length ? '' : query ? t`No matching conversations.` : t`No saved conversations yet.`;
            more.textContent = t`Show more conversations`;
            more.dataset.action = 'more';
            more.hidden = grouped || unpinned.length <= pageSize;
            return true;
        } catch (error) {
            if (key !== requestKey || error.name === 'AbortError') return false;
            status.textContent = t`Could not load conversations.`;
            more.textContent = t`Try again`;
            more.dataset.action = 'retry';
            more.hidden = false;
            return true;
        } finally {
            if (key === requestKey) list.removeAttribute('aria-busy');
        }
    }

    function saveChatPins() {
        accountStorage.setItem(chatPinsKey, JSON.stringify([...chatPins.values()]));
    }

    function closeChatMenu(restoreFocus = false) {
        if (!chatMenuAnchor) return;
        chatMenu.hidePopover();
        root.append(chatMenu);
        chatMenuAnchor.setAttribute('aria-expanded', 'false');
        if (restoreFocus) chatMenuAnchor.focus({ preventScroll: true });
        chatMenuAnchor = chatMenuEntry = null;
    }

    function openChatMenu(button) {
        if (deletingChat || navigation.blockClick) return;
        const wasOpen = chatMenuAnchor === button && chatMenu.matches(':popover-open');
        closeChatMenu();
        if (wasOpen) return;
        const entry = button.dataset.chatActionIndex === undefined ? currentConversation() : entries[Number(button.dataset.chatActionIndex)];
        if (!entry) return;
        chatMenuAnchor = button;
        chatMenuEntry = entry;
        button.after(chatMenu);
        button.setAttribute('aria-expanded', 'true');
        $('span', chatMenuItems[0]).textContent = chatPins.has(chatKey(entry)) ? t`Unpin` : t`Pin`;
        chatMenu.showPopover();
        const anchor = button.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = chatMenu;
        const gap = 6;
        const viewport = window.visualViewport;
        const left = viewport?.offsetLeft ?? 0;
        const top = viewport?.offsetTop ?? 0;
        const right = left + (viewport?.width ?? innerWidth);
        const bottom = top + (viewport?.height ?? innerHeight);
        chatMenu.style.left = `${Math.max(left + gap, Math.min(anchor.right - width, right - width - gap))}px`;
        chatMenu.style.top = `${Math.max(top + gap, anchor.bottom + height + 2 * gap <= bottom ? anchor.bottom + gap : anchor.top - height - gap)}px`;
        chatMenuItems[0].focus({ preventScroll: true });
    }

    async function exportConversation(entry, format) {
        const filename = chatFilename(entry);
        const exportFilename = `${filename}.${format}`;
        try {
            const current = currentConversation();
            if (current && chatKey(current) === chatKey(entry)) await saveChatConditional();
            const response = await fetch('/api/chats/export', {
                method: 'POST',
                headers: context().getRequestHeaders(),
                body: JSON.stringify({
                    is_group: Boolean(entry.group),
                    avatar_url: entry.avatar,
                    file: `${filename}.jsonl`,
                    exportfilename: exportFilename,
                    format,
                }),
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const { result } = await response.json();
            download(result, exportFilename, format === 'txt' ? 'text/plain' : 'application/octet-stream');
        } catch (error) {
            console.error('Could not export conversation:', error);
            toastr.error(t`Could not export the conversation.`);
        }
    }

    async function deleteConversation(entry) {
        if (deletingChat) return;
        deletingChat = true;
        const filename = chatFilename(entry);
        const name = document.createElement('strong');
        name.textContent = filename;
        const { eventSource, eventTypes } = context();
        const eventType = entry.group ? eventTypes.GROUP_CHAT_DELETED : eventTypes.CHAT_DELETED;
        let deleted = false, committing = false;
        const onDeleted = id => { if (id === filename) deleted = true; };
        try {
            await Popup.show.confirm(t`Delete conversation?`, `<div id="eden-delete-conversation"><p>${name.outerHTML}</p><p>${t`This action cannot be undone.`}</p></div>`, {
                okButton: t`Delete`,
                onClosing: async popup => {
                    if (committing) return false;
                    if (popup.result !== POPUP_RESULT.AFFIRMATIVE) return true;
                    const ctx = context();
                    if (openingChat || ctx.isGenerating() || isChatSaving || isChatLoading) {
                        toastr.warning(t`Wait for the current response or save to finish.`);
                        return false;
                    }
                    const current = currentConversation();
                    const isCurrent = current && chatKey(current) === chatKey(entry);
                    committing = true;
                    eventSource.on(eventType, onDeleted);
                    try {
                        if (entry.group) {
                            const group = ctx.groups.find(g => String(g.id) === String(entry.group));
                            if (group?.chats.includes(filename)) {
                                const previousChats = [...group.chats];
                                try {
                                    await deleteGroupChatByName(group.id, filename);
                                } finally {
                                    // The native helper removes the entry before sending the request.
                                    if (!deleted && group.chat_id === ctx.groups.find(g => g.id === group.id)?.chat_id) group.chats = previousChats;
                                }
                                if (deleted && isCurrent && String(context().groupId) === String(group.id)) {
                                    if (group.chats.length) await openGroupChat(group.id, group.chats.at(-1));
                                    else await createNewGroupChat(group.id);
                                }
                            }
                        } else {
                            const character = ctx.characters.findIndex(c => c.avatar === entry.avatar);
                            if (character >= 0) await deleteCharacterChatByName(String(character), filename);
                            const next = currentConversation();
                            if (deleted && isCurrent && next?.avatar === entry.avatar) await openCharacterChat(chatFilename(next));
                        }
                    } catch (error) {
                        console.error('Could not complete conversation deletion:', error);
                        if (deleted) toastr.error(t`Could not open the next conversation.`);
                    }
                    if (!deleted) toastr.error(t`Could not delete the conversation.`);
                    return true;
                },
            });
        } finally {
            eventSource.removeListener(eventType, onDeleted);
            deletingChat = false;
            if (deleted && chatPins.delete(chatKey(entry))) saveChatPins();
        }
        if (deleted) updateHeader();
        return deleted;
    }

    async function openConversation(entry) {
        if (!entry || openingChat || deletingChat) return;
        const ctx = context();
        if (ctx.isGenerating() || isChatSaving) { status.textContent = t`Wait for the current response or save to finish.`; return; }
        const filename = chatFilename(entry);
        if (!filename) return;
        openingChat = true;
        try {
            if (entry.group) {
                const group = ctx.groups.find(g => String(g.id) === String(entry.group));
                if (!group) throw new Error('Group is unavailable');
                if (String(ctx.groupId) !== String(group.id) && await openGroupById(group.id) === false) throw new Error('Could not select the group');
                setActiveGroup(group.id);
                if (getCurrentChatId() !== filename) await openGroupChat(group.id, filename);
            } else {
                const i = ctx.characters.findIndex(c => c.avatar === entry.avatar);
                if (i < 0) throw new Error('Character is unavailable');
                if (String(ctx.characterId) !== String(i)) await selectCharacterById(i, { switchMenu: false });
                if (String(context().characterId) !== String(i)) throw new Error('Could not select the character');
                setActiveCharacter(entry.avatar);
                if (getCurrentChatId() !== filename) await openCharacterChat(filename);
            }
            saveSettingsDebounced();
            if (globalHistory.open) await closeGlobalHistory();
            if (root.hasAttribute('data-docked')) {
                showView('main');
                $('#send_textarea')?.focus({ preventScroll: true });
            } else {
                setOpen(false, true);
            }
            updateHeader();
        } catch {
            status.textContent = t`Could not open this conversation. Check that its character or group is available.`;
        } finally { openingChat = false; }
    }

    async function openCharacter(avatar, edit, { newChat = false } = {}) {
        if (openingChat) return;
        if (context().isGenerating() || isChatSaving) {
            toastr.info(t`Wait for the current response or save to finish.`);
            return;
        }
        openingChat = true;
        if (newChat) characterPicker.setAttribute('aria-busy', 'true');
        try {
            const current = context();
            const id = current.characters.findIndex(c => c.avatar === avatar);
            if (id < 0) throw new Error('Character is unavailable');
            if (newChat) {
                if (current.groupId || String(current.characterId) !== String(id)) {
                    await selectCharacterById(id, { switchMenu: false });
                }
                const selected = context();
                if (selected.groupId || selected.characters[selected.characterId]?.avatar !== avatar) {
                    throw new Error('Character selection changed');
                }
                if (selected.isGenerating() || isChatLoading || isChatSaving) {
                    toastr.info(t`Wait for the current response or save to finish.`);
                    return;
                }
                const previousChat = getCurrentChatId();
                await doNewChat();
                if (getCurrentChatId() === previousChat) throw new Error('New chat was not created');
                await closeCharacterPicker();
            } else {
                await selectCharacterById(id);
            }
            const ctx = context();
            if (ctx.characters[ctx.characterId]?.avatar !== avatar) throw new Error('Character selection changed');
            setActiveCharacter(avatar);
            saveSettingsDebounced();
            if (newChat) {
                if (root.hasAttribute('data-docked')) {
                    if (view !== 'main') showView('main');
                } else {
                    setOpen(false, false);
                }
                $('#send_textarea')?.focus({ preventScroll: true });
                updateHeader();
            } else if (edit) await activate('editor');
            else if (mode === 'desktop') $('#send_textarea')?.focus({ preventScroll: true });
        } finally {
            if (newChat) characterPicker.removeAttribute('aria-busy');
            openingChat = false;
        }
    }

    function showCharacterPicker(trigger) {
        if (characterPicker.open || openingChat) return;
        const { characters, getThumbnailUrl } = context();
        const sorted = characters.filter(character => character.avatar && character.name)
            .sort((a, b) => a.name.localeCompare(b.name));
        const rows = sorted.map((character, index) => {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.avatar = character.avatar;
            const portrait = document.createElement('img');
            portrait.alt = '';
            portrait.loading = index < eagerPortraitCount ? 'eager' : 'lazy';
            portrait.decoding = 'async';
            portrait.addEventListener('error', () => { portrait.src = default_avatar; }, { once: true });
            portrait.src = character.avatar === 'none' ? default_avatar : getThumbnailUrl('avatar', character.avatar);
            const name = document.createElement('span');
            name.textContent = character.name;
            button.append(portrait, name, pickerArrow.cloneNode(true));
            item.append(button);
            return item;
        });
        characterList.replaceChildren(...rows);
        characterSearch.value = '';
        noCharacters.hidden = rows.length > 0;
        trigger?.focus({ preventScroll: true });
        characterPicker.showModal();
    }

    async function activate(route, trigger) {
        pulse();
        if (route === 'classic' || trigger?.matches('.eden-destinations > [data-route]')) return goHome(route);
        if (route === 'new') {
            showCharacterPicker(trigger);
            return;
        }
        if (route === 'manage') {
            if (!globalHistory.open) {
                if (conversationSection.parentElement === scroller) {
                    historyScrollTop = scroller.scrollTop;
                    historyPageSize = pageSize;
                }
                expandedHistory.clear();
                historyResults.scrollTop = 0;
                input.value = '';
                form.hidden = false;
                historyResults.append(conversationSection);
                globalHistory.showModal();
                input.focus({ preventScroll: true });
                void loadConversations();
            }
            return;
        }
        if (route === 'tools') {
            closeChatMenu();
            setThemeMenuOpen(false);
            if (!root.hasAttribute('data-docked')) {
                setOpen(false, false);
                navigation.trigger().focus({ preventScroll: true });
            }
            settings.open();
            return;
        }
        if (route === 'history') {
            if (navigation.popover) return setOpen(true);
            if (!open) setOpen(true, false);
            showView(route);
            viewBack.focus({ preventScroll: true });
            return;
        }
        const token = ++nativeNavigation;
        if (root.hasAttribute('data-docked')) {
            if (view !== 'main') showView('main');
        } else {
            setOpen(false, false);
        }
        if (route === 'temporary' && conversation.querySelector(':scope > .welcomePanel')) {
            // Temporary chats have no ID and do not emit CHAT_CHANGED.
            await newAssistantChat({ temporary: true });
            library.show('home');
            updateHeader();
            $('#send_textarea')?.focus({ preventScroll: true });
            return;
        }
        if (route in optionalMedia) { $(optionalMedia[route])?.click(); return; }
        const target = ['create', 'editor'].includes(route) ? targets.characters : targets[route];
        if (!target) return;
        if (!isMotionReduced()) await wait(65);
        if (token !== nativeNavigation || (open && root.hasAttribute('data-modal'))) return;
        if (!target.panel.classList.contains('openDrawer')) await doNavbarIconClick.call(target.toggle);
        if (route === 'create') $('#rm_button_create').click();
        if (route === 'characters') $('#rm_button_characters').click();
        updateHeader();
        if (!target.panel.classList.contains('openDrawer')) {
            navigation.trigger().focus({ preventScroll: true });
            return;
        }
        if (!isMotionReduced()) await wait(300);
        if (token !== nativeNavigation || (open && root.hasAttribute('data-modal'))) return;
        if (!target.panel.hasAttribute('tabindex')) target.panel.setAttribute('tabindex', '-1');
        target.panel.focus({ preventScroll: true });
    }

    async function goHome(destination = 'home') {
        if (openingChat) return;
        openingChat = true;
        nativeNavigation++;
        try {
            if (!conversation.querySelector(':scope > .welcomePanel') && !await closeCurrentChat()) return;
            for (const { panel, toggle } of Object.values(targets)) {
                if (panel.matches('.openDrawer:not(.pinnedOpen)')) await doNavbarIconClick.call(toggle);
            }
            conversation.scrollTop = 0;
            library.show(destination);
            updateHeader();
            if (root.hasAttribute('data-docked')) {
                showView('main');
            } else {
                setOpen(false);
            }
        } catch (error) {
            console.error('Could not open home screen:', error);
            toastr.error(t`Could not open home screen.`);
        } finally {
            openingChat = false;
        }
    }

    // Shell controls live outside the native panels but are not a click-away target.
    for (const type of ['click', 'mousedown', 'touchstart']) {
        root.addEventListener(type, event => {
            if (!event.target.closest('.eden-settings-content')) event.stopPropagation();
        });
    }
    function toggle(focus = true) {
        navigation.finishDockResize?.();
        setOpen(!open, focus);
    }
    triggers.forEach(b => b.addEventListener('click', () => toggle(true)));
    brandHome.addEventListener('click', () => void goHome());
    $('#st-shell-temporary', root).addEventListener('click', () => void activate('temporary'));
    themeTrigger.addEventListener('click', () => setThemeMenuOpen(!themeMenuOpen, { focus: !themeMenuOpen }));
    themeTrigger.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setThemeMenuOpen(true, { focus: true });
        }
    });
    root.addEventListener('click', event => {
        const button = event.target.closest('.st-shell-chat-actions');
        if (button) openChatMenu(button);
    });
    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !chatMenuAnchor) return;
        event.preventDefault();
        event.stopPropagation();
        closeChatMenu(true);
    }, true);
    chatMenu.addEventListener('keydown', event => {
        const { key } = event;
        if (key === 'Tab') {
            event.stopPropagation();
            closeChatMenu(true);
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
            event.preventDefault();
            const count = chatMenuItems.length;
            const current = chatMenuItems.indexOf(document.activeElement);
            const step = key === 'ArrowDown' ? 1 : -1;
            const index = key === 'Home' ? 0 : key === 'End' ? count - 1 : (current + step + count) % count;
            chatMenuItems[index].focus({ preventScroll: true });
        }
    });
    chatMenu.addEventListener('click', async event => {
        const action = event.target.closest('[data-chat-action]')?.dataset.chatAction;
        if (!action || !chatMenuEntry) return;
        const entry = chatMenuEntry;
        closeChatMenu(true);
        if (action === 'export') {
            await exportConversation(entry, 'jsonl');
            return;
        }
        if (action === 'pin') {
            const key = chatKey(entry);
            if (!chatPins.delete(key)) {
                const { avatar, group, file_name } = entry;
                chatPins.set(key, { avatar, group, file_name });
            }
            saveChatPins();
        } else if (!await deleteConversation(entry)) return;
        if (open && ['main', 'history'].includes(view)) void loadConversations(true);
    });
    scroller.addEventListener('scroll', () => { if (list.contains(chatMenuAnchor)) closeChatMenu(true); }, { passive: true });
    window.addEventListener('resize', () => closeChatMenu(), { passive: true });
    gradientSwitch.addEventListener('change', () => selectStarGradient(gradientSwitch.checked));
    gradientOption.addEventListener('click', () => selectStarGradient(!gradientSwitch.checked));
    themeMenu.addEventListener('click', event => {
        const option = event.target.closest('.st-shell-theme-option');
        if (!option) return;
        if (option.dataset.backgroundMode) selectBackground(option.dataset.backgroundMode);
        else selectTheme(option.dataset.themeId);
        setThemeMenuOpen(false, { focus: true });
    });
    themeMenu.addEventListener('keydown', event => {
        const items = [...themeMenu.querySelectorAll('button')];
        if (!items.length) return;
        const index = items.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            items[(index + delta + items.length) % items.length].focus();
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            (event.key === 'Home' ? items[0] : items.at(-1)).focus();
        } else if (event.key === 'Tab') {
            setThemeMenuOpen(false);
        }
    });
    document.addEventListener('pointerdown', event => {
        if (chatMenuAnchor && !chatMenuAnchor.contains(event.target) && !chatMenu.contains(event.target)) closeChatMenu();
        if (themeMenuOpen && !themeWrap.contains(event.target)) setThemeMenuOpen(false);
    }, true);
    closeButton.addEventListener('click', () => setOpen(false));
    backdrop.addEventListener('click', () => setOpen(false));
    mobileCompose.addEventListener('click', () => void activate('new', mobileCompose));
    characterSearch.addEventListener('input', () => {
        const query = characterSearch.value.trim().toLocaleLowerCase();
        let matches = 0;
        for (const item of characterList.children) {
            item.hidden = !item.textContent.toLocaleLowerCase().includes(query);
            if (!item.hidden) matches++;
        }
        noCharacters.hidden = matches > 0;
    });
    characterList.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        void openCharacter(button.dataset.avatar, false, { newChat: true }).catch(error => {
            console.error('Could not start a new chat for the selected character', error);
            toastr.error(t`Could not start a new chat.`);
        });
    });
    async function closeNativePanel() {
        const active = Object.values(targets).findLast(x => x.panel.classList.contains('openDrawer'));
        if (active) await doNavbarIconClick.call(active.toggle);
        updateHeader();
        navigation.trigger().focus({ preventScroll: true });
    }
    for (const id of ['#st-shell-native-back', '#st-shell-desktop-back']) {
        $(id, root).addEventListener('click', closeNativePanel);
    }
    viewBack.addEventListener('click', () => {
        showView('main');
        settingsButton.focus({ preventScroll: true });
        void activate('tools');
    });
    function handleHistoryClick(event) {
        if (navigation.blockClick) return;
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.route) void activate(button.dataset.route, button);
        if ('chatIndex' in button.dataset) void openConversation(entries[Number(button.dataset.chatIndex)]);
        if (button.dataset.action === 'manage') $('#option_select_chat')?.click();
        if (button.dataset.action === 'more') {
            const previousCount = entries.length;
            pageSize += 30;
            void loadConversations(true).then(loaded => {
                if (!loaded || !open || !['main', 'history'].includes(view)) return;
                const rows = list.querySelectorAll('.st-shell-result');
                const target = !more.hidden ? more : rows[previousCount] || rows[rows.length - 1] || (globalHistory.open || view === 'history' ? input : viewBack);
                target?.focus({ preventScroll: true });
            });
        }
        if (button.dataset.action === 'retry') void loadConversations();
    }
    drawer.addEventListener('click', handleHistoryClick);
    globalHistory.addEventListener('click', handleHistoryClick);
    list.addEventListener('click', async event => {
        const action = event.target.closest('[data-history-action]')?.dataset.historyAction;
        if (!action) return;
        const entry = entries[Number(event.target.closest('[data-history-index]').dataset.historyIndex)];
        if (!entry) return;
        if (action === 'delete') {
            if (await deleteConversation(entry) && globalHistory.open) void loadConversations(true);
        } else if (action === 'rename') {
            const oldFileName = chatFilename(entry);
            const popup = new Popup(await renderTemplateAsync('chatRename'), POPUP_TYPE.INPUT, oldFileName);
            const value = await popup.show();
            if (typeof value !== 'string' || !value.trim() || value.trim() === oldFileName) return;
            const ctx = context();
            if (ctx.isGenerating() || isChatLoading || isChatSaving || openingChat || deletingChat) {
                toastr.warning(t`Wait for the current response or save to finish.`);
                return;
            }
            const characterId = entry.group ? undefined : ctx.characters.findIndex(c => c.avatar === entry.avatar);
            if (characterId === -1) return;
            await renameGroupOrCharacterChat({ characterId, groupId: entry.group, oldFileName, newFileName: value.trim() });
            if (globalHistory.open) void loadConversations(true);
        } else {
            await exportConversation(entry, action);
        }
    });
    $('#eden-history-new', globalHistory).addEventListener('click', async () => {
        if (openingChat || context().isGenerating() || isChatSaving) return;
        await closeGlobalHistory();
        if (!root.hasAttribute('data-docked')) setOpen(false, false);
        if (hasHistoryTarget()) $('#option_start_new_chat')?.click();
        else await newAssistantChat();
    });
    $('#eden-history-import', globalHistory).addEventListener('click', () => historyFiles.click());
    historyFiles.addEventListener('change', () => {
        const files = [...historyFiles.files];
        historyFiles.value = '';
        void importHistoryFiles(files);
    });
    form.addEventListener('submit', event => { event.preventDefault(); void loadConversations(); });
    input.addEventListener('input', () => {
        cancelSearch();
        pageSize = 30;
        clearConversationResults();
        searchTimer = setTimeout(() => void loadConversations(), 300);
    });
    layouts.addEventListener('change', () => {
        try { localStorage.setItem(storageKey, layouts.value); } catch { /* Per-session fallback */ }
        applyLayout();
        if (!open && !settings.page.open) navigation.trigger().focus({ preventScroll: true });
    });
    size.addEventListener('change', applyLayout);
    document.addEventListener('keydown', event => {
        if (characterPicker.open || globalHistory.open || historyBackdrop.getClientRects().length || $('#eden-boot[open]')) return;
        const homeKey = event.key?.toLowerCase() === homeShortcut;
        if ((homeKey || event.key === sidebarShortcut) && !event.repeat && !event.isComposing && !event.defaultPrevented) {
            if (homeKey && (!open || homeButton.matches('[aria-current=page]') || settings.page.open || themeMenuOpen || chatMenuAnchor)) return;
            if (homeKey && (event.shiftKey || event.getModifierState('AltGraph'))) return;
            const target = event.composedPath()[0];
            const typing = target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role=textbox]'));
            const modified = event.metaKey || ((event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph'));
            if (!typing && !modified && !$('dialog:modal')) {
                if (settings.page.open && $('.select2-container--open')) return;
                event.preventDefault();
                event.stopPropagation();
                if (homeKey) {
                    void goHome();
                    return;
                }
                if (settings.page.open) {
                    settings.close();
                    return;
                }
                toggle(false);
                if (document.activeElement instanceof HTMLElement && document.activeElement.closest('#st-shell')) {
                    document.activeElement.blur();
                }
                return;
            }
        }
        if (settings.page.open && !themeMenuOpen) return;
        if (event.key === 'Escape' && themeMenuOpen) {
            event.preventDefault();
            event.stopPropagation();
            setThemeMenuOpen(false, { focus: true });
            return;
        }
        if (event.key === 'Escape' && navigation.resizing) {
            event.preventDefault();
            event.stopPropagation();
            navigation.finishDockResize?.();
            return;
        }
        if (!open) return;
        if (event.key === 'Escape' && (navigation.popover || root.hasAttribute('data-modal') || drawer.contains(event.target))) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
        }
        if (event.key !== 'Tab' || !root.hasAttribute('data-modal')) return;
        const focusable = [
            ...drawer.querySelectorAll('button, input, select'),
            ...(mode === 'desktop' ? [desktopMenuBtn] : []),
        ].filter(e => !e.disabled && e.getClientRects().length);
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }, true);

    window.visualViewport?.addEventListener('resize', scheduleViewport);
    window.visualViewport?.addEventListener('scroll', scheduleViewport);
    window.addEventListener('resize', scheduleTitleScroll, { passive: true });
    const reasoningAnims = new WeakMap();
    function cancelReasoningAnims(details) {
        const active = reasoningAnims.get(details);
        if (!active) return;
        for (const anim of active) anim.cancel();
        reasoningAnims.delete(details);
    }

    function ensureReasoningChunks(container) {
        if (container.dataset.stChunked === '1') return;
        for (const node of [...container.childNodes]) {
            if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
            const parts = node.textContent.match(/(?:\S+\s*){1,10}/g);
            if (!parts || parts.length <= 1) continue;
            const frag = document.createDocumentFragment();
            for (const part of parts) {
                const span = document.createElement('span');
                span.className = 'st-reasoning-chunk';
                span.textContent = part;
                frag.append(span);
            }
            node.replaceWith(frag);
        }
        container.dataset.stChunked = '1';
    }

    function animateReasoningReveal(panel) {
        const blocks = [...panel.querySelectorAll(':scope > :is(p, blockquote, pre, h1, h2, h3, h4, h5, h6, hr, table), :scope > :is(ul, ol) > li')];
        let inlineChunks = [];
        if (blocks.length === 0) {
            ensureReasoningChunks(panel);
            inlineChunks = [...panel.querySelectorAll(':scope > .st-reasoning-chunk')];
        } else if (blocks.length < 4 && panel.textContent.trim().length > 140) {
            for (const block of blocks) {
                if (block.tagName === 'P') ensureReasoningChunks(block);
            }
            inlineChunks = [...panel.querySelectorAll('.st-reasoning-chunk')];
        }

        const anims = [];
        const totalBudget = 500;
        const itemDuration = 180;
        const staggerSpan = totalBudget - itemDuration;
        const easing = 'cubic-bezier(.22, .72, .24, 1)';

        if (inlineChunks.length > 1) {
            const liftTargets = blocks.length ? blocks : [panel];
            for (const [i, el] of liftTargets.entries()) {
                const delay = liftTargets.length <= 1 ? 0 : (i / (liftTargets.length - 1)) * Math.min(180, (liftTargets.length - 1) * 45);
                anims.push(el.animate(
                    [{ transform: 'translateY(6px)' }, { transform: 'translateY(0)' }],
                    { duration: 220, delay, easing, fill: 'backwards' },
                ));
            }
            for (const [i, chunk] of inlineChunks.entries()) {
                const delay = (i / (inlineChunks.length - 1)) * Math.min(staggerSpan, (inlineChunks.length - 1) * 45);
                anims.push(chunk.animate(
                    [{ opacity: 0 }, { opacity: 1 }],
                    { duration: itemDuration, delay, easing, fill: 'backwards' },
                ));
            }
        } else {
            const targetsList = blocks.length ? blocks : [panel];
            for (const [i, el] of targetsList.entries()) {
                const delay = targetsList.length <= 1 ? 0 : (i / (targetsList.length - 1)) * Math.min(staggerSpan, (targetsList.length - 1) * 45);
                anims.push(el.animate(
                    [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
                    { duration: itemDuration, delay, easing, fill: 'backwards' },
                ));
            }
        }
        return anims;
    }

    function toggleReasoningDetails(details) {
        const panel = details.querySelector('.mes_reasoning');
        if (!panel) { details.open = !details.open; return; }
        const closing = details.hasAttribute('data-reasoning-closing');
        const opening = !details.open || closing;
        const startHeight = details.open ? panel.offsetHeight : 0;
        cancelReasoningAnims(details);
        const easing = 'cubic-bezier(.22, .72, .24, 1)';

        if (opening) {
            details.open = true;
            details.removeAttribute('data-reasoning-closing');
            panel.style.removeProperty('height');
            const cs = getComputedStyle(panel);
            const endHeight = panel.scrollHeight;
            panel.style.overflow = 'hidden';
            const anims = [];
            const boxAnim = panel.animate(
                [
                    {
                        height: `${startHeight}px`,
                        opacity: startHeight ? 1 : 0,
                        paddingTop: startHeight ? cs.paddingTop : '0px',
                        paddingBottom: startHeight ? cs.paddingBottom : '0px',
                        marginBottom: startHeight ? cs.marginBottom : '0px',
                    },
                    {
                        height: `${endHeight}px`,
                        opacity: 1,
                        paddingTop: cs.paddingTop,
                        paddingBottom: cs.paddingBottom,
                        marginBottom: cs.marginBottom,
                    },
                ],
                { duration: 280, easing },
            );
            anims.push(boxAnim);
            if (details.dataset.state !== 'thinking') anims.push(...animateReasoningReveal(panel));
            reasoningAnims.set(details, anims);
            boxAnim.onfinish = () => {
                if (reasoningAnims.get(details) !== anims) return;
                panel.style.removeProperty('overflow');
                panel.style.removeProperty('height');
            };
            Promise.allSettled(anims.map(a => a.finished)).then(() => {
                if (reasoningAnims.get(details) === anims) reasoningAnims.delete(details);
            });
        } else {
            details.setAttribute('data-reasoning-closing', '');
            const cs = getComputedStyle(panel);
            panel.style.overflow = 'hidden';
            const boxAnim = panel.animate(
                [
                    {
                        height: `${startHeight}px`,
                        opacity: 1,
                        paddingTop: cs.paddingTop,
                        paddingBottom: cs.paddingBottom,
                        marginBottom: cs.marginBottom,
                    },
                    {
                        height: '0px',
                        opacity: 0,
                        paddingTop: '0px',
                        paddingBottom: '0px',
                        marginBottom: '0px',
                    },
                ],
                { duration: 240, easing },
            );
            const anims = [boxAnim];
            reasoningAnims.set(details, anims);
            boxAnim.onfinish = () => {
                if (reasoningAnims.get(details) !== anims) return;
                details.open = false;
                details.removeAttribute('data-reasoning-closing');
                panel.style.removeProperty('overflow');
                panel.style.removeProperty('height');
                reasoningAnims.delete(details);
            };
        }
    }

    conversation.addEventListener('click', event => {
        const target = event.target instanceof Element ? event.target : null;
        const summary = target?.closest('summary.mes_reasoning_summary');
        if (!summary || target.closest('.mes_reasoning_actions')) return;
        if (event.detail > 0 && !target.closest('.mes_reasoning_header')) return;
        const details = summary.closest('details.mes_reasoning_details');
        if (!details || details.dataset.hasContent !== 'true' || details.querySelector('.reasoning_edit_textarea')) return;
        if (isMotionReduced()) return;
        event.preventDefault();
        toggleReasoningDetails(details);
    });

    conversation.addEventListener('scroll', scheduleTitleScroll, { passive: true });
    const chatObserver = new MutationObserver(scheduleTitleScroll);
    chatObserver.observe(conversation, { childList: true });
    document.addEventListener('focusin', scheduleViewport);
    document.addEventListener('focusout', scheduleViewport);
    const observer = new MutationObserver(updateHeader);
    for (const target of Object.values(targets)) observer.observe(target.panel, { attributes: true, attributeFilter: ['class'] });
    const { eventSource, eventTypes } = context();
    eventSource.on(eventTypes.CHAT_RENAMED, ({ avatarId, groupId, oldFileName, newFileName }) => {
        const entry = { avatar: avatarId, group: groupId, file_name: oldFileName };
        if (!chatPins.delete(chatKey(entry))) return;
        entry.file_name = newFileName;
        chatPins.set(chatKey(entry), entry);
        saveChatPins();
    });
    let historyTimer;
    for (const name of ['CHAT_CHANGED', 'CHAT_CREATED', 'CHAT_DELETED', 'CHAT_RENAMED', 'GROUP_CHAT_CREATED', 'GROUP_CHAT_DELETED', 'GROUP_UPDATED', 'MESSAGE_SENT', 'GENERATION_ENDED', 'CHARACTER_RENAMED', 'CHARACTER_DELETED']) {
        eventSource.on(eventTypes[name], () => {
            clearTimeout(historyTimer);
            historyTimer = setTimeout(() => {
                if (open && view === 'main' && !openingChat) void loadConversations(true);
            }, 400);
        });
    }
    for (const event of [eventTypes.APP_READY, eventTypes.CHAT_CHANGED]) {
        eventSource.on(event, () => {
            library.show('home');
            updateHeader();
        });
    }
    context().eventSource.on(context().eventTypes.SETTINGS_UPDATED, updateDocking);
    for (const button of triggers) button.setAttribute('aria-expanded', 'false');
    renderThemeMenu();
    selectTheme(activeThemeId, { persist: false });
    selectStarGradient(getSavedStarGradient(context), { persist: false });
    selectBackground(getSavedBackgroundMode(context), { persist: false });
    showView('main');
    applyLayout();
}
