import { gameSettings } from "../config/gameSettings.js";
import "../config/lightingSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
import { Camera } from "../rendering/camera.js";
import { steerToward } from "./aiming.js";
import { flicker, scaleColor } from "../lighting/lightMath.js";

/**
 * A bolt that weaves along a wavy path, shedding sparks, then explodes when it
 * reaches its range or leaves the canvas. Uses the fireball sheet layout:
 * frames 12-27 loop while flying and frames 28-39 play the explosion.
 */
export class Projectile {
    static TRAVEL_FIRST = 12;
    static TRAVEL_COUNT = 16;
    static EXPLODE_FIRST = 28;
    static EXPLODE_COUNT = 12;

    // 60 FPS frames each animation frame stays on screen.
    static FRAME_TIME = 3;

    // Distances back along the path for the dimmer trailing lights, and their brightness.
    static TRAIL_LIGHTS = [{ behind: 16, strength: 0.55 }, { behind: 34, strength: 0.3 }];

    // Sparks shed per 60 FPS frame, and how long each one lives.
    static SPARK_RATE = 1.5;
    static SPARK_LIFE = 24;

    /**
     * @param {number} x - Starting x-coordinate (center).
     * @param {number} y - Starting y-coordinate (center).
     * @param {number[]} direction - Unit vector [dx, dy] to travel along.
     * @param {Object} style - {sheet, lightColor, sparkColor, speed, range, lightRadius,
     *   wobble: {amplitude, wavelength}, tint, size: [w, h]} with sparkColor and
     *   tint as 0-255 RGB.
     */
    constructor(x, y, direction, style) {
        this.startX = x;
        this.startY = y;
        this.x = x;
        this.y = y;
        this.dx = direction[0];
        this.dy = direction[1];
        this.style = style;
        this.wobble = style.wobble || { amplitude: 0, wavelength: 1 };
        this.angle = Math.atan2(this.dy, this.dx);
        this.age = 0;
        this.traveled = 0;
        this.explodeAge = -1;
        this.done = false;
        this.sparks = [];
        this.sparkTimer = 0;
        this.trailPoints = [];
        this.trailDistance = 0;
        this.aimTimer = 0;
        this.aimTarget = null;
    }

    /** @returns {boolean} True once the bolt has hit something. */
    get exploding() {
        return this.explodeAge >= 0;
    }

    /**
     * Position on the wavy path after traveling a given distance.
     * The path is a sine wave across the direction of travel, starting on the
     * straight line so the bolt leaves the caster's hand cleanly.
     * @param {number} distance - Distance traveled along the direction.
     * @returns {number[]} Position as [x, y].
     */
    pathPoint(distance) {
        const { amplitude, wavelength } = this.wobble;
        const side = amplitude * Math.sin((distance / wavelength) * Math.PI * 2);
        // (-dy, dx) is the direction vector turned 90 degrees.
        return [
            this.startX + this.dx * distance - this.dy * side,
            this.startY + this.dy * distance + this.dx * side
        ];
    }

