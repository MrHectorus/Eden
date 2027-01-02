import { newId } from './engine.js';
import { quay } from './quay.js';

export const art = ['harbor', 'ship', 'coast'];
export const natures = ['steady', 'guarded', 'warm', 'curious'];
const safeId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,64}$/.test(id) && !Object.hasOwn(Object.prototype, id);
const text = (value, limit = 400) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const key = value => value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
const placeId = (world, id) => world.places.some(p => p.id === id);
const artFor = value => art.includes(value) ? value : art[0];
const number = (value, fallback) => Number.isFinite(value) ? Math.min(93, Math.max(7, value)) : fallback;

/** @param {object} source File, World Info book or embedded card lore. @returns {object[]} */
export function loreEntries(source) {
    const entries = Array.isArray(source) ? source : Object.values(source?.entries || {});
    return entries.flatMap(row => {
        if (!row || row.disable || row.enabled === false || row.constant || row.use_regex || row.keysecondary?.length || row.secondary_keys?.length) return [];
        const keys = row.keys || row.key;
        const content = row.content || row.text;
        const body = typeof content === 'string' ? content.trim() : '';
        if (!Array.isArray(keys) || !body || /{{|@@/.test(body)) return [];
        const terms = keys.map(value => text(value, 80)).filter(value => value && !value.startsWith('/') && !value.includes('{{')).slice(0, 20);
        return terms.length ? [{ keys: terms, text: body }] : [];
    });
}

/**
 * Copy just the roleplay data. Never adopt a card's system prompt, regex scripts, tools or extensions.
 * @param {object} source V2, V3 or native card.
 * @param {object} world Target world.
 * @param {object} [defaults] User-reviewed, local options.
 * @returns {object}
 */
export function cardDraft(source, world, defaults = {}) {
    const card = source?.data?.name ? source.data : source;
    const name = text(card?.name, 90);
    if (!name) throw new TypeError('card');
    const voice = [
        text(card.voice || card.description, 4200), text(card.personality, 800),
        text(card.mes_example, 1000),
    ].filter(Boolean).join('\n');
    const age = Number(defaults.age ?? card.age);
    const home = placeId(world, defaults.place) ? defaults.place : world.start;
    const routine = Array.from({ length: 4 }, (_, i) => placeId(world, card.routine?.[i]) ? card.routine[i] : home);
    const person = {
        id: defaults.keepId && safeId(card.id) ? card.id : newId(), name,
        role: text(card.role, 60), age: Number.isSafeInteger(age) && age > 0 ? age : 0,
        romance: false, portrait: defaults.portrait || '', routine,
        nature: natures.includes(card.nature) ? card.nature : 'steady',
        bio: text(card.bio, 240), voice, goal: text(card.goal, 260),
        greeting: text(card.greeting || card.first_mes, 1800),
    };
    person.romance = Boolean(defaults.romance && person.age >= 18);
    if (defaults.avatar) person.avatar = defaults.avatar;
    return { person, lore: loreEntries(card.character_book), scenario: text(card.scenario, 1400) };
}

/** @param {object} source Portable world package. @returns {object} */
export function worldDraft(source) {
    if (!text(source?.title) || !Array.isArray(source.places) || !source.places.length) throw new TypeError('world');
    const ids = new Set();
    const places = source.places.map((p, index) => {
        const name = text(p?.name ?? p, 80);
        const id = safeId(p.id) ? p.id : `place-${index}`;
        if (!name || ids.has(id)) throw new TypeError('place');
        ids.add(id);
        return {
            id, name, description: text(p.description, 900) || name, art: artFor(p.art || source.art),
            x: number(p.x, 15 + index % 4 * 21), y: number(p.y, 26 + Math.floor(index / 4) % 3 * 24),
        };
    });
    const world = {
        id: newId(), title: text(source.title, 80), region: text(source.region, 90), setting: text(source.setting, 90),
        art: artFor(source.art), premise: text(source.premise, 1400), intro: text(source.intro, 2400),
        publicHistory: text(source.publicHistory, 2000), currency: text(source.currency, 40) || 'coins',
        places, start: ids.has(source.start) ? source.start : places[0].id, cast: [], links: [], lore: loreEntries(source.lore),
    };
    if (text(source.era, 180)) world.era = text(source.era, 180);
    world.cast = (source.cast || []).map(c => cardDraft(c, world, { keepId: true }).person);
    const people = new Set(world.cast.map(c => c.id));
    if (people.size !== world.cast.length) throw new TypeError('identity');
    world.links = (source.links || []).filter(l => people.has(l.a) && people.has(l.b)).map(l => ({ a: l.a, b: l.b, note: text(l.note) }));
    return world;
}

/** @param {object} world Target. @param {object[]} cast Proposed members. @param {object[]} lore Proposed facts. @returns {string[]} */
export function conflicts(world, cast, lore) {
    const names = new Set(world.cast.map(c => key(c.name)));
    const ids = new Set(world.cast.map(c => c.id));
    const facts = new Set(world.lore.map(l => key(l.text)));
    const duplicates = [];
    for (const c of cast) {
        if (!key(c.name) || names.has(key(c.name)) || ids.has(c.id)) duplicates.push(c.name);
        names.add(key(c.name));
        ids.add(c.id);
    }
    for (const entry of lore) {
        if (facts.has(key(entry.text))) duplicates.push(entry.keys.join(', '));
        facts.add(key(entry.text));
    }
    return duplicates;
}

/** @param {object} atlas Per-profile additions. @param {object} [extra] Optional local cast supplement. @returns {object[]} */
export function library(atlas, extra) {
    const worlds = structuredClone([quay, ...atlas.worlds]);
    const edits = new Map((atlas.edits ?? []).map(edit => [`${edit.worldId}/${edit.id}`, edit.fields]));
    const edited = (world, person) => ({ ...person, ...edits.get(`${world.id}/${person.id}`) });
    for (const world of worlds) world.cast = world.cast.map(c => edited(world, c));
    for (const layer of [extra, ...atlas.additions]) {
        if (!layer) continue;
        const world = worlds.find(w => w.id === layer.worldId);
        if (!world) throw new TypeError('world');
        const cast = layer.cast.map(c => edited(world, c));
        if (conflicts(world, cast, layer.lore || []).length) throw new TypeError('conflict');
        world.cast.push(...cast);
        world.lore.push(...(layer.lore || []));
        world.links.push(...(layer.links || []));
    }
    return worlds;
}

/**
 * Decode only the standard uncompressed PNG text chunks. The image never runs as HTML.
 * @param {ArrayBuffer} buffer Uploaded PNG.
 * @returns {object} Character card.
 */
export function pngCard(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const decoder = new TextDecoder();
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) throw new TypeError('png');
    const entries = new Map();
    for (let i = 8; i + 12 <= bytes.length;) {
        const size = view.getUint32(i);
        const type = decoder.decode(bytes.subarray(i + 4, i + 8));
        if (i + size + 12 > bytes.length) throw new TypeError('png');
        if (type === 'tEXt' && size < 8000000) {
            const chunk = bytes.subarray(i + 8, i + 8 + size);
            const split = chunk.indexOf(0);
            const tag = decoder.decode(chunk.subarray(0, split)).toLowerCase();
            if (tag === 'chara' || tag === 'ccv3') entries.set(tag, decoder.decode(chunk.subarray(split + 1)));
        }
        if (type === 'IEND') break;
        i += size + 12;
    }
    const data = entries.get('ccv3') || entries.get('chara');
    if (!data) throw new TypeError('card');
    return JSON.parse(decoder.decode(Uint8Array.from(atob(data), c => c.charCodeAt(0))));
}
