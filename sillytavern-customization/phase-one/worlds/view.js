import { t, translate } from '/scripts/i18n.js';
import { escapeHtml as esc } from '/scripts/utils.js';
import { START, clock, placeOf, project, whereabouts } from './engine.js';
import { art } from './library.js';

export { esc };
/** @param {string} text UI label. @returns {string} */
export const tr = text => esc(translate(text));
/** @param {string} name Font Awesome icon. @returns {string} */
export const icon = name => name ? `<i class="fa-solid fa-${name}" aria-hidden="true"></i>` : '';
/** @param {string} name Built-in landscape. @param {string} [cover] Profile artwork. @returns {string} */
export function landscape(name, cover) {
    if (/^eden-landscape-[a-z0-9-]+\.(?:jpg|webp)$/.test(cover)) return `/user/files/${cover}`;
    return new URL(`./art/${art.includes(name) ? name : 'harbor'}.jpg`, import.meta.url).href;
}

/**
 * @param {string} cmd Command.
 * @param {string} label Translation key or already translated label.
 * @param {string} [symbol] Icon.
 * @param {string} [id] Data value.
 * @param {string} [style] Optional classes.
 * @returns {string}
 */
export function btn(cmd, label, symbol = '', id = '', style = '') {
    const compact = style.split(' ').includes('square');
    return `<button type="button" class="ev-btn ${style}" data-cmd="${cmd}" data-id="${esc(id)}" ${compact ? `title="${tr(label)}" aria-label="${tr(label)}"` : ''}>${icon(symbol)}${compact ? '' : tr(label)}</button>`;
}

/** @param {object} person Cast member. @param {string} [style] Size. @returns {string} */
export function portrait(person, style = '') {
    let source = '';
    if (['mara', 'ines', 'tomas', 'ivo'].includes(person.portrait)) source = new URL(`./art/${person.portrait}.jpg`, import.meta.url).href;
    if (/^eden-portrait-[a-z0-9-]+\.jpg$/.test(person.portrait)) source = `/user/files/${person.portrait}`;
    if (person.image) source = `data:image/jpeg;base64,${person.image}`;
    if (person.avatar) source = SillyTavern.getContext().getThumbnailUrl('avatar', person.avatar);
    return `<span class="ev-face ${style} ev-p-${esc(person.id)}" aria-hidden="true">${source ? `<img loading="lazy" src="${esc(source)}" alt="">` : esc(person.name[0])}</span>`;
}

/** @param {object[]} list Options. @param {string} [current] Current ID. @returns {string} */
export const options = (list, current) => list.map(row => `<option value="${esc(row.id)}" ${row.id === current ? 'selected' : ''}>${esc(row.name)}</option>`).join('');
/** @param {string} label UI label. @param {string} content Trusted controls. @returns {string} */
export const field = (label, content) => `<label class="ev-field"><span>${tr(label)}</span>${content}</label>`;
/** @param {string} title Heading. @param {string} content Trusted form content. @param {string} [action] Primary action. @param {string} [submit] Confirm label. @returns {string} */
export function sheet(title, content, action = '', submit = '') {
    return `<div class="ev-sheet"><header><h2>${tr(title)}</h2>${btn('close', 'Close', 'xmark', '', 'square')}</header>
        <form data-form="${action}"><div class="ev-form">${content}</div>
            ${submit ? `<footer><button type="submit" class="ev-btn primary">${tr(submit)} ${icon('arrow-right')}</button></footer>` : ''}
        </form></div>`;
}

/** @param {number} time World minutes. @returns {string} */
export function when(time) {
    const { day, stamp } = clock(time);
    return esc(t`Day ${day} · ${stamp}`);
}

/** @param {object} save Adventure. @returns {string} */
export function recap(save) {
    const state = save.recap ?? project(save);
    const task = { carrying: 'Carrying the chart', delivered: 'Receipt in hand', paid: 'Chart delivered' }[state.errand];
    return `${esc(placeOf(save.world, state.place).name)} · ${when(state.time)}${task ? ' · ' + tr(task) : ''}`;
}

