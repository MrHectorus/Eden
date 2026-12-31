import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const project = realpathSync(resolve(here, '../..'));
const checkout = join(project, 'test-results', 'eden-top-nav');
const marker = join(checkout, '.eden-sandbox');
const qa = process.argv.includes('--qa');
const profile = join('test-results', qa ? 'qa' : 'preview');
const port = qa ? 18933 : 18932;
const options = { cwd: checkout, stdio: 'inherit' };

// Never start SillyTavern, run post-install or prepare sample data in the main checkout.
if (!existsSync(checkout)) {
    mkdirSync(dirname(checkout), { recursive: true });
    if (realpathSync(dirname(checkout)) !== dirname(checkout)) throw new Error('Expected a local test-results folder.');
    execFileSync('git', ['clone', '--quiet', '--local', '--shared', project, checkout], { stdio: 'inherit' });
    writeFileSync(marker, 'Eden navigation sandbox\n', { flag: 'wx' });
}
if (!existsSync(marker) || realpathSync(checkout) !== checkout) {
    throw new Error('The preview folder does not belong to this sandbox.');
}

if (!existsSync(join(checkout, 'node_modules/.package-lock.json'))) {
    execSync('npm ci --prefer-offline --no-fund --no-audit', options);
}

const extension = join('sillytavern-customization', 'phase-one');
const staging = join(checkout, extension);
const target = join(checkout, profile, 'default-user', 'extensions', 'phase-one-navigation');
const runtime = [
    'index.js', 'home.js', 'chat.js', 'settings.js', 'settings.css', 'themes.js', 'pixel-stars.js',
    'dashboard-icons.js', 'dashboard.css', 'lucide-LICENSE.txt', 'fonts.css', 'fonts',
    'style.css', 'worlds-banner.webp', 'worlds.svg', 'persona.svg', 'book.svg', 'lib',
];
for (const file of runtime) cpSync(join(project, extension, file), join(staging, file), { recursive: true });
// Browser cookies ignore ports. The sandbox patch gives each preview its own session name.
const serverFile = 'src/server-main.js';
writeFileSync(join(checkout, serverFile), execFileSync('git', ['show', 'HEAD:' + serverFile], { cwd: checkout }));
execFileSync('git', ['apply', '--ignore-space-change', join(here, 'integration.patch')], options);
mkdirSync(target, { recursive: true });
for (const file of runtime) cpSync(join(staging, file), join(target, file), { recursive: true });
for (const file of ['topbar.js', 'gallery.js']) cpSync(join(here, file), join(target, file));
appendFileSync(join(target, 'style.css'), '\n' + readFileSync(join(here, 'sandbox.css'), 'utf8'));
cpSync(join(project, extension, 'manifest.json'), join(target, 'manifest.json'));

cpSync(join(here, 'seed.mjs'), join(checkout, 'test-results/seed.mjs'));
execFileSync(process.execPath, ['test-results/seed.mjs', profile, join(here, 'portraits.webp')], options);

if (!process.argv.includes('--prepare')) {
    console.log(`Eden sandbox · http://127.0.0.1:${port}/`);
    const server = spawnSync(process.execPath, [
        'server.js', '--configPath', profile + '.yaml', '--dataRoot', profile,
        '--port', String(port), '--listen', 'false', '--browserLaunchHostname', '127.0.0.1',
        '--browserLaunchEnabled', String(!qa && process.argv.includes('--open')),
    ], options);
    if (server.error) throw server.error;
    process.exitCode = server.status ?? 1;
}
