import { drawArt } from "../rendering/spriteArt.js";

// The machine's art, relative to src/assets.
export const SODA_MACHINE_ART = "town/soda-machine.png";

// Bubble colors for the one soda the machine sells: blue, white, and red.
export const SODA_BUBBLE_COLORS = [[70, 140, 255], [230, 240, 255], [230, 60, 70]];

/**
 * The parts of the soda machine the game needs, worked out from where its
 * art is drawn.
 * @param {{x: number, y: number, w: number, h: number}} spot - The art's box in world pixels.
 * @returns {{solid: Object, use: Object}} solid: the box the player cannot walk
 *   through (the body, not the top that leans on the wall or the floor shadow);
 *   use: where the player's feet must be to use it (just in front and to the right).
 */
export function sodaMachineBoxes(spot) {
    return {
        solid: { x: spot.x + 1, y: spot.y + 8, w: spot.w - 2, h: spot.h - 11 },
        use: { x: spot.x - 4, y: spot.y + spot.h - 6, w: spot.w + 14, h: 26 }
    };
}

/**
 * The soda machine in the library. Walk up to it and press Space to get a
 * soda; what happens next is up to sketch.js.
 */
export class SodaMachine {
    /**
     * @param {{x: number, y: number, w: number, h: number}} spot - Where the art goes, from town.json.
     */
    constructor(spot) {
        this.x = spot.x;
        this.y = spot.y;
        this.w = spot.w;
        this.h = spot.h;
        ({ solid: this.solid, use: this.use } = sodaMachineBoxes(spot));
    }

    /**
     * @param {Entity} player - The player.
     * @returns {boolean} True if the player's feet are in front of the machine.
     */
    isNear(player) {
        const box = player.getHitbox();
        const x = box.x + box.w / 2;
        const y = box.y + box.h / 2;
        const u = this.use;
        return x >= u.x && x <= u.x + u.w && y >= u.y && y <= u.y + u.h;
    }

    /** Draws the machine. Call inside camera.apply(), after the town's ground. */
    display() {
        drawArt(SODA_MACHINE_ART, 0, 0, 1, 1, this.x, this.y, this.w, this.h);
    }
}

/**
 * Fizzy bubbles that float up around the player and pop. Purely for fun:
 * they do nothing to the game.
 */
export class BubbleStorm {
    // How long new bubbles keep appearing, in frames.
    static FRAMES = 150;
    // New bubbles per frame while the storm lasts.
    static RATE = 1.3;
    // How long a pop takes to fade, in frames.
    static POP_FRAMES = 8;

    /**
     * @param {Function} random - Returns a number from 0 to 1; replaceable in tests.
     */
    constructor(random = Math.random) {
        this.random = random;
        this.bubbles = [];
        this.framesLeft = 0;
        this.colors = SODA_BUBBLE_COLORS;
        this.spawnDebt = 0;
    }

    /**
     * Starts a new storm, or restarts one that is still going.
     * @param {number[][]} colors - Bubble colors as [r, g, b].
     */
    start(colors = SODA_BUBBLE_COLORS) {
        this.colors = colors;
        this.framesLeft = BubbleStorm.FRAMES;
    }

    /** @returns {boolean} True while bubbles are appearing or still on screen. */
    get active() {
        return this.framesLeft > 0 || this.bubbles.length > 0;
    }

    /** Removes every bubble at once, e.g. when leaving town. */
    clear() {
        this.bubbles = [];
        this.framesLeft = 0;
        this.spawnDebt = 0;
    }

    /**
     * Adds one bubble somewhere around a point.
     * @param {number} x - Center x in world pixels.
     * @param {number} y - Center y in world pixels.
     */
    spawn(x, y) {
        const r = this.random;
        this.bubbles.push({
            x: x + (r() - 0.5) * 30,
            y: y + (r() - 0.5) * 20,
            radius: 1.5 + r() * 2.5,
            rise: 0.45 + r() * 0.75,
            phase: r() * Math.PI * 2,
            sway: 0.15 + r() * 0.3,
            life: 45 + r() * 60,
            age: 0,
            pop: 0,
            color: this.colors[Math.floor(r() * this.colors.length) % this.colors.length]
        });
    }

    /**
     * Moves the bubbles, pops old ones, and adds new ones around the player.
     * @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS.
     * @param {number} x - Middle of the player in world pixels.
     * @param {number} y - Middle of the player in world pixels.
     */
    update(frameScale, x, y) {
        if (this.framesLeft > 0) {
            this.spawnDebt += BubbleStorm.RATE * frameScale;
            while (this.spawnDebt >= 1) {
                this.spawn(x, y);
                this.spawnDebt--;
            }
            this.framesLeft = Math.max(0, this.framesLeft - frameScale);
        }
        for (const b of this.bubbles) {
            if (b.age < b.life) {
                b.age += frameScale;
                b.y -= b.rise * frameScale;
                b.x += Math.sin(b.phase + b.age * 0.12) * b.sway * frameScale;
            } else {
                b.pop += frameScale;
            }
        }
        this.bubbles = this.bubbles.filter(b => b.pop < BubbleStorm.POP_FRAMES);
    }

    /** Draws the bubbles and pops. Call inside camera.apply(). */
    display() {
        if (!this.bubbles.length) return;
        push();
        for (const b of this.bubbles) {
            const [cr, cg, cb] = b.color;
            if (b.age < b.life) {
                // Fade in at the start so bubbles do not just appear.
                const alpha = Math.min(1, b.age / 8);
                stroke(cr, cg, cb, 230 * alpha);
                strokeWeight(1);
                fill(cr, cg, cb, 50 * alpha);
                circle(b.x, b.y, b.radius * 2);
                noStroke();
                fill(255, 255, 255, 220 * alpha);
                rect(b.x - b.radius * 0.5, b.y - b.radius * 0.5, 1, 1);
            } else {
                // A pop: a quick ring and four specks flying out.
                const t = b.pop / BubbleStorm.POP_FRAMES;
                const reach = b.radius + 4 * t;
                const alpha = 255 * (1 - t);
                noFill();
                stroke(cr, cg, cb, alpha * 0.6);
                strokeWeight(1);
                circle(b.x, b.y, reach * 2);
                noStroke();
                fill(255, 255, 255, alpha);
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    rect(b.x + dx * (reach + 1), b.y + dy * (reach + 1), 1, 1);
                }
            }
        }
        pop();
    }
}
