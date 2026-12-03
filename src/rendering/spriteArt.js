// Shared optional artwork, loaded once during preload. Procedural fallbacks remain usable.
const images = {};

/** Load an approved image by its path relative to src/assets. */
export function loadArt(path) {
    loadImage("src/assets/" + path, img => { images[path] = img; },
        () => console.warn("Optional artwork unavailable:", path));
}

/** Draw a sheet frame at a top-left position, returning false if unavailable. */
export function drawArt(path, col, row, cols, rows, x, y, w, h, alpha = 255, color = null) {
    const img = images[path];
    if (!img) return false;
    const fw = img.width / cols;
    const fh = img.height / rows;
    push();
    imageMode(CORNER);
    if (color) tint(...color, alpha);
    else if (alpha !== 255) tint(255, alpha);
    else noTint();
    image(img, x, y, w, h, col * fw, row * fh, fw, fh);
    pop();
    return true;
}
