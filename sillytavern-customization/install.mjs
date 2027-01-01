import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const source = join(here, 'phase-one');
const runtime = [
    'boot.js', 'boot.css', 'index.js', 'home.js', 'chat.js', 'settings.js', 'settings.css', 'themes.js', 'pixel-stars.js',
    'dashboard-icons.js', 'dashboard.css', 'lucide-LICENSE.txt', 'fonts.css', 'fonts', 'style.css',
    'worlds-banner.webp', 'worlds.svg', 'persona.svg', 'book.svg', 'lib', 'classic', 'gallery', 'worlds',
];

/**
 * Install only the extension runtime. Publish the manifest after both interfaces are in place.
 * @param {string} profile Path to a single SillyTavern profile.
 * @param {string} [preview] Default interface in an isolated development profile.
 */
export function install(profile, preview = '') {
    const target = join(profile, 'extensions', 'phase-one-navigation');
    mkdirSync(target, { recursive: true });
    const copy = file => cpSync(join(source, file), join(target, file), { recursive: true });
    for (const file of runtime) copy(file);
    if (preview) {
        writeFileSync(join(target, 'startup.js'), `import { start } from './boot.js';\n\nstart('${preview}');\n`);
    } else copy('startup.js');
    copy('manifest.json');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    install(join(here, '..', 'data', 'default-user'));
}
