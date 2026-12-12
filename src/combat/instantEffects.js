import { gameSettings } from "../config/gameSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
import { scaleColor } from "../lighting/lightMath.js";

/**
 * A short, flickering lightning bolt between two points with a sparkle where it lands.
 * The jagged path is redrawn every few frames so the bolt crackles.
 */
export class LightningStrike {
    static DURATION = 22;
    static SEGMENTS = 9;
    static LIGHT_COLOR = [0.85, 0.85, 1.0];

    /**
     * @param {number} x1 - Start x-coordinate.
     * @param {number} y1 - Start y-coordinate.
     * @param {number} x2 - End x-coordinate.
     * @param {number} y2 - End y-coordinate.
     * @param {SpriteSheet} sparkle - Sheet played at the impact point.
     * @param {number} damage - Damage dealt once to every enemy the bolt touches.
     */
    constructor(x1, y1, x2, y2, sparkle, damage = 0, tuning = {}) {
        this.brightness = tuning.effectBrightness ?? 1;
        this.lightRadius = (tuning.lightRadius ?? 100) * (tuning.lightScale ?? 1);
        this.damage = damage;
        this.struck = false;
        this.defeatedEnemies = [];
        this.x1 = x1;
        this.y1 = y1;
        this.x2 = x2;
        this.y2 = y2;
        this.sparkle = sparkle;
        this.age = 0;
        this.done = false;
        this.points = this.makePath();
        this.pathTick = 0;
    }

    /**
     * Builds a jagged path: points along the straight line, each pushed sideways
     * by a random amount, with the ends left in place.
     * @returns {number[][]} Points as [x, y].
     */
    makePath() {
        const length = Math.hypot(this.x2 - this.x1, this.y2 - this.y1) || 1;
        const nx = -(this.y2 - this.y1) / length;
        const ny = (this.x2 - this.x1) / length;
        const points = [];
        for (let i = 0; i <= LightningStrike.SEGMENTS; i++) {
            const t = i / LightningStrike.SEGMENTS;
            const isEnd = i === 0 || i === LightningStrike.SEGMENTS;
            const jag = isEnd ? 0 : (Math.random() - 0.5) * 12;
            points.push([
                this.x1 + (this.x2 - this.x1) * t + nx * jag,
                this.y1 + (this.y2 - this.y1) * t + ny * jag
            ]);
        }
        return points;
    }

    /**
     * Ages the bolt and re-rolls its path every three frames. On its first
     * update the bolt damages every enemy along it, once.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale, w, h, walls = null, enemies = []) {
        if (!this.struck) {
            this.struck = true;
            if (this.damage > 0) this.strike(enemies);
        }
        this.age += frameScale;
        if (this.age >= LightningStrike.DURATION) this.done = true;

        if (Math.floor(this.age / 3) !== this.pathTick) {
            this.pathTick = Math.floor(this.age / 3);
            this.points = this.makePath();
        }
    }

    /**
     * Damages each living enemy whose square the bolt's straight line passes through.
     * @param {Enemy[]} enemies - Enemies to check.
     */
    strike(enemies) {
        const steps = Math.max(1, Math.ceil(Math.hypot(this.x2 - this.x1, this.y2 - this.y1) / 3));
        for (const enemy of enemies) {
            if (!enemy.isAlive()) continue;
            for (let i = 0; i <= steps; i++) {
                const x = this.x1 + (this.x2 - this.x1) * i / steps;
                const y = this.y1 + (this.y2 - this.y1) * i / steps;
                if (x >= enemy.x && x <= enemy.x + enemy.size && y >= enemy.y && y <= enemy.y + enemy.size) {
                    const length = Math.hypot(this.x2 - this.x1, this.y2 - this.y1) || 1;
                    enemy.takeDamage(this.damage, { spell: this.spell || "lightning", x, y,
                        dx: (this.x2 - this.x1) / length, dy: (this.y2 - this.y1) / length });
                    if (!enemy.isAlive()) this.defeatedEnemies.push(enemy);
                    break;
                }
            }
        }
    }

