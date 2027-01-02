import { clock, perceived, project, recollection, sceneFor } from './engine.js';

// The index stores turn numbers. Prompts are always assembled from the corresponding source.
export const memoryVersion = 4;
export const pageSize = 256;
const sceneLength = 25;
const recentLimit = 30;
const matchesPerWord = 16;
const milestoneRank = 7;
const stop = new Set(('that this these those here there what when where which how why about will would could should have your they then with '
    + 'from were does their remember some into again before after was the who you did and are our for can has her his she him had tell please '
    + 'at on in up is of to my we do it he me by or if as be so am an us out still just any').split(' '));
const groupWords = [
    'gift gave give given giving presented keepsake pendant necklace locket heirloom',
    'left leave leaving departed departure farewell goodbye parted sailed',
    'swear swore pledge pledged promised promises promise vow vowed oath word',
    'secret password passphrase code codeword signal cipher countersign',
    'paid payment money price cost coins amount debt owe owed',
    'key keys locked lock unlock safe hiding hid hidden stash stashed',
    'died death dead lost killed slain funeral buried grave',
    'marry married marriage wedding spouse bride husband wife',
    'meet met meeting rendezvous reunion appointment arranged',
    'boat ship ferry vessel voyage sailing sailed crossing',
    'home house residence live lived lives address apartment',
    'bought purchase purchased sold sale traded owner ownership belongs',
    'injury hurt wounded wound injured healed recovery scar',
    'kin relatives family parents mother father parents sister brother',
];
const concepts = new Map();
for (const [i, words] of groupWords.entries()) {
    for (const word of words.split(' ')) concepts.set(word, '#' + i);
}

/** @param {string} value Source or query. @returns {Set<string>} Exact searchable terms, including short names and numbers. */
export function terms(value) {
    const words = String(value).normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
    const result = new Set();
    for (const word of words) {
        if (!stop.has(word) && (word.length >= 2 || /\d/.test(word))) result.add(word);
        // Space-free scripts do not reliably split on punctuation.
        if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(word)) {
            const chars = Array.from(word);
            for (let i = 1; i < chars.length; i++) result.add(chars[i - 1] + chars[i]);
        }
    }
    return result;
}

function keywords(value, related = true) {
    const keys = terms(value);
    if (related) for (const word of keys) {
        if (concepts.has(word)) keys.add(concepts.get(word));
    }
    return keys;
}

function priority(e) {
    if (e.topic || e.milestone) return milestoneRank;
    if (e.kind === 'note' || e.kind === 'account') return 6;
    if (['boundary', 'refused', 'mutual', 'cruel', 'dishonest', 'repair'].includes(e.reaction)) return 4;
    if (e.input && /\b(?:please remember|remember this|between us|i promise|keep (?:this|it) secret)\b/i.test(e.input)) return 5;
    if (['promise', 'boundary', 'secret', 'plan'].includes(e.category)) return 4;
    if (e.category || e.action === 'date') return 3;
    return e.fact ? 1 : 0;
}

function addScene(group, event, rank) {
    const { index, place, time } = event;
    let scene = group.scenes.at(-1);
    if (!scene || scene.end !== index - 1 || index - scene.start >= sceneLength
        || scene.place !== place || clock(scene.time).day !== clock(time).day || time - scene.last >= 180) {
        scene = { start: index, end: index, time, place, highlights: [] };
        group.scenes.push(scene);
    }
    scene.end = index;
    scene.last = time;
    if (rank > 1 || event.kind === 'travel' || event.kind === 'opening') {
        scene.highlights.push([index, rank]);
        scene.highlights.sort((a, b) => b[1] - a[1] || b[0] - a[0]);
        scene.highlights.length = Math.min(scene.highlights.length, 3);
    }
}

/**
 * Compile each exact witness set independently. A change of audience always ends a scene.
 * @param {object[]} turns Contiguous source page.
 * @param {number} offset First source index.
 * @param {Map<number, string>} corrections Current timeline's replacements.
 * @returns {object[]} Rebuildable indexes, one per audience and mode.
 */
