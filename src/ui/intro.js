import { drawArt } from "../rendering/spriteArt.js";

/**
 * The opening sequence shown before the class popup.
 *
 * 1. Studio sting: a cursor types "4", "group" fades in under it, and the
 *    cursor fades out as flickering torchlight fills the background.
 * 2. Opening: three lines of lore fade in and out over the flickering light.
 * 3. Title: the light orb appears, MAGEQUEST fades up, and
 *    "press any key or click to start" pulses until the player presses a key or clicks.
 *
 * Any key (or click) before the title is fully shown skips straight to it.
 * A key on the title fades to black and ends the intro.
 *
 * All text is pre-rendered into PNGs in src/assets/intro, so the game does
 * not need to load any fonts. The images are drawn at 2x for a 1280 x 720
 * layout and scaled to fit the window.
 */

export const INTRO_IMAGE_PATH = "src/assets/intro/";
export const INTRO_IMAGE_NAMES = [
    "four", "group", "lore_1", "lore_2", "lore_3", "title", "tagline", "prompt"
];

// Layout size every position below is measured in.
const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;
// The PNGs are rendered at twice the layout size so they stay sharp.
const IMAGE_SCALE = 2;

// Timeline, in milliseconds from the start of the intro.
export const INTRO_TIMES = {
    typeFour: 1100,       // the "4" appears
    groupIn: 1700,        // "group" starts fading in
    cursorOut: 2000,      // the cursor starts fading out
    lightSpread: 2200,    // the torchlight starts filling the background
    stingOut: 3200,       // the logo fades out
    stingEnd: 3800,       // the opening starts
    loreStart: 5800,      // first lore line; the next two follow every 2600 ms
    loreGap: 2600,
    loreEnd: 14000,       // all lore lines are gone
    titleStart: 13800,    // the orb and title start fading in
    titleReady: 15800,    // the title is fully shown; skipping lands here
    promptAt: 16800,      // "press any key or click to start" appears
    exit: 600             // fade to black after the player presses a key
};

// Colors, [r, g, b].
const CREAM = [236, 230, 244];
const ORB = [240, 232, 255];
const EMBER = [240, 164, 75];

/** Clamps a value to the range 0 to 1. */
function clamp01(value) {
    return Math.max(0, Math.min(1, value));
}

/**
 * How far along a fade is, from 0 before `start` to 1 after `start + length`.
 * @param {number} time - Current intro time in ms.
 * @param {number} start - When the fade begins.
 * @param {number} length - How long it lasts.
 * @returns {number} Progress from 0 to 1.
 */
export function fadeProgress(time, start, length) {
    return clamp01((time - start) / length);
}

/**
 * Brightness of the flickering torchlight at a given time, between about 0.64
 * and 1. Several out-of-step waves make it look uneven, like a real fire.
 * @param {number} time - Intro time in ms.
 * @returns {number} Brightness multiplier.
 */
export function torchFlicker(time) {
    return 0.82
        + 0.08 * Math.sin(time / 90)
        + 0.05 * Math.sin(time / 53 + 1.3)
        + 0.05 * Math.sin(time / 23 + 0.7);
}

/**
 * Loads the intro's images. Call from preload().
 * @returns {Object} Image name to p5.Image.
 */
export function loadIntroImages() {
    const images = {};
    for (const name of INTRO_IMAGE_NAMES) {
        images[name] = loadImage(INTRO_IMAGE_PATH + name + ".png");
    }
    return images;
}

export class Intro {
    /**
     * @param {Object} images - Images from loadIntroImages(); may be empty in tests.
     */
    constructor(images = {}) {
        this.images = images;
        this.time = 0;
        // Time since the player pressed a key on the title, or null before that.
        this.exitTime = null;
        this.embers = [];
    }

    /** True once the intro has faded out and the game should take over. */
    get done() {
        return this.exitTime !== null && this.exitTime >= INTRO_TIMES.exit;
    }

    /** "sting", "opening", "title", "leaving" or "done". */
    get phase() {
        if (this.done) return "done";
        if (this.exitTime !== null) return "leaving";
        if (this.time < INTRO_TIMES.stingEnd) return "sting";
        if (this.time < INTRO_TIMES.titleStart) return "opening";
        return "title";
    }

