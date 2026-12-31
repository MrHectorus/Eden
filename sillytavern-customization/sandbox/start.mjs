import { execFileSync, execSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { install, source } from '../install.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const project = realpathSync(resolve(here, '../..'));
const checkout = join(project, 'test-results', 'eden-top-nav');
const marker = join(checkout, '.eden-sandbox');
const qa = process.argv.includes('--qa');
const dev = process.argv.includes('--dev');
const branch = dev && execFileSync('git', ['branch', '--show-current'], { cwd: project, encoding: 'utf8' }).trim();
const variant = branch === 'eden/classic' ? 'classic' : branch === 'eden/gallery' ? 'gallery' : '';
if (dev && !variant) throw new Error('Run --dev from the eden/classic or eden/gallery worktree.');
const profile = join('test-results', qa ? 'qa' : variant || 'preview');
const port = qa ? 18933 : variant === 'classic' ? 18934 : variant === 'gallery' ? 18935 : 18932;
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

// Browser cookies ignore ports. The sandbox patch gives each preview its own session name.
const serverFile = 'src/server-main.js';
writeFileSync(join(checkout, serverFile), execFileSync('git', ['show', 'HEAD:' + serverFile], { cwd: checkout }));
const patch = readFileSync(join(here, 'session.patch'), 'utf8').replaceAll('\r\n', '\n');
execFileSync('git', ['apply', '-'], { cwd: checkout, input: patch });
const refresh = () => install(join(checkout, profile, 'default-user'), qa ? '' : variant || 'gallery');
refresh();

cpSync(join(here, 'seed.mjs'), join(checkout, 'test-results/seed.mjs'));
execFileSync(process.execPath, ['test-results/seed.mjs', profile, join(here, 'portraits.webp')], options);

if (!process.argv.includes('--prepare')) {
    console.log(`Eden sandbox · http://127.0.0.1:${port}/`);
    let pending;
    const watcher = dev && watch(source, { recursive: true }, () => {
        clearTimeout(pending);
        pending = setTimeout(() => {
            try {
                refresh();
                console.log('Eden updated. Reload the page.');
            } catch (error) {
                console.error('Eden update failed', error);
            }
        }, 180);
    });
    const server = spawn(process.execPath, [
        'server.js', '--configPath', profile + '.yaml', '--dataRoot', profile,
        '--port', String(port), '--listen', 'false', '--browserLaunchHostname', '127.0.0.1',
        '--browserLaunchEnabled', String(!qa && process.argv.includes('--open')),
    ], options);
    server.on('exit', code => {
        if (watcher) watcher.close();
        process.exitCode = code ?? 1;
    });
}
