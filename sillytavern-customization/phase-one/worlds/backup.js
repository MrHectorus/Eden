import { clock, factStates, newId, project, sceneFor, turnCount } from './engine.js';
import { worldDraft } from './library.js';
import { quay } from './quay.js';
import { reactions } from './bonds.js';
import { memoryTypes, validatedSubject } from './tracking.js';
import { materialize, readTurns } from './archive.js';
import { pageSize } from './memory.js';

const format = 'eden-adventure';
const kinds = ['opening', 'action', 'travel', 'reply', 'checkpoint', 'note', 'correct', 'account', 'pin'];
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
    const data = structuredClone(save.archive ? await materialize(save) : save);
    delete data.semantic;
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

/**
 * Keep the portable JSON shape. Page separators allow large files to be decoded incrementally.
 * @param {object} save Active save.
 * @returns {Promise<Blob>} Adventure JSON.
 */
export async function backupBlob(save) {
    const header = await makeBackup({ ...save, archive: undefined, turns: undefined });
    const count = turnCount(save);
    const parts = [JSON.stringify({ count, ...header }).slice(0, -2) + ',"turns":[\n'];
    for (let first = 0; first < count; first += pageSize) {
        const ids = Array.from({ length: Math.min(pageSize, count - first) }, (_, i) => first + i);
        const events = await readTurns(save, ids);
        const data = JSON.stringify([...events.values()]).slice(1, -1);
        parts.push(new Blob([data, first + pageSize < count ? ',\n' : '\n']));
    }
    return new Blob([...parts, ']}}'], { type: 'application/json' });
}

/**
 * @param {Blob} file Adventure JSON from an earlier release or a paged export.
 * @returns {Promise<object>} Validated independent adventure.
 */
export async function readBackup(file) {
    const legacy = () => file.text().then(text => restoreBackup(JSON.parse(text)));
    if (file.size < 32000000 || !file.stream) return legacy();
    const reader = file.stream().getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let buffer = '', header, more = true;
    try {
        while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            let end;
            while ((end = buffer.indexOf('\n')) >= 0) {
                const line = buffer.slice(0, end).trimEnd();
                buffer = buffer.slice(end + 1);
                if (!header) {
                    if (!line.endsWith(',"turns":[')) return legacy();
                    header = JSON.parse(line + ']}}');
                    requireValue(header.format === format);
                } else {
                    requireValue(more);
                    more = line.endsWith(',');
                    const turns = JSON.parse('[' + (more ? line.slice(0, -1) : line) + ']');
                    requireValue(turns.length > 0 && turns.length <= pageSize);
                    requireValue(!more || turns.length === pageSize);
                    header.data.turns.push(...turns);
                }
            }
            if (done) break;
        }
    } finally {
        await reader.cancel();
    }
    if (!header) return legacy();
    requireValue(!more && buffer.trim() === ']}}');
    return restoreBackup(header);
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
    requireValue(Array.isArray(data.turns) && (backup.count === undefined || backup.count === data.turns.length));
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
        if (memoryTypes.includes(e.category)) turn.category = e.category;
        const subject = validatedSubject(turn, e.subject);
        if (subject) turn.subject = subject;
        if (subject && ['open', 'settled'].includes(e.thread)) turn.thread = e.thread;
        if (e.unreadable === true) turn.unreadable = true;
        if (e.nextScene) turn.nextScene = scene(e.nextScene);
        if (e.source === 'claim') turn.source = 'claim';
        if (e.kind === 'note' && e.topic) {
            turn.topic = string(e.topic, 80);
            requireValue(factStates.includes(e.standing));
            turn.standing = e.standing;
            if (e.effectiveDay !== undefined) {
                requireValue(Number.isSafeInteger(e.effectiveDay) && e.effectiveDay > 0 && e.effectiveDay <= clock(e.time).day);
                turn.effectiveDay = e.effectiveDay;
            }
        }
        if (e.kind === 'correct' || e.kind === 'account' || e.kind === 'pin') {
            requireValue(Number.isInteger(e.target) && e.target >= 0 && e.target < i);
            turn.target = e.target;
            if (e.kind === 'pin') turn.pinned = e.pinned === true;
            if (e.kind === 'correct') turn.ignoreReaction = e.ignoreReaction === true;
        }
        if (reactions.includes(e.reaction)) turn.reaction = e.reaction;
        if (e.milestone) turn.milestone = true;
        if (e.effects) turn.effects = changes(e.effects, places);
        return turn;
    });
    requireValue(places.has(data.start.place));
    const start = Object.fromEntries(['title', 'name', 'persona', 'place', 'tie', 'focus', 'era', 'premise', 'opening'].map(key => [key, string(data.start[key], 2400)]));
    const save = { version: 1, revision: 0, id: newId(), title: string(data.title, 100), world, start, turns };
    const parent = data.parent;
    if (typeof parent?.id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(parent.id)
        && Number.isInteger(parent.through) && parent.through >= 0 && parent.through < turns.length) {
        save.parent = { id: parent.id, through: parent.through };
    }
    save.scene = sceneFor(world, project(save), scene(data.scene));
    return save;
}
