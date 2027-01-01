import { default_avatar, deleteCharacter, duplicateCharacter, getOneCharacter, getPastCharacterChats, printCharacters } from '/script.js';
import { applyLocale, t } from '/scripts/i18n.js';
import { renderTemplateAsync } from '/scripts/templates.js';
import { download, timestampToMoment } from '/scripts/utils.js';
import { openWorldInfoEditor, world_info } from '/scripts/world-info.js';
import { chevronIcon, filtersIcon, plusIcon, searchIcon, sortIcon, uploadIcon } from './dashboard-icons.js';

const context = SillyTavern.getContext;
const favorite = c => c.fav === true || c.fav === 'true';
const worldOf = c => c.data?.extensions?.world || '';
const icon = name => name === 'star'
    ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 2 3 6.5 7 1-5 5 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-5 7-1z"/></svg>'
    : `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
const button = (action, symbol, label, compact = false) => `<button type="button" data-do="${action}"${compact ? ` title="${label}" aria-label="${label}" data-i18n="[title]${label};[aria-label]${label}"` : ''}>
    ${icon(symbol)}${compact ? '' : `<span data-i18n="${label}">${label}</span>`}</button>`;
const galleryAction = (action, symbol, label) => `
    <button type="button" class="eden-action" data-do="${action}">
        <span class="eden-face">${symbol}<span data-i18n="${label}">${label}</span></span>
    </button>`;
const choice = (id, symbol, label, options = '') => `
    <div class="eden-select">
        <button type="button" class="eden-select-trigger" id="${id}-trigger" aria-haspopup="menu" aria-expanded="false"
            popovertarget="${id}-menu" aria-controls="${id}-menu" aria-describedby="${id}-value" aria-label="${label}" data-i18n="[aria-label]${label}">
            ${symbol}<span id="${id}-value"></span>${chevronIcon}
        </button>
        <select id="${id}" hidden>${options}</select>
        <div id="${id}-menu" class="eden-select-menu eden-glass" popover="auto" role="menu" aria-labelledby="${id}-trigger"></div>
    </div>`;

// Reading Morph Card by @kedhareswer, adapted for Eden's character gallery.
const MAX_GALLERY_IMAGES = 4;
const MORPH_FREQUENCY = 9;
const HOVER_DELAY_MS = 150;
const compactNumber = new Intl.NumberFormat(undefined, { notation: 'compact' });
const excerptLimit = 500;

function characterDescription(c, limit) {
    const text = [c.description, c.data?.description, c.scenario, c.data?.scenario, c.first_mes, c.data?.first_mes, c.personality, c.data?.personality]
        .find(value => typeof value === 'string' && value.trim());
    // Display names without running prompt or variable macros from imported cards.
    return text?.trim().slice(0, limit).replace(/\{\{(char|user)\}\}/gi, (_, name) => name.toLowerCase() === 'char' ? c.name : context().name1) ?? '';
}

const stat = (name, label) => `<span><b class="${name}">–</b><small data-i18n="${label}">${label}</small></span>`;
const portrait = () => `
            <article class="eden-card eden-morph">
                <button type="button" data-do="details" aria-haspopup="dialog"></button>
                ${button('preview', 'chevron-down', 'Show card actions', true)}
                <div class="eden-frame">
                    <img alt="" decoding="async" loading="lazy" draggable="false">
                    <div class="eden-scenes" inert hidden>
                        ${button('previous-image', 'chevron-left', 'Previous image', true)}
                        ${button('next-image', 'chevron-right', 'Next image', true)}
                        <div class="eden-dots"></div>
                    </div>
                </div>
                <div class="eden-caption"><strong></strong><small></small></div>
                <p class="eden-excerpt"></p>
                <div class="eden-activity">
                    ${stat('eden-count', 'Chats')}
                    ${stat('eden-messages', 'Messages')}
                    <span><time>–</time><small data-i18n="Last chat">Last chat</small></span>
                </div>
                <button type="button" data-do="chat"></button>
                ${button('star', 'star', 'Add to favourites', true)}
                ${button('menu', 'ellipsis', 'Character actions', true)}
            </article>`;

// Listing a non-existent gallery creates it. Check the folders once per Home visit.
async function galleryList(route, body = {}) {
    const response = await fetch('/api/images/' + route, {
        method: 'POST', headers: context().getRequestHeaders(), body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Gallery request failed (${response.status})`);
    return response.json();
}

