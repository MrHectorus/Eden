import { DAY, TRAVEL, clock, placeOf, present, sceneFor } from './engine.js';
import { canCourt } from './bonds.js';

const dusk = time => Math.floor(time / DAY) * DAY + 18 * 60;
const nextMorning = time => (Math.floor((time + 18 * 60) / DAY) + 1) * DAY - 18 * 60;
const privateTo = speaker => ({ mode: 'private', speaker, audience: [speaker] });

/**
 * Return only choices available here and now. Authored changes are explicit, independent of AI prose.
 * @param {object} save Adventure.
 * @param {object} state Current projection.
 * @returns {object[]}
 */
export function activities(save, state) {
    const { world } = save;
    const { time, place, bonds } = state;
    const { day, hour } = clock(time);
    const here = present(world, state);
    const audience = here.map(c => c.id);
    const available = [];
    const already = (action, id = '') => state.activities.has(`${day}/${action}/${id}`);
    function offer(action, label, icon, body, effects = {}, extra = {}) {
        available.push({ label, icon, event: {
            kind: 'action', action, time, place, body, effects, mode: 'world', audience, ...extra,
        } });
    }
    function aside(action, label, icon, id, body, reaction, effects = {}, extra = {}) {
        const scene = privateTo(id);
        offer(action, label, icon, body, effects, { ...scene, nextScene: scene, reaction, ...extra });
    }

    if (world.id === 'one-piece') {
        if (audience.includes('ines')) {
            if (['open', 'declined'].includes(state.errand)) {
                const deadline = dusk(time) + (hour >= 18 ? DAY : 0);
                aside('accept', 'Promise to deliver the chart in private', 'scroll', 'ines',
                    'Inés waits for the dockhands to pass before handing over the chart.\n\n“Straight to Mara, before the shutters close. And if anyone asks, I pay the going rate.” Her thumb lingers on the ribbon. “She hid me from a patrol once. Keep that between us.”',
                    'reliable', { errand: 'carrying', deadline }, { fact: 'The player promised Inés to deliver the chart to Mara before dusk. Inés privately revealed that Mara once hid her from a patrol.', milestone: true });
                if (state.errand === 'open') aside('decline', 'Turn down the errand', 'hand', 'ines',
                    '“Fair enough.” Inés tucks the chart under her arm and scratches a fresh figure onto the notice. “I should have asked what you came here for.”',
                    'refused', { errand: 'declined' }, { fact: 'The player declined. Inés kept the chart.' });
            }
            if (state.errand === 'carrying') {
                aside('return', 'Give the chart back', 'rotate-left', 'ines',
                    'Inés checks the ribbon and folds the chart away. “Better this than losing it.”',
                    'refused', { errand: 'returned' }, { fact: 'Inés has the chart back. The delivery was called off.' });
            }
            if (['carrying', 'delivered'].includes(state.errand) && !state.activities.has(`${day}/claim/ines`)) {
                aside('claim', 'Tell Inés the chart arrived', 'comment', 'ines',
                    '“I’ll take your word for it.” Inés marks a small question mark in the margin. “Did she give you anything for me?”',
                    '', {}, { fact: 'The player claims delivery. Inés has yet to see independent proof.', source: 'claim' });
            }
            if (state.errand === 'delivered') {
                aside('prove', 'Show Inés the signed receipt', 'receipt', 'ines',
                    'Inés turns the receipt to the light and laughs at the little gull beside the signature. “She still draws them backwards.” A stack of coins slides across the table. “My copy of the map is yours if you find the missing coast.”',
                    state.late ? 'kind' : 'reliable', { errand: 'paid', coins: 360, renown: 3 },
                    { fact: 'Inés examined Mara’s signed receipt and paid 360 berries. The promise is settled.', milestone: true });
            }
        }
        if (state.errand === 'carrying' && place === 'shop' && audience.includes('mara')) {
            aside('deliver', 'Hand the chart to Mara', 'map', 'mara',
                'Mara breaks the seal, checks the numbers and writes a receipt on the back of a ferry ticket. “If Inés complains about the paper, tell her I saved the good stuff for the map.”',
                'reliable', { errand: 'delivered', late: time >= state.deadline, renown: 1 },
                { fact: 'Mara received the chart and gave the player a signed receipt.', milestone: true });
        }
        if (place === 'kitchen' && state.coins >= 40 && !already('eat')) {
            offer('eat', 'Order a meal', 'bowl-food', 'Soup comes with a heel of bread and a place at the long table. Outside, a ferry makes the crossing and returns.',
                { minutes: 45, coins: -40, stamina: 30 });
        }
        if (place === 'light' && !state.clue) {
            offer('ledger', 'Read the signal ledger', 'book-open', 'On a page stiff with salt, a pilot has sketched two lights where the map shows empty sea. The bearing is a stitch east of north.',
                { minutes: 30, clue: true, skill: 1 }, { audience: [], mode: 'journal', fact: 'The ledger bears a penciled position for the lost island.' });
        }
        if (place === 'ship' && audience.includes('tomas') && !state.repaired && state.stamina >= 20) {
            aside('mend', 'Help Tomás mend the tide gate', 'hammer', 'tomas', 'The last wedge bites. Tomás tests the joint with his boot. “Fine. I’ll let you sign your name on it.” He leaves a pencil on the rail.',
                'capable', { repaired: true, skill: 1, stamina: -20, minutes: 60, renown: 1 });
        }
        if (audience.includes('ivo') && !state.learned) {
            aside('lesson', 'Ask Ivo about the channel marks', 'anchor', 'ivo', 'Ivo sets two cups in the middle of the table, one a finger’s breadth behind the other. “Keep them lined up. The sea will try to talk you out of it.”',
                'playful', { learned: true, skill: 1, minutes: 30 });
        }
        if (place === 'ship' && state.clue && state.repaired && state.learned && !state.reached && state.stamina >= 35) {
            offer('survey', 'Sail out to survey the hidden coast', 'sailboat',
                'When the two lights overlap, white cliffs rise from the mist. A line of laundry flaps above a landing no chart admits exists. By the time the Petrel makes port again, a fresh coastline runs along the edge of the survey sheet.',
                { reached: true, skill: 2, minutes: 240, stamina: -35, renown: 8, coins: 600 }, { fact: 'The Petrel returned with a survey of the lost coast.' });
        }
        if (place === 'pier' && !already('run') && state.stamina >= 15) {
            offer('run', 'Smuggle a parcel past customs', 'box', 'A sealed parcel vanishes into a waiting skiff. The runner pays in coins. Across the steps, a customs clerk takes down a description.',
                { minutes: 30, coins: 100, stamina: -15, bounty: 150, renown: -2 });
        }
    }

    const partner = here.find(c => c.id === save.scene.speaker);
    const opening = save.archive?.opening ?? save.turns[0].body;
    if (partner?.pastimes && !bonds[partner.id].meetings && partner.greeting && opening !== partner.greeting) {
        offer('hello', 'Say hello', 'comment', partner.greeting, {}, save.scene);
    }
    if (partner && !already('time', partner.id)) {
        const quiet = {
            guarded: 'For a while there is no need to talk. When the silence breaks, it is over a small detail almost everyone else misses.',
            warm: 'An hour slips by in good company. A story about a terrible meal earns a laugh and a better story in return.',
            curious: 'One question leads to another. An hour later the subject is still open, with two competing theories and no clear winner.',
            steady: 'The work goes faster with a second pair of hands. The last few minutes pass in comfortable silence.',
        };
        const reaction = { guarded: 'reliable', warm: 'kind', curious: 'playful', steady: 'capable' };
        const pastime = partner.pastimes?.[bonds[partner.id].visits % partner.pastimes.length];
        aside('time', pastime?.label || 'Spend an hour together', 'mug-hot', partner.id,
            pastime?.body || quiet[partner.nature], pastime?.reaction || reaction[partner.nature], { minutes: 60 },
            { fact: pastime ? 'An hour together. ' + pastime.body : 'Spent an hour together.' });
    }
    if (partner && canCourt(partner, bonds[partner.id]) && bonds[partner.id].interest && !already('date', partner.id)) {
        aside('date', partner.date?.label || 'Join them for a date', 'heart', partner.id,
            partner.date?.body || 'A quiet hour together, away from routine. There is time to talk and no need to make plans beyond today.',
            'mutual', { minutes: 60 }, { fact: 'A date was proposed and accepted. It creates no obligation.' });
    }
    offer('wait', 'Wait an hour', 'hourglass-half', 'An hour passes.', { minutes: 60, stamina: 5 }, { mode: 'journal', audience: [] });
    offer('rest', 'Rest until morning', 'moon', 'The first light of morning settles over the roofs.', { minutes: nextMorning(time) - time, stamina: 100 }, { mode: 'journal', audience: [] });
    return available;
}

/**
 * @param {object} world World snapshot.
 * @param {object} state Current projection.
 * @param {string} to Destination.
 * @returns {object} Arrival, with only observable evidence.
 */
export function travel(world, state, to) {
    const place = placeOf(world, to);
    if (!place || state.place === to) throw new RangeError('Invalid destination');
    const arrival = { place: to, time: state.time + TRAVEL };
    const scene = sceneFor(world, arrival, { mode: 'world' });
    const closed = world.id === 'one-piece' && to === 'shop' && ![0, 1].includes(clock(arrival.time).watch);
    const roll = state.errand === 'carrying' ? ' A roll of paper is visible under your arm.' : '';
    return {
        kind: 'travel', ...arrival, ...scene, nextScene: scene, effects: { to, minutes: TRAVEL, stamina: -3 },
        body: (closed ? 'The shutters are down. A wooden sign gives the opening hour as six in the morning.' : place.description) + roll,
    };
}
