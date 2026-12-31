import { applyLocale, t } from '/scripts/i18n.js';
import { accountStorage } from '/scripts/util/AccountStorage.js';

const modeKey = 'eden-gallery.presentation';

/**
 * Present the same filtered records as either an image strip or Eden's original grid.
 * @param {HTMLElement} home The library root.
 * @param {object} actions The library's renderer, character factory and description loader.
 */
export function mountGallery(home, { card, render, reducedMotion, describe }) {
    const title = home.querySelector('.eden-character-title');
    const choices = document.createElement('div');
    choices.className = 'lab-views';
    choices.innerHTML = applyLocale(`
        <button type="button" data-layout="gallery"><i class="fa-regular fa-images" aria-hidden="true"></i><span data-i18n="Gallery">Gallery</span></button>
        <button type="button" data-layout="cards"><i class="fa-solid fa-table-cells-large" aria-hidden="true"></i><span data-i18n="Cards">Cards</span></button>
    `);
    title.append(choices);
    for (const button of choices.children) button.title = button.textContent.trim();
    const add = home.querySelector('#eden-add-slot').content.firstElementChild.cloneNode(true);
    add.className = 'eden-card lab-add';
    add.innerHTML = '<i class="fa-solid fa-plus" aria-hidden="true"></i>';
    home.querySelector('.eden-toolbar').append(add);
    const favourites = home.querySelector('[data-do=favorites]');
    favourites.title = t`Favourites`;
    favourites.setAttribute('aria-label', favourites.title);

    let selected;
    const enabled = () => home.dataset.presentation === 'gallery';
    function setMode(mode) {
        home.dataset.presentation = mode;
        for (const button of choices.children) button.setAttribute('aria-pressed', String(mode === button.dataset.layout));
    }
    setMode(accountStorage.getItem(modeKey) === 'cards' ? 'cards' : 'gallery');
    choices.addEventListener('click', event => {
        const mode = event.target.closest('button')?.dataset.layout;
        if (!mode || mode === home.dataset.presentation) return;
        setMode(mode);
        accountStorage.setItem(modeKey, mode);
        render(false);
    });

    function feature(item) {
        const node = home.querySelector('#eden-card').content.firstElementChild.cloneNode(true);
        node.className = 'eden-card lab-feature';
        card(item, node);
        const photo = node.querySelector('[data-do=details]');
        photo.className = 'lab-photo';
        const image = node.querySelector('img');
        image.loading = 'eager';
        photo.append(image);
        const caption = node.querySelector('.eden-caption');
        caption.className = 'lab-title';
        caption.setAttribute('role', 'heading');
        caption.setAttribute('aria-level', '2');
        const label = caption.querySelector('small');
        if (item.books[0] && item.labels[0]) label.textContent = item.labels[0] + ' · ' + item.books[0];
        const description = node.querySelector('.eden-excerpt');
        description.className = 'lab-description';
        const activity = node.querySelector('.eden-activity');
        activity.className = 'lab-stats';
        const buttons = document.createElement('div');
        buttons.className = 'lab-controls';
        buttons.append(...node.querySelectorAll('[data-do=chat], [data-do=star], [data-do=menu]'));
        const copy = document.createElement('div');
        copy.className = 'lab-copy';
        copy.append(caption, description, buttons, activity);
        node.replaceChildren(copy, photo);
        describe(item.c).then(text => {
            description.textContent = text.replace(/\*+/g, '').trim();
        }).catch(error => console.error('Eden could not load the gallery description', error));
        return node;
    }

    function populate(pages, items, reset) {
        if (!items.length) return;
        const gallery = document.createElement('div');
        gallery.className = 'lab-gallery';
        gallery.innerHTML = applyLocale(`
            <div class="lab-stage"></div>
            <div class="lab-reel">
                <button type="button" class="lab-previous" title="Previous character" aria-label="Previous character"
                    data-i18n="[title]Previous character;[aria-label]Previous character"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i></button>
                <div class="lab-thumbs" role="group" aria-labelledby="eden-characters-heading"></div>
                <button type="button" class="lab-next" title="Next character" aria-label="Next character"
                    data-i18n="[title]Next character;[aria-label]Next character"><i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
            </div>
            <div class="lab-position" role="status"></div>
        `);
        const strip = gallery.querySelector('.lab-thumbs');
        const stage = gallery.querySelector('.lab-stage');
        const previous = gallery.querySelector('.lab-previous');
        const next = gallery.querySelector('.lab-next');
        const position = gallery.querySelector('.lab-position');
        const { getThumbnailUrl } = SillyTavern.getContext();
        const thumbnails = items.map(({ c }, i) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.tabIndex = -1;
            button.setAttribute('aria-pressed', 'false');
            const image = new Image();
            image.alt = '';
            image.loading = 'lazy';
            if (c.avatar && c.avatar !== 'none') image.src = getThumbnailUrl('avatar', c.avatar);
            image.addEventListener('error', () => image.removeAttribute('src'), { once: true });
            const label = document.createElement('span');
            label.textContent = c.name;
            button.append(image, label);
            button.addEventListener('click', () => select(i));
            return button;
        });
        strip.append(...thumbnails);
        let index = -1;
        function select(i, focus = false) {
            if (i === index || !items[i]) return;
            if (index >= 0) {
                thumbnails[index].tabIndex = -1;
                thumbnails[index].setAttribute('aria-pressed', 'false');
            }
            index = i;
            selected = items[i].c.avatar;
            stage.replaceChildren(feature(items[i]));
            thumbnails[i].tabIndex = 0;
            thumbnails[i].setAttribute('aria-pressed', 'true');
            previous.disabled = i === 0;
            next.disabled = i === items.length - 1;
            position.textContent = String(i + 1).padStart(2, '0') + '  /  ' + String(items.length).padStart(2, '0');
            position.setAttribute('aria-label', t`${items[i].c.name}, ${i + 1} of ${items.length}`);
            if (focus) thumbnails[i].focus({ preventScroll: true });
            requestAnimationFrame(() => {
                if (i !== index || !strip.isConnected) return;
                const thumb = thumbnails[index];
                const distance = thumb.getBoundingClientRect().left - strip.getBoundingClientRect().left
                    + (thumb.offsetWidth - strip.clientWidth) / 2;
                strip.scrollBy({ left: distance, behavior: reducedMotion() ? 'instant' : 'smooth' });
            });
        }
        // A short tap opens details. Leave vertical scrolling to the browser.
        let gesture, swiped = false;
        stage.addEventListener('pointerdown', event => {
            swiped = false;
            const photo = event.target.closest('.lab-photo');
            if (!event.isPrimary || event.button || !photo) return;
            gesture = event;
            photo.setPointerCapture(event.pointerId);
        });
        // A horizontal fling can consume the next tap while the browser coasts.
        stage.addEventListener('touchmove', event => {
            if (!gesture || !event.cancelable || event.touches.length !== 1) return;
            const touch = event.touches[0];
            if (Math.abs(touch.clientX - gesture.clientX) > Math.abs(touch.clientY - gesture.clientY)) event.preventDefault();
        }, { passive: false });
        stage.addEventListener('pointercancel', () => { gesture = null; });
        stage.addEventListener('pointerup', event => {
            if (event.pointerId !== gesture?.pointerId) return;
            const dx = event.clientX - gesture.clientX;
            const dy = event.clientY - gesture.clientY;
            gesture = null;
            if (Math.abs(dx) < Math.max(40, Math.abs(dy) * 1.5)) return;
            swiped = true;
            select(index + (strip.matches(':dir(rtl)') ? 1 : -1) * Math.sign(dx));
        });
        stage.addEventListener('click', event => {
            // At either end the same photo survives the swipe and can receive a click.
            if (!swiped || !event.detail) return;
            event.preventDefault();
            event.stopPropagation();
        }, true);
        strip.addEventListener('keydown', event => {
            const sign = strip.matches(':dir(rtl)') ? -1 : 1;
            const keys = { ArrowRight: index + sign, ArrowLeft: index - sign, Home: 0, End: items.length - 1 };
            if (!Object.hasOwn(keys, event.key)) return;
            event.preventDefault();
            select(keys[event.key], true);
        });
        previous.addEventListener('click', () => select(index - 1));
        next.addEventListener('click', () => select(index + 1));
        gallery.querySelector('.lab-reel').hidden = position.hidden = items.length < 2;
        pages.append(gallery);
        select(reset ? 0 : Math.max(0, items.findIndex(item => item.c.avatar === selected)));
    }
    return { enabled, populate };
}
