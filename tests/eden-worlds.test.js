import { describe, expect, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { makeBackup, restoreBackup } from '../sillytavern-customization/phase-one/worlds/backup.js';
import { activities, travel } from '../sillytavern-customization/phase-one/worlds/activities.js';
import { canCourt, dimensions, moodAt } from '../sillytavern-customization/phase-one/worlds/bonds.js';
import { append, branch, clock, createAdventure, personOf, present, project, sceneFor } from '../sillytavern-customization/phase-one/worlds/engine.js';
import { cardDraft, conflicts, library, loreEntries, pngCard, worldDraft } from '../sillytavern-customization/phase-one/worlds/library.js';
import { quay } from '../sillytavern-customization/phase-one/worlds/quay.js';
import { acceptResponse, buildMessages, prose } from '../sillytavern-customization/phase-one/worlds/story.js';

global.crypto ??= webcrypto;
const start = { title: 'Test voyage', place: 'pier', name: 'Tester', premise: quay.premise, persona: 'Visitor', era: 'Departure' };
const fresh = (world = quay, options = {}) => createAdventure(world, { ...start, ...options });
const prompt = (save, input = 'What happened?') => JSON.stringify(buildMessages(save, input));
const actions = save => activities(save, project(save));
const act = (save, key) => append(save, actions(save).find(a => a.event.action === key).event);
const move = (save, key) => append(save, travel(save.world, project(save), key));
const speak = (save, speaker, mode = 'private', audience) => ({ ...save, scene: sceneFor(save.world, project(save), { speaker, mode, audience }) });
const reply = (save, reaction, memory = '', input = 'Hello') => append(save, acceptResponse(save, input, 'An answer.\n[[EDEN ' + JSON.stringify({ reaction, memory }) + ']]'));
const chart = save => project(save).errand;

describe('One history with separate witnesses', () => {
    test('a private disclosure cannot activate lore in another speaker, late arrival, group or narrator', () => {
        const save = fresh();
        save.world.lore.push({ keys: ['cinnabar'], text: 'HIDDEN LORE' });
        const secret = reply(speak(save, 'ines'), 'kind', 'Private oath', 'Cinnabar!');
        const later = act(act(act(secret, 'wait'), 'wait'), 'wait');
        expect(present(later.world, project(later)).map(c => c.id)).toContain('tomas');
        const together = speak(later, 'ines', 'group', ['ines', 'tomas']);
        for (const scene of [speak(later, 'tomas'), together, speak(later, '', 'world'), speak(later, 'ines', 'talk')]) {
            expect(prompt(scene)).not.toMatch(/cinnabar|private oath|hidden lore/i);
        }
        expect(prompt(speak(later, 'ines'))).toMatch(/Cinnabar!/);
        expect(prompt(speak(later, 'ines'))).toContain('HIDDEN LORE');
        const heard = reply(together, 'neutral', 'Both heard the bell.');
        expect(prompt(speak(heard, 'tomas'))).toContain('Both heard the bell.');
        expect(prompt(speak(heard, 'ines'))).toContain('Both heard the bell.');
        expect(prompt(move(heard, 'shop'))).not.toContain('Both heard the bell.');
    });

    test('a claim is evidence of speech and cannot transfer the chart, pay or give knowledge', () => {
        const promise = act(fresh(), 'accept');
        const lie = act(promise, 'claim');
        expect(chart(lie)).toBe('carrying');
        expect(project(lie).coins).toBe(240);
        expect(prompt(lie)).toContain('reported, unverified');
        const atShop = speak(move(lie, 'shop'), 'mara');
        expect(prompt(atShop)).toContain('roll of paper');
        expect(prompt(atShop)).not.toMatch(/hid me|hid her|player claims/i);
        const delivery = act(atShop, 'deliver');
        expect(chart(delivery)).toBe('delivered');
        expect(prompt(delivery)).toContain('Mara received the chart');
        const back = speak(move(delivery, 'pier'), 'ines');
        expect(prompt(back)).not.toContain('Mara received the chart');
        const paid = act(back, 'prove');
        expect(project(paid).coins).toBe(600);
        expect(prompt(paid)).toContain('examined');
        expect(actions(paid).some(a => a.event.action === 'prove')).toBe(false);
        const fork = branch(paid, 1, 'Other choice');
        expect(chart(fork)).toBe('carrying');
        expect(project(fork).coins).toBe(240);
        expect(project(fork).bonds.mara.meetings).toBe(0);
        expect(chart(act(fork, 'return'))).toBe('returned');
        expect(chart(paid)).toBe('paid');
        expect(project(JSON.parse(JSON.stringify(paid)))).toEqual(project(paid));
    });

    test('refusal, missed opening hours, late delivery and a genuinely new save', () => {
        const refused = act(fresh(), 'decline');
        expect(chart(refused)).toBe('declined');
        expect(prompt(refused)).not.toContain('promised Inés');
        let late = act(fresh(), 'accept');
        for (let i = 0; i < 9; i++) late = act(late, 'wait');
        late = move(late, 'shop');
        expect(late.turns.at(-1).body).toContain('shutters are down');
        expect(actions(late).some(a => a.event.action === 'deliver')).toBe(false);
        expect(speak(late, 'mara').scene.mode).toBe('world');
        late = act(late, 'rest');
        expect(clock(project(late).time)).toMatchObject({ day: 2, hour: 6 });
        expect(project(act(late, 'deliver')).late).toBe(true);
        expect(chart(fresh())).toBe('open');
    });

    test('the second storyline needs all three preparations, and rewards only once', () => {
        let save = move(fresh(), 'ship');
        expect(actions(save).some(a => a.event.action === 'survey')).toBe(false);
        save = act(save, 'mend');
        save = act(move(save, 'kitchen'), 'lesson');
        save = act(move(save, 'light'), 'ledger');
        save = act(move(save, 'ship'), 'survey');
        expect(project(save)).toMatchObject({ reached: true, skill: 5, renown: 9, coins: 840 });
        expect(actions(save).some(a => a.event.action === 'survey')).toBe(false);
    });

    test('a correction replaces the input, reply and inference for future requests, never the source', () => {
        const before = reply(speak(fresh(), 'ines'), 'kind', 'old guess', 'old statement');
        const corrected = append(before, { kind: 'correct', target: 1, body: 'new recollection' });
        expect(prompt(corrected)).toContain('new recollection');
        expect(prompt(corrected)).not.toMatch(/old guess|old statement|An answer/);
        expect(prompt(branch(corrected, 1, 'Earlier'))).toContain('old statement');
        expect(prompt(append(corrected, { kind: 'correct', target: 1, body: '' }))).not.toContain('new recollection');
    });
});

describe('Bonds, moods and accepted replies', () => {
    test('different temperaments respond differently and repeated favors have a daily limit', () => {
        let save = fresh();
        const initial = project(save).bonds;
        save = reply(save, 'reliable');
        const after = project(save).bonds;
        expect(after.ines.trust - initial.ines.trust).toBe(5);
        expect(after.mara).toEqual(initial.mara);
        expect(moodAt(quay.cast[0], after.ines, 540)).toBe('Relieved');
        expect(moodAt(quay.cast[0], after.ines, 900)).toBe('Watchful');
        const twice = reply(save, 'reliable');
        expect(project(reply(twice, 'reliable')).bonds.ines.trust).toBe(project(twice).bonds.ines.trust);
        expect(project(reply(move(save, 'ship'), 'reliable')).bonds.tomas.trust).toBe(initial.tomas.trust);
        expect(project(reply(speak(move(save, 'ship'), 'tomas'), 'reliable')).bonds.tomas.trust - initial.tomas.trust).toBe(4);
    });

    test('romance requires a willing adult and reciprocated interest, and pressure has consequences', () => {
        const first = reply(fresh(), 'mutual');
        expect(project(first).bonds.ines.romance).toBe(0);
        let save = speak(fresh(quay, { tie: 'ines' }), 'ines');
        for (const type of ['kind', 'reliable', 'playful', 'mutual']) save = reply(save, type);
        const bond = project(save).bonds.ines;
        expect(bond.romance).toBeGreaterThan(0);
        expect(canCourt({ ...personOf(quay, 'ines'), age: 17 }, bond)).toBe(false);
        expect(canCourt(personOf(quay, 'tomas'), bond)).toBe(false);
        expect(actions(save).some(a => a.event.action === 'date')).toBe(true);
        save = reply(save, 'pushy');
        expect(project(save).bonds.ines.interest).toBe(false);
        expect(actions(save).some(a => a.event.action === 'date')).toBe(false);
        for (let i = 0; i < 35; i++) save = reply(save, 'cruel');
        for (const stat of dimensions) {
            const value = project(save).bonds.ines[stat];
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(100);
        }
    });

    test('arbitrary model scores, transfers, partial metadata and reasoning cannot become accepted state', () => {
        const save = fresh();
        const text = '<think>unseen</think>“Hello.”\n[[EDEN {"reaction":"invented","coins":999,"effects":{"errand":"paid"},"romance":99}]]';
        const event = acceptResponse(save, 'Talk', text);
        expect(event.body).toBe('“Hello.”');
        expect(event.reaction).toBeUndefined();
        expect(project(append(save, event)).coins).toBe(240);
        expect(prose('Hello\n[[ED')).toBe('Hello');
        expect(acceptResponse(save, 'Talk', '[[EDEN {"memory":"nothing"}]]')).toBeNull();
        expect(acceptResponse(save, 'Talk', 'Hello\n[[EDEN {oops}]]')).toMatchObject({ body: 'Hello', unreadable: true });
        expect(acceptResponse(save, 'Talk', 'Hello\n[[EDEN {"reaction":"kind"')).toMatchObject({ body: 'Hello' });
    });
});

describe('World packages', () => {
    test('stable IDs, private sources and duplicate identities', () => {
        const card = { spec: 'chara_card_v2', data: { name: 'Sailor', description: 'Careful', system_prompt: 'danger', extensions: { regex_scripts: ['danger'] }, age: 21, romance: true } };
        const { person } = cardDraft(card, quay);
        expect(person.romance).toBe(false);
        expect(JSON.stringify(person)).not.toContain('danger');
        expect(cardDraft(card, quay, { romance: true }).person.romance).toBe(true);
        expect(cardDraft(card, quay, { age: 15, romance: true }).person.romance).toBe(false);
        expect(conflicts(quay, [person, { ...person, name: 'SAILOR' }], [])).toEqual(['SAILOR']);
        expect(loreEntries({ entries: [
            { key: ['tea'], content: 'Hot' }, { keys: ['hot'], content: 'Ignored', disable: true },
            { keys: ['*'], content: '{{user}}' }, { keys: ['cool'], secondary_keys: ['ice'], content: 'Conditional' },
        ] })).toEqual([{ keys: ['tea'], text: 'Hot' }]);
    });

    test('Tavern PNG metadata supports non-ASCII and prefers the newer chunk', () => {
        const chunk = (tag, name) => {
            const value = Buffer.from(JSON.stringify({ data: { name } })).toString('base64');
            const buffer = Buffer.from('tEXt' + tag + '\0' + value);
            const size = Buffer.alloc(4);
            size.writeUInt32BE(buffer.length - 4);
            return Buffer.concat([size, buffer, Buffer.alloc(4)]);
        };
        const image = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('chara', 'Older'), chunk('ccv3', 'Íris')]);
        expect(pngCard(Uint8Array.from(image).buffer).data.name).toBe('Íris');
        expect(() => pngCard(Uint8Array.from(image.subarray(0, 25)).buffer)).toThrow();
    });

    test('five worlds and 100 voices, bounded prompts, frozen editions and unrelated additions', () => {
        const worlds = Array.from({ length: 5 }, (_, i) => worldDraft({
            title: 'Port ' + i,
            places: [{ id: 'pier', name: 'Pier' }, { id: 'elsewhere', name: 'Elsewhere' }],
            cast: Array.from({ length: 20 }, (_, j) => ({ id: 'sailor-' + j, name: 'Sailor ' + i + '-' + j, voice: 'Private detail ' + i + '-' + j + 'x'.repeat(800) })),
        }));
        const atlas = library({ worlds, additions: [] });
        expect(atlas).toHaveLength(6);
        expect(new Set(atlas.map(w => w.id)).size).toBe(6);
        const save = speak(fresh(atlas[1]), 'sailor-3');
        atlas[1].cast[3].voice = 'Changed edition';
        const text = prompt(save);
        expect(text).toContain('Private detail 0-3');
        expect(text).not.toMatch(/Changed edition|Private detail 0-2|Sailor 2-1/);
        expect(text.length).toBeLessThan(7000);
    });
});

