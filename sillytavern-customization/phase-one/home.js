import { default_avatar, deleteCharacter, duplicateCharacter, getOneCharacter, printCharacters } from '/script.js';
import { applyLocale, t } from '/scripts/i18n.js';
import { renderTemplateAsync } from '/scripts/templates.js';
import { download } from '/scripts/utils.js';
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
                    ${button('world-create', 'plus', 'Create world')}
                </div>
                <label class="eden-search">${icon('magnifying-glass')}
                    <input type="search" autocomplete="off" placeholder="Search worlds" aria-label="Search worlds" data-i18n="[placeholder]Search worlds;[aria-label]Search worlds">
                </label>
                <div class="eden-world-list"></div>
                ${button('more-worlds', 'plus', 'Show more worlds')}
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
        <template id="eden-card">
            <article class="eden-card">
                <button type="button" data-do="chat">
                    <img alt="" decoding="async" loading="lazy">
                    <span class="eden-caption"><strong></strong><small></small></span>
                </button>
                ${button('star', 'star', 'Add to favourites', true)}
                ${button('menu', 'ellipsis', 'Character actions', true)}
            </article>
        </template>
        <template id="eden-add-slot">
            <button type="button" class="eden-card eden-add-character" data-do="add-character" aria-controls="eden-context"
                aria-expanded="false" aria-label="Add Character" title="Add Character" data-i18n="[aria-label]Add Character;[title]Add Character">
                <i class="fa-solid fa-user eden-add-silhouette" aria-hidden="true"></i>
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
 * @param {{ activate: Function, goHome: Function, openCharacter: Function }} routes Native navigation actions.
 */
export function mountHome(root, { activate, goHome, openCharacter }) {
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
    const previous = action('prev');
    const next = action('next');
    previous.setAttribute('aria-controls', portraits.id);
    next.setAttribute('aria-controls', portraits.id);
    const menu = find('#eden-context');
    const worldSearch = find('#eden-worlds input');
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

    function card({ c, labels }, solo) {
        const node = find('#eden-card').content.firstElementChild.cloneNode(true);
        node.dataset.avatar = c.avatar;
        const image = node.querySelector('img');
        image.addEventListener('error', () => { image.src = default_avatar; }, { once: true });
        image.src = c.avatar && c.avatar !== 'none' ? 'characters/' + encodeURIComponent(c.avatar) : default_avatar;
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
        const caption = node.querySelector('.eden-caption');
        caption.querySelector('strong').textContent = c.name;
        caption.querySelector('small').textContent = worldOf(c) || labels.slice(0, 2).join(' · ');
        if (solo) {
            const excerpt = document.createElement('span');
            excerpt.className = 'eden-excerpt';
            excerpt.textContent = String(c.first_mes || c.description || '').slice(0, 400).replace(/\*+/g, '');
            const start = document.createElement('span');
            start.className = 'eden-explore';
            start.textContent = t`Open conversation`;
            start.insertAdjacentHTML('beforeend', icon('arrow-right'));
            caption.append(excerpt, start);
        }
        return node;
    }

    function syncGalleryControls() {
        const overflow = portraits.scrollWidth - portraits.clientWidth;
        const position = Math.abs(portraits.scrollLeft);
        const canScroll = overflow > 1;
        previous.hidden = next.hidden = !canScroll;
        previous.disabled = !canScroll || position <= 1;
        next.disabled = !canScroll || position >= overflow - 1;
        portraits.tabIndex = canScroll ? 0 : -1;
    }

    function scrollGallery(direction) {
        const firstCard = portraits.firstElementChild;
        if (!firstCard) return;
        const style = getComputedStyle(portraits);
        const step = firstCard.offsetWidth + parseFloat(style.columnGap);
        const sign = style.direction === 'rtl' ? -direction : direction;
        portraits.scrollBy({ left: sign * step, behavior: reducedMotion() ? 'instant' : 'smooth' });
    }

    function render(resetScroll) {
        menu.hidePopover();
        const scrollLeft = resetScroll ? 0 : portraits.scrollLeft;
        const count = matches.length;
        const hasAddSlot = !search.value.trim() && !tags.value && favorites.getAttribute('aria-pressed') !== 'true';
        const hasCards = count > 0 || hasAddSlot;
        const solo = count === 1;
        portraits.classList.toggle('eden-solo', solo);
        const cards = document.createDocumentFragment();
        for (const item of matches) cards.append(card(item, solo));
        if (hasAddSlot) cards.append(find('#eden-add-slot').content.cloneNode(true));
        portraits.replaceChildren(cards);
        portraits.hidden = !hasCards;
        portraits.scrollLeft = scrollLeft;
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
        if (!filtered.length) list.textContent = names.length ? t`No matching worlds.` : t`No worlds yet.`;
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
            if (key === 'chat' || key === 'edit') return await openCharacter(avatar, key === 'edit');
            if (key === 'png' || key === 'json') return await exportCard(c, key);
            if (key === 'star') await changeFavorite(c);
            if (key === 'duplicate') await duplicateCharacter({ avatar });
            // The native deletion flow ends on a system message with no active chat.
            if (key === 'delete' && await confirmDelete(c)) return await goHome();
            refresh();
            if (key === 'star') {
                const current = [...portraits.children].find(node => node.dataset.avatar === avatar);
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
    new ResizeObserver(syncGalleryControls).observe(portraits);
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
