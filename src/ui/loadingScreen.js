/**
 * A short loading screen shown whenever the player travels: down a floor, to
 * town, back into the dungeon, after dying, or when a save is loaded.
 *
 * The new area is built while the screen is up (one frame after it first
 * shows, so the screen appears before the work starts). The game then draws
 * the new area once, which becomes the screen's blurred, slowly drifting
 * background. After MIN_MS the screen fades out and the game fades in.
 */

const GOLD = [235, 200, 110];

/** Gameplay tips; one is picked at random each time. */
export const LOADING_TIPS = [
    "Riddle statues answer to emotes. Hold Q and pick the right one for gold and a potion.",
    "Toss XP into the Wishing Fountain for upgrades that last every run, even after you fall.",
    "Press B to open the Battle Pass. Every enemy you defeat earns Battle Pass XP.",
    "In town, hide in a barrel with SPACE. Villagers walk right past you.",
    "Drag items in the inventory (TAB) to move them between your hotbar, backpack and gear.",
    "Gear only works in the gear slots. Spells and potions go on the hotbar: G H J K L.",
    "Potions are lost when you fall, so stock up at the Market Stall before heading down.",
    "Defeat the floor's miniboss to unlock the way out.",
    "Press M to expand the map.",
    "A Shield Potion blocks all damage for a few seconds. Save one for the boss.",
    "Clearing a floor fully heals you, whether you go deeper or head back to town.",
    "Claimed Battle Pass rewards go straight into your inventory."
];

const STATUS = {
    dungeon: ["Carving the corridors", "Lighting the torches", "Waking the bats", "Hiding the chests", "Sharpening the goblins"],
    town: ["Lighting the lanterns", "Restocking the market", "Filling the fountain", "Waking the villagers"]
};

const DUNGEON_LINES = ["The air grows colder. Something stirs below.", "Deeper floors hide stronger foes.",
    "Torchlight flickers on unfamiliar stone.", "Somewhere below, something is waiting."];

/** Simple rune shapes for the ring, as line segments in a 10 x 14 box. */
const RUNES = [
    [[5, 0, 5, 14], [5, 3, 10, 0], [5, 7, 10, 4]],
    [[0, 0, 0, 14], [0, 0, 8, 5], [8, 5, 0, 9]],
    [[5, 0, 5, 14], [0, 4, 10, 10], [10, 4, 0, 10]],
    [[0, 14, 5, 0], [5, 0, 10, 14], [2, 8, 8, 8]],
    [[0, 0, 0, 14], [10, 0, 10, 14], [0, 0, 10, 14]],
    [[5, 0, 5, 14], [5, 0, 10, 4], [5, 0, 0, 4]]
];

export class LoadingScreen {
    static MIN_MS = 2500;      // shortest time the screen stays up
    static FADE_IN_MS = 250;
    static FADE_OUT_MS = 350;
    static SKIP_AFTER_MS = 700; // a key or click skips the rest after this

    /**
     * @param {Object} options
     * @param {string} options.kind - "dungeon" or "town".
     * @param {number} [options.floor] - Dungeon floor being loaded.
     * @param {string} [options.label] - Small heading, e.g. "DESCENDING TO".
     * @param {Function} options.action - Builds the new area.
     * @param {Object} [options.mage] - Player sprite sheet, drawn walking in the corner.
     * @param {Function} [options.random] - Random number source, for tests.
     */
    constructor({ kind, floor = 1, label = null, action = () => {}, mage = null, random = Math.random }) {
        this.kind = kind === "town" ? "town" : "dungeon";
        this.floor = floor;
        this.action = action;
        this.mage = mage;
        const pick = list => list[Math.floor(random() * list.length)];
        this.label = label ?? (this.kind === "town" ? "RETURNING TO" : "DESCENDING TO");
        this.title = this.kind === "town" ? "The Town" : "Floor " + floor;
        this.subtitle = this.kind === "town" ? "Rest up, restock at the market, make a wish."
            : floor === 1 ? "The first steps into the dark." : pick(DUNGEON_LINES);
        this.tipIndex = Math.floor(random() * LOADING_TIPS.length);
        this.statuses = STATUS[this.kind];
        this.elapsed = 0;
        this.frames = 0;
        this.actionDone = false;
        this.snapshot = null;
        this.endAt = LoadingScreen.MIN_MS;
        this.drift = random() < 0.5 ? 1 : -1;
    }

    /** True for the one frame where the game should draw the new area for the background. */
    needsSnapshot() {
        return this.actionDone && !this.snapshot;
    }

    /**
     * Advances the screen. Builds the new area on the second frame.
     * @param {number} ms - Milliseconds since the last frame.
     * @returns {boolean} True once the screen has finished and should be removed.
     */
    update(ms) {
        this.frames++;
        if (!this.actionDone && this.frames >= 2) {
            this.actionDone = true;
            this.action();
            // Time spent building counts as loading, but not toward the fade in.
            this.elapsed = Math.max(this.elapsed, LoadingScreen.FADE_IN_MS);
            return false;
        }
        this.elapsed += Math.min(Math.max(ms, 0), 100);
        return this.actionDone && this.elapsed >= this.endAt + LoadingScreen.FADE_OUT_MS;
    }

