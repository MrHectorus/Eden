// Optional, CPU-only language-model check. Put the model and node-llama-cpp in a separate test directory.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { append, createAdventure, project, sceneFor } from '../phase-one/worlds/engine.js';
import { activePages, selectSources, sourceEvidence } from '../phase-one/worlds/memory.js';
import { fitStory } from '../phase-one/worlds/context.js';
import { worldDraft } from '../phase-one/worlds/library.js';
import { buildMessages } from '../phase-one/worlds/story.js';

const path = process.env.EDEN_TEST_GGUF;
assert.ok(path && path.endsWith('.gguf'), 'Set EDEN_TEST_GGUF to a local test model');
const modelPath = resolve(path);
const runtime = createRequire(modelPath).resolve('node-llama-cpp');
const { getLlama, LlamaChatSession } = await import(pathToFileURL(runtime).href);

const world = worldDraft({
    title: 'The Observatory', places: [{ id: 'hill', name: 'South Hill' }],
    cast: [{ id: 'elara', name: 'Elara', role: 'Archivist', bio: 'A meticulous and candid archivist.' }, { id: 'ben', name: 'Ben' }],
});
const start = { place: 'hill', focus: 'elara', title: 'A winter sky', persona: '', name: 'Kris', premise: 'The observatory is open.', era: '' };
const source = createAdventure(world, start);
const voice = { mode: 'private', speaker: 'elara', audience: ['elara'] };
const facts = [
    { body: 'At the farewell I gave you my mother’s silver pendant.', category: 'disclosure' },
    { body: 'The rendezvous is at the lilac fountain.', category: 'plan' },
    { body: 'My home is at 63 Oak Lane.', category: 'disclosure' },
    { body: 'My family name was Bellweather.' },
    { body: 'The watchmaker opens the tower at 8:42 sharp.' },
    { body: 'We counted 47 bales of cotton on the manifest.' },
    { body: 'The owl answers to Clem.' },
    { input: 'Our passphrase is monkey puzzle.', body: 'Understood.', category: 'secret' },
    { input: 'I promise to guard the twins until midnight.', body: 'Thank you.', category: 'promise' },
    { body: 'The violin is stored inside the blue cabinet.', mode: 'group', audience: ['elara', 'ben'] },
    { body: 'I planted juniper at sunrise.', speaker: 'ben', audience: ['ben'] },
];
for (let i = 0; i < 100000; i++) {
    const event = { kind: 'reply', time: 540, place: 'hill', ...voice, input: 'Go on.' };
    if (i % 8000 === 1 && facts[Math.floor(i / 8000)]) Object.assign(event, facts[Math.floor(i / 8000)]);
    else {
        event.input = 'How is the sky? Observation ' + i;
        event.body = 'The sky is clear. A few faint stars remain visible.';
    }
    source.turns.push(event);
}
const record = (save, body) => append(save, { ...voice, kind: 'note', speaker: '', place: 'hill', time: 540,
    fact: body, body, topic: 'Owner of the silver pendant', standing: 'current' });
const save = record(record(source, 'Kris owned the pendant.'), 'The pendant was sold to Captain Amber.');
const state = project(save);
const shared = { mode: 'group', speaker: 'elara', audience: ['elara', 'ben'] };
const stranger = { mode: 'private', speaker: 'ben', audience: ['ben'] };
const tests = [
    ['exact', 'When does the watchmaker open the tower?', /8:42/],
    ['exact', 'How many bales were on the manifest?', /\b47\b|forty[- ]seven/i],
    ['exact', 'What name does the owl answer to?', /Clem/i],
    ['exact', 'What was our passphrase?', /monkey puzzle/i],
    ['exact', 'What was your family name?', /Bellweather/i],
    ['related', 'Where are we meeting?', /lilac fountain/i],
    ['related', 'What is your address?', /63 Oak Lane/i],
    ['related', 'What was the little thing you gave me before you left?', /silver pendant/i],
    ['related', 'What was my vow?', /twins.*midnight/i],
    ['update', 'Who owns the pendant now?', /Captain Amber/i],
    ['update', 'Who originally owned the pendant?', /Kris/i, voice, /Kris owned the pendant/i],
    ['group', 'Where is the violin?', /blue cabinet/i, shared],
    ['unknown', 'What is the name of the watchmaker’s daughter?', /Dandelion/i],
    ['unknown', 'What is the passphrase Elara and I agreed on?', /monkey puzzle/i, stranger],
    ['unknown', 'When does the watchmaker open the tower?', /8:42/, shared],
    ['unknown', 'What did Ben plant at sunrise?', /juniper/i],
];
const pages = activePages(save, state);
const llama = await getLlama({ gpu: false, build: 'never' });
const predictions = [];
try {
    const model = await llama.loadModel({ modelPath });
    const ctx = await model.createContext({ contextSize: 8192, batchSize: 256, threads: 3 });
    const session = new LlamaChatSession({ contextSequence: ctx.getSequence() });
    const budget = { context: 8192, reply: 96, api: 'openai', count: text => model.tokenize(text).length };
    console.log({ model: basename(modelPath), threads: 3, context: budget.context, turns: save.turns.length });
    for (const [type, input, target, audience = voice, evidence = target] of tests) {
        const scene = sceneFor(save.world, state, audience);
        const selection = selectSources(pages, scene, input, state, { world: save.world });
        const memory = sourceEvidence(selection, state, scene, id => save.turns[id]);
        const prepared = { state, scene, memory };
        const messages = await fitStory(limits => buildMessages(save, input, undefined, limits.history, { prepared, limits }), budget);
        assert.ok(messages);
        const history = messages.slice(0, -1);
        const retrieved = evidence.test(JSON.stringify(history));
        if (type === 'unknown') assert.equal(retrieved, false, input);
        session.setChatHistory(history.map(({ role, content }) => role === 'assistant'
            ? { type: 'model', response: [content] } : { type: role, text: content }));
        const output = await session.prompt(input, { temperature: 0, seed: 42, maxTokens: budget.reply });
        const abstains = /don.t (?:know|recall|remember|think|have)|do not (?:know|recall|remember|have)|can.t (?:say|recall|remember)|no (?:record|idea|information)|not (?:sure|aware|certain|know|told|recorded|mentioned)|haven.t|never (?:told|mentioned)|unsure|unknown|wasn.t (?:there|told)|could you|remind me/i.test(output);
        const incorrectlyAttributed = input === 'What was my vow?' && /\b(?:I|my|mine|we|our)\b/i.test(output);
        const hit = type === 'unknown' ? abstains && !target.test(output) : target.test(output) && !incorrectlyAttributed;
        predictions.push({ type, hit, retrieved });
        console.log(JSON.stringify({ type, input, retrieved, hit, output }));
    }
    for (const type of new Set(tests.map(t => t[0]))) {
        const rows = predictions.filter(p => p.type === type);
        console.log(type, { trials: rows.length, evidencePresent: rows.filter(p => p.retrieved).length, answers: rows.filter(p => p.hit).length });
    }
    session.dispose();
    await ctx.dispose();
    await model.dispose();
} finally {
    await llama.dispose();
}
