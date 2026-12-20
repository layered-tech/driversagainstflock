// Compress the range from occasional scheduled tasks to thousands of queries.
export function pulseSeconds(perMinute) {
    if (!Number.isFinite(perMinute) || perMinute <= 0) return null;
    return Math.max(0.55, Math.min(24, 6 / perMinute ** 0.35));
}

export function trafficSummary(buckets) {
    let requests = 0;
    let duration = 0;
    let clientErrors = 0;
    let serverErrors = 0;
    let peak = 1;
    const markers = [];
    for (const [index, bucket] of buckets.entries()) {
        requests += bucket.requests;
        duration += bucket.duration;
        clientErrors += bucket.clientErrors;
        serverErrors += bucket.serverErrors;
        peak = Math.max(peak, bucket.requests);
        if (bucket.serverErrors) markers.push(index);
    }
    const step = 10 ** Math.max(Math.floor(Math.log10(peak)) - 1, 0);
    return {
        requests,
        duration,
        clientErrors,
        serverErrors,
        markers,
        scale: Math.ceil(peak / (step * 4)) * step * 4,
    };
}

// Sample the static SVG only when the diagram changes size. Measure in CSS
// pixels so the pulse travels at a constant speed even on stretched curves.
export function pulseFrames(path, width, height, mirrored) {
    const length = path.getTotalLength();
    const steps = Math.ceil(length / 6);
    let distance = 0;
    const points = [];
    for (let i = 0; i <= steps; i++) {
        const point = path.getPointAtLength((length * i) / steps);
        const x = (point.x * width) / 300;
        const y = (point.y * height) / 300;
        const previous = points.at(-1);
        if (previous) distance += Math.hypot(x - previous.x, y - previous.y);
        points.push({ x, y, distance });
    }

    // Keep the gap in the original 400px dash cycle on shorter wires.
    const cycle = Math.max(400, distance);
    const frames = points.map((point, i) => {
        const before = points[i - 1] ?? point;
        const after = points[i + 1] ?? point;
        const angle = Math.atan2(after.y - before.y, after.x - before.x);
        const x = mirrored ? width - point.x : point.x;
        return {
            offset: point.distance / cycle,
            transform: `translate(${x}px, ${point.y}px) rotate(${mirrored ? -angle : angle}rad)`,
            opacity: i === 0 || i === steps ? 0 : 1,
        };
    });
    if (distance < cycle) frames.push({ ...frames.at(-1), offset: 1 });
    return frames;
}

// Chromium kiosk windows can fill the screen without using the Fullscreen API.
export function displayScale(viewport, fullscreen) {
    const { innerWidth: width, innerHeight: height, screen } = viewport;
    // Browser zoom changes the CSS viewport while the kiosk window stays put.
    const fillsScreen =
        (width === screen.width && height === screen.height) ||
        (viewport.outerWidth === screen.width &&
            viewport.outerHeight === screen.height &&
            Math.abs(height - (width * screen.height) / screen.width) <= 1);
    if (!fullscreen && !fillsScreen) return null;
    if (width < 1024 || height < 540 || width < height) return null;

    // Scale for the display, not the zoomed viewport. Recomputing from innerWidth
    // would cancel the user's browser zoom on every resize.
    const scale = Math.min(screen.width / 1920, screen.height / 960);
    // Allow normal page reflow at high magnification rather than hiding data.
    return width / scale >= 1280 && height / scale >= 720 ? scale : null;
}