    /** A key or click: skips to the fade out once the new area is ready. */
    skip() {
        if (!this.actionDone || this.elapsed < LoadingScreen.SKIP_AFTER_MS) return;
        this.endAt = Math.min(this.endAt, this.elapsed);
    }

    /** How far the bar has filled, from 0 to 1. */
    progress() {
        if (!this.actionDone) return 0.05;
        const t = Math.min(1, this.elapsed / this.endAt);
        return 0.15 + 0.85 * (1 - Math.pow(1 - t, 2));
    }

    /**
     * Keeps a small, softened copy of what the game just drew. Stretched back
     * to full size it looks blurred, and costs almost nothing per frame.
     */
    capture(w, h) {
        const source = drawingContext.canvas, d = pixelDensity();
        const shot = document.createElement("canvas");
        shot.width = Math.max(1, Math.round(w / 6));
        shot.height = Math.max(1, Math.round(h / 6));
        const ctx = shot.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.filter = "blur(1.5px)";
        ctx.drawImage(source, 0, 0, w * d, h * d, 0, 0, shot.width, shot.height);
        this.snapshot = shot;
    }

    /** Draws the whole screen, in screen pixels. */
    display() {
        const W = width, H = height;
        const fadeIn = Math.min(1, this.elapsed / LoadingScreen.FADE_IN_MS);
        const fadeOut = Math.min(1, Math.max(0, (this.elapsed - this.endAt) / LoadingScreen.FADE_OUT_MS));
        const now = this.elapsed;
        push();
        resetMatrix();
        noStroke();
        fill(10, 8, 14);
        rect(0, 0, W, H);
        this.drawBackground(W, H, now, fadeIn);

        // Laid out on a 1280 x 720 screen, scaled down to fit smaller windows.
        const fit = Math.min(1, W / 1280, H / 720);
        push();
        translate(W / 2, H / 2);
        scale(fit);
        translate(-640, -360);
        this.drawFrame(fadeIn);
        this.drawTitle(fadeIn);
        this.drawOrb(640, 378, now, fadeIn);
        this.drawBar(fadeIn, now);
        this.drawTip(fadeIn);
        if (this.kind === "dungeon") this.drawDepth(fadeIn);
        this.drawMage(now, fadeIn);
        pop();

        if (fadeOut > 0) {
            fill(0, 0, 0, 255 * fadeOut);
            rect(0, 0, W, H);
        }
        pop();
    }

