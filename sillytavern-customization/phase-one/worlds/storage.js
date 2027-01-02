import { t } from '/scripts/i18n.js';
import { library } from './library.js';
import { adventureStore } from './archive.js';
import { makeBackup, restoreBackup } from './backup.js';
import { project } from './engine.js';

const atlasName = 'eden-atlas-v1.json';
const extraName = 'eden-world-extra-v1.json';

async function files(method, params) {
    const response = await fetch(`/api/files/${method}`, {
        method: 'POST',
        headers: SillyTavern.getContext().getRequestHeaders(),
        body: JSON.stringify(params),
    });
    if (!response.ok) throw new Error(t`Eden couldn’t access the files in this profile. Check the server and try again.`);
    return response.json();
}

async function read(name, version = 1) {
    const response = await fetch(`/user/files/${encodeURIComponent(name)}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(t`Eden couldn’t load this file. Check your connection and try again.`);
    const data = await response.json();
    if (data.version !== version) throw new Error(t`This file needs a different version of Eden Worlds.`);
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

async function catalog() {
    const url = name => 'user/files/' + name;
    const verified = await files('verify', { urls: [url(atlasName), url(extraName)] });
    if ([atlasName, extraName].some(name => typeof verified[url(name)] !== 'boolean')) {
        throw new Error(t`Eden couldn’t access the files in this profile. Check the server and try again.`);
    }
    const [atlas, extra] = await Promise.all([
        verified[url(atlasName)] ? read(atlasName) : { version: 1, revision: 0, worlds: [], additions: [] },
        verified[url(extraName)] ? read(extraName) : undefined,
    ]);
    return { atlas, extra, worlds: library(atlas, extra) };
}

/** @returns {Promise<object[]>} Profile worlds without opening any adventure saves. */
export async function loadWorldCatalog() {
    return (await catalog()).worlds;
}

const adventures = adventureStore({
    list: prefix => files('list', { prefix }),
    read: name => read(name, name.startsWith('eden-voyage-v1-') ? 1 : 2),
    write: (name, data) => files('upload', { name, data: encode(data) }),
}, async save => {
    const restored = restoreBackup(await makeBackup(save));
    const state = data => JSON.stringify(project(data), (_, item) => item instanceof Map || item instanceof Set ? [...item] : item);
    if (state(save) !== state(restored)) throw new Error(t`Could not verify the adventure backup.`);
});

/** @returns {Promise<object>} Library with shelf entries and unconverted legacy saves. */
export async function loadLibrary() {
    const [library, saves] = await Promise.all([
        catalog(), files('list', { prefix: 'eden-voyage-' }).then(names => adventures.list(names)),
    ]);
    return { ...library, ...saves };
}

/** @param {object} entry Shelf entry. @returns {Promise<object>} Adventure with its active window. */
export const openAdventure = entry => adventures.load(entry);

/**
 * @param {object} save Candidate adventure.
 * @param {object} [options] Progress updates while preparing a large history.
 * @returns {Promise<object>} Committed snapshot.
 */
export async function saveAdventure(save, options) {
    const commit = () => adventures.save(save, options);
    try {
        return await (navigator.locks ? navigator.locks.request(`eden-voyage-v1-${save.id}.json`, commit) : commit());
    } catch (error) {
        if (error.name === 'InvalidStateError') throw new DOMException(t`This file changed elsewhere. Reload Worlds to use the latest version.`, error.name);
        console.error('Eden adventure write failed', error);
        if (!save.archive && save.revision > 0) throw new Error(t`Could not update this adventure. The original save is intact. Check the connection, storage and portrait files.`);
        throw new Error(t`Could not save the adventure. Check the connection and available storage.`);
    }
}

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
