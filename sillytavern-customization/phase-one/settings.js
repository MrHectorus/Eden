import { applyLocale, translate } from '/scripts/i18n.js';
import { fixToastrForDialogs } from '/scripts/popup.js';
import { BACKGROUND_MODES, THEMES } from './themes.js';

const groups = [
    ['Settings', [
        ['preferences', 'Preferences', 'model'],
        ['settings', 'Application settings', 'settings'],
        ['extensions', 'Extensions', 'extensions'],
    ]],
    ['Model configuration', [
        ['connections', 'API connections', 'plug'],
        ['response', 'Response settings', 'model'],
        ['format', 'Response formatting', 'type'],
    ]],
    ['Media and backgrounds', [
        ['backgrounds', 'Backgrounds', 'media'],
        ['gallery', 'Character gallery', 'characters'],
        ['attachments', 'Data Bank', 'book'],
    ]],
    ['Library', [
        ['characters', 'Character manager', 'characters'],
        ['personas', 'Personas', 'persona'],
        ['lore', 'Lorebooks', 'book'],
        ['history', 'Conversation history', 'history'],
        ['temporary', 'Temporary Chat', 'compose'],
        ['classic', 'Original start page', 'home'],
    ]],
];

const pageRoutes = new Set(['preferences', 'settings', 'extensions', 'connections', 'response', 'format']);
const sectionLinks = {
    settings: [
        ['#UI-Theme-Block', 'Interface'],
        ['[name=CharacterHandlingToggles]', 'Character Handling'],
        ['[name=MiscellaneousToggles]', 'Miscellaneous'],
        ['[name=ChatMessageHandlingToggles], [name=AutoCompleteToggle]', 'Chat'],
        ['[name=STscriptToggles]', 'STscript Settings'],
    ],
    format: [
        ['#ContextSettings', 'Context Template'],
        ['#InstructSettingsColumn', 'Instruct Template'],
        ['#SystemPromptColumn > :is(h4, #SystemPromptBlock, div:has(#custom_stopping_strings))', 'System Prompt'],
        ['[name=tokenizerSettingsBlock]', 'Tokenizer'],
        ['#SystemPromptColumn > div:has(#reasoning_auto_parse)', 'Reasoning'],
        ['#SystemPromptColumn > div:has([name=bindModelPresetBlock])', 'Miscellaneous'],
    ],
};

function setting(id, label, description = '') {
    return `<label class="eden-pref-row" data-control="${id}">
        <span><span data-i18n="${label}">${label}</span>
        ${description ? `<small data-i18n="${description}">${description}</small>` : ''}</span>
    </label>`;
}

// Let SillyTavern's own input handlers apply and save each preference.
function bindSetting(row) {
    const source = document.getElementById(row.dataset.control);
    if (!source) {
        row.remove();
        return;
    }
    const control = document.createElement(source.localName);
    const toggle = source.type === 'checkbox';
    if (source instanceof HTMLSelectElement) {
        for (const option of source.options) control.add(option.cloneNode(true));
    } else {
        control.type = source.type;
        if (toggle) control.setAttribute('role', 'switch');
    }
    if (source.type === 'range') {
        control.min = source.min;
        control.max = source.max;
        control.step = source.step;
        const scale = document.createElement('span');
        scale.className = 'eden-scale';
        const value = document.createElement('output');
        scale.append(control, value);
        row.append(scale);
        const updateValue = () => {
            value.value = `${Math.round(control.valueAsNumber * 100)}%`;
            control.setAttribute('aria-valuetext', value.value);
        };
        control.addEventListener('input', () => {
            updateValue();
            window.jQuery(source).val(control.value).trigger('input', { forced: true });
        });
        return () => {
            control.value = source.value;
            updateValue();
        };
    }

    row.append(control);
    const sync = () => {
        control.disabled = source.disabled;
        if (toggle) control.checked = source.checked;
        else control.value = source.value;
    };
    control.addEventListener('change', () => {
        if (toggle) source.checked = control.checked;
        else source.value = control.value;
        source.dispatchEvent(new Event(toggle ? 'input' : 'change', { bubbles: true }));
        sync();
    });
    return sync;
}

