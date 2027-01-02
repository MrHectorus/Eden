import { t, translate } from '/scripts/i18n.js';
import { activities } from './activities.js';
import { clock, perceived, personOf, placeOf, present, sceneFor, turnCount, whereabouts } from './engine.js';
import { canCourt, dimensions, moodAt } from './bonds.js';
import { excerpt, prose } from './story.js';
import { terms } from './memory.js';
import { btn, esc, field, icon, landscape, options, portrait, tr, when } from './view.js';

const labels = { trust: 'Trust', respect: 'Respect', affection: 'Affection', romance: 'Romance', tension: 'Tension' };
const modes = { world: 'Narrator', talk: 'Talk', group: 'Group', private: 'Private' };
const symbols = { world: 'feather', talk: 'volume-low', group: 'users', private: 'lock' };
const openers = [
    ['cast', 'People', 'user-group'], ['map', 'Map', 'map'], ['journal', 'Journal', 'book-open'], ['player', 'You', 'user'],
];
const closePanel = () => btn('panel-close', 'Close panel', 'xmark', '', 'square');
const row = (cmd, id, title, caption, image = '', tail = icon('angle-right')) => `<button type="button" class="ev-item" data-cmd="${cmd}" data-id="${esc(id)}">${image}<span><b>${esc(title)}</b><small>${esc(caption)}</small></span>${tail}</button>`;
const message = text => esc(text).replace(/“([^”\n]*)”|&quot;([^\n]*?)&quot;/g, match => `<q>${match}</q>`).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

/** @param {object} save Adventure. @param {object} event Timeline entry. @param {number} index Turn number. @returns {string} */
export function turn(save, event, index) {
    if (['correct', 'note', 'checkpoint', 'pin'].includes(event.kind)) return '';
    const person = personOf(save.world, event.speaker);
    const travel = event.kind === 'travel' || event.kind === 'opening';
    const name = event.kind === 'account' ? t`You told ${personOf(save.world, event.audience[0]).name}` : person?.name || translate('Narrator');
    return `<article class="ev-turn" data-turn="${index}">
        ${travel ? `<div class="ev-chapter"><small>${when(event.time)}</small><h2>${esc(placeOf(save.world, event.place).name)}</h2></div>` : ''}
        ${event.input ? `<div class="ev-own"><b>${esc(save.start.name)}</b><p>${message(event.input)}</p></div>` : ''}
        ${!travel ? `<div class="ev-by">${person ? portrait(person) : icon('feather')} ${esc(name)}
            ${['private', 'group'].includes(event.mode) ? `<small>${icon(symbols[event.mode])} ${tr(modes[event.mode])}</small>` : ''}</div>` : ''}
        <p>${message(event.kind === 'reply' ? prose(event.body, name) : event.body)}</p>
    </article>`;
}

/** @param {object} save Adventure. @param {object} state Current state. @returns {string} */
export function composerTools(save, state) {
    const { world } = save;
    const scene = sceneFor(world, state, save.scene);
    const people = present(world, state);
    const person = personOf(world, scene.speaker);
    const mode = scene.mode;
    const witness = scene.audience.map(id => personOf(world, id).name).join(', ');
    return `<div class="ev-voice">
        ${person ? portrait(person) : icon('feather')}
        <select data-change="voice" aria-label="${tr('Next speaker')}">
            <option value="">${tr('Narrator')}</option>${options(people, scene.speaker)}
        </select>
        </div>
        ${person ? `<button type="button" class="ev-btn link" data-cmd="audience" title="${esc(witness)}">${icon(symbols[mode])} ${tr(modes[mode])} ${icon('angle-down')}</button>` : ''}
        ${btn('actions', 'Actions', 'bolt', '', 'link')}`;
}

