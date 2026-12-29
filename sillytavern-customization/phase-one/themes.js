const SETTINGS_KEY = 'phase-one-navigation';
const STYLE_ID = 'eden-theme-vars';

export const DEFAULT_THEME_ID = 'standard';

const SMART_THEME_MAP = [
    ['body', '--SmartThemeBodyColor'],
    ['em', '--SmartThemeEmColor'],
    ['underline', '--SmartThemeUnderlineColor'],
    ['quote', '--SmartThemeQuoteColor'],
    ['blurTint', '--SmartThemeBlurTintColor'],
    ['chatTint', '--SmartThemeChatTintColor'],
    ['userMesBlurTint', '--SmartThemeUserMesBlurTintColor'],
    ['botMesBlurTint', '--SmartThemeBotMesBlurTintColor'],
    ['shadow', '--SmartThemeShadowColor'],
    ['border', '--SmartThemeBorderColor'],
];

/**
 * Available Eden themes. Add entries here to introduce new color palettes and font pairings
 * across the shell, chat, home, popups, and all native settings panels.
 */
export const THEMES = [
    {
        id: 'standard',
        name: 'Standard',
        colorScheme: 'dark',
        themeColor: '#13251f',
        preview: {
            bg: '#152a1c',
            surface: '#1b3024',
            accent: '#b7d98e',
            highlight: '#d6b77d',
            text: '#eef6e3',
            border: 'rgb(207 233 240 / 24%)',
        },
        fonts: {
            display: "'Special Gothic Expanded One', 'Chivo', sans-serif",
            body: "'Chivo', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
            prose: "'Source Serif 4', Georgia, serif",
            mono: "'Noto Sans Mono', 'Courier New', Consolas, monospace",
        },
    },
    {
        id: 'optimizely',
        name: 'Optimizely',
        colorScheme: 'light',
        themeColor: '#eff6e9',
        fontUrl: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=DM+Sans:ital,opsz,wght@0,9..40,400..800;1,9..40,400..800&family=Roboto+Mono:wght@400;500&display=swap',
        preview: {
            bg: '#eff6e9',
            surface: '#d8e4cb',
            accent: '#abff44',
            highlight: '#227d47',
            text: '#08251a',
            border: '#92ec41',
            fontWeight: '800',
        },
        fonts: {
            display: "'VC Henrietta Condensed', 'Barlow Condensed', sans-serif",
            body: "'Die Grotesk B', 'DM Sans', system-ui, sans-serif",
            prose: "'Die Grotesk B', 'DM Sans', system-ui, sans-serif",
            mono: "'Roboto Mono', ui-monospace, monospace",
        },
        tokens: {
            '--st-bg': '#eff6e9',
            '--st-bg-accent': '#d8e4cb',
            '--st-sidebar-bg': '#d8e4cb',
            '--st-sidebar-accent': '#e4f0da',
            '--st-chat-bg': '#eff6e9',
            '--st-raised': '#e4f0da',
            '--st-text': '#08251a',
            '--st-muted': '#3b5245',
            '--st-line': 'rgb(8 37 26 / 14%)',
            '--st-control-line': '#227d47',
            '--st-accent': '#227d47',
            '--st-jade': '#2e8c45',
            '--st-quote': '#227d47',
            '--st-focus': '#0d3a29',
            '--st-accent-ink': '#08251a',
            '--st-accent-surface': '#abff44',
            '--st-accent-pressed': '#92ec41',
            '--st-accent-border': '#92ec41',
            '--st-sheen': 'none',
            '--st-gold-bg': '#abff44',
            '--st-gold-hover-bg': '#abff44',
            '--st-gold-active-bg': '#92ec41',
            '--st-gold-border': '#92ec41',
            '--st-gold-border-hover': '#85d333',
            '--st-granite-image': 'none',
            '--st-granite-hover': 'none',
            '--st-granite-active': 'none',
            '--st-scrim': 'rgb(8 37 26 / 36%)',
            '--st-bloom-mesh': 'none',
            '--st-topbar-border': 'rgb(8 37 26 / 10%)',
            '--st-bot-bubble-bg': '#ffffff',
            '--st-bot-bubble-border': 'rgb(8 37 26 / 12%)',
            '--st-user-bubble-bg': '#d8e4cb',
            '--st-user-bubble-image': 'none',
            '--st-user-bubble-border': '#92ec41',
            '--st-system-bubble-bg': '#e4f0da',
            '--st-home-canvas-bg': '#eff6e9',
            '--st-star-color': '#40a142',
            '--st-menu-bg': '#eff6e9',
            '--st-workspace-border': 'rgb(8 37 26 / 14%)',
            '--st-workspace-surface': '#e4f0da',
            '--st-glass-gradient': 'linear-gradient(180deg, rgb(239 246 233 / 94%), rgb(239 246 233 / 94%))',
            '--st-glass-filter': 'none',
            '--interactable-outline-color': '#0d3a29',
            '--interactable-outline-color-faint': 'rgb(8 37 26 / 20%)',
        },
        smartTheme: {
            body: 'rgba(8, 37, 26, 1)',
            em: 'rgba(9, 43, 32, 0.78)',
            underline: 'rgba(34, 125, 71, 1)',
            quote: 'rgba(34, 125, 71, 1)',
            blurTint: 'rgba(239, 246, 233, 0.98)',
            chatTint: 'rgba(239, 246, 233, 1)',
            userMesBlurTint: 'rgba(216, 228, 203, 0.96)',
            botMesBlurTint: 'rgba(255, 255, 255, 0.98)',
            shadow: 'rgba(0, 0, 0, 0)',
            border: 'rgba(146, 236, 65, 0.85)',
        },
    },
];