    /** The new area, blurred and darkened, sliding slowly sideways and zooming in. */
    drawBackground(W, H, now, alpha) {
        if (this.snapshot) {
            const t = now / 1000;
            const zoom = 1.18 + t * 0.012;
            const w = W * zoom, h = H * zoom;
            const x = (W - w) / 2 + this.drift * (t * 14 - 20);
            const y = (H - h) / 2 - t * 4;
            // Drawn straight to the canvas so the small copy is smoothed as it is
            // stretched, which is what blurs it.
            const ctx = drawingContext;
            ctx.save();
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.globalAlpha = alpha * 0.55;
            ctx.drawImage(this.snapshot, x, y, w, h);
            ctx.restore();
        }
        // Purple tint in the middle, dark at the edges.
        const ctx = drawingContext;
        const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.7);
        g.addColorStop(0, "rgba(60, 45, 80, 0.35)");
        g.addColorStop(1, "rgba(10, 8, 14, 0.92)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }

    /** The gold double frame used by the menus. */
    drawFrame(alpha) {
        noFill();
        stroke(190, 160, 110, 255 * alpha);
        strokeWeight(2);
        rect(18, 18, 1244, 684);
        stroke(190, 160, 110, 115 * alpha);
        strokeWeight(1);
        rect(27, 27, 1226, 666);
        noStroke();
    }

    drawTitle(alpha) {
        noStroke();
        fill(...GOLD, 255 * alpha);
        textAlign(CENTER, CENTER);
        textSize(16);
        text(this.label.split("").join(" "), 640, 122);

        // Same gold lettering as the title screen and Game Over.
        const ctx = drawingContext;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '700 76px "Playfair Display SC", serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const gradient = ctx.createLinearGradient(0, 190 - 34, 0, 190 + 34);
        gradient.addColorStop(0, "#fde6a6");
        gradient.addColorStop(0.5, "#ebb766");
        gradient.addColorStop(1, "#b87430");
        ctx.fillStyle = gradient;
        ctx.shadowColor = "rgba(255, 190, 110, 0.45)";
        ctx.shadowBlur = 26;
        ctx.fillText(this.title, 640, 190);
        ctx.shadowBlur = 0;
        ctx.fillText(this.title, 640, 190);
        ctx.restore();

        fill(200, 190, 220, 255 * alpha);
        textSize(18);
        text(this.subtitle, 640, 250);
    }

    /** A glowing orb inside a slowly turning ring of runes. */
    drawOrb(cx, cy, now, alpha) {
        const town = this.kind === "town";
        const glow = town ? [240, 190, 100] : [150, 120, 230];
        const core = town ? [255, 241, 200] : [232, 224, 255];
        const pulse = 0.5 + 0.5 * Math.sin(now / 420);
        noStroke();
        for (let k = 8; k >= 1; k--) {
            fill(...glow, (10 + pulse * 6) * alpha * (9 - k) / 3);
            circle(cx, cy, 30 + k * 16);
        }
        fill(...core, 255 * alpha);
        circle(cx, cy, 26 + pulse * 3);

        const spin = now * 0.00035;
        // Tick marks.
        stroke(...GOLD, 220 * alpha);
        strokeWeight(2);
        for (let i = 0; i < 24; i++) {
            const a = spin + i * Math.PI / 12;
            const r1 = 66, r2 = i % 2 ? 72 : 76;
            line(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        }
        // Dashed inner ring, turning the other way.
        stroke(200, 190, 220, 120 * alpha);
        strokeWeight(1);
        for (let i = 0; i < 36; i++) {
            const a = -spin * 1.5 + i * Math.PI / 18;
            line(cx + Math.cos(a) * 59, cy + Math.sin(a) * 59,
                cx + Math.cos(a + 0.05) * 59, cy + Math.sin(a + 0.05) * 59);
        }
        // Runes.
        stroke(...GOLD, 200 * alpha);
        strokeWeight(1.5);
        for (let i = 0; i < 12; i++) {
            const a = spin * 0.6 + i * Math.PI / 6;
            const rx = cx + Math.cos(a) * 94, ry = cy + Math.sin(a) * 94;
            for (const [x1, y1, x2, y2] of RUNES[i % RUNES.length]) {
                line(rx - 5 + x1, ry - 7 + y1, rx - 5 + x2, ry - 7 + y2);
            }
        }
        noStroke();
    }

    drawBar(alpha, now) {
        const x = 390, y = 486, w = 500, h = 12;
        noStroke();
        fill(45, 40, 47, 255 * alpha);
        rect(x, y, w, h);
        stroke(116, 101, 121, 255 * alpha);
        strokeWeight(1);
        noFill();
        rect(x, y, w, h);
        noStroke();
        const fw = w * this.progress();
        fill(235, 200, 110, 50 * alpha);
        rect(x, y - 3, fw, h + 6);
        fill(190, 160, 110, 255 * alpha);
        rect(x, y, fw, h);
        fill(235, 200, 110, 255 * alpha);
        rect(x + fw * 0.4, y, fw * 0.6, h);

        const status = this.statuses[Math.floor(now / 650) % this.statuses.length];
        const dots = ".".repeat(1 + Math.floor(now / 300) % 3);
        textAlign(CENTER, CENTER);
        textSize(14);
        fill(...GOLD, 255 * alpha);
        text(status + " " + dots, 640, 516);
    }

    drawTip(alpha) {
        const x = 340, y = 556, w = 600, h = 84;
        fill(38, 34, 48, 255 * alpha);
        stroke(190, 160, 110, 255 * alpha);
        strokeWeight(1);
        rect(x, y, w, h);
        noStroke();
        fill(...GOLD, 255 * alpha);
        rect(x + 16, y + 29, 46, 26);
        fill(33, 30, 43, 255 * alpha);
        textAlign(CENTER, CENTER);
        textSize(13);
        text("TIP", x + 39, y + 42);
        fill(230, 224, 239, 255 * alpha);
        textAlign(LEFT, TOP);
        textSize(14);
        text(LOADING_TIPS[this.tipIndex], x + 80, y + 12, w - 100, h - 22);
        fill(138, 128, 155, 255 * alpha);
        textAlign(RIGHT, BOTTOM);
        textSize(11);
        text("Tip " + (this.tipIndex + 1) + " of " + LOADING_TIPS.length, x + w - 14, y + h - 6);
    }

    /** Eight pips for the floors around this one; the current floor glows. */
    drawDepth(alpha) {
        const first = Math.max(1, this.floor - 7);
        fill(200, 190, 220, 255 * alpha);
        textAlign(LEFT, BOTTOM);
        textSize(12);
        text("DEPTH  " + this.floor, 46, 664);
        for (let i = 0; i < 8; i++) {
            const f = first + i, x = 46 + i * 30, y = 672;
            stroke(116, 101, 121, 255 * alpha);
            strokeWeight(1);
            if (f === this.floor) {
                fill(235, 200, 110, 70 * alpha);
                noStroke();
                rect(x - 3, y - 3, 30, 14);
                fill(...GOLD, 255 * alpha);
            } else fill(f < this.floor ? color(190, 160, 110, 255 * alpha) : color(58, 51, 70, 255 * alpha));
            rect(x, y, 24, 8);
        }
        noStroke();
    }

    /** The player's mage, walking in place in the corner. */
    drawMage(now, alpha) {
        if (!this.mage) return;
        const frame = Math.floor(now / 220) % 2;
        const ctx = drawingContext;
        const smooth = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        tint(255, 255 * alpha);
        image(this.mage, 1140, 576, 96, 96, 448, frame * 64, 64, 64);
        noTint();
        ctx.imageSmoothingEnabled = smooth;
    }
}
