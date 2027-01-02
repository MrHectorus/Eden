/* global SillyTavern */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium, webkit, firefox } = requireTest('playwright');
const engine = process.argv.includes('--webkit') ? webkit : process.argv.includes('--firefox') ? firefox : chromium;
const text = process.argv.includes('--text');
const api = text ? 'textgenerationwebui' : 'openai';
const port = process.argv.includes('--alternate-qa') ? 18936 : 18933;
const origin = `http://127.0.0.1:${port}/`;
const browser = await engine.launch({ executablePath: process.env.EDEN_BROWSER_PATH });
const files = new Map();
const requests = [];
const tracking = [];
let failWrite = false;

try {
    for (const [layout, width] of [['gallery', 1440], ['classic', 390]]) {
        const mobile = width < 760;
        const page = await browser.newPage({ viewport: { width, height: 848 }, isMobile: mobile && engine !== firefox, hasTouch: mobile });
        const errors = [];
        page.on('pageerror', err => errors.push(err.message));
        // No real keys, provider requests, native chat writes or persistent adventures.
        await page.route('**/*', async route => {
            const req = route.request();
            if (!req.url().startsWith(origin)) return route.abort();
            const path = new URL(req.url()).pathname;
            if (path === '/api/settings/get') {
                const response = await route.fetch();
                const data = await response.json();
                data.settings = JSON.stringify({ ...JSON.parse(data.settings), firstRun: false, main_api: api, max_context: 8192, auto_connect: false });
                return route.fulfill({ json: data });
            }
            if (path === '/api/settings/save') return route.fulfill({ json: { result: 'ok' } });
            if (path === `/api/backends/${text ? 'text' : 'chat'}-completions/generate`) {
                const payload = req.postDataJSON();
                const prompt = text ? payload.prompt : JSON.stringify(payload.messages);
                const reply = content => route.fulfill({ json: { choices: [text ? { text: content } : { message: { content } }] } });
                if (prompt.includes('You record one fictional exchange')) {
                    assert.equal(payload.stream, false);
                    tracking.push(JSON.parse(text ? prompt.split('\n\nuser: ').at(-1).split('\n\nassistant:')[0] : payload.messages.at(-1).content));
                    const content = JSON.stringify({ reaction: 'kind', category: 'none', memory: '', relationship: 'none' });
                    return reply(content);
                }
                assert.equal(payload.stream, !mobile);
                requests.push(prompt);
                const content = '“I heard you.”';
                if (!payload.stream) return reply(content);
                const event = JSON.stringify({ choices: [{ index: 0, delta: { content }, text: content }] });
                return route.fulfill({ contentType: 'text/event-stream', body: `data: ${event}\n\ndata: [DONE]\n\n` });
            }
            if (path === '/api/files/list') return route.fulfill({ json: [...files.keys()].filter(name => name.startsWith(req.postDataJSON().prefix)) });
            if (path === '/api/files/verify') return route.fulfill({ json: Object.fromEntries(req.postDataJSON().urls.map(url => [url, files.has(url.split('/').pop())])) });
            if (path === '/api/files/upload') {
                if (failWrite) return route.fulfill({ status: 503 });
                const { name, data } = req.postDataJSON();
                files.set(name, Buffer.from(data, 'base64').toString('utf8'));
                return route.fulfill({ json: { path: '/user/files/' + name } });
            }
            if (path.startsWith('/user/files/')) return route.fulfill({ contentType: 'application/json', body: files.get(path.split('/').pop()) });
            if (/^\/api\/(secrets|backends|openrouter)\//.test(path) || path.includes('/generate')) return route.fulfill({ json: {} });
            return route.continue();
        });
        const dialog = page.locator('#eden-voyage');
        const ready = () => page.locator('#eden-voyage[aria-busy=true]').waitFor({ state: 'detached' });
        async function command(name, id) {
            const parent = await dialog.isVisible() ? dialog : page.locator('#eden-voyages');
            const element = parent.locator(`[data-cmd="${name}"]` + (id ? `[data-id="${id}"]` : '')).first();
            await (mobile ? element.tap() : element.click());
            await ready();
        }
        async function send(text) {
            const composer = dialog.locator('[name=say]');
            await composer.fill(text);
            await composer.press('Enter');
            await ready();
        }

        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.locator('#eden-boot').waitFor();
        assert.ok((await page.context().cookies(origin)).some(c => c.name.endsWith('eden-sandbox-' + port)), 'Requires the isolated QA checkout');
        await page.locator(`#eden-boot [data-interface=${layout}]`).click();
        await page.locator('#eden-boot').waitFor({ state: 'detached' });
        await page.locator('[data-route=worlds]:visible, [data-do=worlds]:visible').first().click();
        await page.locator('.ev-hero').waitFor();
        await page.evaluate(({ stream, api }) => {
            const ctx = SillyTavern.getContext();
            if (ctx.mainApi !== api) throw new Error('The active API does not match the test.');
            ctx.chatCompletionSettings.stream_openai = stream;
            ctx.textCompletionSettings.streaming = stream;
            ctx.powerUserSettings.reduced_motion = true;
        }, { stream: !mobile, api });
        if (!mobile) {
            await command('new');
            await dialog.locator('button[type=submit]').click();
            await ready();
            await command('actions');
            await command('act', 'accept');
            await send('The passphrase is violet-rudder-147.');
            assert.match(requests.at(-1), /violet-rudder-147/);
            await command('map');
            await command('go', 'shop');
            await command('cast');
            await command('person', 'mara');
            await command('private', 'mara');
            failWrite = true;
            await send('Do you know what I am bringing?');
            assert.doesNotMatch(requests.at(-1), /violet-rudder-147|hid her from a patrol/);
            failWrite = false;
            await command('retry-save');
            assert.equal(requests.length, 2);
            assert.equal(tracking.length, 2);
            assert.doesNotMatch(JSON.stringify(tracking[1]), /violet-rudder-147|hid her from a patrol/);
            await command('actions');
            await command('act', 'deliver');
            await command('close');
        } else {
            await command('resume');
            await command('map');
            await command('go', 'pier');
            await command('cast');
            await command('person', 'ines');
            await command('private', 'ines');
            await send('Do you remember?');
            assert.match(requests.at(-1), /violet-rudder-147/);
            assert.doesNotMatch(requests.at(-1), /Mara received the chart/);
            await command('actions');
            await command('act', 'prove');
            await command('player');
            assert.match(await dialog.locator('.ev-detail').innerText(), /600/);
            assert.equal(requests.length, 3);
            assert.equal(tracking.length, 3);
            const heads = [...files.keys()].filter(name => name.startsWith('eden-voyage-v2-'));
            assert.equal(heads.length, 1);
            const head = JSON.parse(files.get(heads[0]));
            assert.equal(head.recap.errand, 'paid');
            assert.equal(head.turns, undefined);
            assert.equal(head.count, 9);
            assert.equal(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), 0);
        }
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`${engine.name()} · ${api} · ${layout} · ${width}px passed`);
    }
} finally {
    await browser.close();
}
