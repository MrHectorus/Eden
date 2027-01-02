import { describe, expect, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { append, branch, createAdventure, project } from '../sillytavern-customization/phase-one/worlds/engine.js';
import { activePages, chronicle, workingMemory } from '../sillytavern-customization/phase-one/worlds/memory.js';
import { quay } from '../sillytavern-customization/phase-one/worlds/quay.js';
import { buildMessages } from '../sillytavern-customization/phase-one/worlds/story.js';
import { fitStory, fitsContext, formattedPrompt } from '../sillytavern-customization/phase-one/worlds/context.js';
import { semanticSearch } from '../sillytavern-customization/phase-one/worlds/semantic.js';
import { trackedReply } from '../sillytavern-customization/phase-one/worlds/tracking.js';
import { makeBackup, restoreBackup } from '../sillytavern-customization/phase-one/worlds/backup.js';

global.crypto ??= webcrypto;
const fresh = () => createAdventure(quay, { title: 'Voyage', name: 'Tester', place: 'pier', focus: 'ines', premise: quay.premise, persona: '', era: '' });
const turn = (body, extra = {}) => ({ kind: 'reply', speaker: 'ines', time: 540, place: 'pier', mode: 'private', audience: ['ines'], body, ...extra });

describe('Long-running requests', () => {
    for (const api of ['openai', 'textgenerationwebui', 'kobold']) test(`counts the formatted ${api} packet and preserves the current message`, async () => {
        const save = fresh();
        const input = 'Hello, 船長. ' + '⛵'.repeat(43) + ' Do you still have it?';
        const budget = { api, count: text => Promise.resolve(Buffer.byteLength(text)), context: 1536, reply: 320 };
        const assemble = limits => buildMessages(save, input, undefined, limits.history, { limits });
        const packet = await fitStory(assemble, budget);
        expect(packet.at(-1)).toEqual({ role: 'user', content: input });
        expect(await fitsContext(packet, budget)).toBe(true);
        expect(Buffer.byteLength(formattedPrompt(packet, api))).toBeLessThan(1216);
        expect(await fitStory(assemble, { ...budget, context: 400 })).toBeNull();
        expect(await fitStory(assemble, { ...budget, count: () => 0 })).toBeNull();
        expect(await fitStory(assemble, { ...budget, context: 64000, count: () => 65000 })).toBeNull();
        expect(await fitsContext(packet, { ...budget, reply: 1536 })).toBe(false);
    });

    test('raw generation escapes imported macros, stop interrupts tokenization', async () => {
        const packet = [{ role: 'user', content: '{{user}} <char>' }];
        expect(formattedPrompt(packet, 'kobold')).not.toMatch(/{{|<char>/);
        const controller = new AbortController();
        await expect(fitsContext(packet, { context: 4096, reply: 256, signal: controller.signal, count: () => {
            controller.abort();
            return 10;
        } })).rejects.toMatchObject({ name: 'AbortError' });
    });

    test('milestones cannot consume the entire request, even with no recent dialogue', () => {
        let save = fresh();
        for (let i = 0; i < 500; i++) {
            const fact = 'Receipt ' + i + ' ' + 'detail '.repeat(40);
            save = append(save, turn(fact, { kind: 'action', fact, milestone: true }));
        }
        const messages = buildMessages(save, 'Show me receipt 217.', undefined, 0);
        expect(messages[0].content.length).toBeLessThan(12000);
        expect(messages[0].content).toContain('Receipt 217 ');
        expect(messages[0].content).toContain('Receipt 499 ');
    });

    test('a narrow window can keep a single relevant line without overflowing or changing the new message', async () => {
        const save = append(fresh(), turn('The telescope belongs to Amaya.', { input: 'Whose telescope?' }));
        for (let i = 0; i < 50; i++) save.turns.push(turn('The wind is rising. '.repeat(60), { input: 'Look around.' }));
        const input = 'Whose telescope is it?';
        const prepared = workingMemory(save, input);
        const budget = { api: 'openai', context: 1200, reply: 240, count: text => Buffer.byteLength(text) };
        const packet = await fitStory(limits => buildMessages(save, input, undefined, limits.history, { prepared, limits }), budget);
        expect(await fitsContext(packet, budget)).toBe(true);
        expect(packet.at(-1).content).toBe(input);
        expect(JSON.stringify(packet)).toContain('Amaya');
    });

    test('an excerpt reaches late evidence when the recent copy of a reply is clipped', () => {
        const save = append(fresh(), turn('Ordinary chatter. '.repeat(1400) + 'The compass is lilac.', { input: 'And?' }));
        const messages = buildMessages(save, 'What color is the compass?', undefined, 900);
        expect(JSON.stringify(messages)).toContain('compass is lilac');
    });
});

describe('Knowledge through time', () => {
    const prompt = (save, input = 'What happened?', options) => JSON.stringify(buildMessages(save, input, undefined, 14000, {
        prepared: workingMemory(save, input, options),
    }));
    const crowd = save => ({ ...save, scene: { mode: 'world', speaker: '' } });
    const fact = (body, extra) => turn(body, { kind: 'note', speaker: '', topic: 'Owner of the pendant', standing: 'current', fact: body, ...extra });
    const routine = (save, count) => ({
        ...save, turns: save.turns.concat(Array.from({ length: count }, (_, n) => turn('Welcome.', { input: 'Hi again ' + n }))),
    });

    test('a change supersedes the fact only for witnesses, even across a chapter or rewind', () => {
        const old = append(fresh(), fact('Captain Amber', { mode: 'world', audience: ['ines'] }));
        const current = append(routine(old, 520), fact('Officer Indigo'));
        expect(prompt(current, 'Who owns the pendant?')).toContain('Officer Indigo');
        expect(prompt(current, 'Who owns the pendant?')).not.toContain('Captain Amber');
        expect(prompt(crowd(current))).toContain('Captain Amber');
        expect(prompt(crowd(current))).not.toContain('Officer Indigo');
        expect(prompt(branch(current, 1, 'Earlier'))).toContain('Captain Amber');
        expect(prompt(branch(current, 1, 'Earlier'))).not.toContain('Officer Indigo');
        const past = prompt(current, 'Who originally owned the pendant?');
        expect(past).toContain('Captain Amber');
        expect(past).toContain('Officer Indigo');
        expect(past).toContain('superseded');
    });

    test('a reference to old wording retrieves the current version among many unrelated facts', () => {
        const topic = 'Travel arrangements';
        const old = append(fresh(), fact('Use the emerald bicycle by the orchard.', { topic, mode: 'world', audience: ['ines'] }));
        const updated = append(routine(old, 520), fact('Sold to Luis.', { topic }));
        for (let n = 0; n < 50; n++) updated.turns.push(fact('The gates are open.', { topic: 'Trade agreement ' + n }));
        const input = 'Do we still have the emerald bicycle?';
        const current = prompt(updated, input);
        expect(current).toContain('Sold to Luis');
        expect(current).not.toContain('by the orchard');
        expect(prompt(crowd(updated), input)).toContain('by the orchard');
        expect(prompt(crowd(updated), input)).not.toContain('Sold to Luis');
        expect(prompt(updated, 'Where was the emerald bicycle originally?')).toContain('by the orchard');
        expect(prompt(branch(updated, 520, 'Before the sale'), input)).not.toContain('Sold to Luis');
    });

    test('a tracked change stays tentative and preserves its sources and timeline across a backup', async () => {
        const track = (save, subject, input) => append(save, trackedReply(save, turn('I hear you.', { input }),
            JSON.stringify({ category: 'change', relationship: 'none', memory: input, reaction: 'neutral', subject })));
        const before = track(fresh(), 'the outpost', 'They painted the outpost violet.');
        const after = track(before, 'the outpost', 'The outpost has been repainted jade.');
        expect(before.turns[1].subject).toBe('the outpost');
        expect(track(after, 'invented', 'I saw a bird.').turns.at(-1).subject).toBeUndefined();
        const copy = restoreBackup(await makeBackup(after));
        expect(prompt(copy, 'What is the color of the outpost?')).not.toContain('violet');
        expect(prompt(copy, 'What is the color of the outpost?')).toContain('jade');
        expect(prompt(copy, 'What was the original color of the outpost?')).toContain('violet');
        expect(prompt(crowd(copy), 'The outpost?')).not.toMatch(/violet|jade/);
        expect(project(copy).coins).toBe(240);
    });

    test('a dated question selects the known owner at that time, even between two recorded changes', () => {
        let save = fresh();
        for (const [day, name] of [[2, 'Amber'], [14, 'Indigo'], [21, 'Cyan'], [80, 'Russet']]) {
            save = append(save, fact('Captain ' + name, { time: (day - 1) * 1440 + 540 }));
        }
        expect(prompt(save, 'Who owned the pendant on day 11?')).toContain('Captain Amber');
        expect(prompt(save, 'Who owned the pendant on day 17?')).toContain('Captain Indigo');
        expect(prompt(save, 'Who owned the pendant on day 45?')).toContain('Captain Cyan');
        expect(prompt(save, 'Who originally owned the pendant?')).not.toMatch(/Captain (Indigo|Cyan)/);
        expect(prompt(save, 'Who owns the pendant on day 85?')).not.toMatch(/Captain (Indigo|Cyan|Amber)/);
    });

    test('an earlier event learned later does not replace a more recent fact or travel back across a branch', async () => {
        const sale = append(fresh(), fact('Officer Indigo', { time: 20 * 1440, effectiveDay: 19 }));
        const learned = append(sale, fact('Captain Amber', { time: 25 * 1440, effectiveDay: 3 }));
        expect(prompt(learned, 'Who owns the pendant?')).not.toContain('Captain Amber');
        const past = prompt(learned, 'Who owned the pendant on day 7?');
        expect(past).toContain('Captain Amber');
        expect(past).toContain('learned on day 26');
        expect(prompt(branch(learned, 1, 'Before'), 'Who owned the pendant on day 7?')).not.toContain('Captain Amber');
        const backup = await makeBackup(learned);
        expect(restoreBackup(backup).turns[2].effectiveDay).toBe(3);
        backup.data.turns[2].effectiveDay = 33;
        expect(() => restoreBackup(backup)).toThrow('Invalid adventure backup');
    });

    test('inferences stay tentative, disputes can replace certainty, and settling an open promise closes it', async () => {
        let save = append(fresh(), fact('Officer Indigo'));
        const rumor = append(save, fact('Captain Amber', { standing: 'inferred' }));
        const text = prompt(restoreBackup(await makeBackup(rumor)), 'Who owns the pendant?');
        expect(text).toContain('Officer Indigo');
        expect(text).toMatch(/inferred, unverified/);
        save = append(rumor, fact('Nobody knows yet.', { standing: 'disputed' }));
        expect(prompt(save)).not.toMatch(/Officer Indigo|Captain Amber/);
        expect(prompt(save)).toContain('disputed');
        save = append(save, fact('Return the book.', { topic: 'Loan', standing: 'open' }));
        expect(prompt(save)).toContain('Return the book');
        save = append(save, fact('Book returned.', { topic: 'Loan', standing: 'settled' }));
        expect(prompt(save)).not.toContain('Return the book');
        expect(prompt(save)).toContain('Book returned');
    });

    test('a pinned scene without an extracted fact remains available outside dialogue', () => {
        const save = append(fresh(), turn('The weather vane points west.', { kind: 'action' }));
        const pinned = append(save, { kind: 'pin', pinned: true, target: 1 });
        expect(prompt(routine(pinned, 50))).toContain('weather vane');
    });

    test('a later report closes a proposed commitment without transferring property or settling a confirmed promise', async () => {
        const track = (save, category, status, input, subject = 'blue parcel') => append(save, trackedReply(save, turn('I hear you.', { input }),
            JSON.stringify({ category, status, subject, memory: input, reaction: 'neutral', relationship: 'none' })));
        const manual = append(fresh(), fact('Delivery needs proof.', { topic: 'Blue parcel', standing: 'open' }));
        const earlier = track(manual, 'promise', 'open', 'I promise to deliver the blue parcel by dawn.');
        expect(earlier.turns.at(-1).thread).toBe('open');
        expect(prompt(earlier, 'Which parcel?')).toContain('open, unverified');
        const later = track(earlier, 'change', 'settled', 'The blue parcel has been delivered.');
        const copy = restoreBackup(await makeBackup(later));
        expect(copy.turns.at(-1).thread).toBe('settled');
        const text = prompt(copy, 'Where is the blue parcel?');
        expect(text).toContain('settled, unverified');
        expect(text).toContain('Delivery needs proof');
        expect(text).not.toContain('by dawn');
        expect(prompt(branch(copy, 2, 'Before'), 'Which parcel?')).toContain('by dawn');
        expect(project(copy).errand).toBe('open');
        expect(project(copy).coins).toBe(240);
        expect(track(manual, 'promise', 'open', 'Yes.', 'invented').turns.at(-1).thread).toBeUndefined();
    });

    test('conditional offers and questions never appear as first-person commitments', () => {
        for (const input of ['I promise to help if this succeeds.', 'I promise to repair the gate?', 'I promise to check, unless I have to leave.']) {
            const save = append(fresh(), turn('Perhaps.', { input, category: 'plan' }));
            expect(prompt(save, 'What did I promise?')).not.toContain('promisedBy');
        }
        const plain = append(fresh(), turn('Perhaps.', { input: 'I promise to deliver the box.', category: 'promise' }));
        const relative = append(fresh(), turn('Perhaps.', { input: 'I promise to deliver my box.', category: 'promise' }));
        expect(prompt(plain, 'What did I promise?')).toContain('You promised to deliver the box.');
        expect(prompt(relative, 'What did I promise?')).not.toContain('You promised to deliver my box.');
    });

    test('commitment reminders keep both speakers distinct and never assign a witness another person’s words', () => {
        const shared = { mode: 'group', audience: ['ines', 'mara'], speaker: 'mara', input: 'I promise to guard the gate.' };
        const save = routine(append(fresh(), turn('I pledge to deliver the lantern.', shared)), 60);
        const query = 'Who promised to guard the gate and who pledged to deliver the lantern?';
        const witness = buildMessages(save, query)[0].content;
        expect(witness).toContain('You promised to guard the gate.');
        expect(witness).toContain('"promisedBy":"Mara Vento"');
        expect(witness).not.toContain('I pledged to deliver the lantern.');
        const speaker = { ...save, world: structuredClone(save.world), scene: { mode: 'private', speaker: 'mara' } };
        speaker.world.cast.find(c => c.id === 'mara').routine[0] = 'pier';
        const actual = buildMessages(speaker, query)[0].content;
        expect(actual).toContain('You promised to guard the gate.');
        expect(actual).toContain('I pledged to deliver the lantern.');
        expect(actual).not.toContain('You pledged to deliver the lantern.');
        const conditional = append(fresh(), turn('I promise to help if it clears.', { input: 'Stay with us.' }));
        expect(prompt(conditional, 'Did you promise?')).not.toContain('promisedBy');
    });

    test('a targeted callback prioritizes the relevant exchange and a pin over unrelated background talk', () => {
        let save = append(fresh(), turn('I accept.', { input: 'Remember this, never name the reef.', category: 'secret' }));
        save = append(save, { kind: 'pin', pinned: true, target: 1 });
        for (let i = 0; i < 40; i++) {
            save.turns.push(turn('I agree.', { input: 'A tentative invitation to the trade fair ' + i, category: 'plan' }));
        }
        save.turns.push(turn('I heard you.', { input: 'The trade fair starts at six.', category: 'plan' }));
        const text = JSON.stringify(buildMessages(routine(save, 50), 'What time does the trade fair start?', undefined, 0));
        expect(text).toContain('trade fair starts at six');
        expect(text).toContain('never name the reef');
    });

    test('a callback can match a character’s words by meaning after routine exchanges', () => {
        let save = append(fresh(), turn('My silver pendant. A farewell gift.', { input: 'Are you sure?' }));
        save = routine(save, 520);
        const query = 'I take out the little thing you gave me before you left.';
        expect(prompt(save, query, { related: false })).not.toContain('silver pendant');
        expect(prompt(save, query)).toContain('silver pendant');
        expect(prompt(crowd(save), query, { semantic: [1] })).not.toContain('silver pendant');
        expect(prompt(append(save, { kind: 'correct', body: 'Farewell only.', target: 1 }), query, { semantic: [1] })).not.toContain('silver pendant');
    });

    test('a person and place disambiguate many repeated mentions, with audience checks first', () => {
        const save = fresh();
        const shared = { mode: 'group', audience: ['ines', 'mara'], input: 'Our courier?' };
        save.turns.push(turn('He wore a green sash.', { ...shared, place: 'kitchen', speaker: 'mara' }));
        save.turns.push(turn('A private red sash.', { place: 'kitchen', speaker: 'mara', audience: ['mara'], input: 'Our courier?' }));
        for (let n = 0; n < 60; n++) save.turns.push(turn('His coat is gray. ' + n, shared));
        const input = 'What did Mara say about the courier at the Brass Kettle?';
        const { memory } = workingMemory(save, input);
        expect(memory.records[0].index).toBe(1);
        const text = JSON.stringify(buildMessages(save, input, undefined, 0));
        expect(text).toContain('green sash');
        expect(text).not.toContain('red sash');
    });

    test('highlights link to original turns and respect pinning, removal, and the active audience', () => {
        let save = append(fresh(), turn('It is indigo.', { input: 'Which ink?' }));
        save = routine(save, 200);
        save = append(save, { kind: 'pin', pinned: true, target: 1 });
        expect(prompt(save)).toContain('indigo');
        expect(prompt(crowd(save))).not.toContain('indigo');
        expect(prompt(append(save, { kind: 'pin', pinned: false, target: 1 }))).not.toContain('indigo');
        expect(prompt(append(save, { kind: 'correct', target: 1, body: '' }))).not.toContain('indigo');
    });

    test('scenes consolidate into chapters, arcs and eras without mixing inaccessible events', () => {
        const save = routine(append(fresh(), turn('One small step.', { input: 'Remember this lunar oath.', category: 'promise' })), 6000);
        const state = project(save);
        const pages = activePages(save, state);
        const book = chronicle(pages, save.scene);
        expect(book.scenes.length).toBeGreaterThan(book.chapters.length);
        expect(book.chapters.length).toBeGreaterThan(book.arcs.length);
        expect(book.arcs.length).toBeGreaterThan(book.eras.length);
        expect(book.eras.length).toBeGreaterThan(1);
        expect(book.chapters[0].highlights.flat()).toContain(1);
        expect(chronicle(pages, { mode: 'world', audience: [] }).scenes).toHaveLength(0);
    });
});

describe('Optional local embedding index', () => {
    const build = () => {
        let save = fresh();
        save = append(save, turn('Brass and copper', { input: 'Which metal?', category: 'secret', fact: 'The secret is copper.' }));
        save = append(save, turn('This belongs to Mara.', { mode: 'private', speaker: 'mara', audience: ['mara'], input: 'Red.', fact: 'Scarlet.' }));
        return { ...save, semantic: true };
    };
    const hashes = new Map();
    const hash = text => {
        if (!hashes.has(text)) hashes.set(text, hashes.size + 1);
        return hashes.get(text);
    };
    const signal = () => new AbortController().signal;

    function localIndex() {
        const cache = new Map();
        const calls = [];
        const request = async (method, body) => {
            calls.push([method, body]);
            if (method === 'list') return [...cache.keys()];
            if (method === 'insert') for (const item of body.items) cache.set(item.hash, item);
            if (method === 'delete') for (const key of body.hashes) cache.delete(key);
            if (method === 'query-multi') return {
                invalid: { metadata: [{ index: 2, hash: 123 }] },
                [body.collectionIds[0]]: { metadata: [...cache.values(), { index: 2, hash: 123 }] },
            };
        };
        const index = semanticSearch(hash, request);
        return { index, calls, cache };
    }

    test('local search includes late text and applies the calibrated threshold', async () => {
        const { index, calls } = localIndex();
        const history = append(build(), turn('Old records. '.repeat(300) + 'The ring is amber.'));
        const save = append(history, { kind: 'pin', pinned: true, target: history.turns.length - 1 });
        await index.start(save);
        expect(JSON.stringify(calls)).toContain('The ring is amber.');
        await index.search(save, 'Alloys?', signal());
        expect(calls.at(-1)).toEqual(['query-multi', expect.objectContaining({ threshold: 0.28 })]);
        index.stop();
    });

    test('only authorized partitions are sent or queried, and stale cache IDs are rejected', async () => {
        const { index, calls, cache } = localIndex();
        const save = build();
        await index.start({ ...save, semantic: false });
        expect(calls).toHaveLength(0);
        await index.start(save);
        expect(JSON.stringify(calls)).toContain('copper');
        expect(JSON.stringify(calls)).not.toContain('Scarlet');
        expect(await index.search(save, 'Alloys?', signal())).toContain(1);
        expect(await index.search(save, 'Alloys?', signal())).not.toContain(2);
        expect(await index.search({ ...save, revision: 1 }, 'Alloys?', signal())).toHaveLength(0);
        expect(await index.search({ ...save, scene: { mode: 'world', audience: [] } }, 'Alloys?', signal())).toHaveLength(0);
        const changed = append(save, { kind: 'correct', target: 1, body: 'Tin instead.' });
        await index.start(changed);
        expect(JSON.stringify([...cache.values()])).not.toContain('copper');
        expect(JSON.stringify([...cache.values()])).toContain('Tin instead');
        index.stop();
        expect(await index.search(changed, 'Alloys?', signal())).toHaveLength(0);
    });

    test('cancellation and unavailable local models cannot block normal play', async () => {
        const save = build();
        let failures = 0;
        const unavailable = semanticSearch(hash, async () => { throw new Error('Offline'); });
        await unavailable.start(save, () => failures++);
        expect(failures).toBe(1);
        expect(await unavailable.search(save, 'Metal?', signal())).toHaveLength(0);
        let release;
        const waiting = new Promise(resolve => { release = resolve; });
        const pending = semanticSearch(hash, async method => {
            if (method === 'list') return waiting;
            throw new Error('Unexpected follow-up');
        });
        const job = pending.start(save, () => failures++);
        pending.stop();
        release([]);
        await job;
        expect(failures).toBe(1);
        expect(await pending.search(save, 'Metal?', signal())).toHaveLength(0);
    });
});