function mountScenes(node, files, reducedMotion) {
    if (!files.length) return;
    const frame = node.querySelector('.eden-frame');
    const controls = frame.querySelector('.eden-scenes');
    const dots = controls.querySelector('.eden-dots');
    const cover = frame.querySelector('img');
    let current = 0;
    let active = cover;
    const slides = [cover, ...files.map(src => {
        const image = new Image();
        image.alt = '';
        image.draggable = false;
        image.src = src;
        image.hidden = true;
        image.addEventListener('error', () => {
            if (active === image) select(0, 0);
        }, { once: true });
        controls.before(image);
        return image;
    })];
    function select(index, direction = Math.sign(index - current)) {
        const next = (index + slides.length) % slides.length;
        if (next === current) return;
        const previous = active;
        active = slides[next];
        if (active !== cover && active.complete && !active.naturalWidth) {
            active = previous;
            return;
        }
        active.hidden = false;
        if (direction && !reducedMotion()) {
            const timing = { duration: 460, easing: 'cubic-bezier(.16,1,.3,1)' };
            active.animate([{ transform: `translateX(${direction * 100}%)` }, { transform: 'none' }], timing);
            previous.animate([{ transform: 'none' }, { transform: `translateX(${-direction * 100}%)` }], timing)
                .onfinish = () => { previous.hidden = active !== previous; };
        } else previous.hidden = true;
        current = next;
        Array.from(dots.children).forEach((dot, i) => dot.setAttribute('aria-current', String(i === next)));
    }
    slides.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.title = t`Show image ${i + 1} of ${slides.length}`;
        dot.setAttribute('aria-label', dot.title);
        dot.setAttribute('aria-current', String(!i));
        dot.addEventListener('click', () => select(i));
        dots.append(dot);
    });
    controls.querySelector('[data-do=previous-image]').addEventListener('click', () => select(current - 1));
    controls.querySelector('[data-do=next-image]').addEventListener('click', () => select(current + 1));
    controls.addEventListener('click', event => event.stopPropagation());
    controls.hidden = false;
    node.addEventListener('keydown', event => {
        if (!node.hasAttribute('data-open') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        select(current + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    return () => select(0, 0);
}

function bindMorph(node, { loadScenes, loadExcerpt, reducedMotion }) {
    let hoverTimer;
    let hover = false, focus = false, tapped = false, loaded = false;
    let progress = 0, speed = 0, frame = 0, last = 0, reset;
    const controls = node.querySelector('.eden-scenes');
    const excerpt = node.querySelector('.eden-excerpt');
    const opened = () => node.hasAttribute('data-open');
    function dismissOutside(event) {
        if (node.contains(event.target)) return;
        tapped = false;
        document.removeEventListener('pointerdown', dismissOutside);
        sync();
    }
    const draw = now => {
        frame = 0;
        if (!node.isConnected) return;
        const goal = Number(opened());
        // Exact critically damped step preserves velocity when hover reverses.
        const dt = Math.min(Math.max(0, now - last) / 1000, 0.05);
        last = now;
        const delta = progress - goal;
        const impulse = speed + MORPH_FREQUENCY * delta;
        const decay = Math.exp(-MORPH_FREQUENCY * dt);
        progress = goal + (delta + impulse * dt) * decay;
        speed = (speed - MORPH_FREQUENCY * impulse * dt) * decay;
        if (reducedMotion() || Math.abs(progress - goal) < 0.002 && Math.abs(speed) < 0.02) {
            progress = goal;
            speed = 0;
            if (!goal) reset?.();
        } else frame = requestAnimationFrame(draw);
        const m = progress * progress * (3 - 2 * progress);
        node.style.setProperty('--morph', String(m));
        node.style.setProperty('--title', String(1 - (1 - m) ** 2.4));
        // A quick click during the reveal should reach the portrait, not an invisible action.
        node.toggleAttribute('data-revealed', m >= .9);
    };
    function sync() {
        const open = hover || focus || tapped;
        if (opened() === open) return;
        node.toggleAttribute('data-open', open);
        controls.inert = !open;
        if (open && !excerpt.textContent) {
            loadExcerpt().then(text => {
                excerpt.textContent = text.replace(/\*+/g, '').trim();
            }).catch(error => console.error('Eden could not load the card description', error));
        }
        if (open && !loaded) {
            loaded = true;
            loadScenes().then(files => {
                if (node.isConnected) reset = mountScenes(node, files, reducedMotion);
            }).catch(error => {
                loaded = false;
                console.error('Eden could not load gallery images', error);
            });
        }
        if (!frame) {
            last = performance.now();
            draw(last);
        }
    }
    function endHover(event) {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(hoverTimer);
        hover = false;
        sync();
    }
    node.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
            if (!node.isConnected || !node.matches(':hover')) return;
            hover = true;
            sync();
        }, HOVER_DELAY_MS);
    });
    node.addEventListener('pointerleave', endHover);
    node.addEventListener('pointercancel', endHover);
    node.addEventListener('focusin', event => {
        focus = event.target.matches(':focus-visible');
        sync();
    });
    node.addEventListener('focusout', event => {
        if (node.contains(event.relatedTarget)) return;
        focus = false;
        sync();
    });
    node.addEventListener('click', event => {
        if (!event.target.closest('[data-do=preview]')) return;
        event.stopPropagation();
        tapped = !tapped;
        if (tapped) document.addEventListener('pointerdown', dismissOutside);
        else document.removeEventListener('pointerdown', dismissOutside);
        sync();
    });
    node.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            node.querySelector('[data-do=details]').focus({ preventScroll: true });
            document.removeEventListener('pointerdown', dismissOutside);
            clearTimeout(hoverTimer);
            tapped = focus = hover = false;
            sync();
        }
    });
}