    /**
     * Advances the intro.
     * @param {number} deltaMs - Milliseconds since the last frame.
     */
    update(deltaMs) {
        // A long pause (tab in the background) should not skip the whole sting.
        const step = Math.min(Math.max(deltaMs, 0), 100);
        this.time += step;
        if (this.exitTime !== null) this.exitTime += step;
    }

    /**
     * Handles a key press or click: skips to the title, or leaves from it.
     * @returns {boolean} True if the press was used.
     */
    handleKey() {
        if (this.exitTime !== null) return false;
        if (this.time < INTRO_TIMES.titleReady) {
            this.time = INTRO_TIMES.titleReady;
        } else {
            this.exitTime = 0;
        }
        return true;
    }

    /**
     * Opacity of lore line `index` (0, 1 or 2) at the current time.
     * @param {number} index - Which line.
     * @returns {number} Opacity from 0 to 1.
     */
    loreAlpha(index) {
        const start = INTRO_TIMES.loreStart + index * INTRO_TIMES.loreGap;
        const fadeIn = fadeProgress(this.time, start, 800);
        const fadeOut = 1 - fadeProgress(this.time, INTRO_TIMES.loreEnd - 600, 600);
        return fadeIn * fadeOut;
    }

    /** Opacity of the title, from 0 to 1. */
    titleAlpha() {
        return fadeProgress(this.time, INTRO_TIMES.titleStart, INTRO_TIMES.titleReady - INTRO_TIMES.titleStart);
    }

    /** Draws the current frame of the intro over the whole canvas. */
    display() {
        const fit = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
        push();
        background(0);
        // Work in 1280 x 720 layout units, centered in the window.
        translate(width / 2, height / 2);
        scale(fit);
        translate(-DESIGN_WIDTH / 2, -DESIGN_HEIGHT / 2);
        noStroke();

        if (this.time < INTRO_TIMES.stingEnd) this.drawSting();
        else this.drawOpening();
        pop();

        // Fade to black when leaving, in screen pixels.
        if (this.exitTime !== null) {
            push();
            noStroke();
            fill(0, 255 * fadeProgress(this.exitTime, 0, INTRO_TIMES.exit));
            rect(0, 0, width, height);
            pop();
        }
    }

    // ----- Drawing helpers. These use p5 globals, so they run only in the game. -----

    /**
     * Draws a PNG centered on (x, y), in layout units.
     * @param {string} name - Image name.
     * @param {number} x - Center x.
     * @param {number} y - Center y.
     * @param {number} alpha - Opacity from 0 to 1.
     */
    drawImageCentered(name, x, y, alpha = 1) {
        const img = this.images[name];
        if (!img || alpha <= 0) return;
        const w = img.width / IMAGE_SCALE;
        const h = img.height / IMAGE_SCALE;
        push();
        tint(255, 255 * alpha);
        image(img, x - w / 2, y - h / 2, w, h);
        pop();
    }

