import { initialBond, respond } from './bonds.js';

/** @returns {string} A stable ID, including on LAN connections without secure-context APIs. */
export const newId = () => crypto.randomUUID?.() ?? SillyTavern.getContext().uuidv4();

export const DAY = 1440;
export const START = 9 * 60;
export const TRAVEL = 30;
const watches = ['Morning', 'Afternoon', 'Evening', 'Night'];
const weather = ['Clear', 'Sea mist', 'Light rain', 'Fresh wind', 'Overcast', 'Clear'];

/** @param {number} time Elapsed minutes from midnight of day one. @returns {object} */
export function clock(time) {
    const hour = Math.floor(time % DAY / 60);
    const watch = hour < 6 || hour >= 21 ? 3 : hour < 12 ? 0 : hour < 18 ? 1 : 2;
    const day = Math.floor(time / DAY) + 1;
    const minute = String(time % 60).padStart(2, '0');
    return { day, watch, phase: watches[watch], hour, stamp: `${String(hour).padStart(2, '0')}:${minute}`, weather: weather[(day - 1 + watch) % weather.length] };
}

/** @param {object} person Cast member. @param {number} time World minutes. @returns {string} */
export const whereabouts = (person, time) => person.routine[clock(time).watch];

/** @param {object} world World snapshot. @param {object} state Current projection. @returns {object[]} */
export const present = (world, state) => world.cast.filter(person => whereabouts(person, state.time) === state.place);

/** @param {object} world World snapshot. @param {string} id Place ID. @returns {object} */
export const placeOf = (world, id) => world.places.find(place => place.id === id);

/** @param {object} world World snapshot. @param {string} id Character ID. @returns {object|undefined} */
export const personOf = (world, id) => world.cast.find(person => person.id === id);

/**
 * Resolve the speaker and the actual witnesses, even after someone moves away.
 * @param {object} world World snapshot.
 * @param {object} state Current projection.
 * @param {object} [choice] Preferred mode, speaker and group.
 * @returns {object}
 */
export function sceneFor(world, state, choice = {}) {
    const here = present(world, state).map(person => person.id);
    const speaker = choice.speaker;
    if (!here.includes(speaker) || choice.mode === 'world') return { mode: 'world', speaker: '', audience: here };
    if (choice.mode === 'private') return { mode: 'private', speaker, audience: [speaker] };
    if (choice.mode === 'group') {
        const party = here.filter(id => id === speaker || choice.audience?.includes(id));
        if (party.length > 1) return { mode: 'group', speaker, audience: party };
        return { mode: 'private', speaker, audience: [speaker] };
    }
    return { mode: 'talk', speaker, audience: here };
}

/**
 * The log owns all changes. Replay a prefix to inspect or branch without mutating its parent.
 * @param {object} save Adventure.
 * @param {number} [through] Last included turn, zero-based.
 * @returns {object}
 */
export function project(save, through = save.turns.length - 1) {
    const { world, start } = save;
    const state = {
        time: START, place: start.place, coins: 240, stamina: 90, renown: 0, skill: 0, bounty: 0,
        errand: 'open', clue: false, repaired: false, learned: false, reached: false, deadline: null,
        bonds: Object.fromEntries(world.cast.map(c => [c.id, initialBond(c, c.id === start.tie)])),
        corrections: new Map(), ignored: new Set(), visits: new Set(), activities: new Set(),
    };
    // Replaying the affected reaction also restores any daily caps and later mood changes.
    for (let i = 0; i <= through; i++) {
        const event = save.turns[i];
        if (event.kind !== 'correct') continue;
        state.corrections.set(event.target, event.body);
        if (event.ignoreReaction) state.ignored.add(event.target);
        else state.ignored.delete(event.target);
    }
    for (let i = 0; i <= through; i++) {
        const event = save.turns[i];
        if (['correct', 'checkpoint', 'note', 'account'].includes(event.kind)) continue;
        if (event.speaker) {
            const exchange = state.ignored.has(i) ? { ...event, reaction: '' } : event;
            respond(personOf(world, event.speaker), state.bonds[event.speaker], exchange, i);
        }
        const effect = event.effects ?? {};
        if (effect.to) state.place = effect.to;
        state.time += effect.minutes ?? 0;
        for (const key of ['coins', 'renown', 'skill', 'stamina', 'bounty']) {
            if (effect[key]) state[key] = Math.max(0, state[key] + effect[key]);
        }
        state.stamina = Math.min(100, state.stamina);
        for (const key of ['errand', 'clue', 'repaired', 'learned', 'reached', 'deadline', 'late']) {
            if (effect[key] !== undefined) state[key] = effect[key];
        }
        if (event.action) state.activities.add(`${clock(event.time).day}/${event.action}/${event.speaker || ''}`);
        state.visits.add(state.place);
        if (i === through || event.kind === 'opening' || effect.to || effect.minutes) {
            for (const person of present(world, state)) {
                state.bonds[person.id].seen = { place: state.place, time: state.time };
            }
        }
    }
    return state;
}