function markup() {
    return applyLocale(`
        <div class="eden-library">
            <section id="eden-characters">
                <div class="eden-heading">
                    <div class="eden-character-title">
                        <h1 id="eden-characters-heading" data-i18n="Characters">Characters</h1>
                    </div>
                    <div class="eden-actions">
                        ${galleryAction('import', uploadIcon, 'Import Character')}
                        ${galleryAction('create', plusIcon, 'Create Character')}
                    </div>
                </div>
                <div class="eden-toolbar">
                    <label class="eden-search">${searchIcon}
                        <input type="search" autocomplete="off" placeholder="Search characters" aria-label="Search characters" data-i18n="[placeholder]Search characters;[aria-label]Search characters">
                    </label>
                    ${button('favorites', 'star', 'Favourites')}
                    ${choice('eden-tags', filtersIcon, 'Filter by tag or world')}
                    ${choice('eden-sort', sortIcon, 'Sort characters', `
                        <option value="recent" data-i18n="Recent">Recent</option>
                        <option value="name" data-i18n="Name">Name</option>
                        <option value="new" data-i18n="Newest">Newest</option>
                    `)}
                </div>
                <div class="eden-gallery">
                    <div class="eden-portraits" id="eden-portraits" tabindex="-1" role="region" aria-labelledby="eden-characters-heading"></div>
                    ${button('prev', 'chevron-left', 'Previous characters', true)}
                    ${button('next', 'chevron-right', 'Next characters', true)}
                </div>
                <div class="eden-page-count" role="status" hidden></div>
                <div class="eden-empty" hidden role="status">${icon('seedling')}<span></span>${button('reset', 'rotate-left', 'Clear filters')}</div>
            </section>
            <div class="eden-shelves">
                <button type="button" class="eden-glass eden-landscape" data-do="worlds">
                    <strong data-i18n="Worlds">Worlds</strong><span class="eden-world-preview"></span>
                    <span class="eden-explore"><span data-i18n="Explore worlds">Explore worlds</span>${icon('arrow-right')}</span>
                </button>
                <button type="button" class="eden-glass eden-tile" data-do="personas">
                    <span class="eden-fan" aria-hidden="true"><i></i><i></i><i></i></span>
                    <strong data-i18n="Personas">Personas</strong>${icon('arrow-right')}
                </button>
                <button type="button" class="eden-glass eden-tile" data-do="lore">
                    <span class="eden-book" aria-hidden="true"></span>
                    <strong data-i18n="Lorebooks">Lorebooks</strong>${icon('arrow-up-right-from-square')}
                </button>
            </div>
            <section id="eden-worlds" hidden>
                <div class="eden-heading">
                    ${button('home', 'arrow-left', 'Back to Home', true)}
                    <h1 data-i18n="Worlds">Worlds</h1>
                </div>
                <div id="eden-voyages" aria-live="polite"></div>
                <div class="eden-lore-heading">
                    <h2 data-i18n="Lorebooks">Lorebooks</h2>
                    ${button('world-create', 'plus', 'New lorebook')}
                </div>
                <label class="eden-search">${icon('magnifying-glass')}
                    <input type="search" autocomplete="off" placeholder="Search lorebooks" aria-label="Search lorebooks" data-i18n="[placeholder]Search lorebooks;[aria-label]Search lorebooks">
                </label>
                <div class="eden-world-list"></div>
                ${button('more-worlds', 'plus', 'Show more lorebooks')}
            </section>
            <section id="eden-personas" hidden>
                <div class="eden-heading">
                    ${button('home', 'arrow-left', 'Back to Home', true)}
                    <h1 data-i18n="Personas">Personas</h1>
                    ${button('manage-personas', 'sliders', 'Manage personas')}
                </div>
                <label class="eden-search">${icon('magnifying-glass')}
                    <input type="search" autocomplete="off" placeholder="Search personas" aria-label="Search personas" data-i18n="[placeholder]Search personas;[aria-label]Search personas">
                </label>
                <div class="eden-persona-list"></div>
            </section>
        </div>
        <div id="eden-context" popover="auto" class="eden-glass">
            ${button('edit', 'pen', 'Edit')}
            ${button('duplicate', 'copy', 'Duplicate')}
            ${button('export', 'download', 'Export')}
            ${button('delete', 'trash-can', 'Delete')}
            ${button('png', 'image', 'PNG')}
            ${button('json', 'file-code', 'JSON')}
            ${button('create', 'plus', 'Create Character')}
            ${button('import', 'arrow-up-from-bracket', 'Import Character')}
        </div>
        <template id="eden-card">${applyLocale(portrait())}</template>
        <template id="eden-add-slot">
            <button type="button" class="eden-card eden-add-character" data-do="add-character" aria-controls="eden-context"
                aria-expanded="false" aria-label="Add Character" title="Add Character" data-i18n="[aria-label]Add Character;[title]Add Character">
                <span class="eden-add-plus">${icon('plus')}</span>
            </button>
        </template>`);
}

function positionMenu(menu, owner) {
    const rect = owner.getBoundingClientRect();
    const { width, height, offsetTop, offsetLeft } = window.visualViewport;
    menu.style.left = Math.max(offsetLeft + 8, Math.min(rect.right, offsetLeft + width - 8) - menu.offsetWidth) + 'px';
    const bottom = offsetTop + height - 8;
    const below = rect.bottom + 5;
    const above = rect.top - 5 - menu.offsetHeight;
    menu.style.top = (below + menu.offsetHeight > bottom && above >= offsetTop + 8
        ? above : Math.max(offsetTop + 8, Math.min(below, bottom - menu.offsetHeight))) + 'px';
}

