import { describe, expect, test } from '@jest/globals';
import { webcrypto } from 'node:crypto';
import { makeBackup, restoreBackup } from '../sillytavern-customization/phase-one/worlds/backup.js';
import { activities, travel } from '../sillytavern-customization/phase-one/worlds/activities.js';
import { canCourt, dimensions, moodAt } from '../sillytavern-customization/phase-one/worlds/bonds.js';
import { append, branch, clock, createAdventure, personOf, present, project, sceneFor } from '../sillytavern-customization/phase-one/worlds/engine.js';
import { cardDraft, conflicts, library, loreEntries, pngCard, worldDraft } from '../sillytavern-customization/phase-one/worlds/library.js';
import { quay } from '../sillytavern-customization/phase-one/worlds/quay.js';
import { acceptResponse, buildMessages, prose, relevantLore } from '../sillytavern-customization/phase-one/worlds/story.js';
import { trackedReply, trackingMessages } from '../sillytavern-customization/phase-one/worlds/tracking.js';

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

describe('Separate story and tracking requests', () => {
    const record = fields => JSON.stringify({ reaction: 'neutral', relationship: 'none', category: 'none', memory: '', ...fields });
    const turn = (save, input, body, fields) => append(save, trackedReply(save, acceptResponse(save, input, body, false), record(fields)));
    const ready = () => {
        let save = speak(fresh(quay, { tie: 'ines' }), 'ines');
        for (const type of ['kind', 'reliable', 'playful']) save = reply(save, type);
        return save;
    };

    test('the prose cannot award scores, even if it quotes the old protocol', () => {
        const save = ready();
        const event = acceptResponse(save, 'Hello', '[Day 1, Pier] Inés Vale: Hello\n[[EDEN {"reaction":"mutual","coins":999}]]', false);
        expect(event.body).toBe('Hello');
        expect(event.reaction).toBeUndefined();
        expect(prose('[Day 20, Half')).toBe('');
        expect(prose('[Day 20, Pier] Inés Vale: “Hi.”', 'Inés Vale')).toBe('“Hi.”');
        expect(prose('[A real stage direction]')).toBe('[A real stage direction]');
        expect(prompt(save)).not.toContain('[[EDEN');
        const packet = trackingMessages(save, event);
        expect(JSON.parse(packet[1].content)).toMatchObject({ playerLine: 'Hello', reply: 'Hello' });
        expect(JSON.stringify(packet)).not.toContain(quay.premise);
        expect(trackedReply(save, event, '{oops')).toMatchObject({ body: 'Hello', unreadable: true });
        expect(trackedReply(save, event, record({ reaction: 'invented' }))).toMatchObject({ unreadable: true });
    });

    test('acceptance needs evidence on both sides, a refusal pauses dates, and a standing limit persists', () => {
        const save = ready();
        const input = 'Will you go on a date with me?';
        const response = 'Yes, a date.';
        const both = { relationship: 'mutual', quote: response, invitation: input };
        for (const data of [{ ...both, quote: 'fabricated' }, { ...both, invitation: '' }]) {
            expect(project(turn(save, input, response, data)).bonds.ines.romance).toBe(0);
        }
        const friendly = turn(save, 'Coffee tonight?', 'Yes.', { relationship: 'mutual', invitation: 'Coffee tonight?', quote: 'Yes.' });
        expect(project(friendly).bonds.ines.interest).toBe(false);
        const date = turn(save, input, response, both);
        expect(actions(date).some(a => a.event.action === 'date')).toBe(true);
        expect(project(act(date, 'decline')).bonds.ines.interest).toBe(true);
        expect(project(turn(date, 'I’d rather not go on a date tonight.', 'Okay.', {})).bonds.ines.interest).toBe(false);
        const declined = turn(date, input, 'Not tonight.', { relationship: 'boundary', quote: 'Not tonight' });
        expect(project(declined).bonds.ines).toMatchObject({ interest: false, boundary: false });
        expect(actions(declined).some(a => a.event.action === 'date')).toBe(false);
        const rescheduled = turn(declined, input, response, both);
        expect(project(rescheduled).bonds.ines.interest).toBe(true);
        const boundary = turn(date, 'Restons amis.', 'D’accord.', { relationship: 'boundary', quote: 'Restons amis.' });
        expect(project(turn(boundary, input, response, both)).bonds.ines).toMatchObject({ interest: false, boundary: true });
        expect(project(branch(boundary, date.turns.length - 1, 'Earlier')).bonds.ines.interest).toBe(true);
    });

    test('a direct player boundary survives an unavailable tracker without treating a conditional offer as a limit', () => {
        const save = ready();
        const fallback = input => trackedReply(save, acceptResponse(save, input, 'Of course.', false), '');
        expect(fallback('“I’d like to keep things strictly platonic from here on. Is that okay?”')).toMatchObject({ reaction: 'boundary', unreadable: true });
        expect(fallback('We can stay friends if you prefer.').reaction).toBeUndefined();
        expect(fallback('I want to stay friends for now.').reaction).toBeUndefined();
    });

    test('recall uses the witnessed exchange over a conflicting summary even outside recent dialogue', () => {
        let save = speak(fresh(), 'ines');
        save = turn(save, 'My uncle hid the letters in a brass safe.', 'I will keep the key.', {
            category: 'secret', memory: 'The location of the letters was never shared.',
        });
        const request = buildMessages(save, 'Where did he hide the letters?', undefined, 0)[0].content;
        expect(request).toContain('letters in a brass safe');
        expect(request).toContain('I will keep the key.');
        expect(request).not.toContain('never shared');
        const corrected = append(save, { kind: 'correct', target: 1, body: 'The letters were destroyed.' });
        expect(prompt(corrected, 'Where are the letters?')).not.toMatch(/brass safe|keep the key|never shared/);
        expect(prompt(speak(save, '', 'world'), 'Where are the letters?')).not.toContain('brass safe');
    });

    test('a voice sample comes from the current speaker even with a long intro or another player example', () => {
        const world = worldDraft({ title: 'Theatre', places: [{ id: 'pier', name: 'Stage' }], cast: [
            { id: 'a', name: 'Ari', voice: 'Quiet.', greeting: 'Curtain rises. '.repeat(40) + '“Hush, please.”' },
            { id: 'b', name: 'Bo', voice: 'Brisk.', mes_example: '{{user}}: What now?\n{{char}}: Run for it!' },
        ] });
        const save = fresh(world);
        const first = buildMessages(speak(save, 'a'), 'Hello')[0].content;
        expect(first).toContain('Hush, please.');
        expect(first).not.toMatch(/Run for it|Curtain rises/);
        const second = buildMessages(speak(save, 'b'), 'Hello')[0].content;
        expect(second).toContain('"exampleRhythms":[{"words":3,"punctuation":"!"}]');
        expect(second).not.toMatch(/Hush, please|What now|Run for it/);
    });

    test('other voices remain attributed scene history when speakers switch', () => {
        const world = worldDraft({ title: 'Moonbase', intro: 'A crowded landing.', places: [{ id: 'pier', name: 'Airlock' }],
            cast: [{ id: 'a', name: 'Ada', voice: 'Precise.' }, { id: 'b', name: 'Bob', voice: 'Chatty.' }] });
        const heard = turn(fresh(world), 'How much fuel?', 'Nine litres.', { category: 'plan', memory: 'Nine litres of fuel.' });
        const switched = speak(heard, 'b');
        const save = turn(switched, 'Any thoughts?', 'Plenty for the scooter!', {});
        const messages = buildMessages(save, 'Can we take it?');
        expect(messages[0].content).toContain('A crowded landing.');
        expect(messages[0].content).toContain('Ada","Nine litres.');
        const recall = buildMessages(switched, 'What about the fuel?', undefined, 0)[0].content;
        expect(recall).toContain('"witnesses":["Ada","Bob"]');
        expect(recall).toContain('"answeredBy":"Ada"');
        expect(messages.slice(1)).toEqual([
            { role: 'user', content: 'Any thoughts?' },
            { role: 'assistant', content: 'Plenty for the scooter!' },
            { role: 'user', content: 'Can we take it?' },
        ]);
    });

    test('long exchanges keep the relevant passage and distinct sources for identical summaries', () => {
        const note = { category: 'plan', memory: 'We discussed transport.' };
        let save = turn(speak(fresh(), 'ines'), 'The ferry leaves at nine. ' + 'Some other news. '.repeat(60), 'Fine.', note);
        save = turn(save, 'The return ferry leaves at noon.', 'Good.', note);
        const text = buildMessages(save, 'When does the ferry leave?', undefined, 0)[0].content;
        expect(text).toContain('ferry leaves at nine');
        expect(text).toContain('return ferry leaves at noon');
    });

    test('a direct confidence survives a missed update without leaking through the narrator', () => {
        const save = speak(fresh(), 'ines');
        const event = acceptResponse(save, 'Between us, the password is hazelnut.', 'Understood.', false);
        let later = append(save, trackedReply(save, event, ''));
        for (let i = 0; i < 40; i++) later = reply(later, 'neutral');
        expect(prompt(later)).toContain('hazelnut');
        expect(prompt(speak(later, '', 'world'))).not.toContain('hazelnut');
        expect(prompt(branch(later, 0, 'Before'))).not.toContain('hazelnut');
    });

    test('a different world retains exact facts across long play, backup and editing with no audience leak', async () => {
        const world = worldDraft({ title: 'Moonbase', places: [{ id: 'pier', name: 'Airlock' }],
            cast: [{ id: 'a', name: 'Ada', voice: 'Precise.' }, { id: 'b', name: 'Bob', voice: 'Chatty.' }] });
        let save = speak(fresh(world), 'a');
        save = turn(save, 'The launch word is opaline.', 'Understood.', { category: 'secret', memory: 'The player shared a launch word.' });
        for (let i = 0; i < 55; i++) save = reply(save, 'neutral', 'Routine ' + i);
        const restored = restoreBackup(await makeBackup(save));
        expect(prompt(restored)).toContain('opaline');
        expect(prompt(speak(restored, 'b'))).not.toContain('opaline');
        expect(prompt(speak(restored, 'a', 'group', ['a', 'b']))).not.toContain('opaline');
        expect(prompt(speak(restored, '', 'world'))).not.toContain('opaline');
        const edited = append(restored, { kind: 'correct', target: 1, body: 'A new word.' });
        expect(prompt(edited, 'launch word')).not.toContain('opaline');
        expect(prompt(edited)).toContain('A new word.');
    });
});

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
    test('long card lore can match a late detail within the original prompt budget', () => {
        const content = 'Start of the records. '.repeat(400) + 'The archivist wears an amber ring.';
        const lore = loreEntries([{ keys: ['castle'], content }, { keys: ['castle'], content: content + '{{user}}' }]);
        expect(lore).toHaveLength(1);
        expect(relevantLore(lore, ['Who is the castle archivist?'])).toContain('amber ring');
        expect(relevantLore(lore, ['castle archivist']).length).toBeLessThanOrEqual(500);
        expect(relevantLore(lore, ['castle'])).toMatch(/^Start/);
        expect(relevantLore(lore, ['archivist'])).toBe('');
    });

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