/**
 * Mount the full-screen settings page inside the Eden shell.
 * @param {HTMLElement} root Shell element.
 * @param {object} actions Navigation, icon and theme callbacks from the shell.
 * @returns {{ open: () => void, close: () => void, page: HTMLDialogElement }} Settings navigation.
 */
export function mountSettings(root, { boot, row, svg, activate, selectTheme, selectBackground, optionalMedia, targets, exitShortcut }) {
    const page = document.createElement('dialog');
    page.id = 'eden-settings';
    page.setAttribute('aria-labelledby', 'eden-settings-title');
    page.innerHTML = applyLocale(`
        <aside>
            <header>
                <button type="button" class="eden-return" aria-keyshortcuts="${exitShortcut}" autofocus>${svg('back')}<span data-i18n="Back to Eden">Back to Eden</span></button>
                <button type="button" aria-controls="eden-settings-nav" aria-expanded="false">${svg('menu')}<span data-i18n="Settings">Settings</span></button>
            </header>
            <label class="eden-pref-search">${svg('search')}
                <input type="search" placeholder="Search settings" aria-label="Search settings" data-i18n="[placeholder]Search settings;[aria-label]Search settings">
            </label>
            <nav id="eden-settings-nav">
                ${groups.map(([name, items]) => `<section><h2 data-i18n="${name}">${name}</h2>${items.map(row).join('')}</section>`).join('')}
            </nav>
        </aside>
        <div class="eden-pref-scroll">
            <div class="eden-pref-heading">
                <h1 id="eden-settings-title" tabindex="-1"></h1>
                <div class="eden-interface-toggle" role="group" aria-label="Interface" data-i18n="[aria-label]Interface">
                    <button type="button" aria-pressed="${boot.name === 'classic'}" data-i18n="Standard">Standard</button>
                    <button type="button" aria-pressed="${boot.name === 'gallery'}" data-i18n="Gallery">Gallery</button>
                </div>
            </div>
            <div class="eden-section-links" hidden></div>
            <div class="eden-preferences">
                <section>
                    <h2 id="eden-theme-title" data-i18n="Theme">Theme</h2>
                    <div class="eden-theme-choices" role="radiogroup" aria-labelledby="eden-theme-title"></div>
                </section>
                <section>
                    <div class="eden-background-heading">
                        <h2 id="eden-background-title" data-i18n="Background">Background</h2>
                        <label class="eden-pref-row">
                            <span data-i18n="Gradient behind stars">Gradient behind stars</span>
                            <input type="checkbox" id="eden-star-gradient" role="switch">
                        </label>
                    </div>
                    <div class="eden-theme-choices" role="radiogroup" aria-labelledby="eden-background-title">
                        ${BACKGROUND_MODES.map(mode => `<label>
                            <span class="eden-background-swatch" data-preview="${mode.id}" aria-hidden="true"></span>
                            <span class="eden-theme-name" data-i18n="${mode.name}">${mode.name}</span>
                            <input type="radio" name="eden-background" value="${mode.id}">
                        </label>`).join('')}
                    </div>
                </section>
                <section>
                    <h2 data-i18n="Interface">Interface</h2>
                    <div class="eden-pref-group">
                        <div class="eden-pref-row eden-interface-row">
                            <span data-i18n="Current interface">Current interface</span>
                            <button type="button" id="eden-switch-interface" aria-haspopup="dialog">
                                <span data-i18n="${boot.name === 'classic' ? 'Standard' : 'Gallery'}">${boot.name === 'classic' ? 'Standard' : 'Gallery'}</span>
                                <span data-i18n="Preview layouts">Preview layouts</span>
                            </button>
                        </div>
                        <label class="eden-pref-row">
                            <span data-i18n="On startup">On startup</span>
                            <select id="eden-startup-choice">
                                <option value="" data-i18n="Ask every time">Ask every time</option>
                                <option value="classic" data-i18n="Standard">Standard</option>
                                <option value="gallery" data-i18n="Gallery">Gallery</option>
                            </select>
                        </label>
                        <label class="eden-pref-row">
                            <span data-i18n="Layout on this device">Layout on this device</span>
                            <select id="st-shell-layout"><option value="auto" data-i18n="Automatic">Automatic</option><option value="mobile" data-i18n="Mobile">Mobile</option><option value="desktop" data-i18n="Desktop">Desktop</option></select>
                        </label>
                        ${setting('font_scale', 'Font size')}
                        ${setting('reduced_motion', 'Reduce motion', 'Disables animations and transitions')}
                    </div>
                </section>
                <section>
                    <h2 data-i18n="Chat">Chat</h2>
                    <div class="eden-pref-group">
                        ${setting('send_on_enter', 'Enter to send')}
                        ${setting('auto_scroll_chat_to_bottom', 'Auto-scroll Chat')}
                        ${setting('messageTimestampsEnabled', 'Chat timestamps', 'Show a timestamp for each message')}
                        ${setting('messageTimerEnabled', 'Message timer', 'Show how long each response takes')}
                        ${setting('play_message_sound', 'Message sound', 'Play a sound when a response finishes')}
                    </div>
                </section>
                <div class="eden-pref-results" hidden></div>
                <p role="status" hidden data-i18n="No matching settings.">No matching settings.</p>
            </div>
            <div class="eden-settings-content" hidden></div>
        </div>`);
    root.append(page);
    const nav = page.querySelector('nav');
    const menu = page.querySelector('[aria-controls]');
    const search = page.querySelector('input[type=search]');
    const scroll = page.querySelector('.eden-pref-scroll');
    const heading = scroll.querySelector('h1');
    const linksBar = scroll.querySelector('.eden-section-links');
    const preferences = scroll.querySelector('.eden-preferences');
    const content = scroll.querySelector('.eden-settings-content');
    const origin = document.createComment('Eden settings panel');
    const controlOrigins = new Map();
    let activeRoute = 'preferences';
    const results = page.querySelector('.eden-pref-results');
    const syncControls = Array.from(page.querySelectorAll('[data-control]'), bindSetting).filter(Boolean);
    const startup = page.querySelector('#eden-startup-choice');
    const toggle = page.querySelector('.eden-interface-toggle');
    const alternative = toggle.querySelector('[aria-pressed=false]');
    alternative.addEventListener('click', async () => {
        alternative.disabled = true;
        try {
            await boot.switchTo();
        } catch (error) {
            alternative.disabled = false;
            toastr.warning(error.message);
            fixToastrForDialogs();
        }
    });
    const syncStartup = () => { startup.value = boot.remembered(); };
    syncControls.push(syncStartup);
    startup.addEventListener('change', () => {
        boot.remember(startup.value);
        syncStartup();
    });
    page.querySelector('#eden-switch-interface').addEventListener('click', () => {
        boot.choose().addEventListener('close', syncStartup, { once: true });
    });
    const choices = page.querySelector('[aria-labelledby="eden-theme-title"]');
    for (const radio of preferences.querySelectorAll('input[name="eden-background"]')) {
        radio.addEventListener('change', () => selectBackground(radio.value));
    }
    for (const theme of THEMES) {
        const label = document.createElement('label');
        label.innerHTML = `<span class="eden-mini" aria-hidden="true"><span></span><i></i><i></i><i></i></span>
            <span class="eden-theme-name"></span><input type="radio" name="eden-theme">`;
        label.querySelector('.eden-theme-name').textContent = translate(theme.name);
        for (const key of ['bg', 'surface', 'accent', 'highlight', 'text']) {
            label.style.setProperty(`--preview-${key}`, theme.preview[key]);
        }
        const radio = label.querySelector('input');
        radio.value = theme.id;
        radio.addEventListener('change', () => selectTheme(theme.id));
        choices.append(label);
    }

    function filter() {
        const query = search.value.trim().toLocaleLowerCase();
        const matches = node => node.textContent.toLocaleLowerCase().includes(query);
        const links = [];
        for (const button of nav.querySelectorAll('[data-route]')) {
            const route = button.dataset.route;
            if (!query || button.hidden || route === 'preferences') continue;
            if (matches(button) || matches(button.parentElement.querySelector('h2'))) links.push(button.cloneNode(true));
        }
        results.replaceChildren(...links);
        results.hidden = !links.length;
        const matchPreferences = matches(nav.querySelector('[data-route=preferences]'));
        for (const section of preferences.querySelectorAll('section')) {
            const matchGroup = matchPreferences || matches(section.querySelector('h2'));
            const items = section.querySelectorAll('.eden-pref-row, .eden-theme-choices');
            for (const item of items) item.hidden = !matchGroup && !matches(item);
            section.hidden = !Array.from(items).some(item => !item.hidden);
        }
        preferences.querySelector('[role=status]').hidden = links.length > 0 || Boolean(preferences.querySelector('section:not([hidden])'));
        scroll.scrollTop = page.scrollTop = 0;
    }

    function setMenu(expanded) {
        if (expanded) closePicker();
        menu.setAttribute('aria-expanded', String(expanded));
        page.toggleAttribute('data-menu', expanded);
    }

    // The shell stops outside clicks, so Select2 cannot dismiss its detached list on navigation.
    function closePicker() {
        const select = content.querySelector('select.select2-hidden-accessible:has(+ .select2-container--open)');
        if (select) window.jQuery(select).select2('close');
    }

    function restorePanel() {
        closePicker();
        for (const [control, marker] of controlOrigins) marker.replaceWith(control);
        controlOrigins.clear();
        content.querySelectorAll('.eden-section-hidden').forEach(node => node.classList.remove('eden-section-hidden'));
        content.querySelector('.eden-api-label')?.remove();
        if (origin.isConnected) origin.replaceWith(content.firstElementChild);
        linksBar.replaceChildren();
        linksBar.hidden = true;
    }

    // Keep native controls and their tab order together, only inside Settings.
    function placeAfter(control, sibling) {
        if (!control || !sibling) return;
        const marker = document.createComment('Settings control');
        control.before(marker);
        controlOrigins.set(control, marker);
        sibling.after(control);
    }

    function groupControls() {
        placeAfter(content.querySelector('label[for=reduced_motion]'), content.querySelector('#UI-presets-block'));
        placeAfter(content.querySelector('#prompt_post_processing_form'), content.querySelector('#chat_completion_source'));
        for (const title of content.querySelectorAll(':is(#UI-presets-block, #respective-presets-block) .title_restorable')) {
            const controls = title.nextElementSibling;
            if (controls?.querySelector('select')) placeAfter(title.querySelector(':scope > .flex-container'), controls.lastElementChild);
        }
    }

    function addSectionLinks(route) {
        if (route === 'connections') {
            const label = document.createElement('label');
            label.className = 'eden-api-label';
            label.htmlFor = 'main_api';
            label.textContent = translate('API');
            content.querySelector('#main-API-selector-block')?.prepend(label);
        }
        if (!sectionLinks[route]) return;

        // Filter the live sections without disturbing provider visibility or saved drawer state.
        const sections = sectionLinks[route].map(([selector, label]) => ({
            nodes: Array.from(content.querySelectorAll(selector)),
            label,
        })).filter(section => section.nodes.length);
        const blocks = new Set([
            ...content.querySelectorAll('#user-settings-block-content > div, #AdvancedFormatting > .spaceEvenly > div'),
            ...sections.flatMap(section => section.nodes),
        ]);
        const picker = document.createElement('select');
        picker.setAttribute('aria-labelledby', heading.id);
        picker.addEventListener('change', () => selectSection(sections[picker.selectedIndex]));
        linksBar.append(picker);
        function selectSection(selected) {
            closePicker();
            for (const block of blocks) {
                block.classList.toggle('eden-section-hidden', selected.nodes.length > 0 && !selected.nodes.some(node => block.contains(node)));
            }
            for (const section of sections) section.button.setAttribute('aria-pressed', String(section === selected));
            picker.selectedIndex = sections.indexOf(selected);
            scroll.scrollTop = 0;
        }
        const all = { nodes: [], label: 'All' };
        sections.push(all);
        for (const section of sections) {
            const link = document.createElement('button');
            link.type = 'button';
            link.textContent = translate(section.label);
            picker.add(new Option(link.textContent));
            link.addEventListener('click', () => selectSection(section));
            section.button = link;
            linksBar.append(link);
        }
        selectSection(content.querySelector('#settingsSearch')?.value.trim() ? all : sections[0]);
        linksBar.hidden = false;
        linksBar.scrollLeft = 0;
    }

    content.addEventListener('input', event => {
        if (event.target.id === 'settingsSearch' && event.target.value.trim()) {
            linksBar.querySelector('button:last-child[aria-pressed=false]')?.click();
        }
    });

    function showPage(route) {
        const current = nav.querySelector(`[data-route="${route}"]`);
        nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
        current.setAttribute('aria-current', 'page');
        heading.textContent = current.textContent.trim();
        page.dataset.page = route;
        if (activeRoute !== route) restorePanel();
        activeRoute = route;
        preferences.hidden = route !== 'preferences';
        toggle.hidden = preferences.hidden;
        content.hidden = !preferences.hidden;
        if (route === 'preferences') {
            for (const sync of syncControls) sync();
            for (const radio of choices.querySelectorAll('input')) radio.checked = radio.value === document.body.dataset.edenTheme;
            filter();
        } else if (!content.firstElementChild) {
            // Keep the original controls, delegated handlers and provider-specific state together.
            const drawer = targets[route].panel.parentElement;
            drawer.before(origin);
            content.append(drawer);
            groupControls();
            addSectionLinks(route);
        }
        page.scrollTop = scroll.scrollTop = 0;
    }

    function close() {
        restorePanel();
        page.close();
    }

    search.addEventListener('input', () => {
        setMenu(false);
        showPage('preferences');
    });
    menu.addEventListener('click', () => {
        search.value = '';
        if (activeRoute === 'preferences') filter();
        setMenu(!page.hasAttribute('data-menu'));
        page.scrollTop = 0;
    });
    page.querySelector('.eden-return').addEventListener('click', close);
    page.addEventListener('click', event => {
        const button = event.target.closest('#eden-settings-nav [data-route], .eden-pref-results [data-route]');
        if (!button) return;
        const route = button.dataset.route;
        if (pageRoutes.has(route)) {
            search.value = '';
            setMenu(false);
            showPage(route);
            heading.focus({ preventScroll: true });
            return;
        }
        close();
        void activate(route);
    });
    page.addEventListener('keydown', event => {
        if (event.key !== 'Escape') {
            if (event.key !== exitShortcut && !content.contains(event.target)) event.stopPropagation();
            return;
        }
        if (event.defaultPrevented || event.isComposing || document.querySelector('.select2-container--open')) return;
        event.stopPropagation();
        event.preventDefault();
        if (!search.value && !page.hasAttribute('data-menu')) return close();
        search.value = '';
        if (activeRoute === 'preferences') filter();
        setMenu(false);
        if (menu.getClientRects().length) menu.focus();
        else search.focus();
    });
    page.addEventListener('close', () => {
        if (page.open) return;
        restorePanel();
        if (page.querySelector('#toast-container')) fixToastrForDialogs();
    });

    function open() {
        search.value = '';
        for (const [route, selector] of Object.entries(optionalMedia)) {
            nav.querySelector(`[data-route="${route}"]`).hidden = !document.querySelector(selector);
        }
        nav.querySelector('[data-route=temporary]').hidden = !document.querySelector('#chat > .welcomePanel');
        setMenu(false);
        showPage('preferences');
        // Model pickers and prompt editors mount outside the settings tree.
        page.show();
        page.scrollTop = scroll.scrollTop = nav.scrollTop = 0;
    }
    return { open, close, page };
}
