import { newId, project, sceneFor, turnCount } from './engine.js';
import { activePages, indexPage, memoryVersion, pageSize, selectSources, sourceEvidence, workingMemory } from './memory.js';

const keepRecent = 64;
const cacheSize = 24;
const version = 2;
const attempts = new WeakMap();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const head = id => `eden-voyage-v2-${id}.json`;
const legacy = id => `eden-voyage-v1-${id}.json`;
const edition = id => `eden-edition-${id}.json`;
const windowName = (id, revision) => `eden-window-${id}-${revision % 2}.json`;
const history = (id, start) => `eden-turns-${id}-${start}.json`;
const derived = (id, start) => `eden-index-${id}-${start}.json`;
const pageStart = index => Math.floor(index / pageSize) * pageSize;

function ensure(condition) {
    if (!condition) throw new TypeError('Invalid adventure archive');
}

function check(data, id) {
    ensure(data?.version === version && data.id === id);
    return data;
}

function pack(state) {
    const data = { ...state, corrections: [...state.corrections] };
    for (const key of ['activities', 'visits', 'pins', 'ignored']) data[key] = [...state[key]];
    return data;
}

function unpack(data) {
    const state = { ...data, corrections: new Map(data.corrections) };
    for (const key of ['activities', 'visits', 'pins', 'ignored']) state[key] = new Set(data[key]);
    return state;
}

// Detect accidental damage to a cache or page, including in browsers without secure-context APIs.
function checksum(value) {
    const text = JSON.stringify(value);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
}

async function batches(items, visit, signal) {
    const width = 6;
    const result = [];
    for (let i = 0; i < items.length; i += width) {
        signal?.throwIfAborted();
        result.push(...await Promise.all(items.slice(i, i + width).map(visit)));
    }
    signal?.throwIfAborted();
    return result;
}

function runtime(io, id, seals, checkpoint, opening) {
    const pages = new Map();
    const indexes = new Map();
    const pending = new Map();
    const offset = seals.length * pageSize;
    function shared(key, fetchPage) {
        if (!pending.has(key)) pending.set(key, fetchPage().finally(() => pending.delete(key)));
        return pending.get(key);
    }

    function readPage(start) {
        ensure(start >= 0 && start < offset && start === pageStart(start));
        if (pages.has(start)) {
            const data = pages.get(start);
            pages.delete(start);
            pages.set(start, data);
            return data;
        }
        return shared(start, async () => {
            const data = check(await io.read(history(id, start)), id);
            ensure(data.start === start && data.turns.length === pageSize && checksum(data.turns) === seals[start / pageSize]);
            pages.set(start, data);
            if (pages.size > cacheSize) pages.delete(pages.keys().next().value);
            return data;
        });
    }

    function loadIndex(start, edits = []) {
        const token = JSON.stringify(edits);
        const cache = indexes.get(start);
        if (cache?.token === token) return cache.groups;
        return shared(start + token, () => readIndex(start, edits, token));
    }

    async function readIndex(start, edits, token) {
        const source = seals[start / pageSize];
        let groups;
        if (!edits.length) {
            try {
                const data = check(await io.read(derived(id, start)), id);
                if (data.start === start && data.source === source && data.schema === memoryVersion
                    && data.check === checksum(data.groups)) groups = data.groups;
            } catch (error) {
                console.warn('Eden rebuilding a memory index', error.name);
            }
        }
        if (!groups) {
            const page = await readPage(start);
            groups = indexPage(page.turns, start, new Map(edits));
            if (!edits.length) await cacheIndex(io, id, start, source, groups);
        }
        indexes.set(start, { token, groups });
        return groups;
    }

    return { offset, seals, checkpoint, opening, readPage, loadIndex, indexes };
}

async function cacheIndex(io, id, start, source, groups) {
    const data = { version, id, start, source, schema: memoryVersion, groups, check: checksum(groups) };
    try {
        await io.write(derived(id, start), data);
    } catch (error) {
        // A missing search index is recoverable from the sealed log.
        console.warn('Eden could not cache a memory index', error.name);
    }
}