/**
 * @param {object} world Standalone snapshot of the chosen library edition.
 * @param {object} start Player, premise and arrival.
 * @returns {object}
 */
export function createAdventure(world, start) {
    const arrival = placeOf(world, start.place);
    const here = present(world, { time: START, place: start.place }).map(person => person.id);
    const story = world.id === 'one-piece' && start.place === 'pier' && here.includes('ines');
    const focus = here.includes(start.focus) ? personOf(world, start.focus) : null;
    const speaker = focus?.id || (story ? 'ines' : here[0] ?? '');
    const privateOpening = focus?.pastimes && focus.greeting;
    const intro = world.id === 'one-piece' ? story && world.intro : start.place === world.start && world.intro;
    const body = start.opening || privateOpening || (!focus && intro) || arrival.description;
    const scene = focus ? { mode: 'private', speaker, audience: [speaker] } : { mode: speaker ? 'talk' : 'world', speaker, audience: here };
    return {
        version: 1, id: newId(), revision: 0, title: start.title, world: structuredClone(world), start,
        scene,
        turns: [{ kind: 'opening', time: START, place: start.place, audience: scene.audience, mode: scene.mode, body, nextScene: scene }],
    };
}

/** @param {object} save Current adventure. @param {object} event Accepted event. @returns {object} */
export function append(save, event) {
    const next = { ...save, turns: [...save.turns, event] };
    const state = project(next);
    next.scene = sceneFor(save.world, state, event.nextScene || save.scene);
    return next;
}

/** @param {object} save Current adventure. @param {number} through Last turn to retain. @param {string} title Branch title. @returns {object} */
export function branch(save, through, title) {
    if (!Number.isInteger(through) || through < 0 || through >= save.turns.length) throw new RangeError('Invalid branch point');
    const turns = save.turns.slice(0, through + 1);
    const last = turns.findLast(e => e.nextScene || e.kind === 'reply');
    const scene = sceneFor(save.world, project(save, through), last?.nextScene || last || { mode: 'world' });
    return { ...save, id: newId(), revision: 0, parent: { id: save.id, through }, title, turns, scene };
}

/**
 * A single audience boundary for history, recollections, lore triggers and every model backend.
 * No narrator gets asides. Named groups get the intersection of what their members heard.
 * @param {object} event Recorded exchange.
 * @param {object} scene Resolved audience of the next exchange.
 * @returns {boolean}
 */
export function perceived(event, scene) {
    if (['correct', 'checkpoint'].includes(event.kind) || event.mode === 'journal') return false;
    if (scene.mode === 'world') {
        if (event.mode === 'private' || event.mode === 'group') return false;
        return scene.audience.every(id => event.audience.includes(id));
    }
    return scene.audience.length > 0 && scene.audience.every(id => event.audience.includes(id))
        && (event.mode !== 'private' || scene.mode === 'private');
}

/** @param {object} save Current adventure. @param {object} state Projection. @param {object} scene Resolved next exchange. @returns {object[]} */
export function evidence(save, state, scene) {
    const result = [];
    save.turns.forEach((event, index) => {
        if (!perceived(event, scene)) return;
        if (state.corrections.has(index)) {
            const body = state.corrections.get(index);
            if (body) result.push({ kind: event.kind === 'account' ? 'account' : 'note', body, fact: body, time: event.time, place: event.place, source: event.source, index });
        } else result.push({ ...event, index });
    });
    return result;
}