    /** @returns {number} Brightness that fades out and strobes on alternate frames. */
    get intensity() {
        const fade = Math.max(0, 1 - this.age / LightningStrike.DURATION);
        const strobe = Math.floor(this.age / 2) % 2 === 0 ? 1 : 0.55;
        return fade * strobe;
    }

    /**
     * Lights at the start, middle, and end of the bolt so its whole length glows.
     * @returns {Object[]} Lights as {x, y, radius, color}.
     */
    getLights() {
        const color = scaleColor(LightningStrike.LIGHT_COLOR, 1.4 * this.intensity * this.brightness);
        return [0, 0.5, 1].map(t => ({
            x: this.x1 + (this.x2 - this.x1) * t,
            y: this.y1 + (this.y2 - this.y1) * t,
            radius: this.lightRadius,
            color
        }));
    }

    /** Draws a wide faint glow line with a thin bright core, plus the impact sparkle. */
    display() {
        const alpha = 255 * this.intensity;
        push();
        // Stretch a native bolt segment along each existing jagged path segment.
        for (let i = 1; i < this.points.length; i++) {
            const [x1, y1] = this.points[i - 1], [x2, y2] = this.points[i];
            const dx = x2 - x1, dy = y2 - y1;
            push(); translate(x1, y1); rotate(Math.atan2(dy, dx));
            drawArt("standard/lightning.png", 0, 0, 1, 1, 0, -4, Math.hypot(dx, dy), 8, alpha, null, this.brightness);
            pop();
        }
        translate(this.x2, this.y2);
        if (gameSettings.get("Lighting.particles")) this.sparkle?.drawFrame(this.age / 2, 22, 22, this.brightness);
        pop();
    }


}

/**
 * Rising sparkles around the caster with a soft green light pulse.
 * Follows the caster while it plays.
 */
export class HealBurst {
    static DURATION = 70;
    static SPARKLES = 7;
    static SPARKLE_LIFE = 20;
    static LIGHT_COLOR = [0.2, 1.0, 0.35];

    /**
     * @param {Entity} caster - Entity to follow; its center anchors the effect.
     * @param {SpriteSheet} sparkle - Sheet played for each sparkle.
     */
    constructor(caster, sparkle, tuning = {}) {
        this.brightness = tuning.effectBrightness ?? 1;
        this.lightScale = tuning.lightScale ?? 1;
        this.caster = caster;
        this.sparkle = sparkle;
        this.age = 0;
        this.done = false;

        // Each sparkle starts at a random spot near the caster and a random delay.
        this.sparkles = [];
        for (let i = 0; i < HealBurst.SPARKLES; i++) {
            const angle = Math.random() * Math.PI * 2;
            const distance = 4 + Math.random() * 10;
            this.sparkles.push({
                ox: Math.cos(angle) * distance,
                oy: Math.sin(angle) * distance,
                delay: Math.random() * (HealBurst.DURATION - HealBurst.SPARKLE_LIFE)
            });
        }
    }

    /** @returns {number[]} The caster's center as [x, y]. */
    get center() {
        return [this.caster.x + this.caster.size / 2, this.caster.y + this.caster.size / 2];
    }

    /**
     * Ages the effect.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        this.age += frameScale;
        if (this.age >= HealBurst.DURATION) this.done = true;
    }

    /**
     * A light on the caster that swells and fades over the effect's life.
     * @returns {Object[]} Lights as {x, y, radius, color}.
     */
    getLights() {
        const t = Math.min(this.age / HealBurst.DURATION, 1);
        const pulse = Math.sin(Math.PI * t);
        const [x, y] = this.center;
        const color = scaleColor(HealBurst.LIGHT_COLOR, pulse * this.brightness);
        return [{ x, y, radius: (60 + 50 * pulse) * this.lightScale, color }];
    }

    /** Draws each sparkle that is currently alive, drifting upward. */
    display() {
        if (!gameSettings.get("Lighting.particles")) return;
        const [cx, cy] = this.center;
        for (const s of this.sparkles) {
            const life = this.age - s.delay;
            if (life < 0 || life >= HealBurst.SPARKLE_LIFE) continue;
            push();
            translate(cx + s.ox, cy + s.oy - life * 0.5);
            this.sparkle?.drawFrame(life / 2, 12, 12, this.brightness);
            pop();
        }
    }
}
