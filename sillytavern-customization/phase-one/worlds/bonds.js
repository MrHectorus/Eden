// Deliberately small changes. The model describes a reaction, it never assigns a number.
const profiles = {
    guarded: { trust: 9, respect: 24, affection: 6, tension: 16, mood: 'Watchful', favors: 'reliable', wary: 'pushy' },
    steady: { trust: 20, respect: 21, affection: 9, tension: 7, mood: 'Focused', favors: 'capable', wary: 'dishonest' },
    warm: { trust: 24, respect: 17, affection: 14, tension: 4, mood: 'At ease', favors: 'kind', wary: 'cruel' },
    curious: { trust: 15, respect: 20, affection: 10, tension: 9, mood: 'Curious', favors: 'playful', wary: 'pushy' },
};

const responses = {
    kind: { trust: 2, affection: 3, tension: -2, mood: 'Touched' },
    reliable: { trust: 4, respect: 2, tension: -2, mood: 'Relieved' },
    capable: { respect: 4, trust: 1, mood: 'Impressed' },
    playful: { affection: 3, tension: -1, mood: 'Amused' },
    vulnerable: { trust: 3, affection: 2, mood: 'Thoughtful' },
    mutual: { affection: 2, tension: -1, mood: 'Flustered' },
    uneasy: { tension: 3, mood: 'Uneasy' },
    pushy: { tension: 7, trust: -3, romance: -3, mood: 'Wary' },
    dishonest: { trust: -7, respect: -3, tension: 6, mood: 'Suspicious' },
    cruel: { trust: -5, affection: -5, respect: -3, tension: 6, romance: -4, mood: 'Hurt' },
    repair: { tension: -4, trust: 1, mood: 'Thoughtful' },
    refused: { tension: 1, mood: 'Disappointed' },
    boundary: { tension: 2, mood: 'Reserved' },
};

export const reactions = Object.keys(responses);
export const dimensions = ['trust', 'respect', 'affection', 'romance', 'tension'];
const profile = person => profiles[person.nature] ?? profiles.steady;
const bounded = value => Math.max(0, Math.min(100, value));

/** @param {object} person Cast member. @param {boolean} familiar An established tie. @returns {object} */
export function initialBond(person, familiar) {
    const { trust, respect, affection, tension, mood } = profile(person);
    const bonus = familiar ? 14 : 0;
    return {
        trust: trust + bonus, respect: respect + bonus, affection: affection + bonus, tension, romance: 0,
        mood, until: 0, daily: {}, meetings: 0, visits: 0, seen: null, interest: false, boundary: false, last: null,
    };
}

/** @param {object} person Cast member. @param {object} bond Their current feelings. @returns {boolean} */
export function canCourt(person, bond) {
    return person.romance === true && person.age >= 18 && !bond.boundary && bond.meetings >= 3
        && bond.trust >= 25 && bond.affection >= 20 && bond.tension < 30;
}

/** @param {object} person Cast member. @param {object} bond Current bond. @param {number} now World minutes. @returns {string} */
export function moodAt(person, bond, now) {
    if (now < bond.until) return bond.mood;
    if (bond.tension > 48) return 'On edge';
    if (bond.trust > 60 && bond.affection > 45) return 'At ease';
    return profile(person).mood;
}

/**
 * Apply one witnessed exchange during replay. Frequent repeats lose their benefit for the day.
 * @param {object} person Cast member.
 * @param {object} bond Mutable projection, never a saved card.
 * @param {object} event Accepted turn with its source and time.
 * @param {number} turn Source turn index.
 */
export function respond(person, bond, event, turn) {
    bond.meetings++;
    if (event.action === 'time') bond.visits++;
    const type = event.reaction;
    if (!Object.hasOwn(responses, type)) return;
    const reaction = responses[type];
    const day = Math.floor(event.time / 1440);
    if (bond.daily.day !== day) bond.daily = { day };
    const prior = bond.daily[type] ?? 0;
    bond.daily[type] = prior + 1;
    const { favors, wary } = profile(person);
    const changes = {};
    const mutual = type === 'mutual' && canCourt(person, bond);
    for (const key of dimensions) {
        let amount = reaction[key] ?? 0;
        if (key === 'romance' && mutual) amount = bond.interest ? 4 : 2;
        if (!amount) continue;
        const good = key === 'tension' ? amount < 0 : amount > 0;
        if (type === favors || type === wary) amount += Math.sign(amount);
        if (good && prior > 0 && !event.milestone) amount = prior === 1 ? Math.trunc(amount / 2) : 0;
        const next = bounded(bond[key] + amount);
        if (next !== bond[key]) changes[key] = next - bond[key];
        bond[key] = next;
    }
    if (mutual) bond.interest = true;
    if (type === 'boundary') bond.boundary = true;
    const declinedAdvance = type === 'refused' && event.kind === 'reply';
    if (bond.boundary || declinedAdvance || bond.tension >= 30 || ['pushy', 'cruel', 'dishonest'].includes(type)) bond.interest = false;
    bond.mood = type === 'mutual' && !mutual ? 'Thoughtful' : reaction.mood;
    bond.until = event.time + (bond.tension >= 30 ? 720 : 180);
    if (Object.keys(changes).length) bond.last = { turn, changes, type };
}
