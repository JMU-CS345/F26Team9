import { drawArt } from "../rendering/spriteArt.js";

/**
 * The end credits that roll once the final boss, the Eternal Architect, falls.
 * Everything shown is PNG artwork from src/assets/ui/credits: a black backdrop
 * fades in, then the credits image (the team's GitHub usernames) scrolls up from
 * the bottom. The credits close on their own once the image has left the screen,
 * and after a short pause Space, Enter, Escape, or a click skips them.
 */

/** The team, by GitHub username, as they appear in credits-roll.png. */
export const CREDIT_USERNAMES = ["KevinScafe", "mcrouton", "lukem570", "adefender3"];

/** The credits artwork, by path relative to src/assets. */
export const CREDITS_ART = {
    backdrop: "ui/credits/credits-backdrop.png",
    roll: "ui/credits/credits-roll.png",
    skip: "ui/credits/credits-skip.png"
};

// Pixel sizes of the PNGs, so the layout works before and without the images.
const ROLL_WIDTH = 800;
const ROLL_HEIGHT = 1148;
const SKIP_WIDTH = 163;
const SKIP_HEIGHT = 28;

export class Credits {
    // 60 FPS frames the fade to black takes, and how long before a skip is accepted,
    // so the attack that finished the boss does not skip the credits.
    static FADE_FRAMES = 90;
    static INPUT_DELAY = 120;
    // Screen pixels the credits move each 60 FPS frame.
    static SCROLL_SPEED = 0.9;

    constructor() {
        this.age = 0;
        this.skipped = false;
    }

    /**
     * @param {number} screenWidth - Width of the screen, in pixels.
     * @returns {number} How much the credits image is scaled to fit the screen, never above 1.
     */
    static scale(screenWidth) {
        return Math.min(1, screenWidth * 0.9 / ROLL_WIDTH);
    }

    /** @returns {number} How far the credits have scrolled, in screen pixels. */
    get scroll() {
        return Math.max(0, this.age - Credits.FADE_FRAMES) * Credits.SCROLL_SPEED;
    }

    /** @returns {boolean} True once the player can skip the credits. */
    get ready() {
        return this.age >= Credits.INPUT_DELAY;
    }

    /**
     * @param {number} screenWidth - Width of the screen, in pixels.
     * @param {number} screenHeight - Height of the screen, in pixels.
     * @returns {boolean} True once the image has scrolled off the top, or the player skipped.
     */
    finished(screenWidth, screenHeight) {
        return this.skipped || this.scroll > screenHeight + ROLL_HEIGHT * Credits.scale(screenWidth);
    }

    /**
     * Advances the fade and scroll.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        this.age += frameScale;
    }

    /**
     * @param {string} key - Lowercase key name, as in p5's key.toLowerCase().
     * @returns {boolean} True if the key skipped the credits.
     */
    handleKey(key) {
        if (this.ready && (key === " " || key === "enter" || key === "escape")) this.skipped = true;
        return this.skipped;
    }

    /** @returns {boolean} True if the click skipped the credits. */
    handleClick() {
        if (this.ready) this.skipped = true;
        return this.skipped;
    }

    /** Shows the credits artwork over the game, in screen pixels. */
    display() {
        const fade = Math.min(1, this.age / Credits.FADE_FRAMES);
        drawArt(CREDITS_ART.backdrop, 0, 0, 1, 1, 0, 0, width, height, 255 * fade);

        const scale = Credits.scale(width);
        const w = ROLL_WIDTH * scale;
        const h = ROLL_HEIGHT * scale;
        drawArt(CREDITS_ART.roll, 0, 0, 1, 1, (width - w) / 2, height - this.scroll, w, h, 255 * fade);

        if (this.ready) {
            // A gentle pulse so the hint is noticeable without being distracting.
            const alpha = 170 + 60 * Math.sin(this.age * 0.06);
            drawArt(CREDITS_ART.skip, 0, 0, 1, 1, width - SKIP_WIDTH - 12, height - SKIP_HEIGHT - 10,
                SKIP_WIDTH, SKIP_HEIGHT, alpha);
        }
    }
}