/**
 * @param {object} save Active save.
 * @param {number[]} ids Absolute turn numbers.
 * @returns {Promise<Map<number, object>>} Only requested source pages are fetched.
 */
export async function readTurns(save, ids) {
    const offset = save.archive?.offset ?? 0;
    const starts = [...new Set(ids.filter(i => i < offset).map(pageStart))];
    const pages = new Map(await batches(starts, async start => [start, await save.archive.readPage(start)]));
    return new Map(ids.map(i => {
        ensure(Number.isSafeInteger(i) && i >= 0 && i < turnCount(save));
        return [i, i < offset ? pages.get(pageStart(i)).turns[i % pageSize] : save.turns[i - offset]];
    }));
}

/**
 * @param {object} save Active adventure.
 * @param {number} [through] Last included turn, zero-based.
 * @returns {Promise<object>} Portable prefix with no handles or derived caches.
 */
export async function materialize(save, through = turnCount(save) - 1) {
    ensure(Number.isSafeInteger(through) && through >= 0 && through < turnCount(save));
    const { archive, ...data } = save;
    const turns = [];
    if (archive) {
        for (let start = 0; start < archive.offset && start <= through; start += pageSize) {
            const page = await archive.readPage(start);
            turns.push(...page.turns.slice(0, through - start + 1));
        }
    }
    return { ...data, turns: turns.concat(save.turns.slice(0, through + 1 - turns.length)) };
}

/**
 * @param {object} save Active adventure.
 * @param {object} state Confirmed state.
 * @param {AbortSignal} [signal] End a warmup when its adventure is closed or replaced.
 * @returns {Promise<object[][]>} Independently scoped memory indexes.
 */
export async function memoryPages(save, state, signal) {
    signal?.throwIfAborted();
    const edits = new Map();
    for (const [id, text] of state.corrections) {
        const start = pageStart(id);
        if (!edits.has(start)) edits.set(start, []);
        edits.get(start).push([id, text]);
    }
    const older = save.archive ? await batches(save.archive.seals.map((_, i) => i * pageSize),
        start => save.archive.loadIndex(start, edits.get(start)), signal) : [];
    return older.concat(activePages(save, state));
}

/**
 * @param {object} save Active adventure.
 * @param {string} input Current input.
 * @param {object} [options] Search preferences.
 * @returns {Promise<object>} Shared evidence across all attempts to fit the context.
 */
export async function prepareMemory(save, input, options) {
    if (!save.archive?.offset) return workingMemory(save, input, options);
    const state = project(save);
    const scene = sceneFor(save.world, state, save.scene);
    const pages = await memoryPages(save, state, options?.signal);
    const selection = selectSources(pages, scene, input, state, { ...options, world: save.world });
    options?.signal?.throwIfAborted();
    const rows = await readTurns(save, selection.ids);
    const memory = sourceEvidence(selection, state, scene, id => rows.get(id));
    return { state, scene, memory };
}

function firstDifference(a, b, before) {
    let first = before;
    for (const id of a) if (id < first && !b.has(id)) first = id;
    for (const id of b) if (id < first && !a.has(id)) first = id;
    return first;
}

// Removing an old reaction changes every later daily cap and relationship decision.
// Walk back to the last compatible snapshot, then replay only the affected suffix.
async function reconcile(save, ignored) {
    const { archive } = save;
    if (!archive.offset) return;
    let checkpoint = archive.checkpoint;
    let start = archive.offset;
    while (start) {
        const first = checkpoint ? firstDifference(checkpoint.ignored, ignored, start) : 0;
        if (first === start) break;
        start = pageStart(first);
        if (!start) break;
        const previous = await archive.readPage(start - pageSize);
        checkpoint = previous.snapshot && previous.check === checksum(previous.snapshot) ? unpack(previous.snapshot) : null;
    }
    for (; start < archive.offset; start += pageSize) {
        const { turns } = await archive.readPage(start);
        checkpoint = project({ ...save, archive: { offset: start, checkpoint }, turns }, start + pageSize - 1, { ignored });
    }
    if (archive.checkpoint !== checkpoint) {
        checkpoint.ignored = new Set([...ignored].filter(i => i < archive.offset));
        archive.checkpoint = checkpoint;
    }
}

