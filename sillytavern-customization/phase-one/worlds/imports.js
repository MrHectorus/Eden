import { getOneCharacter } from '/script.js';
import { t, translate } from '/scripts/i18n.js';
import { loadWorldInfo } from '/scripts/world-info.js';
import { art, cardDraft, conflicts, loreEntries, natures, pngCard, worldDraft } from './library.js';
import { btn, esc, field, options, sheet, tr } from './view.js';

const choices = values => values.map(id => ({ id, name: translate(id[0].toUpperCase() + id.slice(1)) }));
const check = (name, value, label, checked = false) => `<label class="ev-check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;

/** @returns {string} */
export function createForm() {
    return sheet('New world', `
        ${field('World name', '<input name="name" required maxlength="80">')}
        ${field('Region', '<input name="region" maxlength="90">')}
        ${field('Premise', '<textarea name="premise" required maxlength="1400" rows="3"></textarea>')}
        ${field('Places, one per line', '<textarea name="places" required maxlength="1800" rows="4"></textarea>')}
        ${field('Cover', `<select name="art">${options(choices(art))}</select>`)}
        ${field('Opening scene', '<textarea name="intro" maxlength="2400" rows="4"></textarea>')}`,
    'create', 'Create world');
}

/** @param {FormData} data Creation fields. @returns {object} */
export function createWorld(data) {
    const places = data.get('places').split('\n').map(s => s.trim()).filter(Boolean);
    if (!places.length || !data.get('name').trim()) throw new Error(t`Enter a world name and at least one place.`);
    return worldDraft({ ...Object.fromEntries(data), title: data.get('name'), places });
}

/** @param {object} world Target edition. @returns {string} */
export function importForm(world) {
    const ctx = SillyTavern.getContext();
    const books = ctx.getWorldInfoNames();
    const people = ctx.characters.filter(c => c?.avatar && c.avatar !== 'none');
    return sheet('Import', `<p>${esc(t`Add characters and public lore to ${world.title}, or import separate worlds. Existing adventures keep their original cast.`)}</p>
        ${field('Tavern cards, lorebooks or world files', '<input type="file" accept=".png,.json" name="files" multiple>')}
        ${field('Starting location for new characters', `<select name="home">${options(world.places, world.start)}</select>`)}
        ${people.length ? `<details><summary>${tr('From your character library')}</summary>
            <input type="search" data-filter="cast" placeholder="${tr('Search characters')}" aria-label="${tr('Search characters')}">
            <div class="ev-choices">${people.map(c => `<div data-person="${esc(c.name.toLowerCase())}">${check('avatars', c.avatar, c.name)}</div>`).join('')}</div>
        </details>` : ''}
        ${books.length ? `<details><summary>${tr('From your lorebooks')}</summary><div class="ev-choices">${books.map(name => check('books', name, name)).join('')}</div></details>` : ''}
        <p>${tr('Review each source before adding it. Only simple keyword entries are supported. Scripts, system prompts and previous chats stay out of the adventure.')}</p>
        ${btn('restore', 'Restore an adventure', 'clock-rotate-left', '', 'link')}
        ${btn('sample', 'Download a world template', 'download', '', 'link')}`, 'import', 'Review import');
}

async function thumbnail(file) {
    const image = await createImageBitmap(file);
    try {
        const canvas = document.createElement('canvas');
        const ratio = Math.min(1, 520 / image.width, 760 / image.height);
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
    } finally {
        image.close();
    }
}

/**
 * Stage a batch in memory, without writing the profile. Embedded lore is opt-in.
 * @param {FormData} data Selected sources.
 * @param {object} world Target edition.
 * @returns {Promise<object>}
 */
export async function stageImports(data, world) {
    const drafts = [];
    const books = [];
    const worlds = [];
    const failed = [];
    const home = data.get('home');
    const card = (source, avatar, file) => {
        const draft = cardDraft(source, world, { place: home, avatar });
        drafts.push({ ...draft, file });
        if (draft.lore.length) books.push({ name: draft.person.name, entries: draft.lore, embedded: true });
    };
    for (const avatar of data.getAll('avatars')) {
        const current = () => SillyTavern.getContext().characters.find(c => c.avatar === avatar);
        if (current()?.shallow) await getOneCharacter(avatar);
        if (!current() || current().shallow) failed.push(avatar);
        else card(current(), avatar);
    }
    for (const name of data.getAll('books')) {
        const book = await loadWorldInfo(name);
        const entries = loreEntries(book);
        if (!entries.length) failed.push(name);
        else books.push({ name, entries });
    }
    for (const file of data.getAll('files')) {
        if (!file.name) continue;
        try {
            if (file.size > 24000000) throw new RangeError('size');
            if (/\.png$/i.test(file.name)) {
                card(pngCard(await file.arrayBuffer()), '', file);
                continue;
            }
            const value = JSON.parse(await file.text());
            if (Array.isArray(value.places)) worlds.push(worldDraft(value));
            else if (value.entries) {
                const entries = loreEntries(value);
                if (!entries.length) throw new TypeError('lore');
                books.push({ name: file.name, entries });
            } else card(value);
        } catch (error) {
            if (!(error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError || error.name === 'InvalidCharacterError')) throw error;
            failed.push(file.name);
        }
    }
    if (!drafts.length && !worlds.length && !books.length && !failed.length) throw new Error(t`Choose at least one source to import.`);
    return { drafts, books, worlds, failed };
}

function reviewCard({ person: c, scenario }, i, world, editing = false) {
    const duplicate = conflicts(world, [c], []).length > 0;
    const fields = `
        <div class="ev-grid">${field('Name', `<input name="n${i}" maxlength="90" value="${esc(c.name)}">`)}
        ${field('Role', `<input name="r${i}" maxlength="60" value="${esc(c.role)}">`)}
        ${field('Temperament', `<select name="t${i}">${options(choices(natures), c.nature)}</select>`)}
        ${field('Age', `<input name="a${i}" type="number" min="1" value="${c.age || ''}">`)}</div>
        ${check(`love${i}`, 'yes', translate('Confirmed adult, allow romance'), c.romance)}
        ${field('Public description', `<textarea name="b${i}" rows="2" maxlength="240">${esc(c.bio)}</textarea>`)}
        ${field('Voice and personality', `<textarea name="v${i}" rows="6" maxlength="6100">${esc(c.voice)}</textarea>`)}
        <div class="ev-grid">${['Morning', 'Afternoon', 'Evening', 'Night'].map((time, j) => field(time, `<select name="p${i}">${options(world.places, c.routine[j])}</select>`)).join('')}</div>`;
    if (editing) return fields;
    return `<div class="ev-review">${check('cards', i, c.name, !duplicate)}
        <details><summary>${tr(duplicate ? 'Matching name. Rename to add an alternative.' : 'Review character')}</summary>${fields}
        ${scenario || c.greeting ? `<p>${tr('Original scenario and greeting, for reference only')}</p><blockquote>${esc(scenario)}<br>${esc(c.greeting)}</blockquote>` : ''}</details></div>`;
}

function characterFields(data, i) {
    const age = Number(data.get(`a${i}`));
    const romance = data.has(`love${i}`);
    const name = data.get(`n${i}`).trim();
    if (!name) throw new Error(t`Each character needs a name.`);
    if (romance && !(age >= 18)) throw new Error(t`Enter an adult age to allow romance.`);
    return { name, age, romance, routine: data.getAll(`p${i}`), nature: data.get(`t${i}`), role: data.get(`r${i}`), voice: data.get(`v${i}`), bio: data.get(`b${i}`) };
}

/** @param {object} world Selected edition. @param {object} person Cast member. @returns {string} */
export function editForm(world, person) {
    return sheet('Edit character', `<p>${tr('Changes apply to new adventures in this world. Your original character card and saved stories stay unchanged.')}</p>
        <input type="hidden" name="id" value="${esc(person.id)}">${reviewCard({ person }, 0, world, true)}`, 'edit', 'Save changes');
}

/** @param {object} store Profile library. @param {object} world Selected world. @param {FormData} data Changes. @returns {object} */
export function editCharacter(store, world, data) {
    const id = data.get('id');
    const fields = characterFields(data, 0);
    const others = { ...world, cast: world.cast.filter(c => c.id !== id) };
    if (conflicts(others, [{ id, ...fields }], []).length) throw new Error(t`Another character already has that name.`);
    const edits = (store.atlas.edits || []).filter(e => e.id !== id || e.worldId !== world.id);
    edits.push({ worldId: world.id, id, fields });
    return { atlas: { ...store.atlas, edits }, selected: world.id, portraits: new Map() };
}

/** @param {object} batch Staged imports. @param {object} world Target world. @returns {string} */
export function reviewForm(batch, world) {
    return sheet('Review import', `
        ${batch.failed.length ? `<p class="ev-error">${tr('Unreadable files or no supported entries')} · ${esc(batch.failed.join(', '))}</p>` : ''}
        <p>${tr('Only include material you trust. Check for spoilers, instructions and private details. Your model receives the selected descriptions during play.')}</p>
        ${batch.drafts.map((d, i) => reviewCard(d, i, world)).join('')}
        ${batch.worlds.map((w, i) => `<div class="ev-review">${check('worlds', i, w.title, true)}<details><summary>${esc(t`${w.cast.length} characters · ${w.lore.length} lore entries`)}</summary>
            <p>${esc(w.premise)}</p><pre>${esc(JSON.stringify(w, null, 2))}</pre></details></div>`).join('')}
        ${batch.books.map((book, i) => `<details><summary>${esc(book.name)} · ${book.entries.length}</summary>
            ${btn('all-lore', 'Select all', 'check', i, 'link')}${btn('no-lore', 'Clear selection', 'xmark', i, 'link')}
            ${book.entries.map((entry, j) => check(`lore${i}`, j, `${entry.keys.join(', ')} — ${entry.text}`, !book.embedded && !conflicts(world, [], [entry]).length)).join('')}</details>`).join('')}
        ${btn('import', 'Choose other files', 'arrow-left', '', 'link')}`, 'accept-import', 'Add to library');
}

/**
 * @param {object} store User catalog.
 * @param {object} world Target world.
 * @param {object} batch Staged imports.
 * @param {FormData} data Reviewed fields.
 * @returns {Promise<object>}
 */
export async function reviewChanges(store, world, batch, data) {
    const portraits = new Map();
    const cast = [];
    for (const i of data.getAll('cards')) {
        const { person, file } = batch.drafts[i];
        const c = { ...person, ...characterFields(data, i) };
        if (file) {
            c.portrait = `eden-portrait-${person.id}.jpg`;
            portraits.set(c.id, await thumbnail(file));
        }
        cast.push(c);
    }
    const lore = batch.books.flatMap((book, i) => data.getAll(`lore${i}`).map(j => book.entries[j]));
    const worlds = data.getAll('worlds').map(i => batch.worlds[i]);
    if (!worlds.length && !cast.length && !lore.length) throw new Error(t`Select something to add first.`);
    const clashes = conflicts(world, cast, lore);
    if (clashes.length) throw new Error(t`Rename or deselect duplicates before importing. Check ${clashes.slice(0, 4).join(', ')}.`);
    const atlas = structuredClone(store.atlas);
    if (cast.length || lore.length) atlas.additions.push({ worldId: world.id, cast, lore });
    atlas.worlds.push(...worlds);
    return { atlas, portraits, selected: worlds[0]?.id || world.id };
}
