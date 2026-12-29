// Adapted from Background Pixel Stars by @uicapsule on 21st.dev.
const fallbackStarColor = '#D6B77D';
const frameInterval = 1000 / 16;
const starDensity = 0.00006;
const trailLength = 6;

const getStarColor = () => {
    const styles = getComputedStyle(document.body);
    return styles.getPropertyValue('--st-star-color').trim()
        || styles.getPropertyValue('--st-quote').trim()
        || fallbackStarColor;
};

const randomBetween = (min, max) => min + Math.random() * (max - min);

function createStar() {
    return {
        x: Math.random(),
        y: Math.random(),
        size: Math.random() < 0.2 ? 3 : 2,
        opacity: randomBetween(0.56, 0.73),
        phase: randomBetween(0, Math.PI * 2),
        period: randomBetween(4, 8),
    };
}

function createMeteor(width, time) {
    const angle = randomBetween(Math.PI / 6, Math.PI / 3);
    const direction = Math.random() < 0.5 ? -1 : 1;
    return {
        time,
        x: randomBetween(0.15, 0.85) * width,
        vx: direction * Math.cos(angle),
        vy: Math.sin(angle),
    };
}

/**
 * Draw a sparse pixel star field while the Home background is displayed.
 * @param {HTMLCanvasElement} canvas The background canvas.
 * @param {() => boolean} reducedMotion Eden's own motion setting.
 * @returns {() => void} Reapply the current motion setting.
 */
export function mountPixelStars(canvas, reducedMotion) {
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0;
    const stars = [];
    let timer, meteor, nextMeteor;

    function draw(time, animate) {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const pixelWidth = Math.round(width * ratio);
        const pixelHeight = Math.round(height * ratio);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
        ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = getStarColor();
        for (const star of stars) {
            const twinkle = animate ? 0.08 * Math.sin(star.phase + time * Math.PI * 2 / star.period) : 0;
            ctx.globalAlpha = star.opacity + twinkle;
            ctx.fillRect(Math.floor(star.x * width), Math.floor(star.y * height), star.size, star.size);
        }

        if (animate && !meteor && time >= nextMeteor) {
            meteor = createMeteor(width, time);
            nextMeteor = time + randomBetween(3, 6);
        }
        if (animate && meteor) {
            const age = time - meteor.time;
            const duration = 1.4;
            if (age >= duration) {
                meteor = undefined;
            } else {
                const fade = Math.min(1, age * 6, (duration - age) * 4);
                for (let i = trailLength; i >= 0; i--) {
                    const distance = age * 185 - i * 7;
                    if (distance < 0) continue;
                    ctx.globalAlpha = (0.82 - i * 0.085) * fade;
                    const x = meteor.x + meteor.vx * distance;
                    const y = meteor.vy * distance;
                    const size = i === 0 ? 3 : 2;
                    ctx.fillRect(Math.round(x), Math.round(y), size, size);
                }
            }
        }
        ctx.globalAlpha = 1;
    }

    function tick() {
        timer = undefined;
        if (document.hidden || !width || !height) return;
        const animate = !reducedMotion();
        draw(performance.now() / 1000, animate);
        if (animate) timer = window.setTimeout(tick, frameInterval);
    }

    function sync() {
        if (timer !== undefined) window.clearTimeout(timer);
        meteor = undefined;
        nextMeteor = performance.now() / 1000 + randomBetween(0.6, 1.5);
        tick();
    }

    if (ctx) {
        new ResizeObserver(([entry]) => {
            const wasVisible = width > 0 && height > 0;
            ({ width, height } = entry.contentRect);
            const visible = width > 0 && height > 0;
            if (visible) {
                const nextCount = Math.min(160, Math.max(10, Math.round(width * height * starDensity)));
                while (stars.length < nextCount) stars.push(createStar());
                stars.length = nextCount;
            }
            // The canvas loses its layout box on other pages. Stop the timer on that transition.
            if (visible !== wasVisible) sync();
            else if (visible && timer === undefined) tick();
        }).observe(canvas);
        document.addEventListener('visibilitychange', sync);
        window.addEventListener('eden:theme-changed', sync);
    }
    return sync;
}