/** @param {object} save Adventure. @param {object} state Current projection. @param {number} first First rendered turn. @returns {string} */
export function reader(save, state, first) {
    const { world, turns } = save;
    const place = placeOf(world, state.place);
    return `<div class="ev-reader">
        <img alt="" class="ev-scene-art" src="${esc(landscape(place.art, place.cover))}">
        <header class="ev-bar"><div>${btn('close', 'Back to Worlds', 'arrow-left', '', 'square')}
            <div class="ev-bar-title"><b>${esc(save.title)}</b><small>${esc(place.name)}<wbr> · <span>${when(state.time)}</span></small></div></div>
            <nav aria-label="${tr('Adventure')}">${openers.map(([id, label, symbol]) => `<button class="ev-btn link" type="button" data-cmd="${id}" title="${tr(label)}" aria-label="${tr(label)}">${icon(symbol)}<span>${tr(label)}</span></button>`).join('')}</nav>
        </header>
        <main class="ev-story"><div class="ev-scroll" tabindex="0" aria-label="${tr('Story')}">
            <div class="ev-paper">
                ${first ? btn('earlier', 'Earlier passages', 'arrow-up') : ''}
                ${turns.slice(first - (save.archive?.offset ?? 0)).map((e, i) => turn(save, e, i + first)).join('')}
                ${turns.at(-1).kind === 'reply' ? btn('retry', 'Try another reply', 'rotate', '', 'link ev-retry') : ''}
                <div class="ev-pending" aria-live="polite"></div>
            </div>
        </div>
        <div class="ev-compose"><div class="ev-editor">
            <div class="ev-audience">${composerTools(save, state)}</div>
            <form data-form="say"><textarea name="say" rows="1" maxlength="7000" aria-label="${tr('Your turn')}" placeholder="${tr('What do you say or do?')}"></textarea>
            <button type="submit" class="ev-btn primary square" aria-label="${tr('Send')}" title="${tr('Send')}">${icon('arrow-up')}</button>
            ${btn('stop', 'Stop', 'stop', '', 'square')}</form>
        </div></div></main>
        <aside class="ev-drawer" hidden></aside>
    </div>`;
}

/** @param {object} world Selected world. @param {object} [state] Optional adventure state. @returns {string} */
export function castList(world, state) {
    const here = state ? present(world, state) : [];
    const sorted = state ? [...here, ...world.cast.filter(c => !here.includes(c))] : world.cast;
    const rows = sorted.map(c => {
        const isHere = here.includes(c);
        const description = state ? (isHere ? translate('Here') : placeOf(world, whereabouts(c, state.time)).name) : c.role;
        return `<div data-person="${esc((c.name + ' ' + c.role).toLowerCase())}">${row('person', c.id, c.name, description, portrait(c, 'medium'), isHere ? '<i class="ev-here"></i>' : icon('angle-right'))}</div>`;
    });
    return `${world.cast.length > 6 ? `<input type="search" data-filter="cast" aria-label="${tr('Search cast')}" placeholder="${tr('Search cast')}">` : ''}
        ${rows.join('') || `<p>${tr('Import a character to add a voice to this world.')}</p>`}`;
}

/** @param {object} world Selected world. @param {object} person Cast member. @param {object} [state] Optional adventure state. @returns {string} */
export function profile(world, person, state) {
    const { id, age, name, role, bio, romance, credit } = person;
    const bond = state?.bonds[id];
    const location = state && placeOf(world, whereabouts(person, state.time));
    const here = state && state.place === location.id;
    const allowed = romance && age >= 18 && !bond?.boundary;
    const changes = bond?.last?.changes;
    const source = /^[a-z0-9_-]+\/[a-z0-9_-]+$/.test(credit) ? `<a class="ev-credit" target="_blank" rel="noopener noreferrer" href="https://character-tavern.com/character/${esc(credit)}">${esc(credit.split('/')[0])} · Character Tavern ${icon('arrow-up-right-from-square')}</a>` : '';
    return `<div class="ev-profile">
        ${portrait(person, 'large')}
        <div class="ev-overline">${esc(role)}${age ? ' · ' + esc(age) : ''}</div>
        <h2>${esc(name)}</h2>
        <p>${esc(bio)}</p>
        ${allowed ? `<small>${icon('heart')} ${tr('Open to romance')}</small>` : ''}
        ${bond?.boundary ? `<small>${tr('Keeping things platonic')}</small>` : ''}
        ${state ? `<div class="ev-row">
            ${here ? btn('speak', 'Talk', 'comment', id, 'primary') + btn('private', 'Talk privately', 'lock', id) : btn('map', t`Find at ${location.name}`, 'location-dot')}
            </div>` : ''}
        </div>
        ${bond ? `<div class="ev-sub"><b>${tr('Mood')}</b>${tr(moodAt(person, bond, state.time))}</div>
        <section class="ev-meters">${dimensions.filter(key => key !== 'romance' || allowed).map(key => `
            <div class="ev-meter ev-${key}"><div>${tr(labels[key])}<span>${bond[key]}%</span></div>
            <meter min="0" max="100" value="${bond[key]}" aria-label="${tr(labels[key])}"></meter></div>`).join('')}</section>
        ${allowed ? `<p class="ev-hint">${tr(bond.interest ? 'Mutual interest' : canCourt(person, bond) ? 'Growing closer' : 'Getting to know each other')}</p>` : ''}
        ${changes ? row('inspect', bond.last.turn, translate('Last change'), Object.entries(changes).map(([k, v]) => `${translate(labels[k])} ${v > 0 ? '+' : ''}${v}`).join(' · ')) : ''}
        ${bond.seen ? `<p class="ev-hint">${tr('Last seen')} · ${esc(placeOf(world, bond.seen.place).name)} · ${when(bond.seen.time)}</p>` : ''}` : ''}
        ${!state ? btn('new', 'Start a private adventure', 'comment', id, 'primary') + btn('edit', 'Edit character', 'pen', id) : ''}
        ${person.avatar ? btn('standalone', 'Open standalone chat', 'arrow-up-right-from-square', id) : ''}
        ${source}`;
}

