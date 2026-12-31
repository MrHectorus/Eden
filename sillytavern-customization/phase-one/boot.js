import { isChatLoading, isChatSaving, saveSettings } from '/script.js';
import { applyLocale, t } from '/scripts/i18n.js';
import { getCurrentUserHandle } from '/scripts/user.js';

const interfaces = ['classic', 'gallery'];
const context = SillyTavern.getContext;
const asset = path => new URL(path, import.meta.url).href;
const preferenceKey = () => 'eden.startup.' + getCurrentUserHandle();

function remembered(fallback = '') {
    try {
        const name = localStorage.getItem(preferenceKey());
        return name === null ? fallback : interfaces.includes(name) ? name : '';
    } catch (error) {
        console.warn('Eden could not read the startup preference', error);
        return '';
    }
}

function remember(name) {
    try {
        localStorage.setItem(preferenceKey(), name || 'ask');
    } catch (error) {
        console.warn('Eden could not change the startup preference', error);
        toastr.warning(t`Could not save the startup preference on this device.`);
    }
}

function stylesheet(path) {
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = asset(path);
        link.onload = resolve;
        link.onerror = () => reject(new Error('Could not load ' + path));
        document.head.append(link);
    });
}

// A full page transition prevents a previous interface's handlers, timers and CSS from surviving.
function restart(name) {
    const url = new URL(location.href);
    // A query string makes jQuery UI treat local tabs as remote pages and duplicate the chat.
    url.hash = 'eden=' + name;
    history.replaceState(history.state, '', url);
    location.reload();
}

function checkChat() {
    // Closing a chat leaves isChatLoading set while the welcome panel is displayed.
    const loading = isChatLoading && !document.querySelector('#chat > .welcomePanel');
    if (context().isGenerating() || loading || isChatSaving) throw new Error(t`Wait for the current response or save to finish.`);
    if (document.querySelector('#send_textarea')?.value || document.querySelector('#file_form_input')?.files.length
        || document.querySelector('#chat .edit_textarea, #chat .reasoning_edit_textarea')) {
        throw new Error(t`Finish editing or clear the draft before switching interfaces.`);
    }
}

async function switchInterface(name, persist) {
    checkChat();
    const { eventSource, eventTypes } = context();
    let saved = false;
    const onSaved = () => { saved = true; };
    eventSource.on(eventTypes.SETTINGS_UPDATED, onSaved);
    try {
        await saveSettings();
    } finally {
        eventSource.removeListener(eventTypes.SETTINGS_UPDATED, onSaved);
    }
    if (!saved) throw new Error(t`Settings could not be saved. Try switching again.`);
    checkChat();
    remember(persist ? name : '');
    restart(name);
}

async function mount(name, preview = '') {
    const [shell, variant] = await Promise.all([
        import('./index.js'),
        import(`./${name}/index.js`),
        stylesheet('style.css'),
        stylesheet(name + '/style.css'),
    ]);
    document.body.dataset.edenInterface = name;
    shell.mountShell(variant, {
        name,
        layoutKey: name === 'classic' ? 'st-phase-one-shell-layout' : 'eden-gallery-layout',
        choose: () => choose(name, false, preview),
        switchTo: () => switchInterface(name === 'classic' ? 'gallery' : 'classic', Boolean(remembered(preview))),
        remembered: () => remembered(preview), remember,
    });
    if (!document.getElementById('st-shell')) throw new Error('Eden shell unavailable');
}

function choose(current = '', failed = false, preview = '') {
    const existing = document.getElementById('eden-boot');
    if (existing) return existing;
    const dialog = document.createElement('dialog');
    dialog.id = 'eden-boot';
    dialog.setAttribute('aria-labelledby', 'eden-boot-heading');
    dialog.toggleAttribute('data-static', context().powerUserSettings.reduced_motion);
    dialog.innerHTML = applyLocale(`
        <div class="eden-boot-inner">
            <div class="eden-boot-brand">Eden<img src="img/logo.svg" width="38" height="38" alt=""></div>
            <h1 id="eden-boot-heading" tabindex="-1" autofocus data-i18n="Choose your interface">Choose your interface</h1>
            <div class="eden-boot-options">
                <button type="button" data-interface="classic">
                    <img alt="" src="${asset('classic/preview.jpg')}" width="1272" height="848">
                    <span><strong data-i18n="Standard">Standard</strong><small data-i18n="Sidebar and character cards">Sidebar and character cards</small></span>
                    <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                </button>
                <button type="button" data-interface="gallery">
                    <img alt="" src="${asset('gallery/preview.jpg')}" width="1272" height="848">
                    <span><strong data-i18n="Gallery">Gallery</strong><small data-i18n="Top bar and portrait gallery">Top bar and portrait gallery</small></span>
                    <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                </button>
            </div>
            <label><input type="checkbox"><span data-i18n="Remember my choice on this device">Remember my choice on this device</span></label>
            <p role="alert" hidden></p>
            <button type="button" class="eden-boot-cancel" data-i18n="Cancel" hidden>Cancel</button>
        </div>`);
    const cancel = dialog.querySelector('.eden-boot-cancel');
    const status = dialog.querySelector('[role=alert]');
    const persist = dialog.querySelector('input');
    const buttons = [...dialog.querySelectorAll('[data-interface]')];
    persist.checked = Boolean(remembered(preview));
    cancel.hidden = !current;
    if (current) {
        const selected = buttons.find(button => button.dataset.interface === current);
        selected.setAttribute('aria-current', 'true');
        selected.querySelector('i').className = 'fa-solid fa-check';
    }
    const showError = message => {
        status.textContent = message;
        status.hidden = false;
    };
    const loadError = t`Could not open this interface. Try the other one or reload Eden.`;
    if (failed) showError(loadError);
    let busy = false;
    dialog.addEventListener('cancel', event => { if (!current || busy) event.preventDefault(); });
    dialog.addEventListener('close', () => dialog.remove());
    cancel.addEventListener('click', () => dialog.close());
    for (const button of buttons) {
        button.addEventListener('click', async () => {
            if (busy) return;
            const name = button.dataset.interface;
            busy = true;
            dialog.setAttribute('aria-busy', 'true');
            status.hidden = true;
            cancel.disabled = persist.disabled = true;
            try {
                if (current && name !== current) return await switchInterface(name, persist.checked);
                if (failed) {
                    remember(persist.checked ? name : '');
                    return restart(name);
                }
                if (!current) await mount(name, preview);
                remember(persist.checked ? name : '');
                dialog.close();
            } catch (error) {
                if (!current) {
                    failed = true;
                    remember('');
                    console.error('Eden interface failed to start', error);
                }
                showError(current ? error.message : loadError);
                busy = false;
                dialog.removeAttribute('aria-busy');
                cancel.disabled = persist.disabled = false;
            }
        });
    }
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
}

/**
 * Register the interface chooser once, after account preferences are available.
 * @param {string} [preview] Initial interface for an isolated development server.
 */
export function start(preview = '') {
    if (location.hash === '#st-shell-stock') return;
    const { eventSource, eventTypes } = context();
    eventSource.on(eventTypes.APP_INITIALIZED, async () => {
        const url = new URL(location.href);
        const once = url.hash.match(/^#eden=(classic|gallery|choose)$/)?.[1];
        if (once) {
            url.hash = '';
            history.replaceState(history.state, '', url);
        }
        const name = once || remembered(preview);
        if (!interfaces.includes(name)) return choose('', false, preview);
        try {
            await mount(name, preview);
        } catch (error) {
            console.error('Eden interface failed to start', error);
            remember('');
            choose('', true);
        }
    });
}