    /**
     * Draws a soft round glow.
     * @param {number} x - Center x.
     * @param {number} y - Center y.
     * @param {number} radius - Outer radius.
     * @param {number[]} color - [r, g, b].
     * @param {number} alpha - Opacity at the center.
     */
    drawGlow(x, y, radius, color, alpha) {
        if (alpha <= 0 || radius <= 0) return;
        const ctx = drawingContext;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`);
        gradient.addColorStop(1, `rgba(${color[0]}, ${color[1]}, ${color[2]}, 0)`);
        ctx.save();
        ctx.fillStyle = gradient;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        ctx.restore();
    }

    /**
     * Fills the background with warm light that flickers like a torch just off screen.
     * @param {number} alpha - Overall strength from 0 to 1.
     */
    drawTorchlight(alpha) {
        if (alpha <= 0) return;
        const flicker = torchFlicker(this.time);
        // A faint warm wash over everything, plus a stronger pool of light.
        fill(...EMBER, 255 * 0.05 * flicker * alpha);
        rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT);
        this.drawGlow(DESIGN_WIDTH / 2, DESIGN_HEIGHT / 2 + 60,
            900 * (0.96 + 0.04 * flicker), EMBER, 0.26 * flicker * alpha);
    }

    /** Where the light orb sits on the title screen. */
    static orbHome() {
        return { x: DESIGN_WIDTH / 2, y: DESIGN_HEIGHT / 2 - 150 };
    }

    /** Part 1: the cursor types "4", then the background lights up and flickers. */
    drawSting() {
        const t = this.time;
        const T = INTRO_TIMES;
        const four = this.images.four;
        const fourWidth = four ? four.width / IMAGE_SCALE : 110;
        const fourHeight = four ? four.height / IMAGE_SCALE : 135;
        const centerY = DESIGN_HEIGHT / 2;
        const left = DESIGN_WIDTH / 2 - fourWidth / 2;
        const typed = t >= T.typeFour;
        const cursorX = typed ? left + fourWidth + 16 : left;
        const cursorW = 60;
        const cursorH = fourHeight * 1.1;

        // The logo fades out at the end; the light stays on into the opening.
        const logoAlpha = 1 - fadeProgress(t, T.stingOut, T.stingEnd - T.stingOut);
        this.drawTorchlight(fadeProgress(t, T.lightSpread, 1200));

        if (typed) this.drawImageCentered("four", DESIGN_WIDTH / 2, centerY, logoAlpha);
        this.drawImageCentered("group", DESIGN_WIDTH / 2, centerY + 140,
            fadeProgress(t, T.groupIn, 500) * logoAlpha);

        // The cursor blinks, then fades out as the light comes up.
        const blinkOn = Math.floor(t / 530) % 2 === 0;
        const cursorAlpha = t < T.cursorOut ? (blinkOn ? 1 : 0) : 1 - fadeProgress(t, T.cursorOut, 600);
        if (cursorAlpha > 0) {
            fill(...CREAM, 255 * cursorAlpha);
            rect(cursorX, centerY - cursorH / 2, cursorW, cursorH);
        }
    }

    /** Parts 2 and 3: lore lines, then the title. */
    drawOpening() {
        const home = Intro.orbHome();
        const titleK = this.titleAlpha();
        const centerY = DESIGN_HEIGHT / 2;

        this.drawTorchlight(1);

        // The player's light orb appears above the title.
        if (titleK > 0) {
            const pulse = 1 + Math.sin(this.time / 400) * 0.06;
            this.drawGlow(home.x, home.y, 26 * 8 * titleK * pulse, [200, 170, 255], 0.45 * titleK);
            const size = 26 * 0.9 * titleK;
            drawArt("effects/light-orb.png", 0, 0, 1, 1, home.x - size / 2, home.y - size / 2, size, size, 255 * titleK);
        }

        for (let i = 0; i < 3; i++) {
            this.drawImageCentered("lore_" + (i + 1), DESIGN_WIDTH / 2, centerY + i * 52 - 10, this.loreAlpha(i));
        }

        if (titleK > 0) {
            this.updateEmbers();
            for (const ember of this.embers) {
                drawArt("standard/spark.png", 0, 0, 1, 1, ember.x, ember.y, ember.size, ember.size,
                    255 * clamp01(ember.y / DESIGN_HEIGHT), EMBER);
            }
            this.drawImageCentered("title", DESIGN_WIDTH / 2, centerY + 30, titleK);
            this.drawImageCentered("tagline", DESIGN_WIDTH / 2, centerY + 140, titleK);
        }

        if (this.time >= INTRO_TIMES.promptAt) {
            const pulse = 0.45 + 0.55 * Math.abs(Math.sin(this.time / 700));
            const fadeIn = fadeProgress(this.time, INTRO_TIMES.promptAt, 400);
            this.drawImageCentered("prompt", DESIGN_WIDTH / 2, DESIGN_HEIGHT - 110, pulse * fadeIn);
        }
    }

    /** Embers drift up from the bottom of the screen behind the title. */
    updateEmbers() {
        if (this.embers.length < 60 && Math.random() < 0.4) {
            this.embers.push({
                x: Math.random() * DESIGN_WIDTH,
                y: DESIGN_HEIGHT + 10,
                speed: 0.6 + Math.random() * 1.4,
                size: 1 + Math.random() * 2
            });
        }
        for (const ember of this.embers) {
            ember.y -= ember.speed;
            ember.x += Math.sin((ember.y + this.time) / 90) * 0.4;
        }
        this.embers = this.embers.filter(ember => ember.y > -10);
    }
}