    /**
     * Moves the bolt or advances its explosion, and updates its sparks.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @param {number} w - Canvas width.
     * @param {number} h - Canvas height.
     * @param {WallCollider|null} walls - Optional walls the bolt explodes against.
     */
    update(frameScale, w, h, walls = null, enemies = []) {
        this.age += frameScale;
        if (this.sparks.length) this.updateSparks(frameScale);

        if (this.exploding) {
            this.explodeAge += frameScale;
            const finished = this.explodeAge >= Projectile.EXPLODE_COUNT * Projectile.FRAME_TIME;
            // Stay alive until the last spark fades so the trail does not vanish.
            if (finished && this.sparks.length === 0) this.done = true;
            return;
        }

        const previousX = this.x;
        const previousY = this.y;
        // Update only the locked target at most ten times per second. Never
        // reacquire after a miss, death or room change. Walls still stop bolts.
        if (this.aimTarget && this.style.aimStrength > 0 && frameScale > 0) {
            this.aimTimer -= frameScale;
            if (this.aimTimer <= 0) {
                this.aimTimer = 6;
                if (!this.aimTarget.isAlive() || !enemies.includes(this.aimTarget)) {
                    this.aimTarget = null;
                } else {
                    const current = [this.dx, this.dy];
                    const next = steerToward(this.x, this.y, current, this.aimTarget,
                        this.style.aimStrength, this.style.aimStrength * 6 * Math.PI / 180);
                    if (next !== current) {
                        this.dx = next[0]; this.dy = next[1];
                        // Rebase the curve at the current position, avoiding a jump.
                        const [x, y] = this.pathPoint(this.traveled);
                        this.startX += this.x - x; this.startY += this.y - y;
                    }
                }
            }
        }
        this.traveled += this.style.speed * frameScale;
        [this.x, this.y] = this.pathPoint(this.traveled);

        // Face along the curve: the path's slope is the direction plus the wave's slope.
        const { amplitude, wavelength } = this.wobble;
        const phase = (this.traveled / wavelength) * Math.PI * 2;
        const slope = amplitude * (Math.PI * 2 / wavelength) * Math.cos(phase);
        this.angle = Math.atan2(this.dy + this.dx * slope, this.dx - this.dy * slope);

        if (gameSettings.get("Lighting.particles") && gameSettings.get("Lighting.projectileSparks")) {
            this.emitSparks(frameScale);
        }

        const outside = this.x < 0 || this.y < 0 || this.x > w || this.y > h;
        const hitWall = walls !== null && this.hitsWall(walls, previousX, previousY);
        const hitEnemy = this.style.damage !== undefined && this.hitsEnemy(enemies, previousX, previousY);
        if (this.traveled >= this.style.range || outside || hitWall || hitEnemy) {
            // Explode on the edge, not past it, so the blast stays visible.
            this.x = Math.max(0, Math.min(this.x, w));
            this.y = Math.max(0, Math.min(this.y, h));
            this.explodeAge = 0;
        }
        // Record actual positions, after wall and enemy collision has been resolved.
        if (gameSettings.get("Lighting.trails") && this.style.trail && !this.exploding) {
            this.trailDistance += Math.hypot(this.x - previousX, this.y - previousY);
            if (this.trailDistance >= 10) {
                this.trailPoints.push({ x: previousX, y: previousY, angle: Math.atan2(this.y - previousY, this.x - previousX) });
                if (this.trailPoints.length > 4) this.trailPoints.shift();
                this.trailDistance = 0;
            }
        }
    }

    /**
     * Checks the whole step from the previous position, every 2 pixels, so a fast
     * bolt cannot skip over a thin wall between frames. The starting point is
     * checked too, so a bolt that starts inside a wall explodes at once. On a hit,
     * the bolt moves back to the point where it entered the wall.
     * @param {WallCollider} walls - Walls to check.
     * @param {number} fromX - Position before this step.
     * @param {number} fromY - Position before this step.
     * @returns {boolean} True if the step entered a wall.
     */
    hitsWall(walls, fromX, fromY) {
        const steps = Math.max(1, Math.ceil(Math.hypot(this.x - fromX, this.y - fromY) / 2));
        for (let i = 0; i <= steps; i++) {
            const px = fromX + (this.x - fromX) * (i / steps);
            const py = fromY + (this.y - fromY) * (i / steps);
            const r = this.style.collisionRadius || 0;
            if (walls.blocksPoint(px, py) || (r > 0 && walls.overlaps?.({ x: px - r, y: py - r, w: 2 * r, h: 2 * r }))) {
                this.x = px;
                this.y = py;
                return true;
            }
        }
        return false;
    }

    /** Checks the full flight step so fast bolts cannot pass through enemies. */
    hitsEnemy(enemies, fromX, fromY) {
        const steps = Math.max(1, Math.ceil(Math.hypot(this.x - fromX, this.y - fromY) / 2));
        for (let i = 0; i <= steps; i++) {
            const x = fromX + (this.x - fromX) * i / steps;
            const y = fromY + (this.y - fromY) * i / steps;
            const r = this.style.collisionRadius || 0;
            const enemy = enemies.find(e => {
                if (!e.isAlive()) return false;
                if (!r) return x >= e.x && x <= e.x + e.size && y >= e.y && y <= e.y + e.size;
                const dx = x - Math.max(e.x, Math.min(e.x + e.size, x));
                const dy = y - Math.max(e.y, Math.min(e.y + e.size, y));
                return dx * dx + dy * dy <= r * r;
            });
            if (!enemy) continue;
            this.x = x;
            this.y = y;
            enemy.takeDamage(this.style.damage, { spell: this.spell, x, y, dx: this.dx, dy: this.dy });
            if (!enemy.isAlive()) this.defeatedEnemy = enemy;
            return true;
        }
        return false;
    }

