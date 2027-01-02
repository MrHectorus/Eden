import { describe, expect, jest, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { adventureStore, materialize, memoryPages, prepareMemory, readTurns } from '../sillytavern-customization/phase-one/worlds/archive.js';
import { backupBlob, makeBackup, readBackup, restoreBackup } from '../sillytavern-customization/phase-one/worlds/backup.js';
import { append, branch, createAdventure, project, turnCount } from '../sillytavern-customization/phase-one/worlds/engine.js';
import { quay } from '../sillytavern-customization/phase-one/worlds/quay.js';
import { worldDraft } from '../sillytavern-customization/phase-one/worlds/library.js';
import { buildMessages } from '../sillytavern-customization/phase-one/worlds/story.js';

global.crypto ??= webcrypto;
jest.setTimeout(20000);
const fresh = () => createAdventure(quay, { title: 'Voyage', name: 'Tester', place: 'pier', focus: 'ines', premise: quay.premise, persona: '', era: '' });
const turn = (input, extra = {}) => ({ kind: 'reply', speaker: 'ines', time: 540, place: 'pier', mode: 'private', audience: ['ines'], input, body: 'Of course.', ...extra });
const long = (length = 850) => {
    const save = fresh();
    save.turns.push(turn('The Ivory vault key is cobalt.', { reaction: 'reliable', category: 'secret', fact: 'The vault has a key.' }));
    while (save.turns.length < length) save.turns.push(turn('How are you? ' + save.turns.length));
    return save;
};
const correction = (target, body, ignoreReaction = true) => ({ kind: 'correct', time: 540, place: 'pier', mode: 'journal', audience: [], target, body, ignoreReaction });
const prompt = async (save, input) => JSON.stringify(buildMessages(save, input, undefined, 0, { prepared: await prepareMemory(save, input) }));

function fixture() {
    const files = new Map(), reads = [], writes = [];
    const io = {
        list: async prefix => [...files.keys()].filter(name => name.startsWith(prefix)),
        read: async name => {
            reads.push(name);
            if (!files.has(name)) throw new Error('Missing file');
            return JSON.parse(files.get(name));
        },
        write: async (name, data) => {
            writes.push(name);
            if (name.startsWith(io.fail)) throw new Error('No space');
            files.set(name, JSON.stringify(data));
            if (name.startsWith(io.lost)) throw new Error('Response lost');
        },
    };
    const verify = async save => {
        if (io.badBackup) throw new Error('Bad backup');
        expect(project(restoreBackup(await makeBackup(save)))).toEqual(project(save));
    };
    const store = adventureStore(io, verify);
    const list = () => store.list([...files.keys()]);
    const load = async () => store.load((await list()).saved[0]);
    return { store, io, reads, writes, files, load, list };
}

describe('Profile archives', () => {
    test('new, legacy and imported adventures start with local search enabled', async () => {
        const { store } = fixture();
        const save = fresh();
        expect(save.semantic).toBe(true);
        delete save.semantic;
        expect((await store.load(save)).semantic).toBe(true);
        const imported = restoreBackup(await makeBackup(save));
        expect((await store.save(imported)).semantic).toBe(true);
    });

    test('upgrades the old automatic false once and remembers a subsequent opt-out', async () => {
        const { store, files, load } = fixture();
        await store.save({ ...fresh(), semantic: false });
        const name = [...files.keys()].find(key => key.startsWith('eden-window-'));
        const previous = JSON.parse(files.get(name));
        delete previous.semanticDefault;
        files.set(name, JSON.stringify(previous));
        const upgraded = await load();
        expect(upgraded.semantic).toBe(true);
        await store.save({ ...upgraded, semantic: false });
        const disabled = await load();
        expect(disabled.semantic).toBe(false);
        expect(branch(await materialize(disabled), 0, 'Another road').semantic).toBe(false);
        await store.save(append(disabled, turn('Still off')));
        expect((await load()).semantic).toBe(false);
    });

    test('library metadata, resume, append, recall and a prefix branch read only required pages', async () => {
        const { store, reads, writes, load, list } = fixture();
        const original = long();
        await store.save(original);
        reads.length = 0;
        const shelf = await list();
        expect(reads).toEqual(['eden-voyage-v2-' + original.id + '.json']);
        expect(shelf.saved[0].turns).toBeUndefined();
        let save = await load();
        expect(reads.some(name => name.startsWith('eden-turns-'))).toBe(false);
        expect(save.turns.length).toBeLessThan(320);
        expect(project(save)).toEqual(project(original));
        expect(turnCount(save)).toBe(850);
        writes.length = 0;
        save = await store.save(append(save, turn('Hello again.')));
        expect(writes).toHaveLength(2);
        expect(writes[0]).toMatch(/^eden-window-/);
        expect(writes[1]).toMatch(/^eden-voyage-/);
        expect(await prompt(save, 'What color is the vault key?')).toContain('cobalt');
        expect(await prompt({ ...save, scene: { mode: 'world' } }, 'What color is the vault key?')).not.toContain('cobalt');
        expect((await readTurns(save, [0, 256, 511, 512, 800])).get(511)).toEqual(original.turns[511]);
        expect((await materialize(save)).turns.slice(0, -1)).toEqual(original.turns);
        const child = await store.save(branch(await materialize(save, 0), 0, 'Rewind'));
        expect(await prompt(child, 'What color is the vault key?')).not.toContain('cobalt');
        expect(turnCount(child)).toBe(1);
        expect((await list()).saved).toHaveLength(2);
    });

    test('editing sealed reactions and correcting them again has the same result as a full replay', async () => {
        const { store, load } = fixture();
        const source = long();
        const saved = await store.save(source);
        const edit = correction(1, 'The pass is now amber.');
        const changed = await store.save(append(saved, edit));
        expect(project(changed)).toEqual(project(append(source, edit)));
        const recalled = await prompt(await load(), 'The vault key and the pass?');
        expect(recalled).not.toContain('cobalt');
        expect(recalled).toContain('amber');
        const restore = correction(1, '', false);
        const again = await store.save(append(changed, restore));
        expect(project(again)).toEqual(project(append(append(source, edit), restore)));
        expect(await prompt(again, 'The vault key and the pass?')).not.toMatch(/cobalt|amber/);
        expect((await materialize(again)).turns[1].input).toContain('cobalt');
        expect(await prompt(saved, 'The vault key?')).toContain('cobalt');
    });

    test('a partial seal never replaces the published window, retries are idempotent and stale writers fail', async () => {
        const { store, io, load } = fixture();
        const original = await store.save(long(319));
        const pending = append(original, turn('A new turn'));
        io.fail = 'eden-voyage-';
        await expect(store.save(pending)).rejects.toThrow('No space');
        expect(turnCount(await load())).toBe(319);
        io.fail = null;
        io.lost = 'eden-voyage-';
        await expect(store.save(pending)).rejects.toThrow('Response lost');
        io.lost = null;
        const done = await store.save(pending);
        expect(turnCount(done)).toBe(320);
        expect(done.revision).toBe(2);
        await expect(store.save(append(original, turn('Other tab')))).rejects.toMatchObject({ name: 'InvalidStateError' });
        expect(turnCount(await load())).toBe(320);
    });

    test('legacy migration verifies recovery, preserves unknown fields and resumes after interruption', async () => {
        const { store, io, load, list, writes, files } = fixture();
        const original = { ...long(), revision: 12, extra: { unknown: 42 } };
        const old = 'eden-voyage-v1-' + original.id + '.json';
        files.set(old, JSON.stringify(original));
        io.badBackup = true;
        await expect(store.save(append(await load(), turn('First attempt')))).rejects.toThrow('Bad backup');
        expect(await load()).toEqual(original);
        io.badBackup = false;
        writes.length = 0;
        await store.save(append(await load(), turn('Second attempt')));
        expect(writes.some(name => name.startsWith('eden-turns-'))).toBe(false);
        const loaded = await load();
        expect(loaded.revision).toBe(13);
        expect(loaded.extra).toEqual({ unknown: 42 });
        expect(loaded.turns.at(-1).input).toBe('Second attempt');
        expect(files.get(old)).toBe(JSON.stringify(original));
        expect((await list()).saved).toHaveLength(1);
    });

    test('corrupt derived state is recoverable, corrupt source events fail closed', async () => {
        const { store, load, files } = fixture();
        const original = long(320);
        await store.save(original);
        const file = prefix => [...files.keys()].find(name => name.startsWith(prefix));
        files.delete(file('eden-index-'));
        const window = file('eden-window-');
        const data = JSON.parse(files.get(window));
        data.snapshot.coins = 900;
        files.set(window, JSON.stringify(data));
        const rebuilt = await load();
        expect(project(rebuilt)).toEqual(project(original));
        expect(await prompt(rebuilt, 'Vault key?')).toContain('cobalt');
        const turns = file('eden-turns-');
        files.set(turns, files.get(turns).replace('cobalt', 'indigo'));
        await expect(load()).rejects.toThrow('Invalid adventure archive');
    });
});

function* replayBatches() {
    let seed = 19365;
    const random = maximum => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed % maximum;
    };
    let time = 540, id = 1;
    const targets = [];
    for (let batch = 0; batch < 12; batch++) {
        const delta = [];
        for (let i = 0; i < 258; i++, id++) {
            if (targets.length && i % 9 === 0) {
                const target = targets[random(targets.length)];
                const event = correction(target, i % 4 ? '' : 'Changed ' + id, Boolean(random(5)));
                if (i % 7 === 0) Object.assign(event, { kind: 'pin', pinned: Boolean(random(2)) });
                delta.push({ ...event, time });
            } else {
                const minutes = random(48);
                const reaction = ['kind', 'reliable', 'refused', 'pushy', 'capable', 'playful'][random(6)];
                delta.push(turn('Line ' + id, { time, reaction, effects: { minutes, coins: random(5) - 2, bounty: random(3) } }));
                time += minutes;
                targets.push(id);
            }
        }
        yield { delta, through: random(id) };
    }
}

