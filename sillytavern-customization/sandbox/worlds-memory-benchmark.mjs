// Synthetic worlds only. Reads and writes a freshly created temporary directory.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import tiktoken from 'tiktoken';
import { adventureStore, materialize, prepareMemory } from '../phase-one/worlds/archive.js';
import { backupBlob, readBackup } from '../phase-one/worlds/backup.js';
import { fitStory, fitsContext, formattedPrompt } from '../phase-one/worlds/context.js';
import { append, branch, createAdventure, project, turnCount } from '../phase-one/worlds/engine.js';
import { worldDraft } from '../phase-one/worlds/library.js';
import { buildMessages } from '../phase-one/worlds/story.js';

const trials = [
    ['My mother left a silver pendant as a farewell gift.', 'I take out the little thing you gave me before you left.', 'silver pendant'],
    ['At my wedding you wore a coral ribbon.', 'What did I wear when you got married?', 'coral ribbon'],
    ['The rendezvous is at the lilac fountain.', 'Where are we meeting?', 'lilac fountain'],
    ['The passphrase was tender apricot.', 'What secret code should I use?', 'tender apricot'],
    ['I bought the halberd for nine florins.', 'What weapon did you purchase?', 'halberd'],
    ['Our home stands at 63 Oak Lane.', 'Remind me of our address.', '63 Oak Lane'],
    ['Old Ivo died beside a cedar tree.', 'Where was his funeral?', 'cedar tree'],
    ['My arm was wounded on the briar fence.', 'Where did your injury happen?', 'briar fence'],
    ['My favourite vessel is the Quiet Heron.', 'Which boat do you like?', 'Quiet Heron'],
    ['I paid eleven crowns for the stables.', 'What was the price?', 'eleven crowns'],
    ['Fennel is poisonous to my cat.', 'What should the cat avoid?', 'Fennel'],
    ['The owl answers to Clem.', 'What name does the owl answer to?', 'Clem'],
    ['We cross the marsh only during fog.', 'When is it safe to cross the marsh?', 'during fog'],
    ['You promised to guard the twins until midnight.', 'What was your vow?', 'twins until midnight'],
    ['The lock opens with a brass feather.', 'Where is our key?', 'brass feather'],
    ['My grandmother invented a chess variant called Dawn.', 'Who invented our chess variant?', 'grandmother'],
    ['The painting was signed Ambrose.', 'Who signed the painting?', 'Ambrose'],
    ['The concert starts at 8:42 sharp.', 'When is the concert?', '8:42'],
    ['Our cargo manifest lists 47 bales of cotton.', 'What does our manifest say?', '47 bales'],
    ['The last train goes to Saint Isidore.', 'Where does the last train go?', 'Saint Isidore'],
    ['El cuaderno rojo está en Sevilla.', '¿Dónde está el cuaderno?', 'Sevilla'],
    ['宝石藏在青松桥下。', '宝石在哪儿？', '青松桥'],
    ['Les volets de Luc sont dorés.', 'Quelle est la couleur des volets ?', 'dorés'],
    ['My telescope was made in Delft.', 'Where was that telescope made?', 'Delft'],
];

