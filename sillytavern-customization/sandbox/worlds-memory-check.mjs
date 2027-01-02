/* global SillyTavern */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium, webkit, firefox } = requireTest('playwright');
const engine = process.argv.includes('--webkit') ? webkit : process.argv.includes('--firefox') ? firefox : chromium;
const port = process.argv.includes('--alternate-qa') ? 18936 : 18933;
const origin = `http://127.0.0.1:${port}/`;
const browser = await engine.launch({ executablePath: process.env.EDEN_BROWSER_PATH });
const localVectors = process.argv.includes('--local-vectors');
const base = '/scripts/extensions/third-party/phase-one-navigation/worlds/';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [], requests = [], vectors = [];
page.on('pageerror', err => errors.push(err.message));
page.setDefaultTimeout(15000);
let testCookie = false;
let stopNext = false, stopTracker = false, malformedTracker = false;
try {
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
        if (path === '/api/settings/save') return route.fulfill({ json: { result: 'ok' } });
        if (path === '/api/backends/chat-completions/generate') {
            const payload = req.postDataJSON();
            const tracker = payload.messages[0].content.includes('You record one fictional exchange');
            if (!tracker) requests.push(payload.messages);
            if ((stopNext && !tracker) || (stopTracker && tracker)) {
                stopNext = stopTracker = false;
                await page.locator('#eden-voyage [data-cmd=stop]').click();
                return route.abort();
            }
            if (tracker && malformedTracker) {
                malformedTracker = false;
                return route.fulfill({ json: { choices: [{ message: { content: 'Not JSON.' } }] } });
            }
            const content = tracker ? '{"reaction":"neutral","category":"none","relationship":"none","memory":""}' : '“I see.”';
            return route.fulfill({ json: { choices: [{ message: { content } }] } });
        }
        if (path.startsWith('/api/vector/')) {
            if (!testCookie) return route.abort();
            const body = req.postDataJSON();
            vectors.push(body);
            assert.equal(body.source, 'transformers');
            if (!localVectors) return route.fulfill({ status: 503 });
        }
        if (path.startsWith('/api/files/') && !testCookie) return route.abort();
        if (/^\/api\/(secrets|backends|openrouter)\//.test(path) || path.includes('/generate')) return route.fulfill({ json: {} });
        return route.continue();
    });

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('#eden-boot').waitFor();
    assert.ok((await page.context().cookies(origin)).some(c => c.name.endsWith('eden-sandbox-' + port)), 'Requires isolated QA profile');
    testCookie = true;
    await page.locator('#eden-boot [data-interface=gallery]').click();
    await page.locator('#eden-boot').waitFor({ state: 'detached' });
    const id = await page.evaluate(async base => {
        const { createAdventure } = await import(base + 'engine.js');
        const { quay } = await import(base + 'quay.js');
        const ctx = SillyTavern.getContext();
        ctx.chatCompletionSettings.stream_openai = false;
        ctx.chatCompletionSettings.openai_max_context = 8192;
        ctx.powerUserSettings.reduced_motion = true;
        const save = createAdventure(quay, { title: 'The attic', name: 'Sam', focus: 'ines', place: 'pier', persona: '', premise: quay.premise, era: '' });
        delete save.semantic; // Legacy adventure without a preference.
        save.world.cast.find(c => c.id === 'tomas').routine[0] = 'pier';
        const event = { kind: 'reply', mode: 'private', speaker: 'ines', audience: ['ines'], place: 'pier', time: 540 };
        save.turns.push({ ...event, input: 'Our old compass was copper.', body: 'Only you and I know.', category: 'secret', fact: 'The compass was copper.', reaction: 'kind' });
        save.turns.push({ ...event, speaker: 'mara', audience: ['mara'], input: 'The hatch word is jonquil.', body: 'Very well.', category: 'secret', fact: 'Secret jonquil.' });
        save.turns.push({ kind: 'action', time: 540, place: 'pier', mode: 'journal', audience: [], body: 'Two days pass.', effects: { minutes: 2880 } });
        for (let i = 0; i < 655; i++) save.turns.push({ ...event, time: 3420, input: 'Shall we stay? ' + i, body: 'Yes, a little longer.' });
        save.revision = 8;
        save.updated = Date.now();
        const data = btoa(Array.from(new TextEncoder().encode(JSON.stringify(save)), byte => String.fromCharCode(byte)).join(''));
        const response = await fetch('/api/files/upload', {
            method: 'POST', headers: ctx.getRequestHeaders(), body: JSON.stringify({ name: 'eden-voyage-v1-' + save.id + '.json', data }),
        });
        if (!response.ok) throw new Error('Failed to seed a legacy adventure');
        return save.id;
    }, base);
    const dialog = page.locator('#eden-voyage');
    const ready = () => page.locator('#eden-voyage[aria-busy=true]').waitFor({ state: 'detached' });
    const details = dialog.locator('.ev-detail');
    async function command(name, id) {
        const parent = await dialog.isVisible() ? dialog : page.locator('#eden-voyages');
        const button = parent.locator(`[data-cmd="${name}"]` + (id !== undefined ? `[data-id="${id}"]` : '')).first();
        await button.click();
        await ready();
    }
    async function submit(name) {
        await dialog.locator(`[data-form="${name}"] button[type=submit]`).click();
        await ready();
    }
    async function send(input) {
        const composer = dialog.locator('[name=say]');
        await composer.fill(input);
        await composer.press('Enter');
        await ready();
    }
    await page.locator('[data-route=worlds]:visible, [data-do=worlds]:visible').first().click();
    await page.locator('.ev-hero').waitFor();
    await command('resume', id);
    await command('journal');
    await command('memories');
    const semantic = details.locator('[data-cmd=semantic]');
    assert.match(await semantic.innerText(), /Disable semantic search/);
    await command('semantic');
    assert.match(await semantic.innerText(), /Enable semantic search/);
    await command('panel-close');
    await send('What was our compass made of?');
    assert.match(JSON.stringify(requests.at(-1)), /copper/);
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /jonquil/);
    assert.equal(await dialog.locator('.ev-notice:visible').count(), 0);
    await command('close');
    await command('resume', id);
    await command('earlier');
    assert.equal(await dialog.locator('article.ev-turn').count(), 120);
    await command('journal');
    await command('more-notes');
    assert.equal(await details.locator('[data-cmd=inspect]').count(), 60);
    await command('later-notes');
    await command('memories');
    assert.match(await semantic.innerText(), /Enable semantic search/);
    for (const [period, title] of [['scenes', 'Scene'], ['arcs', 'Arc'], ['eras', 'Era'], ['chapters', 'Chapter']]) {
        await dialog.locator('[name=period]').selectOption(period);
        await ready();
        assert.ok((await details.locator('summary').first().innerText()).includes(title));
        if (period === 'scenes') {
            const latest = await details.locator('summary').first().innerText();
            await command('earlier-chapters');
            assert.notEqual(await details.locator('summary').first().innerText(), latest);
            await command('later-chapters');
            assert.equal(await details.locator('summary').first().innerText(), latest);
        }
    }
    await dialog.locator('[name=query]').fill('compass');
    await submit('search-memories');
    assert.match(await details.innerText(), /copper/);
    assert.doesNotMatch(await details.innerText(), /jonquil/);
    await command('inspect', 1);
    await command('memories');
    assert.equal(await details.locator('[name=query]').inputValue(), 'compass');
    await command('inspect', 1);
    await command('pin', 1);
    assert.match(await details.innerText(), /Unpin memory/);
    await command('correct', 1);
    await dialog.locator('[name=text]').fill('Our compass was made of platinum.');
    await dialog.locator('[name=ignore]').check();
    await submit('correct');
    await command('memories');
    await command('record');
    await dialog.locator('[name=topic]').fill('Ownership');
    await dialog.locator('[name=text]').fill('The compass now belongs to Inés.');
    await dialog.locator('[name=day]').fill('2');
    await submit('record');
    assert.match(await details.innerText(), /belongs to Inés/);
    await details.locator('.ev-item').filter({ hasText: 'belongs to Inés' }).first().click();
    await ready();
    assert.match(await details.innerText(), /Happened on day 2. Learned on day 3/);
    await command('memories');
    const corrected = vectors.length;
    const insert = localVectors && page.waitForResponse(response => response.url().endsWith('/api/vector/insert')
        && response.request().postData().includes('platinum') && response.ok(), { timeout: 90000 });
    await command('semantic');
    if (insert) await insert;
    if (!localVectors) {
        await page.locator('.toast-warning').first().waitFor();
        await command('semantic');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await details.locator('details summary').first().click();
    assert.equal(await details.evaluate(el => el.scrollWidth - el.clientWidth), 0);
    if (process.argv.includes('--screenshots')) await page.screenshot({ path: 'test-results/mobile-memories.png' });
    await command('panel-close');
    await send('What happened to the compass?');
    assert.match(JSON.stringify(requests.at(-1)), /platinum/);
    assert.match(JSON.stringify(requests.at(-1)), /belongs to Inés/);
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /copper|jonquil/);
    assert.doesNotMatch(JSON.stringify(vectors), /jonquil/);
    assert.doesNotMatch(JSON.stringify(vectors.slice(corrected)), /copper/);
    if (localVectors) assert.ok(vectors.some(r => r.searchText === 'What happened to the compass?'));
    stopNext = true;
    await send('Cancel this test reply.');
    assert.equal(await dialog.locator('[name=say]').inputValue(), 'Cancel this test reply.');
    assert.doesNotMatch(await dialog.locator('.ev-paper').innerText(), /Cancel this test/);
    await dialog.locator('[name=say]').fill('');
    await command('retry');
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /Cancel this test/);
    stopTracker = true;
    await send('Cancel the tracker.');
    assert.equal(await dialog.locator('[name=say]').inputValue(), 'Cancel the tracker.');
    assert.doesNotMatch(await dialog.locator('.ev-paper').innerText(), /Cancel the tracker/);
    malformedTracker = true;
    await send('The instrument has an ivory dial.');
    await send('What color is its dial?');
    assert.match(JSON.stringify(requests.at(-1)), /ivory dial/);
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /Cancel the tracker/);
    await command('audience');
    await details.locator('[name=party][value=tomas]').check();
    await submit('group');
    await send('What do we remember together?');
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /platinum|jonquil|copper|belongs to Inés|ivory dial/);
    await command('audience');
    await command('private', 'ines');
    await command('player');
    const download = page.waitForEvent('download');
    await command('export');
    const path = await (await download).path();
    await command('panel-close');
    await command('close');
    await command('import');
    await command('restore');
    await dialog.locator('[name=backup]').setInputFiles(path);
    await submit('restore');
    await submit('confirm-restore');
    await command('journal');
    await command('memories');
    assert.match(await details.innerText(), /belongs to Inés/);
    await details.locator('.ev-item').filter({ hasText: 'belongs to Inés' }).first().click();
    await ready();
    assert.match(await details.innerText(), /Happened on day 2. Learned on day 3/);
    await command('memories');
    if (process.argv.includes('--screenshots')) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.screenshot({ path: 'test-results/desktop-memories.png' });
    }
    await dialog.locator('[name=query]').fill('platinum');
    await submit('search-memories');
    await command('inspect', 1);
    await command('branch', 1);
    await dialog.locator('[name=text]').fill('Before the correction');
    await submit('branch');
    await send('What do we know about the compass?');
    assert.match(JSON.stringify(requests.at(-1)), /copper/);
    assert.doesNotMatch(JSON.stringify(requests.at(-1)), /platinum|jonquil|belongs to Inés/);
    assert.deepEqual(errors, []);
    console.log(`${engine.name()} · migration, paging, recall, ${localVectors ? 'local embeddings' : 'failed embeddings'}, correction, cancellation, retry, export, restore and branching passed`);
} catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(-800));
    throw error;
} finally {
    await browser.close();
}