async function stagePages(io, save, existing, onProgress) {
    const { id, turns } = save;
    const origin = save.archive?.offset ?? 0;
    const opening = save.archive?.opening ?? turns[0].body;
    const seals = [...(save.archive?.seals ?? [])];
    let archive = save.archive ? { ...save.archive } : runtime(io, id, seals, null, opening);
    let at = 0;
    while (turns.length - at >= pageSize + keepRecent) {
        const start = origin + at;
        const block = turns.slice(at, at + pageSize);
        const part = { ...save, turns: block, archive };
        await reconcile(part, project(part).ignored);
        const checkpoint = project(part);
        const snapshot = pack(checkpoint);
        const source = checksum(block);
        const name = history(id, start);
        const data = { version, id, start, turns: block, snapshot, check: checksum(snapshot) };
        // An interrupted migration can reuse complete staged pages without changing the v1 file.
        const reused = existing.has(name) && JSON.stringify(await io.read(name)) === JSON.stringify(data);
        if (!reused) {
            await io.write(name, data);
            ensure(JSON.stringify(await io.read(name)) === JSON.stringify(data));
            await cacheIndex(io, id, start, source, indexPage(block, start, new Map()));
        }
        seals.push(source);
        const next = runtime(io, id, seals, checkpoint, opening);
        for (const [key, value] of archive.indexes) next.indexes.set(key, value);
        archive = next;
        at += pageSize;
        onProgress?.(at, turns.length);
    }
    const candidate = { ...save, archive, turns: turns.slice(at) };
    await reconcile(candidate, project(candidate).ignored);
    return candidate;
}

/** @param {object} save Active save. @returns {object} Small shelf record, without any dialogue. */
export function shelfEntry(save) {
    const { id, title, revision, updated, parent, world } = save;
    const { time, place, errand } = project(save);
    return {
        version, id, title, revision, updated, parent,
        world: { id: world.id, places: [{ id: place, name: world.places.find(p => p.id === place).name }] },
        recap: { time, place, errand },
    };
}

// A damaged derived checkpoint can be rebuilt. A changed audience or edition must fail closed.
function windowCheck({ turns, scene, seals, semantic }) {
    return checksum([turns, scene, seals, semantic]);
}

async function load(io, card) {
    const { id } = card;
    ensure(uuid.test(id));
    if (card.version === 1) return { ...card, semantic: card.semantic !== false };
    const latest = check(await io.read(head(id)), id);
    const [base, window] = await Promise.all([io.read(edition(id)), io.read(windowName(id, latest.revision))]);
    check(base, id);
    check(window, id);
    ensure(base.check === checksum([base.data, base.opening]) && base.data.world.id === latest.world.id);
    ensure(window.commit === latest.commit && window.revision === latest.revision && window.turns.length > 0
        && window.seals.length * pageSize + window.turns.length === latest.count && window.check === windowCheck(window));
    const valid = window.snapshot && window.snapshotCheck === checksum(window.snapshot);
    const archive = runtime(io, id, window.seals, valid ? unpack(window.snapshot) : null, base.opening);
    const save = {
        ...base.data, version: 1, id, title: latest.title, updated: latest.updated, revision: latest.revision,
        turns: window.turns, scene: window.scene, archive,
        // Earlier windows always serialized false even when the switch was untouched.
        semantic: window.semanticDefault !== true || window.semantic === true,
    };
    if (archive.offset && !valid) {
        console.warn('Eden rebuilding the adventure checkpoint');
        const ignored = new Set();
        for (let i = 0; i < archive.offset; i += pageSize) {
            const page = await archive.readPage(i);
            for (const e of page.turns) if (e.kind === 'correct') {
                if (e.ignoreReaction) ignored.add(e.target);
                else ignored.delete(e.target);
            }
        }
        await reconcile(save, ignored);
        await reconcile(save, project(save).ignored);
    }
    return save;
}

