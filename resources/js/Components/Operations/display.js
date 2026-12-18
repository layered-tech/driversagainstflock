// Compress the range from occasional scheduled tasks to thousands of queries.
export function pulseSeconds(perMinute) {
    if (!Number.isFinite(perMinute) || perMinute <= 0) return null;
    return Math.max(0.55, Math.min(24, 6 / perMinute ** 0.35));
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