describe('Archive invariants across restarts', () => {
    test('mixed edits, reversals, pins and day changes give the same projection across page boundaries', async () => {
        const { store, load } = fixture();
        const full = fresh();
        let save = await store.save(full);
        for (const { delta, through } of replayBatches()) {
            full.turns.push(...delta);
            save = await store.save({ ...save, turns: save.turns.concat(delta) });
            const expected = project(full);
            expect(project(save)).toEqual(expected);
            save = await load();
            expect(project(save)).toEqual(expected);
            expect(project(await materialize(save, through))).toEqual(project(full, through));
        }
        const backup = await backupBlob(save);
        const copy = await readBackup(backup);
        expect(project(copy)).toEqual(project(full));
        expect(turnCount(copy)).toBe(full.turns.length);
    });

    test('warming and retrieving the same archived page share pending reads', async () => {
        const { store, load, io, reads } = fixture();
        await store.save(long(2000));
        const save = await load();
        const state = project(save);
        reads.length = 0;
        await Promise.all([memoryPages(save, state), memoryPages(save, state)]);
        expect(reads.length).toBe(save.archive.seals.length);
        reads.length = 0;
        await Promise.all([readTurns(save, [1, 2]), readTurns(save, [4])]);
        expect(reads.length).toBe(1);
        io.list = () => { throw new Error('Normal save must not list files'); };
        expect(turnCount(await store.save(append(save, turn('Next'))))).toBe(2001);
    });

    test('an aborted background warmup stops loading pages without disturbing live searches', async () => {
        const { store, io, reads, load } = fixture();
        await store.save(long(3500));
        const save = await load();
        const controller = new AbortController();
        const read = io.read;
        io.read = async name => {
            controller.abort();
            return read(name);
        };
        reads.length = 0;
        await expect(memoryPages(save, project(save), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
        expect(reads.length).toBeLessThan(save.archive.seals.length);
        expect(await prompt(save, 'The vault key?')).toContain('cobalt');
    });

    test('a damaged cast snapshot or an altered audience cannot silently change who receives evidence', async () => {
        const { store, files, load } = fixture();
        await store.save(long());
        const corrupt = async (prefix, mutate) => {
            const name = [...files.keys()].find(name => name.startsWith(prefix));
            const raw = files.get(name);
            const data = JSON.parse(raw);
            mutate(data);
            files.set(name, JSON.stringify(data));
            await expect(load()).rejects.toThrow('Invalid adventure archive');
            files.set(name, raw);
        };
        await corrupt('eden-edition-', data => data.data.world.cast[0].name = 'Mislabeled');
        await corrupt('eden-window-', data => data.scene = { mode: 'world', audience: [] });
        await corrupt('eden-window-', data => data.seals[0]++);
        await corrupt('eden-window-', data => data.turns[1].input = 'Different');
    });
});

describe('Portable backups', () => {
    const paged = text => ({ size: 33e6, stream: () => new Blob([text]).stream(), text: async () => text });

    test('paged exports validate separators, page order, final delimiter, UTF-8 and trusted fields', async () => {
        const original = long(320);
        original.turns[1].body = '青松桥 — åttonde 🔑';
        original.semantic = true;
        const text = await (await backupBlob(original)).text();
        const restored = await readBackup(paged(text));
        expect(restored.id).not.toBe(original.id);
        expect(restored.semantic).toBeUndefined();
        expect(restored.turns[1].body).toBe(original.turns[1].body);
        const [header, first, last, footer] = text.split('\n');
        for (const lines of [
            [header, first.slice(0, -1), last, footer],
            [header, first, last + ',', footer],
            [header, first, footer],
            [header, first, last],
            [header, last, first, footer],
        ]) await expect(readBackup(paged(lines.join('\n')))).rejects.toThrow();
        expect((await readBackup(paged(JSON.stringify(await makeBackup(original))))).turns).toHaveLength(320);
    });

    test('branch ancestry survives export without activating the old timeline or importing settings', async () => {
        const parent = long(900);
        const child = branch(parent, 389, 'Past');
        const backup = await makeBackup(child);
        backup.data.semantic = true;
        const restored = restoreBackup(backup);
        expect(restored.parent).toEqual({ id: parent.id, through: 389 });
        expect(restored.id).not.toBe(child.id);
        expect(restored.semantic).toBeUndefined();
        expect(turnCount(restored)).toBe(390);
        backup.data.parent = { id: '../../other', through: 50000 };
        expect(restoreBackup(backup).parent).toBeUndefined();
    });
});

describe('The day 47 farewell in WORLD_MEMORY.md', () => {
    test('the original gift, changed ownership, a retelling and a rewind after 20,000 exchanges', async () => {
        const { store, load } = fixture();
        const world = worldDraft({
            title: 'The northern gate', places: [{ id: 'gate', name: 'North Gate' }],
            cast: [{ id: 'elara', name: 'Elara' }, { id: 'ivo', name: 'Ivo' }, { id: 'ren', name: 'Ren' }],
        });
        const source = createAdventure(world, { place: 'gate', title: 'Farewell', name: 'Sam', premise: 'Winter.', focus: 'elara' });
        source.turns.push({ kind: 'action', time: 540, place: 'gate', mode: 'journal', audience: [], body: 'Time passes.', effects: { minutes: 46 * 1440 } });
        const event = { place: 'gate', time: 46 * 1440 + 540, mode: 'private', audience: ['elara'] };
        source.turns.push({ ...event, kind: 'reply', speaker: 'elara', input: 'Before you go…',
            body: 'I give you my mother’s silver pendant as a farewell gift before I leave for war.' });
        const ownership = { ...event, kind: 'note', topic: 'Owner of the pendant', standing: 'current' };
        source.turns.push({ ...ownership, body: 'Sam owns it.', fact: 'Sam owns it.' });
        const retelling = 'I received a trinket.';
        source.turns.push({ ...event, kind: 'account', target: 2, source: 'claim', audience: ['ivo'], body: retelling, fact: retelling });
        for (let n = 0; n < 20000; n++) {
            source.turns.push({ ...event, kind: 'reply', speaker: 'elara', input: 'I look up. ' + n, body: 'Clouds cross the sky.' });
        }
        source.turns.push({ ...ownership, body: 'Sold to the jeweler.', fact: 'Sold to the jeweler.' });
        await store.save(source);
        const save = await load();
        const callback = 'I reach beneath my shirt and pull out the little thing you gave me before you left.';
        const recalled = await prepareMemory(save, callback);
        const text = buildMessages(save, callback, undefined, 14000, { prepared: recalled })[0].content;
        expect(text).toContain('mother’s silver pendant');
        expect(text).toContain('leave for war');
        expect(text).toContain('Sold to the jeweler');
        expect(text).not.toContain('Sam owns it.');
        expect(text).toContain('"day":47');
        const privateScene = speaker => ({ ...save, scene: { mode: 'private', speaker } });
        const rumor = await prompt(privateScene('ivo'), 'What did I receive?');
        expect(rumor).toContain(retelling);
        expect(rumor).toContain('unverified');
        expect(rumor).not.toMatch(/pendant|jeweler|war/);
        const unknown = await prompt(privateScene('ren'), callback);
        expect(unknown).not.toMatch(/trinket|pendant|jeweler|war/);
        const group = await prompt({ ...save, scene: { mode: 'group', speaker: 'elara', audience: ['elara', 'ivo'] } }, callback);
        expect(group).not.toMatch(/trinket|pendant|jeweler|war/);
        const past = branch(await materialize(save, 1), 1, 'Before the farewell');
        expect(await prompt(past, callback)).not.toMatch(/trinket|pendant|jeweler|war/);
    });
});