function map(world, state) {
    const { weather, phase } = clock(state.time);
    const markers = world.places.length > 12 ? '' : `<div class="ev-map">
        <svg viewBox="0 0 360 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0H360V59C314 72 292 57 269 84S202 71 165 118S108 117 89 153S36 164 0 186Z"></path>
            <path d="M0 0H360V49C310 58 285 46 263 71S194 58 157 105S100 103 80 140S28 152 0 174Z"></path>
            <polyline points="${world.places.map(p => `${p.x * 3.6},${p.y * 2}`).join(' ')}"></polyline>
        </svg>
        ${world.places.map((p, index) => `<button type="button" class="ev-pin" data-cmd="go" data-id="${esc(p.id)}" style="left:${p.x}%;top:${p.y}%" title="${esc(p.name)}" aria-label="${esc(p.name)}" ${p.id === state.place ? 'disabled' : ''}>${index + 1}</button>`).join('')}
        </div>`;
    return `<div class="ev-sub"><b>${tr(phase)}</b>${tr(weather)}</div>${markers}
        <p>${tr('Travel takes 30 minutes. People may move while you’re away.')}</p>
        ${world.places.map((p, i) => {
        const people = present(world, { time: state.time, place: p.id });
        const caption = people.map(c => c.name).slice(0, 3).join(', ') || translate('Quiet');
        const closed = world.id === 'one-piece' && p.id === 'shop' && clock(state.time).watch >= 2;
        return row(p.id === state.place ? 'cast' : 'go', p.id, p.name, (closed ? translate('Closed') + ' · ' : '') + caption, `<span class="ev-num">${i + 1}</span>`, p.id === state.place ? icon('location-dot') : icon('arrow-right'));
    }).join('')}`;
}

function stats(save, state) {
    const { world } = save;
    const items = [[world.currency, state.coins], [translate('Stamina'), `${state.stamina}%`], [translate('Reputation'), state.renown], [translate('Seamanship'), state.skill], [translate('Bounty'), state.bounty]];
    const cargo = { carrying: 'Rolled chart', delivered: 'Signed receipt' }[state.errand];
    return `<h2>${esc(save.start.name)}</h2><p>${esc(save.start.persona)}</p>
        ${items.map(([name, value]) => `<div class="ev-sub"><b>${esc(name)}</b>${value}</div>`).join('')}
        <h3>${tr('Inventory')}</h3>
        <p>${tr(cargo || 'No items')}${state.clue ? ' · ' + tr('Penciled bearing') : ''}${state.reached ? ' · ' + tr('Coastal survey') : ''}</p>
        ${world.id === 'one-piece' ? `<h3>${tr('The missing island')}</h3>
        ${[[state.clue, 'Read the signal ledger'], [state.learned, 'Learn the channel marks'], [state.repaired, 'Mend the tide gate'], [state.reached, 'Survey the hidden coast']].map(([done, label]) => `<p>${icon(done ? 'circle-check' : 'circle')} ${tr(label)}</p>`).join('')}` : ''}
        ${btn('export', 'Export adventure', 'download')}
        <p class="ev-hint">${tr('The backup includes private conversations, cast descriptions and imported portraits. Keep it somewhere private.')}</p>`;
}

function actionList(save, state) {
    const result = activities(save, state);
    return result.map(({ label, icon: symbol, event }) => {
        const { minutes, coins, stamina, bounty } = event.effects;
        const hints = [event.speaker && personOf(save.world, event.speaker).name, event.mode === 'private' ? translate('Private') : '', minutes && t`${minutes} min`, coins && `${coins > 0 ? '+' : ''}${coins} ${save.world.currency}`,
            stamina && t`${stamina > 0 ? '+' : ''}${stamina} stamina`, bounty && t`+${bounty} bounty`];
        return row('act', event.action, translate(label), hints.filter(Boolean).join(' · '), icon(symbol));
    }).join('');
}