    /**
     * Sheds sparks at the bolt's position. They drift backward and spread sideways.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    emitSparks(frameScale) {
        this.sparkTimer += Projectile.SPARK_RATE * frameScale;
        while (this.sparkTimer >= 1) {
            this.sparkTimer--;
            const back = 0.3 + Math.random() * 0.6;
            const spread = (Math.random() - 0.5) * 0.8;
            this.sparks.push({
                x: this.x + (Math.random() - 0.5) * 3,
                y: this.y + (Math.random() - 0.5) * 3,
                vx: -this.dx * back - this.dy * spread,
                vy: -this.dy * back + this.dx * spread,
                age: 0,
                life: Projectile.SPARK_LIFE * (0.6 + Math.random() * 0.4),
                size: 1 + Math.random() * 1.2
            });
        }
    }

    /**
     * Moves sparks, slows them with drag, and removes faded ones.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    updateSparks(frameScale) {
        const drag = Math.pow(0.93, frameScale);
        for (const spark of this.sparks) {
            spark.x += spark.vx * frameScale;
            spark.y += spark.vy * frameScale;
            spark.vx *= drag;
            spark.vy *= drag;
            spark.age += frameScale;
        }
        this.sparks = this.sparks.filter(spark => spark.age < spark.life);
    }

    /**
     * While flying: a flickering light on the bolt plus dimmer lights back along
     * its path for a glowing trail. While exploding: a bright flash that grows and fades.
     * @returns {Object[]} Lights as {x, y, radius, color}.
     */
    getLights() {
        const { lightRadius } = this.style;
        const shadows = Boolean(gameSettings.get("Lighting.projectileShadows"));
        const lightColor = scaleColor(this.style.lightColor, this.style.effectBrightness ?? 1);
        if (!this.exploding) {
            const lights = [{
                x: this.x, y: this.y, radius: lightRadius * flicker(this.age), color: lightColor, projectile: true, shadows
            }];
            const trailLights = gameSettings.get("Lighting.trails") && gameSettings.get("Lighting.projectileTrailLights");
            for (const trail of trailLights ? Projectile.TRAIL_LIGHTS : []) {
                // Fade trail lights in over the first stretch so they never sit behind the caster.
                const distance = this.traveled - trail.behind;
                if (distance <= 0) continue;
                const fadeIn = Math.min(distance / trail.behind, 1);
                const [x, y] = this.pathPoint(distance);
                lights.push({
                    x, y,
                    radius: lightRadius * (0.4 + 0.4 * trail.strength),
                    color: scaleColor(lightColor, trail.strength * fadeIn), projectile: true, shadows
                });
            }
            return lights;
        }
        const duration = Projectile.EXPLODE_COUNT * Projectile.FRAME_TIME;
        const t = Math.min(this.explodeAge / duration, 1);
        return [{
            x: this.x,
            y: this.y,
            radius: lightRadius * (1 + (gameSettings.get("Lighting.explosionRadius") - 1)
                * Math.sin(Math.PI * Math.min(t * 1.5, 1))),
            color: scaleColor(lightColor, gameSettings.get("Lighting.explosionBrightness") * (1 - t)),
            projectile: true, shadows
        }];
    }

    /** Map logical animation slots to the compact sheets without changing their timing. */
    spriteFrame(frame) {
        const kind = this.style.compact;
        if (!kind) return frame;
        const slot = Math.floor(frame);
        if (slot < Projectile.EXPLODE_FIRST) {
            const travel = slot - Projectile.TRAVEL_FIRST;
            if (kind === "mind") return travel % 2;
            if (kind === "stone") return travel % 4;
            return Math.floor(travel / 2);
        }
        const impact = slot - Projectile.EXPLODE_FIRST;
        if (kind === "mind") return Math.min(11, 2 + impact);
        if (kind === "stone") return Math.min(13, 4 + impact);
        return 8 + Math.floor(impact / 2);
    }

