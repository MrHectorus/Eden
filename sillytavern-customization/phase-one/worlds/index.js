import { t } from '/scripts/i18n.js';
import { download } from '/scripts/utils.js';
import { activities, travel } from './activities.js';
import { makeBackup, restoreBackup } from './backup.js';
import { append, branch, createAdventure, personOf, project, sceneFor } from './engine.js';
import { createForm, createWorld, editCharacter, editForm, importForm, reviewChanges, reviewForm, stageImports } from './imports.js';
import { castList, composerTools, drawer, profile, reader, turn } from './reader.js';
import { requestReply } from './request.js';
import { loadLibrary, saveAdventure, saveLibrary } from './storage.js';
import { arrivalForm, btn, esc, field, guide, recap, saveList, sheet, shelf, tr } from './view.js';

const pageSize = 60;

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
    let store, world, save, state, batch, generation, pending;
    let busy = false, focusChanged = false, first = 0, journalLimit = pageSize;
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
        state = project(save);
        show(reader(save, state, first), 'reader');
        composer().value = drafts.get(save.id) || '';
        resize();
        story().scrollTop = scroll ? story().scrollHeight : position;
    }

    async function commit(next, clear = false) {
        const saved = await saveAdventure(next);
        if (clear) drafts.delete(saved.id);
        store.saved = [saved, ...store.saved.filter(s => s.id !== saved.id)];
        save = saved;
        focusChanged = false;
        first = Math.max(0, save.turns.length - pageSize);
        journalLimit = pageSize;
        render();
    }

    function panel(name, id = '') {
        const area = find('.ev-drawer');
        area.hidden = !name;
        area.innerHTML = name ? drawer(save, state, name, id, journalLimit) : '';
        area.dataset.panel = name;
        const compact = matchMedia('(max-width: 760px)').matches;
        find('.ev-story').inert = Boolean(name && compact);
        if (name) area.querySelector('button')?.focus({ preventScroll: true });
        else if (!compact) composer().focus({ preventScroll: true });
    }

    function focus(choice) {
        save = { ...save, scene: sceneFor(save.world, state, choice) };
        focusChanged = true;
        panel('');
        find('.ev-audience').innerHTML = composerTools(save, state);
    }

    async function close() {
        if (save && focusChanged) {
            const saved = await saveAdventure(save);
            store.saved = store.saved.map(s => s.id === saved.id ? saved : s);
        }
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
            });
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
                if (action === 'branch') return commit(branch(save, target, text));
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
                if (!file?.size || file.size > 32000000) throw new Error(t`Choose an Eden adventure backup under 32 MB.`);
                try {
                    batch = restoreBackup(JSON.parse(await file.text()));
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

    const panels = ['cast', 'person', 'audience', 'map', 'actions', 'player', 'journal', 'inspect', 'branch', 'correct', 'note', 'checkpoint', 'account'];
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
                save = store.saved.find(s => s.id === id);
                first = Math.max(0, save.turns.length - pageSize);
                return render();
            case 'earlier': {
                const offset = story().scrollHeight - story().scrollTop;
                first = Math.max(0, first - pageSize);
                render(false);
                story().scrollTop = story().scrollHeight - offset;
                return;
            }
            case 'more-notes':
                journalLimit += pageSize;
                return panel('journal');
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
                pending.next = branch(next, next.turns.length - 1, t`${next.title.slice(0, 76)} (branch)`);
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
                    const backup = await makeBackup(save);
                    return download(JSON.stringify(backup), `eden-adventure-${save.id}.json`, 'application/json');
                } catch (error) {
                    console.error('Eden Worlds export', error);
                    throw new Error(t`Couldn’t load the portraits for this backup. Check your connection and try again.`);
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
