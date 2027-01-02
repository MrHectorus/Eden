import { memoryPages, readTurns } from './archive.js';
import { perceived, project, recollection, sceneFor, turnCount } from './engine.js';
import { memoryVersion } from './memory.js';

const embeddingBatch = 16;
const queryTimeout = 1500;
const searchLimit = 6;
const similarityThreshold = 0.28;

// Use the local model in the user's own SillyTavern server. Never inherit a hosted vector provider.
async function vectorRequest(method, body, signal) {
    const response = await fetch('/api/vector/' + method, {
        method: 'POST', signal,
        headers: SillyTavern.getContext().getRequestHeaders(),
        body: JSON.stringify({ ...body, source: 'transformers' }),
    });
    if (!response.ok) throw new Error('Local vector service unavailable');
    if (method === 'list' || method === 'query-multi') return response.json();
}

function partitions(save, pages, state, scene, hash) {
    const result = new Map();
    const last = turnCount(save) - 1;
    for (const group of pages.flat()) {
        if (!perceived(group, scene)) continue;
        const key = hash(JSON.stringify([group.mode, [...group.audience].sort()]));
        const name = `eden-memory-${memoryVersion}-${save.id}-${key}`;
        if (!result.has(name)) result.set(name, new Map());
        const ids = result.get(name);
        // Keep tracked facts, scene anchors and explicitly pinned evidence. A retry can still replace the last reply.
        const sources = new Set(group.priority.flat());
        for (const section of group.scenes) sources.add(section.start);
        if (state.pins.size) for (const id of group.ids) if (state.pins.has(id)) sources.add(id);
        for (const id of sources) {
            if (id === last && save.turns.at(-1).kind === 'reply') continue;
            const key = hash(JSON.stringify([id, state.corrections.get(id)]));
            ids.set(key, id);
        }
    }
    return result;
}

function viewKey(scene) {
    return JSON.stringify([scene.mode, scene.audience]);
}

/**
 * Each reader owns a cancellable queue. Search is allowed only after stale vectors have been removed.
 * @param {(text: string) => number} hash Stable hash for local collection and item IDs.
 * @param {Function} [request] Profile-scoped vector client.
 * @returns {object} Background indexer, optional search and cleanup.
 */
export function semanticSearch(hash, request = vectorRequest) {
    let current, queue = Promise.resolve();
    function stop() {
        current?.abort.abort();
        current = null;
    }

    async function update(job, save) {
        const { signal } = job.abort;
        signal.throwIfAborted();
        const state = project(save);
        const pages = await memoryPages(save, state, signal);
        signal.throwIfAborted();
        if (!save.semantic) return;
        const groups = partitions(save, pages, state, job.scene, hash);
        for (const [collectionId, ids] of groups) {
            signal.throwIfAborted();
            const known = new Set(await request('list', { collectionId }, signal));
            signal.throwIfAborted();
            const stale = [...known].filter(key => !ids.has(key));
            if (stale.length) await request('delete', { collectionId, hashes: stale }, signal);
            signal.throwIfAborted();
            job.ready.set(collectionId, ids);
            const missing = [...ids].filter(([key]) => !known.has(key)).reverse();
            for (let i = 0; i < missing.length; i += embeddingBatch) {
                signal.throwIfAborted();
                const batch = missing.slice(i, i + embeddingBatch);
                const rows = await readTurns(save, batch.map(([, id]) => id));
                const items = [];
                for (const [key, index] of batch) {
                    const raw = rows.get(index);
                    if (!perceived(raw, job.scene)) continue;
                    const e = recollection(raw, index, state.corrections);
                    if (!e) continue;
                    const text = [...new Set([e.topic, e.input, e.body, e.fact].filter(Boolean))].join('\n');
                    if (text) items.push({ hash: key, index, text });
                }
                signal.throwIfAborted();
                if (items.length) await request('insert', { collectionId, items }, signal);
            }
        }
    }

    function start(save, onFailure) {
        stop();
        if (!save.semantic && (!save.archive?.offset || save.archive.indexes.size === save.archive.seals.length)) return Promise.resolve();
        const job = { save, scene: sceneFor(save.world, project(save), save.scene), abort: new AbortController(), ready: new Map() };
        current = job;
        queue = queue.then(() => update(job, save)).catch(error => {
            if (job.abort.signal.aborted) return;
            job.ready.clear();
            console.warn('Eden background recall unavailable', error.name);
            onFailure?.(error);
        });
        return queue;
    }

    async function search(save, input, signal) {
        const job = current;
        if (!job || !save.semantic || !job.ready.size || !input.trim() || save.turns !== job.save.turns
            || save.id !== job.save.id || save.revision !== job.save.revision || viewKey(save.scene) !== viewKey(job.scene)) return [];
        const requestSignal = AbortSignal.any
            ? AbortSignal.any([signal, job.abort.signal, AbortSignal.timeout(queryTimeout)]) : signal;
        try {
            const response = await request('query-multi', {
                collectionIds: [...job.ready.keys()], searchText: input, topK: searchLimit, threshold: similarityThreshold,
            }, requestSignal);
            signal.throwIfAborted();
            if (job !== current) return [];
            const ids = [];
            for (const [name, result] of Object.entries(response)) {
                const expected = job.ready.get(name);
                if (!expected) continue;
                for (const item of result.metadata) {
                    if (expected.get(item.hash) === item.index && Number.isSafeInteger(item.index)) ids.push(item.index);
                }
            }
            return ids.slice(0, searchLimit);
        } catch (error) {
            signal.throwIfAborted();
            if (!job.abort.signal.aborted) console.warn('Eden falling back to local word search', error.name);
            return [];
        }
    }

    return { start, search, stop };
}
