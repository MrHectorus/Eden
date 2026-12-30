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

/**
 * Paint the fixed stars only on resize or palette change. The browser animates
 * the small light trails independently of chat updates and the canvas.
 * @param {HTMLCanvasElement} canvas The shared star field behind Eden.
 * @returns {() => void} Stop painting and remove the trails when switching to a static background.
 */
export function mountPixelStars(canvas) {
    const ctx = canvas.getContext('2d');
    const sky = canvas.parentElement;
    const stars = [];
    const trails = [];

    function paint() {
        if (!ctx) return;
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
