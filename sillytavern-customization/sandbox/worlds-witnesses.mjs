// Exhaust every speaker and audience in a four-person room, including a public narrator.
import assert from 'node:assert/strict';
import { adventureStore, prepareMemory } from '../phase-one/worlds/archive.js';
import { fitStory } from '../phase-one/worlds/context.js';
import { createAdventure, project, sceneFor } from '../phase-one/worlds/engine.js';
import { worldDraft } from '../phase-one/worlds/library.js';
import { buildMessages } from '../phase-one/worlds/story.js';

const people = ['ash', 'bart', 'clara', 'drake'];
const world = worldDraft({
    title: 'The reading room', places: [{ id: 'room', name: 'Room' }],
    cast: people.map(id => ({ id, name: id.toUpperCase() })),
});
const scenes = [{ mode: 'world', audience: people, speaker: '' }];
for (let mask = 1; mask < 2 ** people.length; mask++) {
    const audience = people.filter((id, i) => mask & (1 << i));
    for (const speaker of audience) {
        scenes.push({ mode: audience.length === 1 ? 'private' : 'group', speaker, audience });
        if (audience.length === people.length) scenes.push({ mode: 'talk', speaker, audience });
    }
}
const save = createAdventure(world, { name: 'Tester', title: 'Witnesses', place: 'room' });
const sources = new Map(), targets = new Map();
const journal = { time: 540, mode: 'journal', place: 'room', audience: [] };
for (let i = 0; i < 7000; i++) {
    const scene = scenes[(i * 59) % scenes.length], index = save.turns.length;
    const edited = i % 11 === 0;
    sources.set(index, { scene, edited, removed: i % 22 === 0 });
    if (!edited && i >= scenes.length * 4 && !targets.has(scene)) targets.set(scene, index);
    const marker = 'TRC' + index + 'Z';
    save.turns.push({
        kind: 'reply', time: 540, place: 'room', ...scene, input: 'Remember request ' + marker,
        body: 'I promised to protect ' + marker + '.', category: 'promise', fact: 'Reference ' + marker,
    });
    if (edited) save.turns.push({ ...journal, kind: 'correct', target: index, body: i % 22 === 0 ? '' : 'Replacement FIX' + index + 'Z.' });
    if (i % 7 === 0) save.turns.push({ ...journal, kind: 'pin', target: index, pinned: true, body: '' });
}
const files = new Map();
const storage = adventureStore({
    list: async () => [],
    read: async name => JSON.parse(files.get(name)),
    write: async (name, data) => files.set(name, JSON.stringify(data)),
});
const latest = await storage.load(await storage.save(save));
let permitted = 0, excluded = 0, references = 0;
assert.equal(targets.size, scenes.length);
for (const scene of scenes) {
    const active = { ...latest, scene };
    assert.deepEqual(sceneFor(world, project(active), scene), scene);
    // Keep this oracle independent of the application's audience and filtering functions.
    const allowed = source => {
        if (source.mode === 'private') return scene.mode === 'private' && source.speaker === scene.speaker;
        if (source.mode === 'group' && scene.mode === 'world') return false;
        return scene.audience.every(id => source.audience.includes(id));
    };
    for (const [i, source] of scenes.entries()) {
        const ref = targets.get(source);
        const marker = 'TRC' + ref + 'Z';
        const question = 'What happened to ' + marker + '?';
        const prepared = await prepareMemory(active, question, { semantic: [ref, 1, 2, 7, 67, 156, 1112] });
        const context = [1200, 2400, 6000, 16000, 64000][i % 5];
        const messages = await fitStory(limits => buildMessages(active, question, undefined, limits.history, { limits, prepared }), {
            api: 'openai', context, reply: 200, count: text => Math.ceil(Buffer.byteLength(text) / 3.2),
        });
        assert.ok(messages);
        assert.equal(messages.at(-1).content, question);
        const evidence = JSON.stringify(messages.slice(0, -1));
        assert.equal(evidence.includes(marker), allowed(source), JSON.stringify({ scene, source, ref, context }));
        if (allowed(source)) permitted++;
        else excluded++;
        for (const [, type, id] of evidence.matchAll(/(TRC|FIX)(\d+)Z/g)) {
            const row = sources.get(Number(id));
            assert.ok(!row.removed && allowed(row.scene));
            assert.equal(type === 'FIX', row.edited);
            references++;
        }
    }
}
console.log({ scenes: scenes.length, events: save.turns.length, packets: permitted + excluded, permitted, excluded, references });