function mountChoice(select) {
    const wrapper = select.parentElement;
    const trigger = wrapper.querySelector('button');
    const current = trigger.querySelector('span');
    const menu = wrapper.querySelector('[popover]');
    const close = () => menu.hidePopover();
    let prefix = '';
    let lastKey = 0;

    function open(edge) {
        if (menu.matches(':popover-open') || !select.options.length) return;
        const row = option => {
            const item = document.createElement('button');
            item.type = 'button';
            item.tabIndex = -1;
            item.dataset.value = option.value;
            item.setAttribute('role', 'menuitemradio');
            item.setAttribute('aria-checked', String(option.selected));
            item.textContent = option.text;
            item.insertAdjacentHTML('beforeend', icon('check'));
            return item;
        };
        menu.replaceChildren(...Array.from(select.children, child => {
            if (child.tagName === 'OPTION') return row(child);
            const group = document.createElement('div');
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', child.label);
            const heading = document.createElement('div');
            heading.className = 'eden-select-heading';
            heading.setAttribute('aria-hidden', 'true');
            heading.textContent = child.label;
            group.append(heading, ...Array.from(child.children, row));
            return group;
        }));
        menu.showPopover({ source: trigger });
        trigger.setAttribute('aria-expanded', 'true');
        positionMenu(menu, trigger);
        const item = edge === 'first' ? menu.querySelector('button')
            : edge === 'last' ? [...menu.querySelectorAll('button')].at(-1)
                : menu.querySelector('[aria-checked=true]');
        item?.focus({ preventScroll: true });
        item?.scrollIntoView({ block: 'nearest' });
        prefix = '';
    }

    trigger.addEventListener('click', event => {
        event.preventDefault();
        if (menu.matches(':popover-open')) close();
        else open();
    });
    trigger.addEventListener('keydown', event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        open(event.key === 'ArrowDown' ? 'first' : 'last');
    });
    menu.addEventListener('beforetoggle', event => {
        if (event.newState === 'closed') trigger.setAttribute('aria-expanded', 'false');
    });
    menu.addEventListener('click', event => {
        const item = event.target.closest('button');
        if (!item) return;
        select.value = item.dataset.value;
        close();
        trigger.focus({ preventScroll: true });
        select.dispatchEvent(new Event('change'));
    });
    menu.addEventListener('keydown', event => {
        if (event.key === 'Tab') {
            setTimeout(close, 0);
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close();
            trigger.focus({ preventScroll: true });
            return;
        }
        const items = [...menu.querySelectorAll('button')];
        const index = items.indexOf(document.activeElement);
        const next = {
            ArrowDown: () => items[(index + 1) % items.length],
            ArrowUp: () => items[(index - 1 + items.length) % items.length],
            Home: () => items[0],
            End: () => items.at(-1),
        }[event.key];
        if (next) {
            event.preventDefault();
            next().focus();
        } else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.altKey && !event.metaKey) {
            const key = event.key.toLocaleLowerCase();
            const now = performance.now();
            prefix = now - lastKey < 600 ? prefix + key : key;
            lastKey = now;
            const ordered = [...items.slice(index + 1), ...items.slice(0, index + 1)];
            const match = ordered.find(item => item.textContent.toLocaleLowerCase().startsWith(prefix));
            if (match) match.focus();
        }
    });
    menu.addEventListener('focusout', event => {
        // Let Tab land before dismissing, so the browser keeps the new focus.
        if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) queueMicrotask(close);
    });
    return {
        sync: () => { current.textContent = select.selectedOptions[0]?.text ?? ''; },
        close,
    };
}

