// Stress the actual file routes and browser runtime in a disposable profile only.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium, webkit, firefox } = requireTest('playwright');
const engine = process.argv.includes('--webkit') ? webkit : process.argv.includes('--firefox') ? firefox : chromium;
const port = process.argv.includes('--alternate-qa') ? 18936 : 18933;
const origin = `http://127.0.0.1:${port}/`;
const browser = await engine.launch({ executablePath: process.env.EDEN_BROWSER_PATH });
const base = '/scripts/extensions/third-party/phase-one-navigation/worlds/';
try {
    const page = await browser.newPage();
    const errors = [];
    let verified = false;
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => {
        if (message.text().startsWith('Benchmark ')) console.log(message.text());
    });
    await page.route('**/*', async route => {
        const req = route.request();
        if (!req.url().startsWith(origin)) return route.abort();
        const path = new URL(req.url()).pathname;
        if (path === '/api/settings/get') {
            const response = await route.fetch();
            const data = await response.json();
            data.settings = JSON.stringify({ ...JSON.parse(data.settings), firstRun: false, main_api: 'openai', auto_connect: false });
            return route.fulfill({ json: data });
        }
        if (path.startsWith('/api/files/') && !verified) return route.abort();
        if (/^\/api\/(backends|openrouter|horde|secrets|vector|novelai)\//.test(path)
            || path === '/api/settings/save' || path.includes('/generate')) return route.fulfill({ json: {} });
        return route.continue();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('#eden-boot').waitFor();
    assert.ok((await page.context().cookies(origin)).some(c => c.name.endsWith('eden-sandbox-' + port)), 'Requires isolated QA profile');
    verified = true;
    await page.locator('#eden-boot [data-interface=gallery]').click();
    await page.locator('#eden-boot').waitFor({ state: 'detached' });
    const data = await page.evaluate(async base => {
        const { saveAdventure, openAdventure, loadLibrary } = await import(base + 'storage.js');
        const { prepareMemory, memoryPages } = await import(base + 'archive.js');
        const { backupBlob, readBackup } = await import(base + 'backup.js');
        const { createAdventure, append, project, turnCount } = await import(base + 'engine.js');
        const { buildMessages } = await import(base + 'story.js');
        const { quay } = await import(base + 'quay.js');
        const ms = start => Math.round((performance.now() - start) * 10) / 10;
        let fresh = createAdventure(quay, { title: 'The almanac', name: 'Kris', place: 'pier', focus: 'ines', premise: quay.premise });
        const event = { kind: 'reply', mode: 'private', speaker: 'ines', audience: ['ines'], place: 'pier', time: 540 };
        const prompts = Array.from({ length: 24 }, (_, i) => ['Which ledger is in box B' + (83 + i) + '?', 'Number-' + (19000 + 17 * i)]);
        let id = 0;
        for (let i = 0; i < 100000; i++) {
            if (i % 4100 === 3 && id < prompts.length) {
                fresh.turns.push({ ...event, input: 'What did you find?', body: 'Box B' + (83 + id) + ' has ledger ' + prompts[id][1] + '.' });
                id++;
            } else if (i % 20 === 0) {
                fresh.turns.push({ ...event, input: 'Our old harbour.', body: 'Classified-Pink-164', speaker: 'mara', audience: ['mara'], category: 'secret' });
            } else {
                fresh.turns.push({ ...event, input: 'Observation ' + i,
                    body: 'At the harbour we watch the last of the boats sail past the lighthouse. '.repeat(5) + i });
            }
        }
        const start = performance.now();
        const saved = await saveAdventure(fresh);
        fresh = null;
        const archive = ms(start);
        console.log('Benchmark browser archive ' + archive + ' ms');
        const begin = performance.now();
        const library = await loadLibrary();
        const card = library.saved.find(e => e.id === saved.id);
        const resume = await openAdventure(card);
        const open = ms(begin);
        const warming = performance.now();
        await memoryPages(resume, project(resume));
        const warmup = ms(warming);
        const latency = [], failures = [];
        for (const [input, target] of prompts) {
            const mark = performance.now();
            const prepared = await prepareMemory(resume, input);
            const rendered = JSON.stringify(buildMessages(resume, input, undefined, 14000, { prepared }));
            latency.push(ms(mark));
            if (!rendered.includes(target) || rendered.includes('Classified-Pink-164')) failures.push(target);
        }
        latency.sort((a, b) => a - b);
        const mark = performance.now();
        const next = await saveAdventure(append(resume, { ...event, input: 'Stay.', body: 'Okay.' }));
        const appendMs = ms(mark);
        const exportStart = performance.now();
        const blob = await backupBlob(next);
        const backup = await readBackup(blob);
        return { archive, open, warmup, latency, failures, appendMs, window: next.turns.length, cardHasHistory: Boolean(card.turns),
            exportAndParse: ms(exportStart), bytes: blob.size, count: turnCount(backup), last: backup.turns.at(-1).input };
    }, base);
    console.log(engine.name(), data);
    assert.deepEqual(errors, []);
    assert.deepEqual(data.failures, []);
    assert.equal(data.count, 100002);
    assert.equal(data.last, 'Stay.');
    assert.equal(data.cardHasHistory, false);
    assert.ok(data.window < 320);
    assert.ok(data.latency[Math.ceil(data.latency.length * .95) - 1] < 200, 'Warm retrieval under 200 ms');
} finally {
    await browser.close();
}
