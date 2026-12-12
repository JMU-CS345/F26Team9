/**
 * Small, slow wobble around 1, used to make lights waver like flames.
 * The waves repeat every ~40 and ~17 frames; anything near the frame rate
 * reads as strobing instead of a flame. Deterministic so tests are repeatable.
 * @param {number} t - Time in 60 FPS frames.
 * @returns {number} Multiplier between about 0.92 and 1.08.
 */
export function flicker(t) {
    return 1 + 0.05 * Math.sin(t * 0.15) + 0.03 * Math.sin(t * 0.37);
}

/**
 * Scales a color by a brightness factor.
 * @param {number[]} color - [r, g, b] from 0 to 1.
 * @param {number} amount - Brightness factor.
 * @returns {number[]} Scaled color.
 */
export function scaleColor(color, amount) {
    return amount === 1 ? color : color.map(c => c * amount);
}
