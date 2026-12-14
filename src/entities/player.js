import { buff } from "../combat/expandedEffects.js";
import { drawArt } from "../rendering/spriteArt.js";
import { Entity } from "./entity.js";
import { gameSettings } from "../config/gameSettings.js";
import { PlayerStats } from "./playerStats.js";
import { keyBindings } from "../config/accessibility.js";
import { playSound } from "../sounds/sounds.js";
export { PlayerStats } from "./playerStats.js";
export { StatBars } from "../ui/statBars.js";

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

    /** Plays a footstep each time a foot comes down in the walk cycle. */
    updateAnimation(moved, frameScale = 1) {
        const previousFrame = this.walkFrame;
        super.updateAnimation(moved, frameScale);
        if (moved && previousFrame === 0 && this.walkFrame === 1) playSound("footstep");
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
     * Converts the movement keys (WASD unless remapped) into movement.
     * Opposite keys cancel each other's components. Holding Space allows aiming in place.
     *
     * @param {number} canvasWidth - Width of the game canvas.
     * @param {number} canvasHeight - Height of the game canvas.
     * @param {WallCollider|null} walls - Optional walls that block movement.
     */
    handleInput(canvasWidth, canvasHeight, walls = null) {
        let dx = 0;
        let dy = 0;

        if (keyBindings.isDown("moveLeft")) dx--; // A by default
        if (keyBindings.isDown("moveRight")) dx++; // D by default
        if (keyBindings.isDown("moveUp")) dy--; // W by default
        if (keyBindings.isDown("moveDown")) dy++; // S by default

        // p5.js reports elapsed milliseconds since the previous draw().
        // Convert to 60 FPS frames for consistent movement on different PCs.
        const frameScale = (typeof deltaTime === "number" && deltaTime > 0)
            ? Math.min(deltaTime / (1000 / 60), 3) : 1;
        // Boosts apply only while moving, so the developer menu still edits the base speed.
        const baseSpeed = this.speed;
        this.speed = baseSpeed * this.speedMultiplier();
        if (keyBindings.isDown("interact")) { // Space by default: coast to a stop using normal ground friction.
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
