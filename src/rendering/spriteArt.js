// Shared optional artwork, loaded once during preload. Procedural fallbacks remain usable.
const images = {};

/** Load an approved image by its path relative to src/assets. */
export function loadArt(path) {
    loadImage("src/assets/" + path, img => { images[path] = img; },
        () => console.warn("Optional artwork unavailable:", path));
}

/** Draw a sheet frame at a top-left position, returning false if unavailable. */
export function drawArt(path, col, row, cols, rows, x, y, w, h, alpha = 255, color = null, brightness = 1) {
    const img = images[path];
    if (!img) return false;
    const fw = img.width / cols;
    const fh = img.height / rows;
    push();
    imageMode(CORNER);
    if (color) tint(...color, alpha);
    else if (alpha !== 255) tint(255, alpha);
    else noTint();
    image(brightSprite(img, brightness), x, y, w, h, col * fw, row * fh, fw, fh);
    pop();
    return true;
}

/** Draw a normalized region of an image, without changing its source PNG. */
export function drawArtRegion(path, sx, sy, sw, sh, x, y, w, h) {
    const img=images[path];
    if (!img) return false;
    push(); imageMode(CORNER); noTint();
    image(img,x,y,w,h,sx*img.width,sy*img.height,sw*img.width,sh*img.height);
    pop(); return true;
}

// Cache bounded brightness variants without changing the shared original art.
const brightnessCache = new WeakMap();
export function brightSprite(sprite, brightness = 1) {
    if (!sprite || brightness === 1 || typeof sprite.get !== "function") return sprite;
    let variants = brightnessCache.get(sprite);
    if (!variants) { variants = new Map(); brightnessCache.set(sprite, variants); }
    if (variants.has(brightness)) return variants.get(brightness);
    const copy = sprite.get();
    if (!copy?.loadPixels || !copy?.updatePixels) return sprite;
    copy.loadPixels();
    for (let i = 0; i < copy.pixels.length; i += 4) {
        for (let c = 0; c < 3; c++) copy.pixels[i + c] = Math.min(255, Math.round(copy.pixels[i + c] * brightness));
    }
    copy.updatePixels();
    if (variants.size >= 8) variants.delete(variants.keys().next().value);
    variants.set(brightness, copy);
    return copy;
}