async function commit(io, data, verify, onProgress) {
    const { id, revision } = data;
    ensure(uuid.test(id) && data.turns.length > 0);
    if (!attempts.has(data)) attempts.set(data, newId());
    const token = attempts.get(data);
    const names = new Set(data.archive ? [] : await io.list('eden-voyage-'));
    const current = data.archive || names.has(head(id)) ? check(await io.read(head(id)), id) : null;
    if (current?.commit === token) return load(io, current);
    const old = !current && names.has(legacy(id)) ? await io.read(legacy(id)) : null;
    if ((current?.revision ?? old?.revision ?? 0) !== revision || Boolean(current) !== Boolean(data.archive)) {
        throw new DOMException('Adventure revision conflict', 'InvalidStateError');
    }
    if (!current) {
        if (old) for (const name of await io.list(`eden-turns-${id}-`)) names.add(name);
        const rest = { ...data };
        for (const key of ['turns', 'scene', 'archive', 'semantic']) delete rest[key];
        const base = { version, id, data: rest, opening: data.turns[0].body };
        base.check = checksum([rest, base.opening]);
        await io.write(edition(id), base);
        ensure(JSON.stringify(await io.read(edition(id))) === JSON.stringify(base));
    }
    const save = await stagePages(io, data, names, onProgress);
    // Portable backups omit preferences. Apply the local default on first save.
    save.semantic ??= true;
    save.revision++;
    save.updated = Date.now();
    const snapshot = save.archive.checkpoint ? pack(save.archive.checkpoint) : null;
    const tail = {
        version, id, revision: save.revision, commit: token, scene: save.scene, semantic: save.semantic === true, semanticDefault: true,
        turns: save.turns, seals: save.archive.seals, snapshot, snapshotCheck: checksum(snapshot),
    };
    tail.check = windowCheck(tail);
    const name = windowName(id, save.revision);
    await io.write(name, tail);
    ensure(JSON.stringify(await io.read(name)) === JSON.stringify(tail));
    if (!current) {
        onProgress?.(data.turns.length, data.turns.length);
        const full = await materialize(save);
        ensure(JSON.stringify(full.turns) === JSON.stringify(data.turns));
        ensure(JSON.stringify(pack(project(save))) === JSON.stringify(pack(project(data))));
        if (old) await verify(full);
    }
    // Publish last. Until this atomic upload succeeds the old head points at the other slot.
    const card = { ...shelfEntry(save), commit: token, count: turnCount(save) };
    await io.write(head(id), card);
    return save;
}

/**
 * Use the profile's existing atomic file service. A reader never needs to scan the entire library.
 * @param {object} io List, read and write profile files.
 * @param {(save: object) => Promise<void>} verify Validate a portable round trip before switching old saves.
 * @returns {object} Archive operations.
 */
export function adventureStore(io, verify) {
    return {
        async list(names) {
            const cards = new Map();
            for (const name of names) {
                const match = name.match(/^eden-voyage-v([12])-([0-9a-f-]{36})\.json$/);
                if (!match || !uuid.test(match[2])) continue;
                if (!cards.has(match[2]) || match[1] === '2') cards.set(match[2], name);
            }
            const results = await batches([...cards], async ([id, name]) => {
                try {
                    const value = await io.read(name);
                    ensure(value.id === id && value.world?.places?.length);
                    if (name === legacy(id)) ensure(value.version === 1 && value.turns?.length);
                    else ensure(value.version === version && value.recap && value.commit);
                    return value;
                } catch (error) {
                    console.warn('Eden could not load an adventure', error.name);
                    return null;
                }
            });
            const saved = results.filter(Boolean).sort((a, b) => b.updated - a.updated);
            return { saved, unreadable: results.length - saved.length };
        },
        load: card => load(io, card),
        save: (data, { onProgress } = {}) => commit(io, data, verify, onProgress),
    };
}
