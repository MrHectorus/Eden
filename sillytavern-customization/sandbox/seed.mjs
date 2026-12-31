// The launcher runs this copy from the sandbox checkout on first use only.
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [, , profile, sheet] = process.argv;
const profiles = ['preview', 'qa', 'classic', 'gallery'].map(name => join('test-results', name));
if (!existsSync('.eden-sandbox') || !profiles.includes(profile)) {
    throw new Error('Use the sandbox launcher to create the sample profile.');
}

const user = join(profile, 'default-user');
const seed = join(user, '.sample-library');
if (!existsSync(seed)) {
    await import('../src/fetch-patch.js');
    const { Jimp, JimpMime } = await import('../src/jimp.js');
    const { write } = await import('../src/character-card-parser.js');
    const atlas = await Jimp.read(sheet);
    const username = 'Rowan';
    const settings = JSON.parse(readFileSync('default/content/settings.json', 'utf8'));
    const writeNew = (file, data) => {
        if (existsSync(file)) return;
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, data, { flag: 'wx' });
    };
    writeNew(join(user, 'settings.json'), JSON.stringify({ ...settings, firstRun: false, username }, null, 4));
    const stories = [
        ['Elara', 'Forest ranger', 'The paths through Eldoria change while you sleep. Elara knows them by the sound of the leaves, but tonight she hears footsteps on a road that vanished a hundred years ago.',
            '*A moth settles on her wrist. In the distance, a bell sounds twice.* “Did you hear that? There hasn’t been a tower here since my grandmother was a girl.”',
            'Which way would you go?', '“The longer way.” *She offers you her hand.* “The trees remember who took the shortcut.”'],
        ['Cassian', 'Sea captain', 'One night a year, an island appears beyond the reef. Cassian has sailed there twice. His logbook ends before the first crossing.',
            '*He nudges a brass compass across the chart table.* “Tell me what it points to.”',
            'It’s pointing straight down.', '“Then we’re right on time.” *He folds the map along an old salt stain.*'],
        ['Zahra', 'Keeper of the gates', 'Zahra guards the arches of a city built into the canyon walls. Every sunset, a single traveler may ask her to open a gate to the past.',
            '“There are seven gates.” *She traces a small circle in the sand.* “Only one takes you home.”',
            'How will I know which one?', '“You’ll recognize the light under the door.”'],
        ['Ren', 'Wandering swordsman', 'A courier with no master, Ren carries a letter across the mountain pass. The seal is yours. You have never seen it before.',
            '*Red leaves collect on the steps.* “I was told to wait here until the first snow.”'],
        ['Iris', 'Astronomer', 'The youngest keeper of the royal observatory has misplaced a constellation. She suspects someone slipped it between the pages of a book.',
            '*Iris holds an open atlas up to the lantern.* “The ink is still warm. I think we just missed it.”'],
        ['Orin', 'Alchemist', 'Orin trades in bottled memories from a workshop above the old library. His most valuable vial bears tomorrow’s date.',
            '“Before you uncork it, tell me one thing. What would you like to forget?”'],
    ];
    const width = atlas.width / 3;
    const height = atlas.height / 2;
    for (const [i, [name, role, description, greeting, question, reply]] of stories.entries()) {
        const chat = name + ' - First meeting';
        const portrait = atlas.clone().crop({ x: (i % 3) * width + 2, y: Math.floor(i / 3) * height + 2, w: width - 4, h: height - 4 });
        const data = {
            name, description, personality: role, scenario: '', first_mes: greeting, mes_example: '',
            creator_notes: '', creator: 'Eden', character_version: '1', system_prompt: '',
            post_history_instructions: '', alternate_greetings: [], tags: [role, 'Fantasy'],
            extensions: { fav: i === 0, world: i === 0 ? 'Eldoria' : '' },
        };
        const card = { spec: 'chara_card_v2', spec_version: '2.0', chat, data };
        writeNew(join(user, 'characters', name + '.png'), write(await portrait.getBuffer(JimpMime.png), JSON.stringify(card)));
        if (!reply) continue;
        const file = join(user, 'chats', name, chat + '.jsonl');
        if (existsSync(file)) continue;
        const time = Date.now() - [15, 140, 1800][i] * 60000;
        const messages = [greeting, question, reply].map((mes, index) => ({
            name: index === 1 ? username : name, is_user: index === 1, is_system: false,
            send_date: new Date(time + 60000 * index).toISOString(), mes, extra: {},
        }));
        const header = { chat_metadata: {}, user_name: username, character_name: name };
        writeNew(file, [header, ...messages].map(row => JSON.stringify(row)).join('\n'));
        utimesSync(file, new Date(time), new Date(time));
    }
    writeNew(seed, 'Sample library created.\n');
}
