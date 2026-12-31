// Inspired by Background Pixel Stars (@uicapsule) and Animated Shader Background (@minhxthanh) on 21st.dev.
const starDensity = 0.00005;
const trailDensity = 0.00001;

function createStar() {
    return {
        x: Math.random(),
        y: Math.random(),
        size: Math.random() < 0.38 ? 2 : 1,
        opacity: 0.26 + Math.random() * 0.36,
    };
}

function createTrail(index) {
    const trail = document.createElement('span');
    // The R2 sequence spreads the first few trails out. Keep them clear of the header.
    trail.style.left = `${(0.68 + index * 0.75488) % 1 * 100}%`;
    trail.style.top = `${12 + (0.95 + index * 0.56984) % 1 * 80}%`;
    trail.style.setProperty('--eden-trail-length', String(0.45 + Math.random() * 0.75));
    const duration = 19 + Math.random() * 14;
    trail.style.animationDuration = `${duration}s`;
    trail.style.animationDelay = `${-Math.random() * duration}s`;
    return trail;
}

// Cut holes in the star layer only. The gradient and chat wallpaper stay continuous.
function maskButtons(sky) {
    const shell = sky.closest('#st-shell');
    const mask = shell.querySelector('#eden-star-mask g');
    const portraits = shell.querySelector('#eden-portraits');
    const selector = '#st-shell button, #eden-settings .eden-theme-choices label, #send_form :is(button, .interactable, [role=button])';
    let frame = 0;

    function update() {
        frame = 0;
        const gallery = portraits.getBoundingClientRect();
        const buttons = [];
        for (const button of document.querySelectorAll(selector)) {
            // Portrait actions already have an opaque photo behind them.
            if (button.closest('.eden-morph') || !button.getClientRects().length) continue;
            const rect = button.getBoundingClientRect();
            const slot = button.classList.contains('eden-add-character');
            const left = slot ? Math.max(gallery.left, rect.left) : rect.left;
            const right = slot ? Math.min(gallery.right, rect.right) : rect.right;
            const { top, bottom } = rect;
            if (right <= left || right <= 0 || left >= innerWidth || bottom <= 0 || top >= innerHeight) continue;
            const style = getComputedStyle(button);
            if (style.visibility !== 'visible') continue;
            const radius = style.borderTopLeftRadius;
            const rx = radius.endsWith('%') ? rect.height / 2 : parseFloat(radius);
            buttons.push({ x: left, y: top, width: right - left, height: rect.height, rx });
        }

        // Batch layout reads before touching the mask, especially while paging.
        for (const [i, bounds] of buttons.entries()) {
            const hole = mask.children[i] ?? mask.appendChild(document.createElementNS(mask.namespaceURI, 'rect'));
            for (const [key, value] of Object.entries(bounds)) {
                if (hole.getAttribute(key) !== String(value)) hole.setAttribute(key, value);
            }
        }
        while (mask.childElementCount > buttons.length) mask.lastElementChild.remove();
        if (shell.hasAttribute('data-animating')) schedule();
    }

    function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
    }

    const layout = new ResizeObserver(schedule);
    for (const el of document.querySelectorAll('#eden-home, #eden-portraits, #eden-settings, #st-shell-drawer, #send_form')) layout.observe(el);
    const changes = new MutationObserver(schedule);
    changes.observe(shell, { attributes: true, attributeFilter: ['data-animating', 'data-layout', 'data-open', 'data-dashboard'] });
    changes.observe(shell.querySelector('#eden-home'), { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
    const events = new AbortController();
    for (const type of ['scroll', 'toggle', 'transitionend']) shell.addEventListener(type, schedule, { capture: true, signal: events.signal });
    window.addEventListener('eden:theme-changed', schedule, { signal: events.signal });
    schedule();
    return () => {
        events.abort();
        changes.disconnect();
        layout.disconnect();
        cancelAnimationFrame(frame);
        mask.replaceChildren();
    };
}

// The original @uicapsule pixel effect advances in discrete 16 fps steps.
const pixelSize = 5;
const pixelDensity = 0.00004;
const frameInterval = 1000 / 16;
const regenerateInterval = 5000;
const trailSteps = 10;
const minSpeed = 8;
const maxSpeed = 13;

function createPixel() {
    return {
        x: Math.random(),
        y: Math.random(),
        opacity: .5 + Math.random() * .5,
        period: Math.random() < .7 ? 2000 + Math.random() * 2000 : 0,
        phase: Math.random() * 2,
    };
}

function mountRetroStars(canvas, ctx, reducedMotion) {
    const stars = [];
    const meteors = [];
    let timer, nextMeteor, nextRefresh, color;

    function paint() {
        const { width, height } = canvas;
        if (!width || !height || document.hidden) return;
        const now = performance.now();
        const moving = !reducedMotion();
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = color;
        if (moving && now >= nextRefresh) {
            for (let i = 0; i < Math.round(stars.length * .15); i++) stars[Math.floor(Math.random() * stars.length)] = createPixel();
            nextRefresh = now + regenerateInterval;
        }
        for (const star of stars) {
            const dim = moving && star.period && (now / star.period + star.phase) % 2 < 1;
            ctx.globalAlpha = star.opacity * (dim ? .3 : 1);
            const x = Math.floor(star.x * width / pixelSize) * pixelSize;
            const y = Math.floor(star.y * height / pixelSize) * pixelSize;
            ctx.fillRect(x, y, pixelSize, pixelSize);
        }
        if (!moving) return;
        if (now >= nextMeteor) {
            const angle = Math.PI * (.25 + Math.random() * .5);
            const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
            meteors.push({ x: Math.random() * width, y: 0, angle, speed, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed });
            nextMeteor = now + 2000 + Math.random() * 4000;
        }
        for (let i = meteors.length - 1; i >= 0; i--) {
            const star = meteors[i];
            star.x += star.dx;
            star.y += star.dy;
            const tail = star.speed * (trailSteps + 1);
            if (star.y > height + tail || star.x < -tail || star.x > width + tail) {
                meteors.splice(i, 1);
                continue;
            }
            ctx.save();
            ctx.translate(Math.round(star.x), Math.round(star.y));
            ctx.rotate(star.angle);
            for (let j = 1; j <= trailSteps; j++) {
                ctx.globalAlpha = 1 - j / (trailSteps + 1);
                ctx.fillRect(-star.speed * j, 0, 2, 2);
            }
            ctx.globalAlpha = 1;
            ctx.fillRect(0, -2, 6, 2);
            ctx.fillRect(2, 0, 6, 2);
            ctx.restore();
        }
        timer = setTimeout(paint, frameInterval);
    }

    function sync() {
        clearTimeout(timer);
        color = getComputedStyle(canvas).getPropertyValue('--st-star-color');
        meteors.length = 0;
        nextMeteor = performance.now() + 800;
        nextRefresh = performance.now() + regenerateInterval;
        paint();
    }

    const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        canvas.width = Math.round(width);
        canvas.height = Math.round(height);
        const count = Math.min(320, Math.round(width * height * pixelDensity));
        while (stars.length < count) stars.push(createPixel());
        stars.length = count;
        sync();
    });
    observer.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    let reduced = reducedMotion();
    const motion = new MutationObserver(() => {
        if (reduced === reducedMotion()) return;
        reduced = reducedMotion();
        sync();
    });
    motion.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('eden:theme-changed', sync);
    return () => {
        observer.disconnect();
        motion.disconnect();
        document.removeEventListener('visibilitychange', sync);
        window.removeEventListener('eden:theme-changed', sync);
        clearTimeout(timer);
        canvas.width = canvas.height = 0;
    };
}

