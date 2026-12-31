import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Keep Playwright in the existing tests package. Exercise the QA profile only.
const requireTest = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium, webkit } = requireTest('playwright');
const url = 'http://127.0.0.1:18933/';
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const browser = await engine.launch({ executablePath: process.env.EDEN_BROWSER_PATH });
try {
    for (const width of [1440, 390, 320]) {
        const mobile = width < 760;
        const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 900 }, hasTouch: mobile, isMobile: mobile });
        const find = selector => page.locator(selector);
        const press = target => mobile ? target.tap() : target.click();
        const click = selector => press(find(selector));
        await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await find('#eden-topbar').waitFor();
        const isolated = (await page.context().cookies(url)).some(cookie => cookie.name.endsWith('-eden-sandbox-18933'));
        assert.ok(isolated, 'Expected the isolated QA session');
        await find('#preloader, #loader[open]').first().waitFor({ state: 'hidden' });
        await click('.lab-views [data-layout=gallery]');
        await find('.lab-gallery').waitFor();
        const selected = find('.lab-thumbs button[aria-pressed=true]');
        await selected.press('Home');
        const first = await selected.innerText();
        await click('.lab-next');
        assert.notEqual(await selected.innerText(), first);
        await selected.press('ArrowLeft');
        assert.equal(await selected.innerText(), first);

        const photo = find('.lab-photo');
        const box = await photo.boundingBox();
        await page.mouse.move(box.x + box.width / 4, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 3 / 4, box.y + box.height / 2, { steps: 6 });
        await page.mouse.up();
        assert.equal(await find('dialog[open] .eden-character-details').count(), 0);
        await press(photo);
        await find('dialog[open] .eden-character-details').waitFor();
        await page.keyboard.press('Escape');
        await find('dialog[open] .eden-character-details').waitFor({ state: 'hidden' });

        const search = find('#eden-characters .eden-search input');
        await press(search);
        await search.fill('cassian');
        await click('.lab-views [data-layout=cards]');
        assert.equal(await find('.eden-morph .eden-caption strong').innerText(), 'Cassian');
        await click('.lab-views [data-layout=gallery]');
        assert.equal(await find('.lab-title strong').innerText(), 'Cassian');
        await search.fill('');
        assert.equal(await find('#eden-home').evaluate(home => home.scrollWidth - home.clientWidth), 0);

        await click('.lab-settings');
        await click('#st-shell-theme-trigger');
        await find('#eden-gradient-menu').waitFor();
        await page.keyboard.press('Escape');
        await find('#eden-gradient-menu').waitFor({ state: 'hidden' });
        await click('#eden-topbar [data-route=worlds]');
        await find('#eden-home[data-eden-view=worlds]').waitFor();
        await click('#lab-chats');
        await find('#st-shell-search input').fill('cassian');
        await press(find('#st-shell-drawer .st-shell-result').filter({ hasText: 'Cassian' }).first());
        await find('#chat .mes[mesid="2"]').waitFor();
        await find('.lab-current strong').waitFor();
        assert.equal(await find('.lab-current strong').innerText(), 'Cassian');
        await click('.lab-brand');
        await find('.lab-gallery').waitFor();
        assert.equal(await find('#st-shell-drawer').isVisible(), false);
        await page.close();
        console.log(`${engine.name()} · ${width}px passed`);
    }
} finally {
    await browser.close();
}
