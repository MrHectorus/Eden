import { newId, project, sceneFor } from './engine.js';
import { worldDraft } from './library.js';
import { quay } from './quay.js';
import { reactions } from './bonds.js';

const format = 'eden-adventure';
const kinds = ['opening', 'action', 'travel', 'reply', 'checkpoint', 'note', 'correct', 'account'];
const modes = ['talk', 'world', 'group', 'private', 'journal'];
const steps = ['open', 'declined', 'carrying', 'returned', 'delivered', 'paid'];
const localPortrait = /^eden-portrait-[a-z0-9-]+\.jpg$/;
const jpeg = /^\/9j\/[a-zA-Z0-9+/]+=*$/;

function requireValue(value) {
    if (!value) throw new TypeError('Invalid adventure backup');
}

function string(value, limit = 400) {
    if (value === null || value === undefined) return '';
    requireValue(typeof value === 'string' && value.length <= limit);
    return value;
}

/**
 * Snapshot only this adventure. Do not fetch native cards or include any connection settings.
 * @param {object} save Active save.
 * @returns {Promise<object>}
 */
export async function makeBackup(save) {
    const data = structuredClone(save);
    for (const person of data.world.cast) {
        delete person.avatar;
        if (!localPortrait.test(person.portrait)) continue;
        const response = await fetch(`/user/files/${person.portrait}`);
        if (!response.ok) throw new Error('portrait');
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        person.image = btoa(binary);
        delete person.portrait;
    }
    return { format, data };
}

function activity(value) {
    requireValue(value.label && value.body);
    return { label: string(value.label, 150), body: string(value.body, 1200), reaction: reactions.includes(value.reaction) ? value.reaction : '' };
}

function edition(source) {
    const world = worldDraft(source);
    if (source.id === quay.id) {
        requireValue(quay.cast.every(c => world.cast.some(p => p.id === c.id)));
        requireValue(quay.places.every(c => world.places.some(p => p.id === c.id)));
        world.id = quay.id;
    } else if (/^[0-9a-f-]{36}$/.test(source.id)) world.id = source.id;
    for (const [i, person] of world.cast.entries()) {
        const original = source.cast[i];
        requireValue(original.id === person.id);
        person.voice = string(original.voice, 6500);
        person.romance = original.romance === true && person.age >= 18;
        if (original.image) {
            requireValue(original.image.length < 2000000 && jpeg.test(original.image));
            person.image = original.image;
        }
        if (quay.cast.some(c => c.portrait === original.portrait)) person.portrait = original.portrait;
        if (original.pastimes?.length) person.pastimes = original.pastimes.map(activity);
        if (original.date) person.date = activity(original.date);
        if (original.credit) person.credit = string(original.credit, 180);
    }
    return world;
}

function changes(effects, places) {
    const result = {};
    if (effects.to) {
        requireValue(places.has(effects.to));
        result.to = effects.to;
    }
    if (effects.errand) {
        requireValue(steps.includes(effects.errand));
        result.errand = effects.errand;
    }
    for (const key of ['minutes', 'stamina', 'coins', 'skill', 'renown', 'deadline', 'bounty']) {
        if (effects[key] === undefined) continue;
        requireValue(Number.isSafeInteger(effects[key]) && Math.abs(effects[key]) < 1e9);
        result[key] = effects[key];
    }
    for (const key of ['late', 'clue', 'learned', 'repaired', 'reached']) {
        if (typeof effects[key] === 'boolean') result[key] = effects[key];
    }
    return result;
}

/**
 * Validate an imported backup as data. Never take a filename, native avatar, revision or save ID from it.
 * @param {object} backup Parsed JSON.
 * @returns {object} Independent candidate, ready for review.
 */
export function restoreBackup(backup) {
    const data = backup?.data;
    requireValue(backup?.format === format && data?.version === 1 && data.turns?.[0]?.kind === 'opening');
    const world = edition(data.world);
    const people = new Set(world.cast.map(c => c.id));
    const places = new Set(world.places.map(p => p.id));
    function scene(source) {
        const mode = source.mode, speaker = source.speaker || '';
        const audience = source.audience;
        requireValue(modes.includes(mode) && Array.isArray(audience) && audience.every(id => people.has(id)));
        requireValue(!speaker || audience.includes(speaker));
        requireValue(mode !== 'private' || audience.length === 1);
        return { mode, speaker, audience };
    }
    const turns = data.turns.map((e, i) => {
        requireValue(kinds.includes(e.kind) && places.has(e.place) && Number.isSafeInteger(e.time) && e.time >= 0);
        const turn = { kind: e.kind, time: e.time, place: e.place, ...scene(e), body: string(e.body, 150000) };
        if (e.action) turn.action = string(e.action, 32);
        if (e.input) turn.input = string(e.input, 7000);
        if (e.fact) turn.fact = string(e.fact, 1200);
        if (e.nextScene) turn.nextScene = scene(e.nextScene);
        if (e.source === 'claim') turn.source = 'claim';
        if (e.kind === 'correct' || e.kind === 'account') {
            requireValue(Number.isInteger(e.target) && e.target >= 0 && e.target < i);
            turn.target = e.target;
            turn.ignoreReaction = e.ignoreReaction === true;
        }
        if (reactions.includes(e.reaction)) turn.reaction = e.reaction;
        if (e.milestone) turn.milestone = true;
        if (e.effects) turn.effects = changes(e.effects, places);
        return turn;
    });
    requireValue(places.has(data.start.place));
    const start = Object.fromEntries(['title', 'name', 'persona', 'place', 'tie', 'focus', 'era', 'premise', 'opening'].map(key => [key, string(data.start[key], 2400)]));
    const save = { version: 1, revision: 0, id: newId(), title: string(data.title, 100), world, start, turns };
    save.scene = sceneFor(world, project(save), scene(data.scene));
    return save;
}
