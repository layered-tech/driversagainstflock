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

    // Keep six columns legible and leave room for both rows on wide displays.
    return Math.min(width / 1920, height / 960);
}
