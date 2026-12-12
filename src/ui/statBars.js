import { gameSettings } from "../config/gameSettings.js";
import { shakeScreen } from "../rendering/camera.js";

/**
 * Draws the player's health, mana, and experience bars in the top-left corner.
 * When a value drops, a pale trail shows how much was lost and then drains away.
 * Losing health also shakes the health bar and flashes the screen's edges red.
 * View only: reads PlayerStats but never changes it.
 */

export class StatBars {
    static WIDTH = 220;
    static HEIGHT = 18;
    static GAP = 8;

    // Portion of the gap between the trail and the real value closed each 60 FPS frame.
    static TRAIL_SPEED = 0.06;

    // 60 FPS frames the hit flash lasts, and how far the health bar shakes.
    static HURT_TIME = 30;
    static SHAKE = 4;
    // Frames at the start of a hit when the whole screen flashes red.
    static FLASH_TIME = 5;
    // Screen shake when hurt: a small hit shakes MIN, losing a quarter of max health or more shakes MAX.
    static HURT_SHAKE_MIN = 2.5;
    static HURT_SHAKE_MAX = 7;

    // Each bar: what it reads from the stats, its label, and its colors.
    static BARS = [
        { key: "health", label: "HP", color: [205, 55, 65], trail: [255, 210, 150] },
        { key: "mana", label: "MP", color: [65, 110, 230], trail: [170, 200, 255] },
        { key: "experience", label: "XP", color: [225, 185, 60], trail: [255, 240, 180] }
    ];

    /**
     * @param {PlayerStats} stats - Stats to show.
     */
    constructor(stats) {
        this.stats = stats;
        this.trails = {};
        this.fills = {};
        for (const bar of StatBars.BARS) this.fills[bar.key] = this.trails[bar.key] = this.fraction(bar.key);
        this.lastHealth = stats.health;
        this.lastLevel = stats.level;
        this.hurtTime = 0;
    }

    /** @returns {number} Strength of the hit flash, from 1 just after a hit down to 0. */
    get hurt() {
        return this.hurtTime / StatBars.HURT_TIME;
    }

    /**
     * How full a bar is.
     * @param {string} key - "health", "mana", or "experience".
     * @returns {number} From 0 to 1.
     */
    fraction(key) {
        const stats = this.stats;
        const max = key === "health" ? stats.maxHealth
            : key === "mana" ? stats.maxMana : stats.experienceToNext;
        return max > 0 ? Math.max(0, Math.min(1, stats[key] / max)) : 0;
    }

    /**
     * Text shown on a bar, such as "80 / 100".
     * @param {string} key - "health", "mana", or "experience".
     * @returns {string} The bar's value text.
     */
    valueText(key) {
        const stats = this.stats;
        if (key === "health") return Math.ceil(stats.health) + " / " + stats.maxHealth;
        if (key === "mana") return Math.floor(stats.mana) + " / " + stats.maxMana;
        return "Lv " + stats.level + "   " + Math.floor(stats.experience)
            + " / " + stats.experienceToNext;
    }

