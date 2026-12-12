import { drawArt } from "../rendering/spriteArt.js";
/**
 * Pixel-art icons for inventory items. Each item has a 16 x 16 PNG named after
 * its ID in src/assets/items/. If an icon is missing or still loading, a shared
 * PNG with the item's symbol is drawn instead.
 */
export const ITEM_ICON_DIR = "src/assets/items/";

const icons = {};

/** @returns {string} Path of an item's icon image. */
export function itemIconPath(item) {
    return ITEM_ICON_DIR + item.id + ".png";
}

/**
 * Starts loading an icon for each item. Call from preload().
 * @param {Object[]} catalog - Items to load icons for.
 * @param {Function} load - p5's loadImage, or a test substitute.
 */
export function loadItemIcons(catalog, load = loadImage) {
    for (const item of catalog) {
        load(itemIconPath(item),
             image => { icons[item.id] = image; },
             () => console.warn("Item icon unavailable:", itemIconPath(item)));
    }
}

/** @returns {Object|null} The loaded icon for an item ID, if any. */
export function getItemIcon(id) {
    return icons[id] || null;
}

/** Forgets loaded icons (used by tests). */
export function clearItemIcons() {
    for (const id of Object.keys(icons)) delete icons[id];
}

/**
 * Draws an item's icon in a square.
 * @param {Object} item - Catalog entry.
 * @param {number} x - Left edge.
 * @param {number} y - Top edge.
 * @param {number} size - Width and height; multiples of 16 keep pixels even.
 * @param {number} alpha - Opacity from 0 to 255.
 */
export function drawItemIcon(item, x, y, size, alpha = 255) {
    const icon = getItemIcon(item.id);
    push();
    if (icon) {
        if (alpha < 255) tint(255, alpha);
        imageMode(CORNER);
        image(icon, x, y, size, size);
    } else {
        noStroke();
        drawArt("standard/gem.png", 0, 0, 1, 1, x, y, size, size, alpha * 0.65, item.color);
        fill(255, alpha);
        textAlign(CENTER, CENTER);
        textSize(size * 0.55);
        text(item.symbol, x + size / 2, y + size / 2);
    }
    pop();
}