export function indexPage(turns, offset, corrections) {
    const groups = new Map();
    for (const [local, event] of turns.entries()) {
        if (event.mode === 'journal' || ['correct', 'pin', 'checkpoint'].includes(event.kind)) continue;
        const index = offset + local;
        const e = recollection(event, index, corrections);
        if (!e) continue;
        const key = JSON.stringify([e.mode, e.audience]);
        if (!groups.has(key)) groups.set(key, {
            mode: e.mode, audience: e.audience, ids: [], postings: Object.create(null),
            priority: Array.from({ length: milestoneRank + 1 }, () => []), topics: [], errands: [], scenes: [],
        });
        const group = groups.get(key);
        const rank = priority(e);
        group.ids.push(index);
        if (rank) group.priority[rank].push(index);
        const subject = e.topic || e.subject;
        if (subject) {
            const name = subject.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
            const tentative = ['reported', 'inferred'].includes(e.standing);
            const type = e.subject ? 'report/' : tentative ? 'uncertain/' : 'fact/';
            group.topics.push([index, type + name, e.standing || 'report', e.effectiveDay ?? clock(e.time).day, e.thread]);
        }
        if (['accept', 'return', 'prove', 'claim'].includes(e.action)) group.errands.push(index);
        const keys = keywords([subject, e.category, e.fact, e.input, e.body].join(' '));
        keys.add('@' + clock(e.time).day);
        if (e.effectiveDay) keys.add('@' + e.effectiveDay);
        if (e.speaker) keys.add('person/' + e.speaker);
        keys.add('place/' + e.place);
        for (const word of keys) (group.postings[word] ??= []).push(index);
        addScene(group, e, rank);
    }
    return [...groups.values()];
}

// Names and locations narrow an existing match. Nobody learns an exchange by sharing its setting.
function namedSources(world, words) {
    if (!world) return [];
    const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '');
    const tokens = new Set([...words].map(normalize));
    const mentioned = entry => [...terms(entry.name)].some(t => tokens.has(normalize(t)));
    return [...world.cast.filter(mentioned).map(p => 'person/' + p.id),
        ...world.places.filter(mentioned).map(p => 'place/' + p.id)];
}

// Bound common words, retaining older matches when the user asks for a particular speaker or location.
function matches(groups, input, related, world, scene, state) {
    const words = keywords(input, related);
    const named = namedSources(world, words);
    const focus = new Map();
    for (const { postings } of groups) {
        for (const key of named) {
            for (const id of postings[key] ?? []) focus.set(id, (focus.get(id) ?? 0) + 6);
        }
    }
    for (const [, day] of input.matchAll(/\bday\s+(\d+)\b/gi)) words.add('@' + day);
    const scores = new Map();
    for (const key of words) {
        const ids = [];
        let frequency = 0;
        for (let i = groups.length - 1; i >= 0; i--) {
            const postings = groups[i].postings;
            if (!Object.hasOwn(postings, key)) continue;
            const list = postings[key];
            frequency += list.length;
            if (focus.size && list.length > matchesPerWord) {
                for (let n = 0; n < list.length - matchesPerWord; n++) {
                    if (focus.has(list[n])) ids.push(list[n]);
                }
            }
            ids.push(...list.slice(-matchesPerWord));
        }
        const weight = key.startsWith('#') ? 2 + 8 / Math.sqrt(frequency || 1)
            : key.startsWith('@') ? 14 : 3 + 15 / Math.sqrt(frequency || 1);
        for (const id of ids) scores.set(id, (scores.get(id) ?? 0) + weight);
    }
    if (scores.size) for (const { postings } of groups) {
        for (const key of ['person/' + scene.speaker, 'place/' + state.place]) {
            for (const id of postings[key] ?? []) if (scores.has(id)) scores.set(id, scores.get(id) + 0.5);
        }
    }
    for (const [id, bonus] of focus) if (scores.has(id)) scores.set(id, scores.get(id) + bonus);
    return scores;
}

const newest = (ids, limit) => ids.sort((a, b) => b - a).slice(0, limit);
const chronological = (a, b) => a - b;

function consolidate(sections, limit) {
    const result = [];
    for (const section of sections) {
        let current = result.at(-1);
        const length = section.count ?? (section.end - section.start + 1);
        if (!current || current.count + length > limit) {
            current = { start: section.start, time: section.time, place: section.place, count: 0, highlights: [] };
            result.push(current);
        }
        current.end = section.end;
        current.last = section.last;
        current.count += length;
        current.highlights.push(...section.highlights);
        current.highlights.sort((a, b) => b[1] - a[1] || b[0] - a[0]);
        current.highlights.length = Math.min(4, current.highlights.length);
    }
    return result;
}