let originalThemeColor;

/**
 * Parse hex or rgb/rgba CSS color into numeric [r, g, b, a] channels for SillyTavern checkboxes.
 * @param {string} value CSS color string.
 * @returns {number[] | null}
 */
export function parseRgbChannels(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const raw = hex[1].length === 3
            ? [...hex[1]].map(c => c + c).join('')
            : hex[1];
        return [
            parseInt(raw.slice(0, 2), 16),
            parseInt(raw.slice(2, 4), 16),
            parseInt(raw.slice(4, 6), 16),
            1,
        ];
    }
    const rgb = trimmed.match(/^rgba?\(([^)]+)\)$/i);
    if (!rgb) return null;
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.slice(0, 3).some(Number.isNaN)) return null;
    const alpha = parts.length >= 4 && !Number.isNaN(parts[3]) ? parts[3] : 1;
    return [parts[0], parts[1], parts[2], alpha];
}

/**
 * Look up a theme by id, falling back to the default theme.
 * @param {string} [id] Theme id.
 */
export function getTheme(id) {
    return THEMES.find(theme => theme.id === id) || THEMES[0];
}

/**
 * Build the CSS text injected for the active theme.
 * @param {typeof THEMES[number]} theme Active theme definition.
 * @returns {string}
 */
export function buildThemeCss(theme) {
    const rootVars = [];
    if (theme.fonts?.display) rootVars.push(`--st-font-display: ${theme.fonts.display};`);
    if (theme.fonts?.body) {
        rootVars.push(`--st-font-body: ${theme.fonts.body};`);
        rootVars.push(`--mainFontFamily: ${theme.fonts.body};`);
    }
    if (theme.fonts?.prose) rootVars.push(`--st-font-prose: ${theme.fonts.prose};`);
    if (theme.fonts?.mono) rootVars.push(`--monoFontFamily: ${theme.fonts.mono};`);
    if (theme.colorScheme) rootVars.push(`--st-color-scheme: ${theme.colorScheme};`);
    if (theme.tokens) {
        for (const [name, val] of Object.entries(theme.tokens)) {
            if (name.startsWith('--') && val !== undefined && val !== null) {
                rootVars.push(`${name}: ${val};`);
            }
        }
    }

    const bodyVars = [];
    if (theme.smartTheme) {
        for (const [key, cssVar] of SMART_THEME_MAP) {
            if (theme.smartTheme[key] !== undefined && theme.smartTheme[key] !== null) {
                bodyVars.push(`${cssVar}: ${theme.smartTheme[key]};`);
            }
        }
        const channels = parseRgbChannels(theme.smartTheme.body);
        if (channels) {
            bodyVars.push(`--SmartThemeCheckboxBgColorR: ${channels[0]};`);
            bodyVars.push(`--SmartThemeCheckboxBgColorG: ${channels[1]};`);
            bodyVars.push(`--SmartThemeCheckboxBgColorB: ${channels[2]};`);
            bodyVars.push(`--SmartThemeCheckboxBgColorA: ${channels[3]};`);
        }
    }

    const blocks = [];
    if (rootVars.length) blocks.push(`:root, body[data-st-shell] {\n    ${rootVars.join('\n    ')}\n}`);
    if (bodyVars.length) blocks.push(`body[data-st-shell] {\n    ${bodyVars.join('\n    ')}\n}`);
    return blocks.join('\n');
}