function audience(save, state) {
    const people = present(save.world, state);
    const scene = sceneFor(save.world, state, save.scene);
    return `<p>${tr('Talk is audible to everyone here. Private conversations stay between you and the speaker.')}</p>
        ${row('speak', scene.speaker, translate('Talk'), people.map(c => c.name).join(', '), icon('volume-low'))}
        ${row('private', scene.speaker, translate('Private'), personOf(save.world, scene.speaker).name, icon('lock'))}
        ${people.length > 1 ? `<form data-form="group"><h3>${tr('Choose a group')}</h3>
        ${people.map(c => `<label class="ev-check"><input type="checkbox" name="party" value="${esc(c.id)}" ${c.id === scene.speaker ? 'checked disabled' : scene.mode === 'group' && scene.audience.includes(c.id) ? 'checked' : ''}>${portrait(c)} ${esc(c.name)}</label>`).join('')}
        <button class="ev-btn primary" type="submit">${tr('Talk to group')}</button></form>` : ''}`;
}

const kinds = { opening: 'Arrival', travel: 'Travel', action: 'Action', note: 'Note', account: 'Retelling', checkpoint: 'Save point', reply: 'Conversation', correct: 'Correction' };
function journal(save, state, page) {
    const status = { carrying: 'Take the chart to Mara before dusk.', delivered: 'Show Inés the signed receipt.', paid: 'The delivery is settled.', returned: 'Inés has the chart again.', declined: 'You turned down the errand.' }[state.errand];
    return `${status ? `<p class="ev-objective">${icon('scroll')} ${state.errand === 'carrying' && state.deadline <= state.time ? tr('The deadline passed. You can still deliver the chart or return it.') : tr(status)}</p>` : ''}
        <div class="ev-row">${btn('memories', 'Memories', 'book-open')}${btn('note', 'Add note', 'plus')}${btn('checkpoint', 'Save point', 'bookmark')}</div>
        <p class="ev-hint">${tr('Open a turn to read it, edit a memory or branch the story.')}</p>
        ${[...page.entries].reverse().map(([i, e]) => {
        if (e.kind === 'correct' || e.kind === 'pin') return '';
        const title = e.topic || (e.kind === 'reply' ? personOf(save.world, e.speaker)?.name || translate('Narrator') : translate(kinds[e.kind]));
        const snippet = state.corrections.get(i) ?? (e.fact || e.body);
        return row('inspect', i, `${i + 1} · ${title}`, snippet.slice(0, 110) || translate('Memory removed'), icon(e.mode === 'private' ? 'lock' : e.kind === 'checkpoint' ? 'bookmark' : 'feather'));
    }).join('')}
        ${page.start ? btn('more-notes', 'Earlier entries', 'arrow-up') : ''}
        ${page.end < turnCount(save) ? btn('later-notes', 'Later entries', 'arrow-down') : ''}`;
}

const standing = {
    current: 'Current fact', open: 'Open promise', settled: 'Settled promise',
    reported: 'Unconfirmed report', inferred: 'Inference', disputed: 'Disputed',
};

const periods = { scenes: 'Scenes', chapters: 'Chapters', arcs: 'Arcs', eras: 'Eras' };
function periodTitle(period, number) {
    if (period === 'scenes') return t`Scene ${number}`;
    if (period === 'arcs') return t`Arc ${number}`;
    if (period === 'eras') return t`Era ${number}`;
    return t`Chapter ${number}`;
}

