/* global SillyTavern */
// Exercise the real preset and generation adapters with synthetic data. Never forward a generation.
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
    for (const api of ['openai', 'textgenerationwebui', 'kobold', 'novel', 'koboldhorde']) {
        const page = await browser.newPage();
        const errors = [], requests = [];
        let hordeText = '';
        page.on('pageerror', err => errors.push(err.message));
        await page.route('**/*', async route => {
            const req = route.request();
            if (!req.url().startsWith(origin)) return route.abort();
            const path = new URL(req.url()).pathname;
            if (path === '/api/settings/get') {
                const response = await route.fetch();
                const data = await response.json();
                data.settings = JSON.stringify({ ...JSON.parse(data.settings), firstRun: false, main_api: api,
                    max_context: 8192, amount_gen: 256, auto_connect: false });
                return route.fulfill({ json: data });
            }
            if (path === '/api/horde/text-models') return route.fulfill({ json: [{ name: 'Synthetic', cluster: 'qa', performance: 1, count: 1 }] });
            if (path === '/api/horde/text-workers') return route.fulfill({ json: [{ cluster: 'qa', models: ['Synthetic'], max_context_length: 4096, max_length: 256, trusted: true }] });
            if (path === '/api/horde/task-status') return route.fulfill({ json: { done: true, generations: [{ text: hordeText, model: 'Synthetic', worker_name: 'QA' }] } });
            if (path.endsWith('/generate') || path === '/api/horde/generate-text') {
                const body = req.postDataJSON();
                const prompt = body.prompt || body.input || JSON.stringify(body.messages);
                const tracking = prompt.includes('You record one fictional exchange');
                const text = tracking ? '{"reaction":"neutral","category":"none","relationship":"none","memory":""}' : 'Agreed.';
                requests.push({ prompt, tracking, context: body.params?.max_context_length, reply: body.params?.max_length || body.max_length || body.max_tokens || body.max_completion_tokens });
                hordeText = text;
                return route.fulfill({ json: { id: 'qa', results: [{ text }], output: text, choices: [{ text, message: { content: text } }] } });
            }
            if (/^\/api\/(files|secrets|backends|openrouter|horde|novelai)\//.test(path) || path === '/api/settings/save') return route.fulfill({ json: {} });
            return route.continue();
        });

        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.locator('#eden-boot').waitFor();
        assert.ok((await page.context().cookies(origin)).some(c => c.name.endsWith('eden-sandbox-' + port)), 'Requires isolated QA profile');
        await page.locator('#eden-boot [data-interface=gallery]').click();
        await page.locator('#eden-boot').waitFor({ state: 'detached' });
        const result = await page.evaluate(async ({ base, api }) => {
            const { requestReply } = await import(base + 'request.js');
            const { createAdventure, sceneFor, project } = await import(base + 'engine.js');
            const { quay } = await import(base + 'quay.js');
            const ctx = SillyTavern.getContext();
            if (ctx.mainApi !== api) throw new Error('Unexpected API ' + ctx.mainApi);
            ctx.chatCompletionSettings.stream_openai = false;
            ctx.chatCompletionSettings.openai_max_context = 8192;
            ctx.chatCompletionSettings.openai_max_tokens = 256;
            ctx.textCompletionSettings.streaming = false;
            if (api === 'koboldhorde') {
                const { getHordeModels, horde_settings } = await import('/scripts/horde.js');
                horde_settings.models = ['Synthetic'];
                horde_settings.auto_adjust_context_length = true;
                await getHordeModels(false);
            }
            const save = createAdventure(quay, { place: 'pier', title: 'The attic', name: 'Kai', focus: 'ines', premise: quay.premise, persona: '', era: '' });
            const other = save.world.cast[1];
            other.routine[0] = 'pier';
            const event = { kind: 'reply', mode: 'private', speaker: 'ines', audience: ['ines'], place: 'pier', time: 540 };
            const group = sceneFor(save.world, project(save), { mode: 'group', speaker: 'ines', audience: [other.id] });
            save.scene = group;
            save.turns.push({ ...event, input: 'The private passphrase is cerulean.', body: 'Understood.', category: 'secret' });
            save.turns.push({ ...event, ...group, input: 'The dock number is eleven.', body: 'And the crate is limewood.', category: 'plan' });
            for (let i = 0; i < 80; i++) save.turns.push({ ...event, ...group, input: 'What next? ' + i, body: 'All is quiet. '.repeat(22) });
            const signal = new AbortController().signal;
            const input = 'What was the dock number and crate material?';
            const story = await requestReply(save, input, signal, () => {});
            const result = { body: story.body, mode: story.mode, tracker: !story.unreadable };
            if (api === 'openai') {
                const settings = ctx.chatCompletionSettings;
                const change = () => settings.openai_max_context--;
                try {
                    await requestReply(save, input, signal, () => {}, { search: () => { change(); return []; } });
                } catch (error) {
                    result.prevented = error.message.includes('changed');
                }
                const interrupted = await requestReply(save, input, signal, change);
                result.kept = interrupted.unreadable && interrupted.body === 'Agreed.';
                settings.openai_max_context = 512;
                try {
                    await requestReply(save, 'Too much input '.repeat(200), signal, () => {});
                } catch (error) {
                    result.oversize = error.message.includes('Shorten');
                }
            }
            return result;
        }, { base, api });
        assert.deepEqual(errors, []);
        assert.equal(result.body, 'Agreed.');
        assert.equal(result.mode, 'group');
        assert.equal(result.tracker, true, api + ' tracker');
        assert.equal(requests.length, api === 'openai' ? 3 : 2);
        for (const [i, request] of requests.entries()) {
            assert.doesNotMatch(request.prompt, /cerulean/);
            assert.equal(request.tracking, i === 1);
            if (request.tracking) assert.doesNotMatch(request.prompt, /limewood/);
            else assert.match(request.prompt, /limewood/);
            assert.ok(request.reply > 0 && request.reply <= 256, api + ' reply budget ' + request.reply);
            if (api === 'koboldhorde') assert.equal(request.context, 4096);
        }
        if (api === 'openai') assert.ok(result.prevented && result.kept && result.oversize);
        console.log(`${engine.name()} · ${api} · shared history, private exclusion, separate tracking and reply reserve passed`);
        await page.close();
    }
} finally {
    await browser.close();
}