function ensureThemeFonts(theme) {
    const urls = Array.isArray(theme.fontUrl) ? theme.fontUrl : theme.fontUrl ? [theme.fontUrl] : [];
    for (const url of urls) {
        if (!url || document.head.querySelector(`link[data-eden-theme-font="${CSS.escape(url)}"]`)) continue;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url;
        link.dataset.edenThemeFont = url;
        document.head.append(link);
    }
}

/**
 * Read the persisted Eden theme id from SillyTavern extension settings.
 * @param {() => any} getContext SillyTavern.getContext accessor.
 * @returns {string}
 */
export function getSavedThemeId(getContext) {
    const saved = getContext()?.extensionSettings?.[SETTINGS_KEY]?.theme;
    return getTheme(saved).id;
}

/**
 * Persist the selected Eden theme id in SillyTavern extension settings.
 * @param {() => any} getContext SillyTavern.getContext accessor.
 * @param {() => void} saveSettingsDebounced SillyTavern debounced saver.
 * @param {string} id Theme id.
 * @returns {string}
 */
export function saveThemeId(getContext, saveSettingsDebounced, id) {
    const theme = getTheme(id);
    const settings = getContext()?.extensionSettings;
    if (settings) {
        settings[SETTINGS_KEY] ??= {};
        settings[SETTINGS_KEY].theme = theme.id;
        saveSettingsDebounced();
    }
    return theme.id;
}

/**
 * Apply an Eden theme across the shell, chat, home, popups, and native settings panels.
 * @param {string} id Theme id.
 * @param {{ onFontsReady?: () => void }} [options]
 * @returns {typeof THEMES[number]}
 */
export function applyEdenTheme(id, { onFontsReady } = {}) {
    const theme = getTheme(id);
    ensureThemeFonts(theme);

    let style = document.getElementById(STYLE_ID);
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        document.head.append(style);
    }
    style.textContent = buildThemeCss(theme);

    document.documentElement.dataset.edenTheme = theme.id;
    document.body.dataset.edenTheme = theme.id;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
        if (originalThemeColor === undefined) originalThemeColor = meta.getAttribute('content');
        if (theme.id === DEFAULT_THEME_ID && !theme.smartTheme) {
            if (originalThemeColor) meta.setAttribute('content', originalThemeColor);
        } else if (theme.themeColor) {
            meta.setAttribute('content', theme.themeColor);
        }
    }

    window.dispatchEvent(new CustomEvent('eden:theme-changed', { detail: { theme } }));
    if (onFontsReady) document.fonts?.ready.then(() => onFontsReady());
    return theme;
}
