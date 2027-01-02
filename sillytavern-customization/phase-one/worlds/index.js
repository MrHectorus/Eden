import { t } from '/scripts/i18n.js';
import { download, getStringHash } from '/scripts/utils.js';
import { activities, travel } from './activities.js';
import { backupBlob, readBackup } from './backup.js';
import { materialize, memoryPages, readTurns, shelfEntry } from './archive.js';
import { append, branch, clock, createAdventure, factStates, personOf, project, sceneFor, turnCount } from './engine.js';
import { createForm, createWorld, editCharacter, editForm, importForm, reviewChanges, reviewForm, stageImports } from './imports.js';
import { chronicle, selectSources } from './memory.js';
import { castList, composerTools, drawer, profile, reader, turn } from './reader.js';
import { requestReply } from './request.js';
import { semanticSearch } from './semantic.js';
import { loadLibrary, openAdventure, saveAdventure, saveLibrary } from './storage.js';
import { arrivalForm, btn, esc, field, guide, recap, saveList, sheet, shelf, tr } from './view.js';

const pageSize = 60;
const chapterPage = 8;
const range = (start, end) => Array.from({ length: end - start }, (_, i) => start + i);

/**
 * Attach the adventure library once, when Worlds first opens. All interfaces share these profile files.
 * @param {HTMLElement} host Worlds shelf.
 * @param {Function} openCharacter Existing Eden standalone-chat action.
 * @returns {Promise<void>}
 */
