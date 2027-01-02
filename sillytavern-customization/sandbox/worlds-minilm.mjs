/* global SillyTavern */
// Run against an isolated, seeded sandbox with the default local model.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium } = requireTest('playwright');
const port = process.argv.includes('--alternate-qa') ? 18936 : 18933;
const origin = 'http://127.0.0.1:' + port + '/';
const browser = await chromium.launch({ executablePath: process.env.EDEN_BROWSER_PATH });
const page = await browser.newPage();
const errors = [], writes = [];
let vectorSettings = {};
page.on('pageerror', err => errors.push(err.message));
try {
    const api = page.request;
    const { token } = await (await api.get(origin + 'csrf-token')).json();
    assert.ok((await page.context().cookies(origin)).some(c => c.name.endsWith('eden-sandbox-' + port)));
    async function vector(method, body) {
        const response = await api.post(origin + 'api/vector/' + method, {
            headers: { 'X-CSRF-Token': token }, data: { source: 'transformers', ...body }, timeout: 240000,
        });
        assert.ok(response.ok(), method + ' returned ' + response.status());
        if (['query', 'query-multi', 'list'].includes(method)) return response.json();
    }

    const collectionId = 'lore-' + crypto.randomUUID();
    const clue = 'The lighthouse keeper hides a silver pendant inside the grandfather clock.';
    const text = 'There are many rows of wooden chairs in the old city hall. '.repeat(185) + clue.repeat(4);
    await vector('insert', { collectionId, items: [{ text, hash: 91, index: 4 }] });
    assert.deepEqual(await vector('list', { collectionId }), [91]);
    const query = { searchText: clue, topK: 5, threshold: 0.25 };
    const result = await vector('query', { collectionId, ...query });
    assert.deepEqual(result.hashes, [91]);
    assert.ok(result.metadata[0].text.includes(clue) && result.metadata[0].text.length < text.length);
    const multi = await vector('query-multi', { collectionIds: [collectionId], ...query });
    assert.deepEqual(multi[collectionId], result);
    const absent = { searchText: 'How many moons orbit Saturn?', threshold: 0.99 };
    assert.deepEqual(await vector('query', { collectionId, ...absent }), { hashes: [], metadata: [] });
    assert.deepEqual(await vector('query-multi', { collectionIds: [collectionId], ...absent }), {});
    await vector('delete', { collectionId, hashes: [91] });
    assert.deepEqual(await vector('list', { collectionId }), []);
    console.log('Long entry, matching passage, cutoff, deduplication and deletion passed.');

    await page.route('**/*', async route => {
        const req = route.request();
        if (!req.url().startsWith(origin)) return route.abort();
        const path = new URL(req.url()).pathname;
        if (path === '/api/settings/save') return route.fulfill({ json: { result: 'ok' } });
        if (path === '/api/settings/get') {
            const data = await (await route.fetch()).json();
            const settings = JSON.parse(data.settings);
            settings.extension_settings ??= {};
            settings.extension_settings.vectors = vectorSettings;
            data.settings = JSON.stringify({ ...settings, firstRun: false, auto_connect: false });
            return route.fulfill({ json: data });
        }
        if (/^\/api\/(secrets|backends|openrouter)\//.test(path) || path.includes('/generate')) return route.fulfill({ json: {} });
        if (path === '/api/vector/insert') writes.push(req.postDataJSON());
        return route.continue();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('#eden-boot [data-interface=gallery]').click();
    await page.locator('#eden-boot').waitFor({ state: 'detached' });
    await page.waitForFunction(() => window.vectors_rearrangeChat && document.getElementById('vectors_enabled_chats'));
    assert.equal(await page.locator('#vectors_enabled_chats').isChecked(), true);
    await vector('purge', { collectionId: 'Elara - First meeting' });
    const chat = await page.evaluate(async clue => {
        const ctx = SillyTavern.getContext();
        await ctx.selectCharacterById(ctx.characters.findIndex(c => c.name === 'Elara'));
        const docs = [clue, ...Array.from({ length: 34 }, (_, i) => 'I packed Box ' + i + ' with apples.')];
        ctx.chat.splice(0, ctx.chat.length, ...docs.map(mes => ({ name: 'Elara', mes, is_system: false, is_user: false, extra: {} })));
        ctx.chat.push({ name: 'Hidden', mes: 'Hidden message', is_system: true, extra: {} });
        return { id: ctx.getCurrentChatId(), size: docs.length };
    }, clue);
    assert.ok(chat.id.includes('Elara'));
    const deadline = Date.now() + 60000;
    while ((await vector('list', { collectionId: chat.id })).length !== chat.size) {
        assert.ok(Date.now() < deadline, 'Local index did not finish rebuilding');
        await delay(500);
    }
    assert.ok(writes.length > 1 && writes.every(write => write.source === 'transformers' && write.collectionId === chat.id));
    assert.ok(!JSON.stringify(writes).includes('Hidden message'));
    const prompts = await page.evaluate(async probes => {
        const ctx = SillyTavern.getContext();
        for (const [id, value] of Object.entries({ vectors_query: 1, vectors_score_threshold: 0.99 })) {
            const control = document.getElementById(id);
            control.value = value;
            control.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const values = [];
        for (const mes of probes) {
            const messages = [...ctx.chat, { name: 'Rowan', mes, is_user: true, is_system: false, extra: {} }];
            await window.vectors_rearrangeChat(messages, 8192, () => {}, 'normal');
            values.push(ctx.extensionPrompts['3_vectors']?.value || '');
        }
        return values;
    }, [clue, absent.searchText]);
    assert.ok(prompts[0].includes(clue));
    assert.equal(prompts[1], '');
    vectorSettings = await page.evaluate(() => {
        document.getElementById('vectors_enabled_chats').click();
        return SillyTavern.getContext().extensionSettings.vectors;
    });
    assert.equal(vectorSettings.enabled_chats, false);
    for (const profile of [vectorSettings, { source: 'openai' }, { source: 'openai', enabled: true }, { source: 'transformers', summarize: true }]) {
        vectorSettings = profile;
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.locator('#eden-boot [data-interface=gallery]').click();
        await page.waitForFunction(() => window.vectors_rearrangeChat && document.getElementById('vectors_enabled_chats'));
        assert.equal(await page.locator('#vectors_enabled_chats').isChecked(), false);
    }
    assert.deepEqual(errors, []);
    console.log('Automatic local chat index, hidden messages and thresholded prompt recall passed.');
} finally {
    await browser.close();
}