/**
 * Keep source references through every level. Never summarize a model's summary of a summary.
 * @param {object[]} pages Indexed events.
 * @param {object} scene Audience whose chronicle is being assembled.
 * @returns {object} Ordered, source-linked scenes and their larger periods.
 */
export function chronicle(pages, scene) {
    const scenes = pages.flat().filter(g => perceived(g, scene)).flatMap(g => g.scenes).sort((a, b) => a.start - b.start);
    const chapters = consolidate(scenes, 150);
    const arcs = consolidate(chapters, 900);
    return { scenes, chapters, arcs, eras: consolidate(arcs, 4500) };
}

/**
 * @param {object[]} pages Search pages with corrections applied.
 * @param {object} scene Current witnesses.
 * @param {string} input Player text.
 * @param {object} state Confirmed projection.
 * @param {object} [options] Optional local semantic matches, or exact-only comparison.
 * @returns {object} Bounded source selection. No model-supplied prose is trusted here.
 */
export function selectSources(pages, scene, input, state, { semantic = [], related = true, world } = {}) {
    const groups = pages.flat().filter(group => perceived(group, scene));
    const scores = matches(groups, input, related, world, scene, state);
    const recent = [];
    const priority = new Map();
    const versions = new Map();
    const replaced = new Map();
    const lasting = new Set();
    const errands = [];
    const allowed = new Set();
    const extra = new Set([...semantic, ...state.pins]);
    for (const group of groups) {
        if (extra.size) for (const id of group.ids) if (extra.has(id)) allowed.add(id);
        for (let rank = 1; rank < group.priority.length; rank++) {
            const ids = group.priority[rank];
            for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                if (i >= ids.length - 12 || scores.has(id) || extra.has(id)) {
                    priority.set(id, rank);
                    if (rank === milestoneRank) lasting.add(id);
                }
            }
        }
        for (const [id, topic, standing, day, thread] of group.topics) {
            if (!versions.has(topic)) versions.set(topic, []);
            versions.get(topic).push({ id, standing, day, thread });
        }
        recent.push(...group.ids.slice(-recentLimit));
        errands.push(...group.errands.slice(-2));
    }
    for (const [rank, id] of semantic.entries()) {
        if (allowed.has(id)) scores.set(id, (scores.get(id) ?? 0) + 7 / (1 + rank / 4));
    }
    // Choose the latest version only after restricting the sources to the current audience.
    const past = [];
    const oldest = /\b(original(?:ly)?|first)\b/i.test(input);
    const asOf = Number(input.match(/\bday\s+(\d+)\b/i)?.[1]);
    // “The thing you gave me before leaving” describes a gift, not a request for past ownership.
    const history = asOf || oldest || /\b(previous(?:ly)?|earlier|former(?:ly)?|used to|in the past|history|how (?:did|has).*chang\w*)\b/i.test(input)
        || /\b(?:who|what|where|when|was|were|had|tell me|remember)\b.*\bbefore\b/i.test(input);
    // A later update can say “Sold it” without repeating the object's name. Carry the
    // strongest visible match forward once, so frequent revisions cannot inflate rank.
    function supersede(earlier, current) {
        replaced.set(earlier, current);
        const score = scores.get(earlier);
        if (score > (scores.get(current) ?? 0)) scores.set(current, score);
    }
    for (const rows of versions.values()) rows.sort((a, b) => a.day - b.day || a.id - b.id);
    for (const [topic, rows] of versions) {
        const { id, standing, day, thread } = rows.at(-1);
        if (topic.startsWith('uncertain/')) {
            const confirmed = versions.get('fact/' + topic.slice('uncertain/'.length))?.at(-1);
            if (confirmed && confirmed.id > id && confirmed.day >= day) {
                for (const row of rows) supersede(row.id, confirmed.id);
                continue;
            }
        }
        if (standing !== 'report') lasting.add(id);
        priority.set(id, standing === 'open' ? 10 : thread === 'open' ? 6 : standing === 'report' ? 4 : 8);
        for (const old of rows) if (old.id !== id) supersede(old.id, id);
        if (!history || asOf >= day) continue;
        const old = asOf ? rows.findLast(row => row.day <= asOf) : oldest ? rows[0] : rows.at(-2);
        if (old && old.id !== id && (scores.has(old.id) || scores.has(id))) past.push(old.id);
    }
    for (const id of state.pins) if (allowed.has(id)) priority.set(id, 12);
    const relevance = id => (scores.get(id) ?? 0) + (scores.get(replaced.get(id)) ?? 0);
    past.sort((a, b) => relevance(b) - relevance(a) || b - a);
    const changes = past.slice(0, 2).map(id => [id, replaced.get(id)]);
    // Exact and related matches compete with other matches. Background milestones have their own budget.
    const weight = id => (scores.get(id) ?? 0) + (priority.get(id) ?? 0) * (scores.has(id) ? 0.4 : 1);
    const candidates = [...new Set([...scores.keys(), ...priority.keys()])].filter(id => !replaced.has(id));
    candidates.sort((a, b) => weight(b) - weight(a) || b - a);
    const latest = newest(recent.filter(id => !replaced.has(id)), recentLimit).reverse();
    // Keep the strongest direct hit first and reserve the next slot for a visible pin.
    function reservePin(ids, limit) {
        const index = ids.findIndex(id => state.pins.has(id));
        if (index > 1) ids.splice(1, 0, ...ids.splice(index, 1));
        return ids.slice(0, limit);
    }
    const records = reservePin(candidates.filter(id => !lasting.has(id))
        .sort((a, b) => Number(scores.has(b)) - Number(scores.has(a))), 12);
    const milestones = reservePin(candidates.filter(id => lasting.has(id)), 8);
    const tasks = newest(errands, 2).reverse();
    const highlights = [];
    for (const sections of Object.values(chronicle(groups, scene))) {
        for (let i = sections.length - 1; i >= 0; i--) {
            const section = sections[i];
            if (section.end >= latest[0]) continue;
            const id = section.highlights.find(([id]) => !replaced.has(id) && !records.includes(id)
                && !milestones.includes(id) && !highlights.includes(id))?.[0];
            if (id === undefined) continue;
            highlights.push(id);
            break;
        }
    }
    const ids = [...new Set([...latest, ...records, ...milestones, ...tasks, ...highlights, ...changes.flat()])].sort(chronological);
    return { ids, latest, records, milestones, tasks, highlights, scores, priority, changes, replaced };
}