/**
 * Mount the chosen star effect above the gradient.
 * @param {HTMLCanvasElement} canvas The shared background canvas.
 * @param {string} mode Animated trails or pixel stars.
 * @param {() => boolean} reducedMotion Eden's Reduce motion preference.
 * @returns {(() => void) | undefined} Stop the renderer and release its listeners.
 */
export function mountPixelStars(canvas, mode = 'animated', reducedMotion = () => document.body.classList.contains('reduced-motion')) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const unmask = maskButtons(canvas.parentElement);
    const stop = mode === 'pixels' ? mountRetroStars(canvas, ctx, reducedMotion) : mountTrails(canvas, ctx);
    return () => {
        unmask();
        stop();
    };
}

/**
 * Paint the fixed stars only on resize or palette change. The browser animates
 * the small light trails independently of chat updates and the canvas.
 * @param {HTMLCanvasElement} canvas The shared star field behind Eden.
 * @param {CanvasRenderingContext2D} ctx Star drawing context.
 * @returns {() => void} Stop painting and remove the trails when switching to a static background.
 */
function mountTrails(canvas, ctx) {
    const sky = canvas.parentElement;
    const stars = [];
    const trails = [];

    function paint() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = getComputedStyle(canvas).getPropertyValue('--st-star-color').trim();
        for (const star of stars) {
            const x = Math.floor(star.x * canvas.width);
            const y = Math.floor(star.y * canvas.height);
            ctx.globalAlpha = star.opacity;
            ctx.fillRect(x, y, star.size, star.size);
            if (star.size === 2 && star.opacity > 0.55) {
                ctx.globalAlpha *= 0.32;
                ctx.fillRect(x - 2, y, 6, 2);
                ctx.fillRect(x, y - 2, 2, 6);
            }
        }
    }

    const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        const area = width * height;
        if (!area) return;
        const count = Math.min(160, Math.round(area * starDensity));
        while (stars.length < count) stars.push(createStar());
        stars.length = count;
        canvas.width = Math.round(width);
        canvas.height = Math.round(height);
        paint();

        const target = Math.min(26, Math.max(5, Math.round(area * trailDensity)));
        while (trails.length > target) trails.pop().remove();
        while (trails.length < target) {
            const trail = createTrail(trails.length);
            trails.push(trail);
            sky.append(trail);
        }
    });
    observer.observe(sky);
    window.addEventListener('eden:theme-changed', paint);
    return () => {
        observer.disconnect();
        window.removeEventListener('eden:theme-changed', paint);
        for (const trail of trails) trail.remove();
        canvas.width = canvas.height = 0;
    };
}
