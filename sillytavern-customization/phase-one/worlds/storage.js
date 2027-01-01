import { t } from '/scripts/i18n.js';
import { library } from './library.js';

const atlasName = 'eden-atlas-v1.json';
const extraName = 'eden-world-extra-v1.json';
const voyageFile = id => `eden-voyage-v1-${id}.json`;
const voyages = /^eden-voyage-v1-[0-9a-f-]{36}\.json$/;

async function files(method, params) {
    const response = await fetch(`/api/files/${method}`, {
        method: 'POST',
        headers: SillyTavern.getContext().getRequestHeaders(),
        body: JSON.stringify(params),
    });
    if (!response.ok) throw new Error(t`Eden couldn’t access the files in this profile. Check the server and try again.`);
    return response.json();
}

async function read(name) {
    const response = await fetch(`/user/files/${encodeURIComponent(name)}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(t`Eden couldn’t load this file. Check your connection and try again.`);
    const data = await response.json();
    if (data.version !== 1) throw new Error(t`This file needs a different version of Eden Worlds.`);
    return data;
}

function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
}

async function write(name, data) {
    async function commit() {
        const exists = (await files('list', { prefix: name })).includes(name);
        const current = exists ? await read(name) : null;
        const revision = current?.revision ?? 0;
        if (revision !== data.revision) {
            // A lost response can follow a successful disk write. Retrying the identical turn is safe.
            const retry = { ...data, updated: current?.updated, revision };
            if (current && JSON.stringify(retry) === JSON.stringify(current)) return current;
            throw new DOMException(t`This file changed elsewhere. Reload Worlds to use the latest version.`, 'InvalidStateError');
        }
        const next = { ...data, updated: Date.now(), revision: revision + 1 };
        await files('upload', { name, data: encode(next) });
        return next;
    }
    return navigator.locks ? navigator.locks.request(name, commit) : commit();
}

/** @returns {Promise<object>} Profile library and adventure snapshots. */
export async function loadLibrary() {
    const names = await files('list', { prefix: 'eden-' });
    const [atlas, extra] = await Promise.all([
        names.includes(atlasName) ? read(atlasName) : { version: 1, revision: 0, worlds: [], additions: [] },
        names.includes(extraName) ? read(extraName) : undefined,
    ]);
    const results = await Promise.allSettled(names.filter(name => voyages.test(name)).map(async name => {
        const save = await read(name);
        if (voyageFile(save.id) !== name || !save.turns?.length || !save.world?.places?.length) throw new TypeError('voyage');
        return save;
    }));
    const saved = results.filter(r => r.status === 'fulfilled').map(r => r.value).sort((a, b) => b.updated - a.updated);
    return { atlas, extra, worlds: library(atlas, extra), saved, unreadable: results.length - saved.length };
}

/** @param {object} save Candidate adventure. @returns {Promise<object>} Committed snapshot. */
export const saveAdventure = save => write(voyageFile(save.id), save);

/**
 * Validate the complete library before publishing its manifest. Original cards and lore are untouched.
 * @param {object} current Current library.
 * @param {object} atlas Reviewed catalog.
 * @param {Map<string, string>} portraits JPEGs keyed by the new member's ID.
 * @returns {Promise<object>}
 */
export async function saveLibrary(current, atlas, portraits) {
    const worlds = library(atlas, current.extra);
    for (const [id, data] of portraits) {
        const name = `eden-portrait-${id}.jpg`;
        await files('upload', { name, data });
    }
    return { ...current, worlds, atlas: await write(atlasName, atlas) };
}