    /** Draw bounded, fading fragments along the actual flight path. */
    displayTrail(view) {
        if (!gameSettings.get("Lighting.trails") || !this.style.trail || !this.trailPoints.length) return;
        const fade = this.exploding ? Math.max(0, 1 - this.explodeAge / 24) : 1;
        if (!fade) return;
        for (let i = 0; i < this.trailPoints.length; i++) {
            const point = this.trailPoints[i];
            if (view && !Camera.visible(view, point.x - 12, point.y - 12, 24, 24)) continue;
            const strength = (i + 1) / this.trailPoints.length;
            const slot = Math.floor(this.age / 3 + i) % 4;
            const stone = this.style.compact === "stone";
            push();
            translate(point.x, point.y);
            rotate(point.angle);
            // Canvas alpha avoids p5 tint's intermediate sprite-sheet canvas.
            noTint();
            drawingContext.globalAlpha *= 180 / 255 * strength * fade;
            this.style.trail.drawFrame(stone ? slot % 2 : Math.floor(slot / 2),
                (stone ? 12 : 22) * strength, 8 * strength, this.style.spriteBrightness ?? 1);
            pop();
        }
    }

    /** Draws the sparks, then the bolt's current frame turned to follow its path. */
    display(view) {
        this.displayTrail(view);
        this.displaySparks(view);
        const [w, h] = this.style.size || [48, 36];
        const radius = Math.max(31, Math.hypot(w, h) / 2);
        if (view && !Camera.visible(view, this.x - radius, this.y - radius, 2 * radius, 2 * radius)) return;

        const explodeEnd = Projectile.EXPLODE_FIRST + Projectile.EXPLODE_COUNT;
        if (this.exploding && this.explodeAge / Projectile.FRAME_TIME >= Projectile.EXPLODE_COUNT) {
            return;
        }
        const frame = this.exploding
            ? Math.min(Projectile.EXPLODE_FIRST + this.explodeAge / Projectile.FRAME_TIME,
                explodeEnd - 1)
            : Projectile.TRAVEL_FIRST
                + (this.age / Projectile.FRAME_TIME) % Projectile.TRAVEL_COUNT;

        push();
        translate(this.x, this.y);
        rotate(this.angle);
        // Optional tint and size let one sprite sheet serve several spells.
        if (this.style.tint) tint(...this.style.tint);
        const brightness = this.exploding ? this.style.effectBrightness ?? 1 : this.style.spriteBrightness ?? 1;
        if (this.style.sheet) this.style.sheet.drawFrame(this.spriteFrame(frame), w, h, brightness);
        else {
            const size = 8 * (this.style.sizeScale ?? 1);
            drawArt("standard/spark.png", 0, 0, 1, 1, -size / 2, -size / 2, size, size,
                255, scaleColor(this.style.sparkColor || [255, 190, 90], brightness));
        }
        pop();
    }

    /** Draws sparks with additive blending so overlapping sparks glow brighter. */
    displaySparks(view) {
        if (!this.sparks.length || !gameSettings.get("Lighting.particles")
            || !gameSettings.get("Lighting.projectileSparks")) return;
        const [r, g, b] = scaleColor(this.style.sparkColor || [255, 190, 90], this.style.effectBrightness ?? 1);
        push();
        noStroke();
        blendMode(ADD);
        for (const spark of this.sparks) {
            if (view && !Camera.visible(view, spark.x - 2, spark.y - 2, 4, 4)) continue;
            const fade = 1 - spark.age / spark.life;
            const size = spark.size * (0.5 + 0.5 * fade);
            drawArt("standard/spark.png", 0, 0, 1, 1, spark.x - size / 2, spark.y - size / 2, size, size, 255 * fade, [r, g, b]);
        }
        blendMode(BLEND);
        pop();
    }
}