const world = worldDraft({
    title: 'The Observatory', places: [{ id: 'hill', name: 'South Hill' }],
    cast: [{ id: 'a', name: 'Elara' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cara' }],
});
const space = (who, mode = 'private') => ({ mode, audience: mode === 'group' ? ['a', 'b'] : mode === 'world' ? ['a', 'b', 'c'] : [who], speaker: who });
const start = { place: 'hill', focus: 'a', title: 'Benchmark', persona: '', name: 'Kris', premise: 'The observatory is open.', era: '' };
const count = 100000;
const sentence = 'Outside the glass dome the clouds stretch over the fields. Strands of light touch the nearest ridge. The observers turn the wheel one more notch and record their findings. ';
function corpus() {
    const save = createAdventure(world, start);
    const targets = new Map(trials.map(([body], i) => [250 + i * 3200, body]));
    let time = 540;
    for (let n = 0; n < count; n++) {
        if (n && n % 125 === 0) {
            save.turns.push({ kind: 'action', action: 'rest', time, place: 'hill', body: 'Rest.', effects: { minutes: 1440 }, mode: 'journal', audience: [] });
            time += 1440;
        }
        const secret = targets.get(n);
        const other = !secret && n % 5 === 1;
        const scene = secret ? space('a') : other ? space('b') : n % 7 === 0 ? space('b', 'group') : space('a');
        const event = {
            kind: 'reply', time, place: 'hill', ...scene,
            input: secret ? 'Go on.' : 'How clear is the sky? Observation ' + n + '.',
            body: secret || (other ? 'PRIVATE-B-ONLY ' : '') + sentence.repeat(3) + ' Log ' + n,
        };
        if (n % 20 === 0 && !secret) Object.assign(event, { category: 'plan', fact: 'Next observation ' + n, reaction: 'reliable' });
        if (n % 100 === 0 && !secret) event.milestone = true;
        save.turns.push(event);
    }
    save.scene = space('a');
    return save;
}

const root = resolve(tmpdir());
const folder = await mkdtemp(join(root, 'eden-archive-'));
const tokenizer = tiktoken.get_encoding('o200k_base');
const tokens = text => tokenizer.encode(text, 'all').length;
let reads = 0, writes = 0, bytes = 0;
const io = {
    read: async name => {
        reads++;
        return JSON.parse(await readFile(join(folder, name), 'utf8'));
    },
    write: async (name, data) => {
        writes++;
        const value = JSON.stringify(data);
        bytes += Buffer.byteLength(value);
        await writeFile(join(folder, name), value);
    },
    list: () => readdir(folder),
};
const ms = start => Math.round((performance.now() - start) * 10) / 10;
const store = adventureStore(io);
try {
    const original = corpus();
    const expected = project(original);
    const begin = performance.now();
    await store.save(original);
    const archiveMs = ms(begin);
    const filenames = await io.list();
    const disk = {};
    for (const name of filenames) {
        const key = name.split('-')[1];
        disk[key] = (disk[key] ?? 0) + (await stat(join(folder, name))).size;
    }
    console.log({ cpu: cpus()[0].model, node: process.version, exchanges: count, archiveMs, disk });
    const resume = performance.now();
    reads = 0;
    const cards = await store.list(filenames);
    const save = await store.load(cards.saved[0]);
    assert.deepEqual(project(save), expected);
    console.log({ resumeMs: ms(resume), reads, hotEvents: save.turns.length });
    const cold = performance.now();
    await prepareMemory(save, 'A cool evening.');
    console.log({ coldSearchMs: ms(cold) });
    const results = [];
    for (const related of [false, true]) {
        const latency = [], failures = [], lengths = [];
        for (const [, input, target] of trials) {
            const mark = performance.now();
            const prepared = await prepareMemory(save, input, { related });
            latency.push(ms(mark));
            const budget = { context: 16384, reply: 2000, api: 'openai', count: tokens };
            const messages = await fitStory(limits => buildMessages(save, input, undefined, limits.history, { prepared, limits }), budget);
            assert.ok(await fitsContext(messages, budget));
            const prompt = formattedPrompt(messages, 'openai');
            lengths.push(tokens(prompt));
            assert.ok(!prompt.includes('PRIVATE-B-ONLY'));
            if (!prompt.includes(target)) failures.push(target);
        }
        latency.sort((a, b) => a - b);
        results.push({ related, recall: (trials.length - failures.length) / trials.length,
            p95: latency[Math.ceil(latency.length * .95) - 1], maxTokens: Math.max(...lengths), failures });
    }
    console.log(results);
    for (const scene of [space('a', 'group'), space('', 'world'), space('c')]) {
        const together = { ...save, scene };
        const input = 'What was in the sky? Silver pendant, telescope, cargo?';
        const prepared = await prepareMemory(together, input);
        const text = JSON.stringify(buildMessages(together, input, undefined, 14000, { prepared }).slice(0, -1));
        assert.doesNotMatch(text, /PRIVATE-B-ONLY|farewell gift|47 bales|Delft/);
    }
    for (const api of ['openai', 'textgenerationwebui', 'kobold']) {
        for (const context of [1024, 2048, 4096, 8192, 16384, 32768, 128000]) {
            const input = 'How is the next observation looking?';
            const budget = { context, reply: Math.min(2048, context / 4), api, count: tokens };
            const prepared = await prepareMemory(save, input);
            const packet = await fitStory(limits => buildMessages(save, input, undefined, limits.history, { prepared, limits }), budget);
            assert.ok(packet && await fitsContext(packet, budget), api + ' ' + context);
        }
    }
    writes = bytes = 0;
    const accepted = append(save, { ...save.turns.at(-1), input: 'Keep going.' });
    const after = await store.save(accepted);
    assert.equal(turnCount(after), turnCount(original) + 1);
    console.log({ appendWrites: writes, appendBytes: bytes });
    const earlier = branch(await materialize(save, 100), 100, 'Before');
    assert.doesNotMatch(JSON.stringify(buildMessages(earlier, 'What did you give me?')), /silver pendant/);
    const backup = await backupBlob(after);
    const restored = await readBackup(backup);
    assert.deepEqual(project(restored), project(after));
    assert.equal(turnCount(restored), turnCount(after));
    assert.equal(restored.turns.find(e => e.input === 'Go on.').body, trials[0][0]);
    console.log({ backupBytes: backup.size, elapsedMs: ms(begin), peakMb: Math.round(process.resourceUsage().maxRSS / 1024) });
    assert.ok(results[1].recall >= 0.95, 'Minimum recall');
    assert.ok(results[1].p95 < 200, 'Retrieval latency');
} finally {
    tokenizer.free();
    if (dirname(folder) === root && basename(folder).startsWith('eden-archive-')) await rm(folder, { recursive: true, force: true });
}