    /**
     * Moves each trail toward its bar's value. A trail drops slowly so a loss is
     * visible, but catches up at once on a gain.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        this.hurtTime = Math.max(0, this.hurtTime - frameScale);
        if (this.stats.health < this.lastHealth) {
            this.hurtTime = StatBars.HURT_TIME;
            // Bigger hits shake the screen harder.
            const lost = (this.lastHealth - this.stats.health) / Math.max(1, this.stats.maxHealth);
            const size = Math.min(1, lost / 0.25);
            shakeScreen(StatBars.HURT_SHAKE_MIN + (StatBars.HURT_SHAKE_MAX - StatBars.HURT_SHAKE_MIN) * size, 16 + size * 8);
        }
        this.lastHealth = this.stats.health;
        // A level up empties the XP bar, but nothing was lost, so skip the trail.
        if (this.stats.level !== this.lastLevel) this.fills.experience = this.trails.experience = this.fraction("experience");
        this.lastLevel = this.stats.level;

        const step = Math.min(1, StatBars.TRAIL_SPEED * frameScale);
        for (const bar of StatBars.BARS) {
            const target = this.fraction(bar.key);
            const trail = this.trails[bar.key];
            const gain = 1 - Math.pow(1 - gameSettings.get("HUD.gainSpeed"), frameScale);
            const shown = this.fills[bar.key];
            this.fills[bar.key] = target <= shown ? target : shown + (target - shown) * gain;
            if (Math.abs(target - this.fills[bar.key]) < 0.001) this.fills[bar.key] = target;
            this.trails[bar.key] = target >= trail ? target : trail + (target - trail) * step;
        }
    }

    /**
     * Draws the bars on the screen, outside the camera.
     * @param {number} x - Left edge of the bars, in screen pixels.
     * @param {number} y - Top of the first bar, in screen pixels.
     */
    display(x, y) {
        push();
        textSize(12);
        for (let i = 0; i < StatBars.BARS.length; i++) {
            const bar = StatBars.BARS[i];
            const top = y + i * (StatBars.HEIGHT + StatBars.GAP);
            const labelWidth = 28;
            const shake = bar.key === "health"
                ? Math.sin(this.hurtTime * 1.7) * StatBars.SHAKE * this.hurt : 0;
            const left = x + labelWidth + shake;
            const w = StatBars.WIDTH;
            const h = StatBars.HEIGHT;

            noStroke();
            fill(235);
            textAlign(LEFT, CENTER);
            text(bar.label, x, top + h / 2);

            // Frame and empty track. The health frame glows red just after a hit.
            fill(20, 18, 26, 220);
            if (bar.key === "health" && this.hurt > 0) stroke(255, 80, 80);
            else stroke(150, 145, 170);
            strokeWeight(1);
            rect(left, top, w, h, 4);

            noStroke();
            fill(...bar.trail);
            if (this.trails[bar.key] > this.fraction(bar.key)) {
                rect(left + 2, top + 2, (w - 4) * this.trails[bar.key], h - 4, 3);
            }
            fill(...bar.color);
            rect(left + 2, top + 2, (w - 4) * this.fills[bar.key], h - 4, 3);

            // A light strip on top gives the fill a little shine.
            fill(255, 255, 255, 45);
            rect(left + 2, top + 2, (w - 4) * this.fills[bar.key], (h - 4) / 2, 3);

            // White value text with a dark drop shadow, readable on every bar color.
            textAlign(CENTER, CENTER);
            fill(0, 190);
            text(this.valueText(bar.key), left + w / 2 + 1, top + h / 2 + 1);
            fill(255);
            text(this.valueText(bar.key), left + w / 2, top + h / 2);
        }
        pop();
    }

    /**
     * Just after the player is hurt, the whole screen flashes red for a moment,
     * then a red glow around the edges fades out. Call outside camera.apply().
     * @param {number} viewWidth - Width of the play area in screen pixels.
     */
    displayHurtFlash(viewWidth = width) {
        if (this.hurt <= 0) return;
        const w = viewWidth;
        const h = height;
        const elapsed = StatBars.HURT_TIME - this.hurtTime;
        // Eases out, so the edges are strongest right after the hit.
        const edge = Math.pow(this.hurt, 1.5);
        // A quick throb on top of the fade, like a heartbeat.
        const throb = 0.85 + 0.15 * Math.cos(elapsed * 0.45);
        const strength = edge * throb;

        const ctx = drawingContext;
        ctx.save();
        // Scale the circle into an ellipse so the glow is even on all four sides.
        ctx.translate(w / 2, h / 2);
        ctx.scale(1, h / w);
        const outer = (w / 2) * Math.SQRT2;
        const glow = ctx.createRadialGradient(0, 0, outer * 0.5, 0, 0, outer);
        glow.addColorStop(0, "rgba(200, 0, 15, 0)");
        glow.addColorStop(0.45, `rgba(200, 10, 25, ${0.25 * strength})`);
        glow.addColorStop(0.75, `rgba(170, 0, 15, ${0.6 * strength})`);
        glow.addColorStop(1, `rgba(110, 0, 0, ${0.9 * strength})`);
        ctx.fillStyle = glow;
        ctx.fillRect(-w / 2, -w / 2, w, w);
        ctx.restore();

        // The first few frames tint the whole screen for the "hit" flash.
        if (elapsed < StatBars.FLASH_TIME) {
            const flash = 1 - elapsed / StatBars.FLASH_TIME;
            ctx.save();
            ctx.fillStyle = `rgba(255, 30, 30, ${0.22 * flash})`;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }
    }
}