function memories(save, state, page) {
    const witnesses = page.scene.audience.map(id => personOf(save.world, id).name).join(', ');
    const query = terms(page.query);
    const entry = id => {
        const e = page.entries.get(id);
        if (!perceived(e, page.scene) || state.corrections.get(id) === '') return '';
        const who = personOf(save.world, e.speaker)?.name || translate(kinds[e.kind]);
        const label = page.replaced.has(id) ? `${e.topic || who} · ${translate('Earlier version')}`
            : e.topic ? `${e.topic} · ${translate(standing[e.standing])}` : who;
        const text = state.corrections.get(id) ?? (query.size
            ? excerpt([e.input, e.body, e.fact !== e.body && e.fact].filter(Boolean).join(' · '), query, 150)
            : (e.fact || e.body || e.input).slice(0, 150));
        return row('inspect', id, `${id + 1} · ${label}`, text, icon(state.pins.has(id) ? 'thumbtack' : 'feather'));
    };
    return `<div class="ev-overline">${tr(modes[page.scene.mode])} · ${esc(witnesses || translate('Narrator'))}</div>
        <p class="ev-hint">${tr('Memories available to the current audience')}</p>
        <form data-form="search-memories" class="ev-memory-search">
            <input type="search" name="query" maxlength="160" aria-label="${tr('Search memories')}" placeholder="${tr('Search memories')}" value="${esc(page.query)}">
            <button type="submit" class="ev-btn square" aria-label="${tr('Search memories')}" title="${tr('Search memories')}">${icon('magnifying-glass')}</button>
        </form>
        ${btn('record', 'Record fact', 'plus')}
        ${page.matches.map(entry).join('') || (page.query ? `<p>${tr('No matching memories.')}</p>` : '')}
        ${field('Browse history', `<select name="period" data-change="period">${options(Object.entries(periods).map(([id, name]) => ({ id, name: translate(name) })), page.period)}</select>`)}
        ${page.chapters.map((chapter, i) => {
        const title = periodTitle(page.period, page.end - i);
        const first = placeOf(save.world, chapter.place).name;
        const ids = chapter.highlights.length ? chapter.highlights.map(([id]) => id).sort((a, b) => a - b) : [chapter.start];
        return `<details class="ev-memory"><summary>${esc(title)} · ${when(chapter.time)}<small>${esc(first)} · ${chapter.start + 1}–${chapter.end + 1}</small></summary>${ids.map(entry).join('')}</details>`;
    }).join('')}
        <div class="ev-row">
            ${page.start ? btn('earlier-chapters', 'Earlier', 'arrow-up') : ''}
            ${page.later ? btn('later-chapters', 'Later', 'arrow-down') : ''}
        </div>
        <h3>${tr('Local semantic search')}</h3>
        <p class="ev-hint">${tr('Find related memories by meaning. The server may download a model and stores the index in this profile.')}</p>
        ${btn('semantic', save.semantic ? 'Disable semantic search' : 'Enable semantic search', 'magnifying-glass')}`;
}

function record(save, state, event) {
    const current = event?.mode === 'world' ? '*' : event?.audience?.[0] || save.scene.speaker;
    const today = clock(state.time).day;
    return `<form data-form="record" class="ev-form">
        ${field('Topic', `<input name="topic" maxlength="80" required value="${esc(event?.topic || '')}">`)}
        <p class="ev-hint">${tr('Use the same topic to update what the selected people know.')}</p>
        ${field('Status', `<select name="standing">${options(Object.entries(standing).map(([id, label]) => ({ id, name: translate(label) })), event?.standing)}</select>`)}
        ${field('Memory', '<textarea name="text" rows="4" maxlength="400" required></textarea>')}
        ${today > 1 ? field('Day it happened', `<input type="number" name="day" min="1" max="${today}" value="${today}" required>`) : ''}
        ${field('Who knows?', `<select name="to" required><option value="">${tr('Choose audience')}</option>${options([...save.world.cast, { id: '*', name: translate('Everyone') }], current)}</select>`)}
        <button class="ev-btn primary" type="submit">${tr('Save fact')}</button></form>`;
}

function inspect(save, state, id, e, superseded) {
    const heard = e.audience.map(key => personOf(save.world, key).name).join(', ');
    const memory = state.corrections.get(id) ?? e.fact;
    return `<div class="ev-record"><div class="ev-overline">${when(e.time)}</div><h2>${esc(placeOf(save.world, e.place).name)}</h2>
        <p>${heard ? esc(t`Heard by ${heard}`) : tr('Only you')}</p>
        ${e.kind === 'account' ? btn('inspect', t`Source turn ${e.target + 1}`, 'link', e.target, 'link') : ''}
        ${e.input ? `<b>${esc(save.start.name)}</b><p>${esc(e.input)}</p>` : ''}<p>${esc(e.body)}</p>
        ${e.kind === 'reply' && e.fact && !state.corrections.has(id) ? `<small>${tr('Suggested memory')}</small>` : ''}
        ${e.topic ? `<b>${esc(e.topic)} · ${tr(superseded ? 'Earlier version' : standing[e.standing])}</b>` : ''}
        ${e.effectiveDay && e.effectiveDay !== clock(e.time).day ? `<p>${esc(t`Happened on day ${e.effectiveDay}. Learned on day ${clock(e.time).day}.`)}</p>` : ''}
        ${memory && memory !== e.body ? `<p>${esc(memory)}</p>` : ''}
        ${e.unreadable && !state.corrections.has(id) ? `<p>${tr('The tracker missed this turn. You can add a memory below.')}</p>` : ''}
        <div class="ev-row">${btn('branch', 'Branch from here', 'code-branch', id, 'primary')}
        ${e.topic ? btn('record', 'Update fact', 'pen', id) : ''}
        ${e.mode !== 'journal' && state.corrections.get(id) !== '' ? btn('pin', state.pins.has(id) ? 'Unpin memory' : 'Pin memory', 'thumbtack', id) : ''}
        ${e.kind !== 'checkpoint' ? btn('correct', 'Edit memory', 'pen', id) : ''}
        ${e.kind !== 'checkpoint' && present(save.world, state).length ? btn('account', 'Tell someone', 'comment', id) : ''}</div>
        </div>`;
}