/** @param {object} store Library. @param {object} world Selected edition. @returns {string} */
export function shelf(store, world) {
    const saved = store.saved.filter(save => save.world.id === world.id);
    const latest = saved[0];
    const other = store.worlds.length > 1;
    return `<div class="ev-hero">
        <img alt="" class="ev-land" src="${esc(landscape(world.art, world.cover))}">
        <div class="ev-caption">
            <div class="ev-overline">${icon('compass')} ${esc(world.region || world.setting || translate('Adventure'))}</div>
            <h2>${esc(world.title)}</h2>
            <p>${esc(world.premise)}</p>
            <div class="ev-row">
                ${latest ? btn('resume', 'Continue', 'play', latest.id, 'primary') : ''}
                ${btn('new', 'New adventure', latest ? 'plus' : 'arrow-right', '', latest ? 'glass' : 'primary')}
                ${saved.length ? btn('saves', 'Saves', 'clock-rotate-left', '', 'glass') : ''}
            </div>
            ${latest ? `<div class="ev-recap">${esc(latest.title)} · ${recap(latest)}</div>` : ''}
        </div>
        ${world.cast.length ? `<button type="button" class="ev-fan" data-cmd="cast"><span>${world.cast.slice(0, 5).map(c => portrait(c)).join('')}</span>${esc(t`Meet the cast (${world.cast.length})`)} ${icon('angle-right')}</button>` : ''}
    </div>
    <div class="ev-tools">
        ${other ? `<select data-change="world" aria-label="${tr('Choose world')}">${options(store.worlds.map(w => ({ id: w.id, name: w.title })), world.id)}</select>` : ''}
        ${btn('import', 'Import', 'file-import', '', 'link')}
        ${btn('create', 'New world', 'plus', '', 'link')}
        ${btn('guide', 'How to play', 'circle-question', '', 'link')}
    </div>
    ${store.unreadable ? `<p class="ev-error">${tr('Some saves couldn’t be read. The original files are still in your profile.')}</p>` : ''}`;
}

/** @param {object} world Chosen world. @param {number} count Existing saves. @param {object} [focus] First speaker. @returns {string} */
export function arrivalForm(world, count, focus) {
    const ctx = SillyTavern.getContext();
    const personas = Object.entries(ctx.powerUserSettings.personas || {}).map(([id, name]) => ({ id, name }));
    const quay = world.id === 'one-piece';
    return sheet('New adventure', `
        <p>${esc(focus ? t`Start in private with ${focus.name}.` : world.premise)}</p>
        ${focus ? `<input type="hidden" name="focus" value="${esc(focus.id)}">` : ''}
        ${field('Adventure name', `<input name="title" maxlength="80" required value="${esc(world.title)} · ${count + 1}">`)}
        <div class="ev-grid">
        ${field('Persona', `<select data-change="persona" name="persona"><option value="">${tr('Custom')}</option>${options(personas)}</select>`)}
        ${field('Your name', `<input name="player" maxlength="72" required value="${esc(ctx.name1)}">`)}
        </div>
        ${field('Public introduction', `<textarea name="bio" rows="2" maxlength="1400" placeholder="${tr('What can others know about you?')}"></textarea>`)}
        <div class="ev-grid">
        ${field('Start at', `<select name="place">${options(focus ? [placeOf(world, whereabouts(focus, START))] : world.places, world.start)}</select>`)}
        ${field('Starting connection', `<select name="tie"><option value="">${tr('New arrival')}</option>${options(world.cast)}</select>`)}
        </div>
        <details><summary>${tr('Era and opening scene')}</summary>
        ${field('Era', `<input name="era" maxlength="180" value="${world.era ? esc(world.era) : quay ? tr('Great Pirate Era, before the time skip') : tr('Present day')}">`)}
        ${field('Public premise', `<textarea rows="3" name="premise" maxlength="1400">${esc(world.premise)}</textarea>`)}
        ${field('Custom opening', `<textarea rows="3" name="opening" maxlength="2400" placeholder="${tr('Leave blank to use the location’s opening.')}"></textarea>`)}
        </details>`, 'start', 'Begin');
}

/** @param {object[]} saves All editions and branches for this world. @returns {string} */
export function saveList(saves) {
    return sheet('Adventures', saves.map(s => `<button class="ev-item" type="button" data-cmd="resume" data-id="${s.id}">
        ${icon(s.parent ? 'code-branch' : 'bookmark')}<span><b>${esc(s.title)}</b><small>${recap(s)}</small></span>${icon('angle-right')}</button>`).join(''));
}

/** @returns {string} */
export function guide() {
    return sheet('How to play', `<div class="ev-info">
        <h3>${tr('Tell your story')}</h3>
        <p>${tr('Choose a speaker or the narrator. Each reply uses two requests to your model, one for the story and one for memories and relationships. Exploring, reading and taking actions use no model credits.')}</p>
        <h3>${tr('Who can hear you?')}</h3>
        <p>${tr('Talk includes everyone present. A group shares only what its members heard together. Go private to share a secret or recall a private conversation.')}</p>
        <h3>${tr('Make a choice')}</h3>
        <p>${tr('Use Actions for promises, handovers, paid work and rest. Talking about a delivery never moves the item. Travel and actions move the clock. People follow their own routines.')}</p>
        <h3>${tr('Let a bond grow')}</h3>
        <p>${tr('Trust, affection, respect and tension change with the conversation. Romance develops through mutual interest. A score never grants consent.')}</p>
        <h3>${tr('Keep another ending')}</h3>
        <p>${tr('Eden keeps the full story in your profile. The model receives recent dialogue and selected memories for the current audience.')}</p>
        <p>${tr('Open Journal to correct a memory, pin a turn or start a branch. Choose Memories to search older scenes and update facts or promises.')}</p>
        </div>`);
}