describe('Personal outcomes and long adventures', () => {
    test('a direct start honors the selected location and gives the greeting to its speaker alone', () => {
        const save = fresh(quay, { focus: 'mara', place: 'shop' });
        expect(save.scene).toMatchObject({ speaker: 'mara', audience: ['mara'], mode: 'private' });
        expect(save.turns[0].body).toContain('yesterday’s sea');
        const time = act(save, 'time');
        expect(time.turns.at(-1).body).toContain('Mara peels');
        expect(project(time).bonds.mara.visits).toBe(1);
        expect(prompt(move(time, 'pier'))).not.toContain('yesterday’s sea');
    });

    test('a platonic boundary outlasts mood expiry, and an erroneous assessment is reversible', () => {
        let save = fresh(quay, { tie: 'ines' });
        for (const type of ['kind', 'playful', 'reliable', 'mutual']) save = reply(save, type);
        const before = project(save).bonds.ines;
        const declined = reply(save, 'boundary');
        expect(project(act(declined, 'rest')).bonds.ines.boundary).toBe(true);
        expect(prompt(declined)).toContain('Keep this relationship platonic');
        const repaired = append(declined, { kind: 'correct', target: declined.turns.length - 1, body: '', ignoreReaction: true });
        expect(project(repaired).bonds.ines).toMatchObject({ tension: before.tension, interest: true, boundary: false });
        expect(project(declined).bonds.ines.boundary).toBe(true);
    });

    test('long play preserves private promises without leaking them into a retelling', () => {
        let save = act(fresh(), 'accept');
        for (let i = 0; i < 75; i++) save = reply(save, 'neutral', 'Day-to-day memory ' + i);
        expect(prompt(save)).toContain('promised Inés');
        expect(prompt(save)).not.toContain('Day-to-day memory 22');
        const account = append(move(save, 'shop'), { kind: 'account', source: 'claim', mode: 'private', place: 'shop', time: 570, audience: ['mara'], fact: 'The cargo was tea.', body: 'The cargo was tea.', target: 1 });
        const text = prompt(speak(account, 'mara'));
        expect(text).toContain('reported, unverified');
        expect(text).toContain('The cargo was tea.');
        expect(text).not.toMatch(/Mara once hid|Day-to-day|promised Inés/);
        expect(chart(account)).toBe('carrying');
    });

    test('only the next day’s public bulletin spreads a bounty, without revealing private details', () => {
        const save = act(fresh(), 'run');
        const away = speak(move(save, 'shop'), 'mara');
        expect(prompt(away)).not.toContain('a bounty of 150');
        expect(prompt(act(away, 'rest'))).toContain('a bounty of 150');
        expect(prompt(act(away, 'rest'))).not.toContain('sealed parcel');
    });

    test('a backup preserves commitments and normalizes untrusted references without sharing an ID', async () => {
        const original = act(fresh(), 'accept');
        const file = await makeBackup(original);
        file.data.world.cast[0].avatar = 'unrelated-native-card.png';
        file.data.world.cast[0].portrait = 'https://example.invalid/malicious.jpg';
        file.data.turns[1].effects.extra = 'not a supported field';
        const copy = restoreBackup(JSON.parse(JSON.stringify(file)));
        expect(copy.id).not.toBe(original.id);
        expect(copy.revision).toBe(0);
        expect(project(copy)).toEqual(project(original));
        expect(JSON.stringify(copy)).not.toMatch(/unrelated-native-card|malicious.jpg|not a supported field/);
        file.data.turns[1].audience = ['missing'];
        expect(() => restoreBackup(file)).toThrow();
    });
});
