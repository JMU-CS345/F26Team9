import { buff } from "../combat/expandedEffects.js";
import { drawArt } from "../rendering/spriteArt.js";
import { Entity } from "./entity.js";
import { gameSettings } from "../config/gameSettings.js";
import { shakeScreen } from "../rendering/camera.js";

// -1 means use the selected class's default starting mana; 0 means empty.
for (const [key, label, initial, min, max, step, priority] of [
    ["maxHealth", "Base max health (0 = class)", 0, 0, 10000, 5, 0],
    ["maxMana", "Base max mana (0 = class)", 0, 0, 5000, 5, 2],
    ["startingMana", "Starting mana (-1 = full)", -1, -1, 5000, 1, 4],
    ["regen", "Mana regen / second", 3, 0, 300, 0.5, 5]
]) gameSettings.define("Player." + key, label, initial, min, max, step, { priority, integer: key === "startingMana" });
gameSettings.define("Player.visualScale", "Sprite scale (x)", 1, 0.25, 3, 0.05);
gameSettings.define("Player.hitboxWidth", "Wall hitbox width", 14, 2, 32, 1);
gameSettings.define("Player.hitboxHeight", "Wall hitbox height", 8, 2, 25, 1);
gameSettings.define("Player.combatRadius", "Combat hit radius", 11.2, 2, 30, 0.5);
gameSettings.define("Player.invincible", "Invincibility (0/1)", 0, 0, 1, 1, { sessionOnly: true, priority: 20, hidden: true });
gameSettings.define("Player.infiniteMana", "Infinite mana (0/1)", 0, 0, 1, 1, { sessionOnly: true, priority: 21, hidden: true });

/**
 * The player's health, mana, and experience. Model only: no drawing.
 * Every change goes through these methods, so values always stay in range.
 */
export class PlayerStats {
    // Mana regained per 60 FPS frame (about 3 per second).
    static MANA_REGEN = 0.05;

    // Experience needed to reach the next level is this times the current level.
    static XP_PER_LEVEL = 100;

    // How much max health and max mana grow with each level.
    static HEALTH_PER_LEVEL = 10;
    static MANA_PER_LEVEL = 10;

    // Starting stats for each wizard class, chosen from the class popup, and the
    // spell that class starts with in the first hotbar slot.
    static CLASSES = {
        Fire: { maxHealth: 100, maxMana: 30, attack: 50, defense: 10, spell: "fire_bolt" },
        Mind: { maxHealth: 70, maxMana: 50, attack: 70, defense: 7, spell: "mind_spike" },
        Earth: { maxHealth: 150, maxMana: 30, attack: 50, defense: 20, spell: "stone_shot" }
    };

    /**
     * @param {Object} start - Optional starting {maxHealth, maxMana, attack, defense}.
     */
    constructor(start = {}) {
        this.maxHealth = start.maxHealth ?? 100;
        this.health = this.maxHealth;
        this.maxMana = start.maxMana ?? 50;
        this.mana = this.maxMana;
        this.attack = start.attack ?? 0;
        this.defense = start.defense ?? 0;
        this.wizardClass = null;
        this.balance = null;
        this.upgradeHealth = 0;
        this.upgradeMana = 0;
        this.initialMaxHealth = this.maxHealth;
        this.initialMaxMana = this.maxMana;
        this.level = 1;
        this.experience = 0;
    }

    /**
     * Sets max health, max mana, attack, and defense from a wizard class, and
     * refills health and mana to the new maximums.
     * @param {string} wizardClass - "Fire", "Mind", or "Earth".
     */
    applyClass(wizardClass) {
        const base = PlayerStats.CLASSES[wizardClass];
        if (!base) throw new Error("Choose Fire, Mind, or Earth.");
        this.wizardClass = wizardClass;
        this.maxHealth = base.maxHealth;
        this.health = base.maxHealth;
        this.maxMana = base.maxMana;
        this.mana = base.maxMana;
        this.attack = base.attack;
        this.defense = base.defense;
        this.upgradeHealth = 0;
        this.upgradeMana = 0;
        this.initialMaxHealth = base.maxHealth;
        this.initialMaxMana = base.maxMana;
        this.syncBalance();
        this.health = this.maxHealth;
        const starting = this.balance?.get("Player.startingMana") ?? -1;
        this.mana = starting < 0 ? this.maxMana : Math.min(starting, this.maxMana);
    }