function editor(save, state, panel, id, event) {
    const isBranch = panel === 'branch';
    const isEdit = panel === 'correct';
    const short = panel === 'checkpoint' || isBranch;
    const value = isEdit ? state.corrections.get(id) ?? event.fact ?? '' : '';
    const action = { branch: 'Create branch', correct: 'Update memory', checkpoint: 'Add save point', note: 'Save note', account: 'Tell them privately' }[panel];
    return `<form data-form="${panel}" data-id="${esc(id)}" class="ev-form">
        ${isEdit ? `<p>${tr('Replace what the original witnesses recall. Leave blank to exclude the turn from future requests. For an earlier choice with later consequences, create a branch.')}</p>` : ''}
        ${isBranch ? `<p>${tr('Start a separate adventure after this turn. Your original adventure stays as it is.')}</p>` : ''}
        ${panel === 'account' ? `<p>${tr('Only your account reaches this person. They hear it as a claim, without the original conversation.')}</p>
        ${field('Tell', `<select name="to">${options(present(save.world, state))}</select>`)}` : ''}
        ${field(short ? 'Name' : panel === 'account' ? 'Your account' : 'Memory', short
        ? `<input name="text" required maxlength="80" value="${isBranch ? esc(t`${save.title} (branch)`) : ''}">`
        : `<textarea name="text" rows="5" maxlength="400" ${isEdit ? '' : 'required'}>${esc(value)}</textarea>`)}
        ${panel === 'note' ? field('Who knows?', `<select name="to"><option value="">${tr('Only you')}</option>${options(present(save.world, state))}</select>`) : ''}
        ${isEdit && event.kind === 'reply' && event.reaction ? `<label class="ev-check"><input type="checkbox" name="ignore" ${state.ignored.has(Number(id)) ? 'checked' : ''}>${tr('Undo the model’s mood and relationship changes for this turn')}</label>` : ''}
        <button class="ev-btn primary" type="submit">${tr(action)}</button></form>`;
}

/** @param {object} save Adventure. @param {object} state Current state. @param {string} panel Panel ID. @param {string|number} id Entry. @param {object} page Selected sources. @returns {string} */
export function drawer(save, state, panel, id, page) {
    const { world } = save;
    if (['inspect', 'branch', 'correct', 'account'].includes(panel)) id = Number(id);
    const views = {
        cast: ['People', () => castList(world, state)],
        person: ['Character', () => profile(world, personOf(world, id), state), 'cast'],
        audience: ['Who can hear you?', () => audience(save, state)],
        map: ['Map', () => map(world, state)],
        actions: ['Actions', () => actionList(save, state)],
        player: ['Your adventure', () => stats(save, state)],
        journal: ['Journal', () => journal(save, state, page)],
        memories: ['Memories', () => memories(save, state, page), 'journal'],
        record: ['Record fact', () => record(save, state, page.event), 'memories'],
        inspect: ['Turn', () => inspect(save, state, id, page.event, page.superseded), page.parent],
        branch: ['New branch', null, 'inspect'], correct: ['Edit memory', null, 'inspect'],
        note: ['New note', null, 'journal'], checkpoint: ['Save point', null, 'journal'], account: ['Tell someone', null, 'inspect'],
    };
    const [title, view, parent] = views[panel];
    return `<header>${parent ? btn(parent, 'Back', 'arrow-left', id, 'square') : ''}<h2>${tr(title)}</h2>${closePanel()}</header>
        <div class="ev-detail">${view ? view() : editor(save, state, panel, id, page.event)}</div>`;
}
