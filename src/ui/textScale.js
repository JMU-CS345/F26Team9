/**
 * Makes the Settings menu's Text Size apply to all text in the game.
 *
 * Every piece of text is drawn after a call to p5's textSize(). Rather than
 * change each of those calls, installTextScale() wraps p5's textSize so the
 * size it is given is multiplied by the current scale. Text measured with
 * textWidth() is measured at the scaled size too, so code that fits text to
 * a box keeps working.
 */

/** Scale for each Text Size option: Small, Medium, Large. */
export const TEXT_SCALES = [0.85, 1, 1.2];

let scale = 1;

/** @returns {number} The current text scale. */
export function textScale() {
    return scale;
}

/**
 * Sets the text scale, such as from the Text Size setting.
 * @param {number} value - Multiplier; anything not a positive number means 1.
 */
export function setTextScale(value) {
    scale = Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * Wraps the global textSize() so every size is scaled. Safe to call more than
 * once. textSize() with no arguments still reports the unscaled size, so code
 * that reads it back and sets it again doesn't grow the text each time.
 * @param {Object} target - Where textSize lives: window in p5's global mode.
 * @returns {boolean} True if textSize was found and is now scaled.
 */
export function installTextScale(target = globalThis) {
    const original = target?.textSize;
    if (typeof original !== "function") return false;
    if (original.scaledText) return true;
    const scaled = function (size, ...rest) {
        if (size === undefined) return original.call(this) / scale;
        return original.call(this, size * scale, ...rest);
    };
    scaled.scaledText = true;
    scaled.original = original;
    target.textSize = scaled;
    return true;
}

/**
 * Sets the text size, then shrinks it if needed so the text fits a width.
 * Use it for text in fixed-size boxes, so Large text still fits.
 * @param {string} str - The text that will be drawn.
 * @param {number} maxWidth - Widest the text may be, in pixels.
 * @param {number} size - The size to use when it fits (before the Text Size scale).
 */
export function fitText(str, maxWidth, size) {
    textSize(size);
    const w = textWidth(String(str));
    if (w > maxWidth && w > 0) textSize(size * maxWidth / w);
}