    /** Keep level growth while applying changes to the class's base stats. */
    syncBalance() {
        if (!this.balance) return;
        const health = (this.balance.get("Player.maxHealth") || this.initialMaxHealth)
            + this.upgradeHealth + (this.gearHealth??0)
            + (this.level - 1) * PlayerStats.HEALTH_PER_LEVEL;
        const mana = (this.balance.get("Player.maxMana") || this.initialMaxMana)
            + this.upgradeMana + (this.gearMana??0)
            + (this.level - 1) * PlayerStats.MANA_PER_LEVEL;
        if (health !== this.maxHealth) {
            this.health = Math.min(health, this.health * health / this.maxHealth);
            this.maxHealth = health;
        }
        if (mana !== this.maxMana) {
            this.mana = Math.min(mana, this.mana * mana / this.maxMana);
            this.maxMana = mana;
        }
    }

    /** @returns {number} Experience needed to finish the current level. */
    get experienceToNext() {
        return PlayerStats.XP_PER_LEVEL * this.level;
    }

    /** @returns {boolean} True while the player has health left. */
    isAlive() {
        return this.health > 0;
    }

    /**
     * Lowers health, never below zero.
     * @param {number} amount - Damage taken; zero or negative does nothing.
     */
    takeDamage(amount) {
        if (this.balance?.get("Player.invincible")) return;
        if (amount > 0) this.health = Math.max(0, this.health - amount);
    }

    /**
     * Raises health, never above the maximum.
     * @param {number} amount - Health restored; zero or negative does nothing.
     */
    heal(amount) {
        if (amount > 0) this.health = Math.min(this.maxHealth, this.health + amount);
    }

    /**
     * Uses mana if there is enough of it.
     * @param {number} amount - Mana to spend.
     * @returns {boolean} True if the mana was spent; false if there was not enough.
     */
    spendMana(amount) {
        if (this.balance?.get("Player.infiniteMana")) return true;
        if (amount > this.mana) return false;
        this.mana -= Math.max(0, amount);
        return true;
    }

    /**
     * Raises mana, never above the maximum.
     * @param {number} amount - Mana restored; zero or negative does nothing.
     */
    restoreMana(amount) {
        if (amount > 0) this.mana = Math.min(this.maxMana, this.mana + amount);
    }

    /**
     * Adds experience, levelling up as many times as it covers. Each level up
     * raises max health and mana, grants the extra health, and refills mana.
     * @param {number} amount - Experience gained; zero or negative does nothing.
     * @returns {number} How many levels were gained.
     */
    gainExperience(amount) {
        if (amount <= 0) return 0;
        this.experience += amount;
        let levels = 0;
        while (this.experience >= this.experienceToNext) {
            this.experience -= this.experienceToNext;
            this.level++;
            levels++;
            this.maxHealth += PlayerStats.HEALTH_PER_LEVEL;
            this.maxMana += PlayerStats.MANA_PER_LEVEL;
            this.heal(PlayerStats.HEALTH_PER_LEVEL);
            this.mana = this.maxMana;
        }
        return levels;
    }

    /**
     * Raises or lowers the level directly, never below 1, growing or shrinking max
     * health and mana the same way levelling up does. Gaining levels grants the
     * extra health and refills mana; losing them only caps both at the new maximums. For testing.
     * @param {number} amount - Levels to add; negative removes levels.
     * @returns {number} How many levels actually changed (negative if lowered).
     */
    changeLevel(amount) {
        const change = Math.max(1, this.level + amount) - this.level;
        this.level += change;
        this.maxHealth += change * PlayerStats.HEALTH_PER_LEVEL;
        this.maxMana += change * PlayerStats.MANA_PER_LEVEL;
        if (change > 0) {
            this.heal(change * PlayerStats.HEALTH_PER_LEVEL);
            this.mana = this.maxMana;
        } else {
            this.health = Math.min(this.health, this.maxHealth);
            this.mana = Math.min(this.mana, this.maxMana);
        }
        this.experience = Math.min(this.experience, this.experienceToNext - 1);
        return change;
    }