async function changeFavorite(c) {
    const fav = !favorite(c);
    const response = await fetch('/api/characters/merge-attributes', {
        method: 'POST', headers: context().getRequestHeaders(),
        body: JSON.stringify({ avatar: c.avatar, name: c.name, fav, data: { extensions: { fav } } }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await getOneCharacter(c.avatar);
    await printCharacters();
}

async function exportCard(c, format) {
    const response = await fetch('/api/characters/export', {
        method: 'POST', headers: context().getRequestHeaders(),
        body: JSON.stringify({ avatar_url: c.avatar, format }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    download(blob, c.avatar.replace(/\.png$/i, '.' + format), blob.type);
}

async function confirmDelete(c) {
    let deleteChats = false;
    const prompt = document.createElement('div');
    const name = document.createElement('p');
    name.textContent = c.name;
    prompt.innerHTML = await renderTemplateAsync('deleteConfirm');
    prompt.prepend(name);
    const confirmed = await context().Popup.show.confirm(t`Delete the character?`, prompt.innerHTML, {
        onClose: () => { deleteChats = document.getElementById('del_char_checkbox').checked; },
    });
    return confirmed && await deleteCharacter(c.avatar, { deleteChats });
}

/**
 * @param {HTMLElement} root Eden shell.
 * @param {{ activate: Function, goHome: Function, openCharacter: Function, mountPresentation?: Function }} routes Navigation actions and optional library renderer.
 */
export function mountHome(root, { activate, goHome, openCharacter, mountPresentation }) {
    const element = document.createElement('main');
    element.id = 'eden-home';
    element.innerHTML = markup();
    root.append(element);
    const reducedMotion = () => context().powerUserSettings.reduced_motion;
    const find = selector => element.querySelector(selector);
    const action = key => find(`[data-do="${key}"]`);
    const portraits = find('.eden-portraits');
    const search = find('#eden-characters input');
    const tags = find('#eden-tags');
    const sort = find('#eden-sort');
    const choices = [mountChoice(tags), mountChoice(sort)];
    function closeChoices() {
        for (const choice of choices) choice.close();
    }
    const favorites = action('favorites');
    const counter = find('.eden-page-count');
    const previous = action('prev');
    const next = action('next');
    previous.setAttribute('aria-controls', portraits.id);
    next.setAttribute('aria-controls', portraits.id);
    const menu = find('#eden-context');
    const worldSearch = find('#eden-worlds input');
    let adventures;
    const personaSearch = find('#eden-personas input');
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const batch = 24;
    let worldLimit = batch;
    let matches = [], records = [];
    let menuOwner;
    const active = () => !document.body.hasAttribute('data-eden-classic') && !!document.querySelector('#chat > .welcomePanel');
    function title() {
        if (element.dataset.edenView === 'personas') return t`Personas`;
        if (element.dataset.edenView === 'worlds') return t`Worlds`;
        return t`Home`;
    }
    favorites.setAttribute('aria-pressed', 'false');

    // Load only visible portraits and reuse their summaries across filters and sorts.
    const activity = new Map();
    function setNumber(field, value) {
        field.textContent = compactNumber.format(value);
        field.title = value.toLocaleString();
    }
    async function readActivity(avatar) {
        const id = context().characters.findIndex(c => c.avatar === avatar);
        if (id < 0) return;
        const chats = await getPastCharacterChats(id);
        let latest;
        for (const chat of chats) {
            if (!chat.last_mes) continue;
            const date = timestampToMoment(chat.last_mes);
            if (date.isValid() && (!latest || date.isAfter(latest))) latest = date;
        }
        const messages = chats.reduce((total, chat) => total + (Number(chat.chat_items) || 0), 0);
        return { count: chats.length, latest, messages };
    }

    async function showActivity(node) {
        const { avatar } = node.dataset;
        try {
            if (!activity.has(avatar)) activity.set(avatar, readActivity(avatar));
            const summary = await activity.get(avatar);
            if (!summary || !node.isConnected) return;
            const { count, latest } = summary;
            setNumber(node.querySelector('.eden-count'), count);
            setNumber(node.querySelector('.eden-messages'), summary.messages);
            node.querySelector('[data-do=chat]').textContent = count ? t`Resume chat` : t`Start chat`;
            const time = node.querySelector('time');
            if (latest) {
                time.dateTime = latest.toISOString();
                time.title = latest.fromNow();
                time.textContent = latest.isSame(undefined, 'day') ? t`Today` : latest.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            } else {
                time.textContent = count ? t`Undated` : t`Never`;
            }
        } catch (error) {
            activity.delete(avatar);
            console.error('Eden could not load character activity', error);
        }
    }

    const visibleCards = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            visibleCards.unobserve(target);
            void showActivity(target);
        }
    });

    let folders;
    async function scenesFor(c) {
        const folder = context().extensionSettings.gallery?.folders?.[c.avatar] ?? c.name;
        folders ??= galleryList('folders').catch(error => {
            folders = null;
            throw error;
        });
        if (!(await folders).includes(folder)) return [];
        const files = await galleryList('list', { folder, sortOrder: 'desc' });
        return files.slice(0, MAX_GALLERY_IMAGES).map(file => `user/images/${encodeURIComponent(folder)}/${encodeURIComponent(file)}`);
    }

    // SillyTavern also embeds the stock silhouette in PNGs created without artwork.
    const stockPortrait = new Image();
    stockPortrait.src = default_avatar;
    let stockPixels;
    function samplePortrait(image) {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }

    function omitStockPortrait(image) {
        if (!stockPortrait.complete) {
            stockPortrait.addEventListener('load', () => omitStockPortrait(image), { once: true });
            return;
        }
        if (image.naturalWidth !== stockPortrait.naturalWidth || image.naturalHeight !== stockPortrait.naturalHeight) return;
        stockPixels ??= samplePortrait(stockPortrait);
        if (samplePortrait(image).every((value, i) => value === stockPixels[i])) image.removeAttribute('src');
    }

    // Lazy character lists omit card text. A quick click can follow a hover while the same card is loading.
    const pendingCards = new Map();
    async function fullCharacter(c) {
        if (!c.shallow) return c;
        const { avatar } = c;
        const findCharacter = () => context().characters.find(item => item.avatar === avatar);
        if (findCharacter()?.shallow) {
            if (!pendingCards.has(avatar)) {
                pendingCards.set(avatar, getOneCharacter(avatar).finally(() => pendingCards.delete(avatar)));
            }
            await pendingCards.get(avatar);
        }
        const character = findCharacter();
        if (!character || character.shallow) throw new Error('Character details are unavailable');
        return character;
    }

    function card({ c, labels }, node = find('#eden-card').content.firstElementChild.cloneNode(true)) {
        node.dataset.avatar = c.avatar;
        visibleCards.observe(node);
        const image = node.querySelector('img');
        if (c.avatar && c.avatar !== 'none') {
            image.addEventListener('load', () => omitStockPortrait(image), { once: true });
            image.addEventListener('error', () => image.removeAttribute('src'), { once: true });
            image.src = 'characters/' + encodeURIComponent(c.avatar);
        }
        const star = node.querySelector('[data-do=star]');
        star.setAttribute('aria-pressed', String(favorite(c)));
        star.title = favorite(c) ? t`Remove from favourites` : t`Add to favourites`;
        star.setAttribute('aria-label', favorite(c) ? t`Remove ${c.name} from favourites` : t`Add ${c.name} to favourites`);
        const trigger = node.querySelector('[data-do=menu]');
        trigger.setAttribute('aria-label', t`Character actions for ${c.name}`);
        trigger.setAttribute('aria-controls', menu.id);
        trigger.setAttribute('aria-expanded', 'false');
        const chat = node.querySelector('[data-do=chat]');
        chat.title = t`Open conversation with ${c.name}`;
        chat.textContent = t`Open chat`;
        chat.setAttribute('aria-label', chat.title);
        node.setAttribute('aria-label', c.name);
        const caption = node.querySelector('.eden-caption');
        caption.querySelector('strong').textContent = c.name;
        caption.querySelector('small').textContent = String(worldOf(c) || labels.slice(0, 2).join(' · ') || c.data?.creator || '').trim();
        node.querySelector('[data-do=details]').setAttribute('aria-label', t`View details for ${c.name}`);
        if (!node.classList.contains('eden-morph')) return node;
        bindMorph(node, {
            loadScenes: () => scenesFor(c),
            loadExcerpt: async () => characterDescription(await fullCharacter(c), excerptLimit),
            reducedMotion,
        });
        return node;
    }

    async function showDetails(c, node) {
        const { Popup, POPUP_TYPE, POPUP_RESULT } = context();
        const details = document.createElement('div');
        details.className = 'eden-character-details';
        const cover = node.querySelector('img');
        if (cover.src) {
            const portrait = new Image();
            portrait.alt = '';
            portrait.src = cover.src;
            details.append(portrait);
        }
        const name = document.createElement('h2');
        name.textContent = c.name;
        const summary = document.createElement('p');
        summary.textContent = characterDescription(await fullCharacter(c));
        if (!node.getClientRects().length) return;
        details.append(name, summary);
        const result = await new Popup(details, POPUP_TYPE.CONFIRM, '', {
            okButton: node.querySelector('[data-do=chat]').textContent,
            cancelButton: t`Close`,
            allowVerticalScrolling: true,
        }).show();
        if (result === POPUP_RESULT.AFFIRMATIVE) await openCharacter(c.avatar);
    }

    let galleryColumns = 0;
    let galleryPage = 0;
    const columns = () => Number(getComputedStyle(portraits).getPropertyValue('--eden-columns')) || 1;
    const pageWidth = () => (portraits.scrollWidth - portraits.clientWidth) / Math.max(1, portraits.childElementCount - 1);

    function syncGalleryControls() {
        const pages = portraits.childElementCount;
        const width = pageWidth();
        const page = pages > 1 && width && portraits.clientWidth ? Math.min(pages - 1, Math.round(Math.abs(portraits.scrollLeft) / width)) : 0;
        previous.hidden = next.hidden = counter.hidden = pages < 2;
        previous.disabled = page === 0;
        next.disabled = page >= pages - 1;
        portraits.tabIndex = pages > 1 ? 0 : -1;
        const label = `${page + 1} / ${pages}`;
        if (pages > 1 && counter.textContent !== label) {
            counter.textContent = label;
            counter.setAttribute('aria-label', t`Page ${page + 1} of ${pages}`);
            if (page !== galleryPage && !reducedMotion()) {
                counter.animate([{ opacity: .8 }, { opacity: .48 }], { duration: 750, easing: 'ease-out' });
            }
        }
        galleryPage = page;
    }

    let slideFrame = 0;
    function stopSlide() {
        if (!slideFrame) return;
        cancelAnimationFrame(slideFrame);
        slideFrame = 0;
        portraits.removeAttribute('data-sliding');
    }

    function scrollGallery(direction) {
        const page = galleryPage + direction;
        if (page < 0 || page >= portraits.childElementCount) return;
        const sign = portraits.matches(':dir(rtl)') ? -1 : 1;
        const end = sign * page * pageWidth();
        stopSlide();
        if (reducedMotion()) {
            portraits.scrollLeft = end;
            return;
        }
        // Native snapping rounds intermediate positions. Restore it for touch and trackpad gestures.
        portraits.setAttribute('data-sliding', '');
        const start = portraits.scrollLeft;
        const began = performance.now();
        const duration = 420;
        const slide = now => {
            const t = Math.min(1, Math.max(0, (now - began) / duration));
            portraits.scrollLeft = start + (end - start) * t * t * (3 - 2 * t);
            if (t < 1) slideFrame = requestAnimationFrame(slide);
            else stopSlide();
        };
        slideFrame = requestAnimationFrame(slide);
    }

    portraits.addEventListener('pointerdown', stopSlide);
    portraits.addEventListener('keydown', event => {
        if (event.target !== portraits || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        scrollGallery((event.key === 'ArrowRight') !== portraits.matches(':dir(rtl)') ? 1 : -1);
    });
    // Let native horizontal gestures snap, and turn once per vertical wheel gesture.
    let wheelUntil = 0;
    portraits.addEventListener('wheel', event => {
        if (event.ctrlKey || portraits.childElementCount < 2) return;
        if (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return stopSlide();
        const now = performance.now();
        const direction = Math.sign(event.deltaY);
        if (now >= wheelUntil) {
            if (direction > 0 ? next.disabled : previous.disabled) return;
            scrollGallery(direction);
        }
        wheelUntil = now + 180;
        event.preventDefault();
    }, { passive: false });

    const presentation = mountPresentation?.(element, {
        card, render, reducedMotion,
        describe: async c => characterDescription(await fullCharacter(c), excerptLimit),
    });

    function render(resetScroll) {
        stopSlide();
        visibleCards.disconnect();
        menu.hidePopover();
        const first = resetScroll ? 0 : galleryColumns * 2 * galleryPage;
        galleryColumns = columns();
        const pageSize = galleryColumns * 2;
        const count = matches.length;
        const unfiltered = !search.value.trim() && !tags.value && favorites.getAttribute('aria-pressed') !== 'true';
        // Reserve only the unused slots on the last page. Filtered results stay compact.
        const custom = presentation?.enabled();
        const total = unfiltered && !custom ? Math.max(1, count) : count;
        const hasCards = total > 0;
        const addSlot = find('#eden-add-slot').content.firstElementChild;
        const pages = document.createDocumentFragment();
        if (custom) {
            presentation.populate(pages, matches, resetScroll);
        } else {
            for (let start = 0; start < total; start += pageSize) {
                const page = document.createElement('div');
                page.className = 'eden-portrait-page';
                for (const item of matches.slice(start, start + pageSize)) page.append(card(item));
                while (unfiltered && page.childElementCount < pageSize) page.append(addSlot.cloneNode(true));
                pages.append(page);
            }
        }
        portraits.replaceChildren(pages);
        portraits.hidden = !hasCards;
        const sign = portraits.matches(':dir(rtl)') ? -1 : 1;
        portraits.scrollLeft = sign * Math.floor(first / pageSize) * pageWidth();
        const empty = find('.eden-empty');
        empty.hidden = hasCards;
        empty.querySelector('span').textContent = records.length ? t`No matching characters.` : t`No characters yet.`;
        action('reset').hidden = !records.length;
        syncGalleryControls();
    }

    function filter(reset = true) {
        for (const choice of choices) choice.sync();
        const term = search.value.toLocaleLowerCase().trim();
        const selected = tags.selectedOptions[0];
        const isWorld = selected?.parentElement?.dataset.type === 'world';
        matches = records.filter(({ c, labels, books, text }) =>
            (favorites.getAttribute('aria-pressed') !== 'true' || favorite(c))
            && (!tags.value || (isWorld ? books : labels).includes(selected.text)) && text.includes(term));
        const field = sort.value === 'recent' ? 'date_last_chat' : 'date_added';
        matches.sort(({ c: a }, { c: b }) => (sort.value !== 'name' && (Number(b[field]) || 0) - (Number(a[field]) || 0)) || collator.compare(a.name, b.name));
        render(reset);
    }

    function linkedWorlds() {
        const extras = new Map(world_info.charLore?.map(item => [item.name, item.extraBooks]));
        return c => [worldOf(c), ...(extras.get(c.avatar?.replace(/\.png$/i, '')) || [])];
    }

    function refresh() {
        if (!active()) return;
        if (element.dataset.edenView === 'personas') return renderPersonas();
        if (element.dataset.edenView === 'worlds') return renderWorlds();
        const ctx = context();
        const names = ctx.getWorldInfoNames();
        find('.eden-world-preview').textContent = names.slice(0, 3).join('  ·  ');
        closeChoices();
        const tagNames = new Map(ctx.tags.map(tag => [tag.id, tag.name]));
        const worldsFor = linkedWorlds();
        activity.clear();
        folders = null;
        const linked = new Set();
        const available = new Set();
        records = ctx.characters.map(c => {
            const local = (ctx.tagMap[c.avatar] || []).map(id => tagNames.get(id));
            const imported = Array.isArray(c.tags) ? c.tags : [];
            const labels = [...new Set([...local, ...imported].filter(label => typeof label === 'string' && label.trim()))];
            labels.forEach(label => available.add(label));
            const books = worldsFor(c).filter(Boolean);
            books.forEach(name => linked.add(name));
            return { c, labels, books, text: [c.name, ...books, ...labels].join(' ').toLocaleLowerCase() };
        });
        const selected = tags.value;
        tags.replaceChildren(new Option(t`All filters`, ''));
        for (const [type, label, values] of [['tag', t`Tags`, available], ['world', t`Worlds`, linked]]) {
            if (!values.size) continue;
            const group = document.createElement('optgroup');
            group.label = label;
            group.dataset.type = type;
            for (const value of [...values].sort(collator.compare)) group.append(new Option(value, type + ':' + value));
            tags.append(group);
        }
        tags.value = selected;
        if (tags.selectedIndex < 0) tags.selectedIndex = 0;
        filter(false);
    }

    function renderWorlds() {
        adventures ??= import('./worlds/index.js').then(({ mountWorlds }) => mountWorlds(find('#eden-voyages'), openCharacter)).catch(error => {
            console.error('Eden Worlds', error);
            find('#eden-voyages').textContent = t`Adventures couldn’t load. Refresh the page to try again.`;
            adventures = null;
        });
        const ctx = context();
        const names = ctx.getWorldInfoNames();
        const term = worldSearch.value.trim().toLocaleLowerCase();
        const filtered = names.filter(name => name.toLocaleLowerCase().includes(term));
        const list = find('.eden-world-list');
        const books = linkedWorlds();
        const cast = new Map();
        for (const c of ctx.characters) {
            for (const name of new Set(books(c))) {
                if (!name) continue;
                if (!cast.has(name)) cast.set(name, []);
                cast.get(name).push(c);
            }
        }
        list.replaceChildren();
        for (const name of filtered.slice(0, worldLimit)) {
            const tile = document.createElement('article');
            tile.className = 'eden-glass';
            const open = document.createElement('button');
            open.type = 'button';
            open.dataset.do = 'world';
            open.dataset.name = name;
            open.textContent = name;
            open.insertAdjacentHTML('beforeend', icon('arrow-right'));
            tile.append(open);
            const linked = cast.get(name);
            if (linked) {
                const group = document.createElement('button');
                group.type = 'button';
                group.dataset.do = 'cast';
                group.dataset.name = name;
                for (const c of linked.slice(0, 4)) {
                    const image = new Image();
                    image.src = ctx.getThumbnailUrl('avatar', c.avatar);
                    image.alt = '';
                    group.append(image);
                }
                group.append(t`Characters (${linked.length})`);
                tile.append(group);
            }
            list.append(tile);
        }
        if (!filtered.length) list.textContent = names.length ? t`No matching lorebooks.` : t`No lorebooks yet.`;
        action('more-worlds').hidden = filtered.length <= worldLimit;
    }

    function renderPersonas() {
        const ctx = context();
        const { personas, persona_descriptions } = ctx.powerUserSettings;
        const list = find('.eden-persona-list');
        const term = personaSearch.value.trim().toLocaleLowerCase();
        const entries = Object.entries(personas).sort((a, b) => collator.compare(a[1], b[1]));
        list.replaceChildren();
        for (const [avatar, name] of entries) {
            const label = name || avatar;
            const subtitle = persona_descriptions[avatar]?.title;
            if (!label.toLocaleLowerCase().includes(term)) continue;
            const tile = document.createElement('article');
            tile.className = 'eden-glass';
            const image = new Image();
            image.alt = '';
            image.loading = 'lazy';
            image.src = ctx.getThumbnailUrl('persona', avatar);
            const caption = document.createElement('strong');
            caption.textContent = label;
            tile.append(image, caption);
            if (subtitle) {
                const detail = document.createElement('small');
                detail.textContent = subtitle;
                tile.append(detail);
            }
            list.append(tile);
        }
        if (!list.childElementCount) list.textContent = entries.length ? t`No matching personas.` : t`No personas yet.`;
    }

    function show(destination) {
        menu.hidePopover();
        closeChoices();
        element.dataset.edenView = destination;
        document.body.toggleAttribute('data-eden-classic', destination === 'classic');
        find('#eden-characters').hidden = destination !== 'home';
        find('.eden-shelves').hidden = destination !== 'home';
        find('#eden-worlds').hidden = destination !== 'worlds';
        find('#eden-personas').hidden = destination !== 'personas';
        for (const item of root.querySelectorAll('.eden-destinations [data-route]')) {
            if (active() && item.dataset.route === destination) item.setAttribute('aria-current', 'page');
            else item.removeAttribute('aria-current');
        }
        element.scrollTop = 0;
        if (!active()) return;
        search.value = worldSearch.value = personaSearch.value = tags.value = '';
        favorites.setAttribute('aria-pressed', 'false');
        stopSlide();
        galleryPage = 0;
        portraits.scrollLeft = 0;
        worldLimit = batch;
        refresh();
    }

    function showMenu(owner, formats = false) {
        menuOwner = owner;
        menu.dataset.avatar = owner.closest('.eden-card').dataset.avatar || '';
        const actions = owner.dataset.do === 'add-character' ? ['create', 'import']
            : formats ? ['png', 'json'] : ['edit', 'duplicate', 'export', 'delete'];
        for (const item of menu.children) item.hidden = !actions.includes(item.dataset.do);
        if (!menu.matches(':popover-open')) menu.showPopover({ source: owner });
        owner.setAttribute('aria-expanded', 'true');
        positionMenu(menu, owner);
        menu.querySelector('button:not([hidden])').focus({ preventScroll: true });
    }

    menu.addEventListener('beforetoggle', event => {
        if (event.newState === 'closed') menuOwner?.setAttribute('aria-expanded', 'false');
    });
    element.addEventListener('scroll', () => {
        menu.hidePopover();
        closeChoices();
    }, { passive: true });
    portraits.addEventListener('scroll', () => {
        menu.hidePopover();
        syncGalleryControls();
    }, { passive: true });
    window.addEventListener('resize', () => {
        menu.hidePopover();
        closeChoices();
    });
    const busy = new Set();
    async function handle(target) {
        const key = target.dataset.do;
        switch (key) {
            case 'home':
            case 'worlds':
            case 'personas': return goHome(key);
            case 'manage-personas': return activate('personas');
            case 'lore': return activate(key);
            case 'create':
                menu.hidePopover();
                return activate(key);
            case 'import':
                menu.hidePopover();
                return document.getElementById('character_import_button').click();
            case 'world-create':
            case 'world':
                await activate('lore');
                if (key === 'world-create') document.getElementById('world_create_button').click();
                else openWorldInfoEditor(target.dataset.name);
                return;
            case 'more-worlds':
                worldLimit += batch;
                return renderWorlds();
            case 'cast': {
                await goHome();
                if (active()) {
                    tags.value = 'world:' + target.dataset.name;
                    filter();
                }
                return;
            }
            case 'favorites':
                favorites.setAttribute('aria-pressed', String(favorites.getAttribute('aria-pressed') !== 'true'));
                return filter();
            case 'reset':
                search.value = tags.value = '';
                favorites.setAttribute('aria-pressed', 'false');
                return filter();
            case 'prev': return scrollGallery(-1);
            case 'next': return scrollGallery(1);
            case 'menu':
            case 'add-character': return showMenu(target);
            case 'export': return showMenu(menuOwner, true);
        }
        const { avatar } = target.closest('[data-avatar]').dataset;
        const c = context().characters.find(item => item.avatar === avatar);
        menu.hidePopover();
        if (!c || busy.has(avatar)) return;
        busy.add(avatar);
        try {
            if (key === 'details') return await showDetails(c, target.closest('.eden-card'));
            if (key === 'chat' || key === 'edit') return await openCharacter(avatar, key === 'edit');
            if (key === 'png' || key === 'json') return await exportCard(c, key);
            if (key === 'star') await changeFavorite(c);
            if (key === 'duplicate') await duplicateCharacter({ avatar });
            // The native deletion flow ends on a system message with no active chat.
            if (key === 'delete' && await confirmDelete(c)) return await goHome();
            refresh();
            if (key === 'star') {
                const current = [...portraits.querySelectorAll('.eden-card')].find(node => node.dataset.avatar === avatar);
                (current?.querySelector('[data-do=star]') || favorites).focus({ preventScroll: true });
            }
        } finally {
            busy.delete(avatar);
        }
    }

    element.addEventListener('click', event => {
        const target = event.target.closest('button[data-do]');
        if (target) void handle(target).catch(error => {
            console.error('Eden library action failed', error);
            toastr.error(t`Could not complete the action.`);
        });
    });
    search.addEventListener('input', () => filter());
    tags.addEventListener('change', () => filter());
    sort.addEventListener('change', () => filter());
    personaSearch.addEventListener('input', renderPersonas);
    worldSearch.addEventListener('input', () => {
        worldLimit = batch;
        renderWorlds();
    });
    new ResizeObserver(() => {
        if (portraits.clientWidth && galleryColumns !== columns()) render(false);
        else syncGalleryControls();
    }).observe(portraits);
    const { eventSource, eventTypes } = context();
    for (const name of ['PERSONA_CREATED', 'PERSONA_UPDATED', 'PERSONA_RENAMED', 'PERSONA_DELETED']) {
        eventSource.on(eventTypes[name], () => {
            if (active() && element.dataset.edenView === 'personas') renderPersonas();
        });
    }
    for (const name of ['CHARACTER_PAGE_LOADED', 'CHARACTER_EDITED', 'WORLDINFO_SETTINGS_UPDATED', 'WORLDINFO_UPDATED']) {
        eventSource.on(eventTypes[name], () => { if (active()) refresh(); });
    }
    return { element, active, show, title, refresh };
}