export async function mountWorlds(host, openCharacter) {
    const dialog = document.createElement('dialog');
    dialog.id = 'eden-voyage';
    document.body.append(dialog);
    const find = selector => dialog.querySelector(selector);
    const drafts = new Map();
    const recall = semanticSearch(getStringHash);
    const onFailure = () => toastr.warning(t`Some memories could not be loaded. Recent dialogue is still available.`);
    let store, world, save, state, batch, generation, pending;
    let busy = false, focusChanged = false, first = 0, journalOffset = 0;
    let chapterOffset = 0, query = '', period = 'chapters', returnPanel = 'journal';
    let replaced = new Map();
    const story = () => find('.ev-scroll');
    const composer = () => find('textarea[name=say]');
    const list = () => store.saved.filter(item => item.world.id === world.id);

    function refresh() {
        host.innerHTML = shelf(store, world);
    }

    async function reload() {
        host.textContent = t`Loading adventures…`;
        try {
            store = await loadLibrary();
            const wanted = world?.id || store.saved[0]?.world.id;
            world = store.worlds.find(w => w.id === wanted) || store.worlds[0];
            refresh();
        } catch (error) {
            console.error('Eden Worlds library', error);
            host.innerHTML = `<p class="ev-error">${tr('Your adventure library couldn’t load. No files changed.')}</p>${btn('load', 'Try again', 'rotate')}`;
        }
    }

    function show(html, mode = 'sheet') {
        dialog.dataset.view = mode;
        dialog.setAttribute('aria-label', t`Eden Worlds`);
        dialog.innerHTML = html + '<div class="ev-notice" role="alert" hidden></div>';
        if (!dialog.open) dialog.showModal();
        find('button')?.focus({ preventScroll: true });
    }

    function notify(error) {
        const notice = find('.ev-notice');
        if (!notice || !dialog.open) {
            console.error('Eden Worlds', error);
            return;
        }
        notice.hidden = false;
        notice.textContent = error.message || t`Something went wrong. Please try again.`;
        const stale = error.name === 'InvalidStateError';
        const recovery = stale ? btn('keep-branch', 'Save as branch', 'code-branch') : btn('retry-save', 'Retry save', 'floppy-disk');
        notice.insertAdjacentHTML('beforeend', pending
            ? recovery + btn('discard', 'Discard reply', 'xmark')
            : (stale ? btn('load', 'Reload Worlds', 'rotate') : '') + btn('dismiss', 'Dismiss', 'xmark', '', 'square'));
    }

    async function run(task) {
        if (busy) return;
        busy = true;
        const notice = find('.ev-notice');
        if (notice) notice.hidden = true;
        dialog.setAttribute('aria-busy', 'true');
        try {
            await task();
        } catch (error) {
            if (error.name !== 'AbortError') notify(error);
        } finally {
            busy = false;
            dialog.removeAttribute('aria-busy');
        }
    }

    function resize() {
        const box = composer();
        if (!box) return;
        box.style.height = 'auto';
        box.style.height = `${box.scrollHeight}px`;
    }

    function render(scroll = true, position = 0) {
        first = Math.max(0, turnCount(save) - pageSize);
        journalOffset = 0;
        chapterOffset = 0;
        query = '';
        state = project(save);
        show(reader(save, state, first), 'reader');
        composer().value = drafts.get(save.id) || '';
        resize();
        story().scrollTop = scroll ? story().scrollHeight : position;
    }

    async function persist(next) {
        if (next.archive) return saveAdventure(next);
        const status = document.createElement('div');
        status.className = 'ev-notice ev-progress';
        status.setAttribute('role', 'status');
        status.textContent = t`Preparing the adventure… Keep this window open.`;
        const timer = setTimeout(() => dialog.append(status), 650);
        let progress = 0;
        try {
            return await saveAdventure(next, {
                onProgress(done, total) {
                    if (done === total) status.textContent = t`Checking saved history…`;
                    else if (done / total >= progress + 0.05) {
                        progress = done / total;
                        status.textContent = t`Saving history… ${Math.floor(progress * 100)}%`;
                    }
                },
            });
        } finally {
            clearTimeout(timer);
            status.remove();
        }
    }

    async function commit(next, clear = false) {
        const saved = await persist(next);
        if (clear) drafts.delete(saved.id);
        store.saved = [shelfEntry(saved), ...store.saved.filter(s => s.id !== saved.id)];
        save = saved;
        focusChanged = false;
        render();
        void recall.start(save, onFailure);
    }

    async function panel(name, id = '') {
        const area = find('.ev-drawer');
        const page = {};
        if (name === 'journal') {
            returnPanel = 'journal';
            replaced = new Map();
            page.end = turnCount(save) - journalOffset;
            page.start = Math.max(0, page.end - pageSize);
            page.entries = await readTurns(save, range(page.start, page.end));
        } else if (name === 'memories') {
            returnPanel = 'memories';
            const scene = sceneFor(save.world, state, save.scene);
            const pages = await memoryPages(save, state);
            const chosen = selectSources(pages, scene, query, state, {
                semantic: await recall.search(save, query, new AbortController().signal), world: save.world,
            });
            page.query = query;
            page.scene = scene;
            replaced = chosen.replaced;
            page.replaced = replaced;
            page.matches = [...new Set([...chosen.records, ...chosen.milestones, ...chosen.replaced.keys()])]
                .filter(i => query ? chosen.scores.has(i) : !chosen.replaced.has(i))
                .sort((a, b) => (chosen.scores.get(b) ?? 0) - (chosen.scores.get(a) ?? 0)).slice(0, 20);
            const chapters = chronicle(pages, scene)[period];
            page.period = period;
            chapterOffset = Math.min(chapterOffset, Math.floor(Math.max(0, chapters.length - 1) / chapterPage) * chapterPage);
            page.end = chapters.length - chapterOffset;
            page.start = Math.max(0, page.end - chapterPage);
            page.later = chapterOffset > 0;
            page.chapters = chapters.slice(page.start, page.end).reverse();
            page.entries = await readTurns(save, [...page.matches, ...page.chapters.flatMap(c => c.highlights.length ? c.highlights.map(([i]) => i) : [c.start])]);
        } else if (['inspect', 'correct'].includes(name) || (name === 'record' && id !== '')) {
            page.event = (await readTurns(save, [Number(id)])).get(Number(id));
            page.parent = returnPanel;
            page.superseded = replaced.has(Number(id));
        }
        area.hidden = !name;
        area.innerHTML = name ? drawer(save, state, name, id, page) : '';
        area.dataset.panel = name;
        const compact = matchMedia('(max-width: 760px)').matches;
        find('.ev-story').inert = Boolean(name && compact);
        if (name) area.querySelector('button')?.focus({ preventScroll: true });
        else if (!compact) composer().focus({ preventScroll: true });
    }

    function focus(choice) {
        save = { ...save, scene: sceneFor(save.world, state, choice) };
        void recall.start(save, onFailure);
        focusChanged = true;
        panel('');
        find('.ev-audience').innerHTML = composerTools(save, state);
    }

    async function close() {
        if (save && focusChanged) {
            const saved = await persist(save);
            store.saved = store.saved.map(s => s.id === saved.id ? shelfEntry(saved) : s);
        }
        recall.stop();
        returnPanel = 'journal';
        period = 'chapters';
        replaced = new Map();
        dialog.close();
        dialog.replaceChildren();
        save = state = batch = null;
        focusChanged = false;
        refresh();
    }

    async function finishReply() {
        try {
            await commit(pending.next, !pending.retry);
            pending = null;
        } catch (error) {
            console.error('Eden Worlds save', error);
            if (error.name === 'InvalidStateError') throw error;
            if (!pending.next.archive && pending.next.revision > 0) throw error;
            throw new Error(t`The reply is still here. Retry saving without asking the model again.`);
        }
    }

    async function say(retry = false) {
        const previous = save.turns.at(-1);
        const box = composer();
        const text = retry ? previous.input : box.value.trim();
        if (!text || (retry && previous.kind !== 'reply')) return;
        const base = retry ? { ...save, turns: save.turns.slice(0, -1), scene: { speaker: previous.speaker, mode: previous.mode, audience: previous.audience } } : save;
        const area = find('.ev-pending');
        const scroller = story();
        const reduced = SillyTavern.getContext().powerUserSettings.reduced_motion;
        generation = new AbortController();
        const { signal } = generation;
        dialog.dataset.writing = 'true';
        box.readOnly = true;
        area.innerHTML = turn(base, { ...base.scene, input: text, body: '', kind: 'reply' }, 'draft');
        const paragraph = area.querySelector('.ev-turn > p');
        paragraph.textContent = t`Writing…`;
        scroller.scrollTop = scroller.scrollHeight;
        let target = '', shown = 0, frame;
        function paint(count) {
            const follow = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 85;
            shown = Math.min(target.length, count);
            paragraph.textContent = target.slice(0, shown);
            if (follow) scroller.scrollTop = scroller.scrollHeight;
        }
        function tick() {
            if (shown < target.length) paint(shown + Math.max(2, Math.ceil((target.length - shown) / 22)));
            frame = requestAnimationFrame(tick);
        }
        try {
            if (!reduced) frame = requestAnimationFrame(tick);
            const event = await requestReply(base, text, signal, value => {
                target = value;
                if (reduced) paint(value.length);
            }, { search: recall.search, onFailure });
            target = event.body;
            const start = performance.now();
            while (!reduced && !document.hidden && shown < target.length && performance.now() - start < 1450) {
                signal.throwIfAborted();
                await new Promise(resolve => setTimeout(resolve, 25));
            }
            signal.throwIfAborted();
            paint(target.length);
            pending = { next: append(base, event), retry };
            generation = null;
            await finishReply();
            if (!matchMedia('(max-width: 760px)').matches) composer().focus({ preventScroll: true });
        } finally {
            cancelAnimationFrame(frame);
            generation = null;
            delete dialog.dataset.writing;
            box.readOnly = false;
            if (!pending) area.replaceChildren();
        }
    }

    async function addSources(changes) {
        store = await saveLibrary(store, changes.atlas, changes.portraits);
        world = store.worlds.find(w => w.id === changes.selected);
        await close();
    }

    async function submit(form) {
        const data = new FormData(form);
        const action = form.dataset.form;
        switch (action) {
            case 'start': {
                const name = data.get('player').trim(), title = data.get('title').trim();
                if (!name || !title) throw new Error(t`Enter your name and an adventure name.`);
                const start = {
                    name, title, persona: data.get('bio'), place: data.get('place'), tie: data.get('tie'), focus: data.get('focus'),
                    era: data.get('era'), premise: data.get('premise'), opening: data.get('opening').trim(),
                };
                return commit(createAdventure(world, start));
            }
            case 'say': return say();
            case 'search-memories':
                query = data.get('query').trim();
                return panel('memories');
            case 'record': {
                const topic = data.get('topic').trim();
                const body = data.get('text').trim();
                const who = data.get('to');
                const standing = data.get('standing');
                const effectiveDay = Number(data.get('day') || clock(state.time).day);
                if (!topic || !body) throw new Error(t`Enter a topic and a memory.`);
                if (!factStates.includes(standing) || !Number.isSafeInteger(effectiveDay) || effectiveDay < 1 || effectiveDay > clock(state.time).day) {
                    throw new Error(t`Choose a status and a day up to today.`);
                }
                if (who !== '*' && !personOf(save.world, who)) throw new Error(t`Choose who knows this fact.`);
                await commit(append(save, {
                    kind: 'note', place: state.place, time: state.time, topic, body, fact: body, standing, effectiveDay,
                    mode: who === '*' ? 'world' : 'private', audience: who === '*' ? save.world.cast.map(c => c.id) : [who],
                }));
                return panel('memories');
            }
            case 'group': {
                const group = [save.scene.speaker, ...data.getAll('party')];
                if (group.length < 2) throw new Error(t`Choose at least one other person.`);
                return focus({ mode: 'group', speaker: save.scene.speaker, audience: group });
            }
            case 'branch':
            case 'note':
            case 'account':
            case 'checkpoint':
            case 'correct': {
                const text = data.get('text').trim();
                const target = Number(form.dataset.id);
                if (action !== 'correct' && !text) throw new Error(t`Enter a name or note first.`);
                if (action === 'branch') return commit(branch(await materialize(save, target), target, text));
                const who = data.get('to');
                const event = { kind: action, place: state.place, time: state.time, body: text, audience: who ? [who] : [], mode: who ? 'private' : 'journal' };
                if (action === 'correct') {
                    event.target = target;
                    event.ignoreReaction = data.has('ignore');
                }
                if (action === 'account') {
                    event.target = target;
                    event.source = 'claim';
                    event.fact = text;
                }
                if (action === 'note') event.fact = text;
                await commit(append(save, event));
                return panel('journal');
            }
            case 'create': {
                const fresh = createWorld(data);
                return addSources({ atlas: { ...store.atlas, worlds: [...store.atlas.worlds, fresh] }, portraits: new Map(), selected: fresh.id });
            }
            case 'import':
                batch = await stageImports(data, world);
                return show(reviewForm(batch, world));
            case 'restore': {
                const file = data.get('backup');
                if (!file?.size) throw new Error(t`Choose an Eden adventure backup.`);
                try {
                    batch = await readBackup(file);
                } catch (error) {
                    console.error('Eden Worlds restore', error);
                    throw new Error(t`This file isn’t a supported Eden adventure backup. Nothing changed.`);
                }
                return show(sheet('Restore adventure', `<h3>${esc(batch.title)}</h3><p>${esc(batch.world.title)} · ${recap(batch)}</p>
                    <p>${tr('This makes an independent copy. Only open backups you trust. Your model will receive the restored story when you chat.')}</p>`, 'confirm-restore', 'Restore copy'));
            }
            case 'confirm-restore':
                if (!store.worlds.some(w => w.id === batch.world.id)) {
                    store = await saveLibrary(store, { ...store.atlas, worlds: [...store.atlas.worlds, batch.world] }, new Map());
                }
                world = store.worlds.find(w => w.id === batch.world.id);
                batch.title = t`${batch.title.slice(0, 76)} (restored)`;
                await commit(batch);
                batch = null;
                return;
            case 'accept-import': return addSources(await reviewChanges(store, world, batch, data));
            case 'edit': return addSources(editCharacter(store, world, data));
        }
    }

    const panels = ['cast', 'person', 'audience', 'map', 'actions', 'player', 'journal', 'inspect', 'branch', 'correct', 'note', 'checkpoint', 'account', 'memories', 'record'];
    async function command(cmd, id) {
        if (save && panels.includes(cmd)) return panel(cmd, id);
        switch (cmd) {
            case 'close': return close();
            case 'load':
                if (dialog.open) {
                    focusChanged = false;
                    await close();
                }
                return reload();
            case 'new': return show(arrivalForm(world, list().length, personOf(world, id)));
            case 'create': return show(createForm());
            case 'edit': return show(editForm(world, personOf(world, id)));
            case 'guide': return show(guide());
            case 'cast': return show(sheet('Meet the cast', castList(world)));
            case 'person': return show(sheet('Character', btn('cast', 'Meet the cast', 'arrow-left', '', 'link') + profile(world, personOf(world, id))));
            case 'saves': return show(saveList(list()));
            case 'resume':
                try {
                    save = await openAdventure(store.saved.find(s => s.id === id));
                    void recall.start(save, onFailure);
                } catch (error) {
                    console.error('Eden adventure load failed', error);
                    return show(sheet('Adventures', `<p>${tr('Could not open this adventure. Check the connection and reload Worlds.')}</p>${btn('load', 'Reload Worlds', 'rotate')}`));
                }
                return render();
            case 'earlier': {
                const start = Math.max(0, first - pageSize);
                const rows = await readTurns(save, range(start, first));
                const offset = story().scrollHeight - story().scrollTop;
                const button = find('[data-cmd=earlier]');
                button.insertAdjacentHTML('afterend', [...rows].map(([i, event]) => turn(save, event, i)).join(''));
                first = start;
                if (!first) button.remove();
                story().scrollTop = story().scrollHeight - offset;
                return;
            }
            case 'more-notes':
                journalOffset = Math.min(turnCount(save) - 1, journalOffset + pageSize);
                return panel('journal');
            case 'later-notes':
                journalOffset = Math.max(0, journalOffset - pageSize);
                return panel('journal');
            case 'earlier-chapters':
            case 'later-chapters':
                chapterOffset += cmd === 'earlier-chapters' ? chapterPage : -chapterPage;
                return panel('memories');
            case 'semantic':
                await commit({ ...save, semantic: !save.semantic });
                return panel('memories');
            case 'pin': {
                const target = Number(id);
                await commit(append(save, {
                    kind: 'pin', target, pinned: !state.pins.has(target), time: state.time,
                    place: state.place, mode: 'journal', audience: [], body: '',
                }));
                return panel('inspect', id);
            }
            case 'panel-close': return panel('');
            case 'private': return focus({ mode: 'private', speaker: id });
            case 'speak': return focus({ mode: 'talk', speaker: id });
            case 'go': return commit(append(save, travel(save.world, state, id)));
            case 'act': {
                const choice = activities(save, state).find(item => item.event.action === id);
                if (choice) return commit(append(save, choice.event));
                return;
            }
            case 'standalone': {
                const avatar = personOf(save?.world || world, id)?.avatar;
                if (!SillyTavern.getContext().characters.some(c => c.avatar === avatar)) throw new Error(t`The original character is no longer in this profile.`);
                await close();
                return openCharacter(avatar);
            }
            case 'retry': return say(true);
            case 'retry-save': return finishReply();
            case 'keep-branch': {
                const next = pending.next;
                pending.next = branch(await materialize(next), turnCount(next) - 1, t`${next.title.slice(0, 76)} (branch)`);
                return finishReply();
            }
            case 'discard':
                pending = null;
                return render();
            case 'import': return show(importForm(world));
            case 'all-lore':
            case 'no-lore':
                for (const input of dialog.querySelectorAll(`input[name="lore${id}"]`)) input.checked = cmd === 'all-lore';
                return;
            case 'sample': {
                const example = {
                    title: 'The Sound', region: 'Far coast', premise: 'The post boat is a week late.', start: 'landing',
                    places: [{ id: 'landing', name: 'Landing', description: 'Fog hangs low over the water.' }, { id: 'boat', name: 'Mail boat', art: 'ship' }],
                    cast: [{ id: 'captain', name: 'Ada', age: 36, role: 'Captain', nature: 'steady', voice: 'Direct, laconic. Always counts the crew twice.', routine: ['landing', 'boat', 'boat', 'landing'] }],
                    lore: [{ keys: ['post boat', 'mail'], text: 'The mail boat normally arrives each Saturday.' }],
                };
                return download(JSON.stringify(example, null, 2), 'eden-world-template.json', 'application/json');
            }
            case 'restore':
                return show(sheet('Restore adventure', field('Eden adventure backup', '<input type="file" name="backup" accept=".json" required>'), 'restore', 'Review backup'));
            case 'export': {
                try {
                    const backup = await backupBlob(save);
                    return download(backup, `eden-adventure-${save.id}.json`, 'application/json');
                } catch (error) {
                    console.error('Eden Worlds export', error);
                    throw new Error(t`Could not export this adventure. Check the connection and try again.`);
                }
            }
        }
    }

    function click(event) {
        const button = event.target.closest('button[data-cmd]');
        if (!button) return;
        const { cmd, id } = button.dataset;
        if (cmd === 'stop') return generation?.abort();
        if (pending && !['retry-save', 'keep-branch', 'discard'].includes(cmd)) return;
        void run(() => command(cmd, id));
    }

    host.addEventListener('click', click);
    host.addEventListener('change', event => {
        if (event.target.dataset.change === 'world') {
            world = store.worlds.find(w => w.id === event.target.value);
            refresh();
        }
    });
    dialog.addEventListener('click', click);
    dialog.addEventListener('submit', event => {
        event.preventDefault();
        if (!pending) void run(() => submit(event.target));
    });
    dialog.addEventListener('change', event => {
        const { dataset, value } = event.target;
        if (busy || pending) return;
        if (dataset.change === 'persona') {
            const ctx = SillyTavern.getContext();
            find('[name=player]').value = ctx.powerUserSettings.personas[value] || ctx.name1;
            find('[name=bio]').value = ctx.powerUserSettings.persona_descriptions[value]?.description?.slice(0, 1400) || '';
        }
        if (dataset.change === 'voice') {
            const keep = save.scene.mode === 'group' && save.scene.audience.includes(value);
            focus(keep ? { ...save.scene, speaker: value } : { speaker: value, mode: save.scene.mode === 'private' ? 'private' : 'talk' });
        }
        if (dataset.change === 'period' && ['scenes', 'chapters', 'arcs', 'eras'].includes(value)) {
            period = value;
            chapterOffset = 0;
            void run(() => panel('memories'));
        }
    });
    dialog.addEventListener('input', event => {
        if (event.target.name === 'say') {
            drafts.set(save.id, event.target.value);
            resize();
        }
        if (event.target.dataset.filter === 'cast') {
            const query = event.target.value.toLowerCase().trim();
            for (const item of dialog.querySelectorAll('[data-person]')) item.hidden = !item.dataset.person.includes(query);
        }
    });
    dialog.addEventListener('keydown', event => {
        event.stopPropagation();
        if (event.target.name === 'say' && event.key === 'Enter' && !event.shiftKey && !event.isComposing && !event.repeat) {
            event.preventDefault();
            event.target.form.requestSubmit();
        }
    });
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (generation) return generation.abort();
        if (busy || pending) return;
        if (find('.ev-drawer:not([hidden])')) panel('');
        else void run(close);
    });
    await reload();
}