    /**
     * Regenerates mana over time.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        const rate = this.balance ? this.balance.get("Player.regen") / 60 : PlayerStats.MANA_REGEN;
        if (this.isAlive()) this.restoreMana(rate * frameScale * (1 + (this.gearManaRegen ?? 0)));
    }
}

/**
 * Represents the player-controlled character in MageQuest.
 * Uses Entity's shared movement, facing, and animation methods.
 */
export class Player extends Entity {
    /**
     * Creates a player at the given position.
     * @param {number} x - Starting x-coordinate.
     * @param {number} y - Starting y-coordinate.
     * @param {Object} sprites - Optional directional sprite frames.
     */
    constructor(x, y, sprites = {}) {
        super(x, y, 32, 2, sprites);
        this.placeholderColor = [100, 50, 200];

        // Only the feet collide with walls, so the head can overlap a wall above,
        // which reads as standing in front of it in a top-down view.
        this.hitbox = { x: 9, y: 22, w: 14, h: 8 };

        // Health, mana, and experience, shown by the stat bars.
        this.stats = new PlayerStats();

        // Potion effects, counted down in 60 FPS frames.
        this.speedBoostFrames = 0;
        this.shieldFrames = 0;
        this.clearKnockback();

        // Passive gear bonuses, kept in sync with the inventory by the game.
        this.spellPower = 0;      // Extra damage for every damaging spell.
        this.gearSpeedBonus = 0;  // Fraction added to movement speed, e.g. 0.2.
    }

    // How much a speed potion multiplies movement speed.
    static SPEED_BOOST = 1.75;

    /**
     * Hurts the player. Enemies, traps, and anything else that deals damage
     * should call this so the health bar and hit flash update.
     * A shield potion blocks all damage while it lasts.
     * @param {number} amount - Damage dealt.
     */
    takeDamage(amount) {
        if (this.shieldFrames > 0) return;
        this.stats.takeDamage(amount*(1-Math.min(.8,this.gearDamageReduction??0))*(1-(buff(this,"tank_form")?.reduction??0)));
    }

    /** @returns {number} Multiplier applied to the base speed by potions and gear. */
    speedMultiplier() {
        return (1+Math.max(this.speedBoostFrames>0?(this.potionSpeed??Player.SPEED_BOOST-1):0,buff(this,"energy")?.strength??0)) * (1 + this.gearSpeedBonus) * (1-(buff(this,"tank_form")?.slow??0))
            * (this.disruptionFrames > 0 ? this.disruptionControl : 1);
    }

    clearKnockback() {
        this.knockbackX = 0;
        this.knockbackY = 0;
        this.disruptionFrames = 0;
        this.disruptionControl = 1;
        this.disruptionDirection = [0, 0];
        this.disruptionSway = 0;
        this.disruptionAge = 0;
    }

    /** Apply an external impulse without letting ordinary movement cancel it. */
    applyKnockback(dx, dy, strength, disruption = 0, control = 1, sway = 0) {
        const length = Math.hypot(dx, dy);
        if (!length || !this.stats.isAlive()) return;
        this.knockbackX = dx / length * strength;
        this.knockbackY = dy / length * strength;
        if (disruption > 0) {
            this.disruptionFrames = Math.max(this.disruptionFrames, disruption);
            this.disruptionControl = control;
            this.disruptionDirection = [-dy / length, dx / length];
            this.disruptionSway = sway;
            this.disruptionAge = 0;
        }
    }

    /** Move the impulse in small steps so walls and sealed gates still stop it. */
    updateKnockback(canvasWidth, canvasHeight, frameScale, walls) {
        const time = Math.max(0, Math.min(3, frameScale));
        if (!time) return;
        let sway = 0;
        if (this.disruptionFrames > 0) {
            sway = this.disruptionSway * Math.sin(this.disruptionAge * 0.35);
            this.disruptionAge += time;
            this.disruptionFrames = Math.max(0, this.disruptionFrames - time);
        }
        const dx = (this.knockbackX + this.disruptionDirection[0] * sway) * time;
        const dy = (this.knockbackY + this.disruptionDirection[1] * sway) * time;
        if (Math.hypot(dx, dy) < 0.01) return;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
        for (let i = 0; i < steps; i++) {
            for (const [axis, delta, limit] of [["x", dx, canvasWidth], ["y", dy, canvasHeight]]) {
                const old = this[axis];
                this[axis] = Math.max(0, Math.min(limit - this.size, old + delta / steps));
                if (walls?.overlaps(this.getHitbox())) {
                    this[axis] = old;
                    if (axis === "x") this.knockbackX = 0;
                    else this.knockbackY = 0;
                }
            }
        }
        this.knockbackX *= Math.pow(0.88, time);
        this.knockbackY *= Math.pow(0.88, time);
        if (Math.hypot(this.knockbackX, this.knockbackY) < 0.05) {
            this.knockbackX = 0; this.knockbackY = 0;
        }
    }