/**
 * @param {object} selection Selected turn numbers.
 * @param {object} state Projection with corrections.
 * @param {object} scene Current audience.
 * @param {(id: number) => object} lookup Access a loaded source by absolute index.
 * @returns {object} Attributed evidence for prompt assembly.
 */
export function sourceEvidence(selection, state, scene, lookup) {
    const entries = new Map();
    for (const id of selection.ids) {
        const raw = lookup(id);
        if (!raw || !perceived(raw, scene)) continue;
        const e = recollection(raw, id, state.corrections);
        if (e) entries.set(id, e);
    }
    const resolve = ids => ids.map(id => entries.get(id)).filter(Boolean);
    return {
        recent: resolve(selection.latest), records: resolve(selection.records),
        milestones: resolve(selection.milestones), tasks: resolve(selection.tasks), highlights: resolve(selection.highlights),
        scores: selection.scores, priority: selection.priority, changes: selection.changes.map(resolve).filter(pair => pair.length === 2),
        pins: new Set(selection.ids.filter(id => state.pins.has(id))),
    };
}

/** @param {object} save Adventure. @param {object} state Current state. @returns {object[][]} Index active turns. */
export function activePages(save, state) {
    const offset = save.archive?.offset ?? 0;
    const pages = [];
    for (let i = 0; i < save.turns.length; i += pageSize) {
        pages.push(indexPage(save.turns.slice(i, i + pageSize), offset + i, state.corrections));
    }
    return pages;
}

/**
 * @param {object} save In-memory adventure.
 * @param {string} input Current message.
 * @param {object} [options] Retrieval options.
 * @returns {object} Projection and selected evidence.
 */
export function workingMemory(save, input, options) {
    const state = project(save);
    const scene = sceneFor(save.world, state, save.scene);
    const pages = activePages(save, state);
    const selection = selectSources(pages, scene, input, state, { ...options, world: save.world });
    const memory = sourceEvidence(selection, state, scene, id => save.turns[id - (save.archive?.offset ?? 0)]);
    return { state, scene, memory };
}
