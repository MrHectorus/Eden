// Optional integration test. SillyTavern may download its configured local embedding model.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createAdventure, append } from '../phase-one/worlds/engine.js';
import { semanticSearch } from '../phase-one/worlds/semantic.js';
import { quay } from '../phase-one/worlds/quay.js';
import { workingMemory } from '../phase-one/worlds/memory.js';
import { buildMessages } from '../phase-one/worlds/story.js';

const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { request } = requireTest('playwright');
const port = process.argv.includes('--model-qa') ? 18939 : process.argv.includes('--alternate-qa') ? 18936 : 18933;
const api = await request.newContext({ baseURL: 'http://127.0.0.1:' + port });
try {
    const { token } = await (await api.get('/csrf-token')).json();
    const cookies = (await api.storageState()).cookies;
    assert.ok(cookies.some(c => c.name.endsWith('eden-sandbox-' + port)), 'Requires isolated QA profile');
    const words = ['It was drizzling outside. I packed an umbrella.', 'The baker sold warm loaves.', 'We took a locomotive through the mountains.', 'My cousin plays violin every morning.'];
    let save = createAdventure(quay, { place: 'pier', focus: 'ines', title: 'Vector test', name: 'Tester' });
    save.semantic = true;
    for (const word of words) save = append(save, { ...save.scene, kind: 'note', place: 'pier', time: 540, fact: word, body: word });
    const ids = new Map();
    const hash = value => {
        if (!ids.has(value)) ids.set(value, ids.size + 1);
        return ids.get(value);
    };
    const index = semanticSearch(hash, async (method, body) => {
        const response = await api.post('/api/vector/' + method, {
            data: { ...body, source: 'transformers' }, headers: { 'X-CSRF-Token': token }, timeout: 240000,
        });
        assert.ok(response.ok(), 'Vector ' + method + ' returned ' + response.status());
        if (['list', 'query-multi'].includes(method)) return response.json();
    });
    let issue;
    await index.start(save, error => { issue = error; });
    if (issue) throw issue;
    const queries = ['What did you bring for the rain?', 'Where do I buy bread?', 'Did we ride the train?', 'Who makes music?'];
    let hits = 0;
    for (const [i, query] of queries.entries()) {
        const matches = await index.search(save, query, new AbortController().signal);
        if (matches[0] === i + 1) hits++;
        console.log(query, matches);
    }
    let exact = 0;
    for (const [i, word] of words.entries()) {
        const [first] = await index.search(save, word, new AbortController().signal);
        if (first === i + 1) exact++;
    }

    // Broaden the pool before testing prompt inclusion. Keep the four original questions in both runs.
    const extended = [
        ['Where did you put the food?', 'I stored the apples and milk in the refrigerator.'],
        ['How will you stay warm?', 'I keep a heavy coat and mittens for the winter.'],
        ['Who looks after your pet?', 'The neighbor feeds my dog while I am away.'],
        ['Where is your job?', 'I work at a small restaurant downtown.'],
        ['Which vehicle did you purchase?', 'They sold me a silver car last month.'],
        ['Who treated your injury?', 'A nurse cleaned my wound and applied a bandage.'],
        ['What shade were the flowers?', 'She carried a bouquet of pink roses.'],
        ['How did he get some sleep?', 'He rested under the blankets on the sofa.'],
        ['What do you read?', 'I love books about ancient Greek history.'],
        ['Where can I get medicine?', 'The pharmacy is on fifth street.'],
        ['Who teaches the kids?', 'Lisa is a schoolteacher.'],
        ['Why are you afraid of heights?', 'I get dizzy standing on the edge of a cliff.'],
    ];
    let larger = { ...save, id: crypto.randomUUID() };
    for (const [, body] of extended) {
        larger = append(larger, { ...larger.scene, kind: 'note', place: 'pier', time: 540, fact: body, body });
    }
    await index.start(larger, error => { issue = error; });
    if (issue) throw issue;
    const all = [...queries, ...extended.map(([query]) => query)];
    let firstMatch = 0, anyMatch = 0;
    for (const [i, query] of all.entries()) {
        const matches = await index.search(larger, query, new AbortController().signal);
        if (matches[0] === i + 1) firstMatch++;
        if (matches.includes(i + 1)) anyMatch++;
    }
    console.log({ questions: all.length, firstMatch, anyMatch });

    // Move all four sources outside normal recall and measure the final prompt with and without embeddings.
    for (let i = 0; i < 40; i++) {
        const text = 'The gate was closed at sundown. Log entry ' + i;
        save = append(save, { ...save.scene, kind: 'note', place: 'pier', time: 540, fact: text, body: text });
    }
    await index.start(save, error => { issue = error; });
    if (issue) throw issue;
    const coverage = { local: 0, hybrid: 0 };
    for (const [i, query] of queries.entries()) {
        const matches = await index.search(save, query, new AbortController().signal);
        for (const [mode, semantic] of Object.entries({ local: [], hybrid: matches })) {
            const prepared = workingMemory(save, query, { semantic });
            const messages = buildMessages(save, query, undefined, 14000, { prepared });
            if (JSON.stringify(messages).includes(words[i])) coverage[mode]++;
        }
    }
    console.log({ exact, topParaphrases: hits, promptCoverage: coverage });
    index.stop();
    assert.equal(exact, 4, 'All four exact references should be the first neighbor');
    assert.ok(hits >= 3, 'Expected at least three correct top answers');
    assert.ok(coverage.hybrid >= 3, 'Expected at least three sources within the final prompt');
} finally {
    await api.dispose();
}