    /**
     * Counts potion effects down.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    updateBuffs(frameScale) {
        this.speedBoostFrames = Math.max(0, this.speedBoostFrames - frameScale);
        this.shieldFrames = Math.max(0, this.shieldFrames - frameScale);
    }

    getCurrentSprite() {
        const frames=this.hatSprites?.[this.equippedHat]?.[this.direction];
        return frames?.[this.walkFrame]??frames?.[0]??super.getCurrentSprite();
    }

    /** Draws the player, plus a bubble while shielded and a trail while hasted. */
    display() {
        if (typeof push !== "function") return;
        push();
        if(buff(this,"invisibility")) tint(255,255*buff(this,"invisibility").opacity);
        super.display();
        pop();
        if (typeof push !== "function") return;
        const cx = this.x + this.size / 2;
        const cy = this.y + this.size / 2;
        push();
        if (this.shieldFrames > 0) {
            // Flicker during the last second as a warning that it is about to end.
            const fading = this.shieldFrames < 60 && Math.floor(this.shieldFrames / 6) % 2 === 0;
            const frame = [0, 1, 2, 0][Math.floor(this.shieldFrames / 6) % 4];
            const w = this.size * 0.9;
            const h = this.size * 0.95;
            if (!drawArt("effects/shield-aura.png", frame, 0, 3, 1,
                cx - w / 2, cy + 2 - h / 2, w, h, fading ? 70 : 160)) {
                noFill();
                stroke(120, 220, 255, fading ? 70 : 160);
                strokeWeight(1.5);
                ellipse(cx, cy + 2, w, h);
            }
        }
        if (this.speedBoostFrames > 0 && this.isMoving) {
            const frame = Math.floor(this.speedBoostFrames / 5) % 3;
            if (!drawArt("effects/speed-trail.png", frame, 0, 3, 1,
                cx - this.vx * 4 - 3, cy + 10 - this.vy * 4 - 3, 6, 6, 120)) {
                noStroke();
                fill(255, 200, 80, 120);
                rect(cx - this.vx * 4 - 1, cy + 10 - this.vy * 4, 2, 2);
                rect(cx - this.vx * 7 + 3, cy + 6 - this.vy * 7, 2, 2);
            }
        }
        pop();
    }

    /**
     * Converts WASD keyboard input into movement.
     * Opposite keys cancel each other's components. Holding Space allows aiming in place.
     *
     * @param {number} canvasWidth - Width of the game canvas.
     * @param {number} canvasHeight - Height of the game canvas.
     * @param {WallCollider|null} walls - Optional walls that block movement.
     */
    handleInput(canvasWidth, canvasHeight, walls = null) {
        let dx = 0;
        let dy = 0;

        if (keyIsDown(65)) dx--; // A: left
        if (keyIsDown(68)) dx++; // D: right
        if (keyIsDown(87)) dy--; // W: up
        if (keyIsDown(83)) dy++; // S: down

        // p5.js reports elapsed milliseconds since the previous draw().
        // Convert to 60 FPS frames for consistent movement on different PCs.
        const frameScale = (typeof deltaTime === "number" && deltaTime > 0)
            ? Math.min(deltaTime / (1000 / 60), 3) : 1;
        // Boosts apply only while moving, so the developer menu still edits the base speed.
        const baseSpeed = this.speed;
        this.speed = baseSpeed * this.speedMultiplier();
        if (keyIsDown(32)) { // Space: coast to a stop using normal ground friction.
            const facing = this.direction;
            this.moveSmooth(0, 0, canvasWidth, canvasHeight, frameScale, walls);
            // Keep aiming independent of the remaining movement while Space is held.
            this.direction = facing;
            this.updateDirection(dx, dy);
        } else {
            this.moveSmooth(dx, dy, canvasWidth, canvasHeight, frameScale, walls);
        }
        this.speed = baseSpeed;
        this.updateKnockback(canvasWidth, canvasHeight, frameScale, walls);
    }
}

gameSettings.define("HUD.manaLabels", "Hotbar mana labels (0/1)", 1, 0, 1, 1);
gameSettings.define("HUD.cooldownBars", "Hotbar cooldown bars (0/1)", 1, 0, 1, 1);
gameSettings.define("HUD.gainSpeed", "Stat gain easing / frame", 0.25, 0.05, 1, 0.05);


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
