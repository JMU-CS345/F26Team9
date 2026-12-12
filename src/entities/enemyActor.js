import { gameSettings } from "../config/gameSettings.js";
import { brightSprite } from "../rendering/spriteArt.js";
import { findPath } from "../world/pathfinding.js";
import { boxInRoom } from "../world/roomEncounter.js";
import { Entity } from "./entity.js";
import { EnemyProjectile } from "../combat/enemyProjectile.js";
import { EnemyBomb } from "../combat/enemyBomb.js";

import { SPRITE_SIZE } from "./enemyRegistry.js";

/** Basic dungeon enemy. Movement, facing, and drawing come from Entity. */
export class Enemy extends Entity {
    /**
     * @param {number} x - Starting x-coordinate in world pixels.
     * @param {number} y - Starting y-coordinate in world pixels.
     * @param {Object} sprites - Directional frames from createEnemySprites().
     * @param {Object} stats - Optional health, speed, and damage values.
     */
    constructor(x, y, sprites = {}, stats = {}) {
        super(x, y, SPRITE_SIZE, stats.speed ?? 1, sprites);
        this.maxHealth = stats.health ?? 3;
        this.health = this.maxHealth;
        this.hitFlash = 0;
        this.damage = stats.damage ?? 1;
        this.type = stats.type ?? "skeleton";
        this.balance = stats.balance || null;
        this.balancePrefix = "Enemies." + this.type;
        this.baseSpeed = this.speed;
        this.baseHealth = this.maxHealth;
        this.baseDamage = this.damage;
        this.baseSize = this.size;
        this.brightness = 1;
        this.random = stats.random ?? Math.random;
        // Stagger first throws so spawned skeletons do not all fire together.
        this.throwCooldown = 60 + this.random() * 60;
        this.hopPause = 0; // Slimes briefly rest after each completed hop.
        this.swoopCooldown = 120 + this.random() * 90;
        this.swoopFrames = 0;
        this.knifeCooldown = this.type === "goblin" ? 90 + this.random() * 90 : 0;
        this.rushCooldown = 180 + this.random() * 120;
        this.rushFrames = 0;
        this.placeholderColor = [180, 60, 60];
        // Minibosses attack faster (attackRate < 1 shortens every attack cooldown)
        // and throw several projectiles at once (volley). Normal enemies use 1 and 1.
        this.attackRate = stats.attackRate ?? 1;
        this.volley = stats.volley ?? 1;
    }

    setting(key, fallback) {
        return this.balance?.get(this.balancePrefix + "." + key) ?? fallback;
    }

    syncBalance(world, tileSize, walls, others, player) {
        if (!this.balance || !this.isAlive()) return;
        const max = this.isBoss ? this.baseHealth * this.setting("health", 1) : this.setting("health", this.baseHealth);
        if (max !== this.maxHealth) {
            this.health = this.health * max / this.maxHealth;
            this.maxHealth = max;
        }
        this.damage = this.isBoss ? this.baseDamage * this.setting("damage", 1) : this.setting("damage", this.baseDamage) * (this.floorDamageScale ?? 1);
        this.speed = this.baseSpeed * this.setting("speed", 1);
        this.brightness = this.setting("brightness", 1);
        this.visualScale = this.setting("visualScale", 1);
        const size = this.isBoss ? this.baseSize * this.setting("size", 1) : this.setting("size", this.baseSize);
        this.tryResize(size, world, tileSize, walls, others, player);
    }

    /** Preserve the center and leave a blocked size change pending. */
    tryResize(size, world, tileSize, walls, others = [], player = null) {
        if (size === this.size) { this.pendingSize = null; return true; }
        this.pendingSize = size;
        if (this.rushFrames > 0 || this.swoopFrames > 0) return false;
        const x = this.x + (this.size - size) / 2;
        const y = this.y + (this.size - size) / 2;
        for (let row = Math.floor(y / tileSize); row <= Math.floor((y + size - 0.001) / tileSize); row++) {
            for (let col = Math.floor(x / tileSize); col <= Math.floor((x + size - 0.001) / tileSize); col++) {
                if (!world.isFloor(col, row)) return false;
            }
        }
        if (world.confineEnemies !== false && !boxInRoom(world, this.roomId, { x, y, w: size, h: size }, tileSize)) return false;
        if (walls.overlaps({ x, y, w: size, h: size })) return false;
        if ([...others, ...(player ? [player] : [])].some(other => other !== this &&
            (!other.isAlive || other.isAlive()) && x < other.x + other.size && x + size > other.x &&
            y < other.y + other.size && y + size > other.y)) return false;
        this.x = x; this.y = y; this.size = size;
        this.hitbox = { x: 0, y: 0, w: size, h: size };
        this.wanderTarget = null;
        this.pendingSize = null;
        return true;
    }

    projectileOptions(kind) {
        // Keep the original sword setting keys so saved profiles still work.
        if (kind === "bone") kind = "sword";
        return { spinRate: this.setting(kind + ".spinRate", 18), speed: this.setting(kind + ".speed", kind === "slime" ? 2.6 : 4),
            size: this.setting(kind + ".size", 16), brightness: this.setting(kind + ".brightness", 1),
            life: this.setting(kind + ".life", kind === "slime" ? 200 : 80),
            bounces: this.setting(kind + ".bounces", 2),
            radius: this.enhancedCombat ? this.setting(kind + ".radius", kind === "slime" ? 4 : 3) : undefined,
            ...(this.enhancedCombat && this.type === "bat" && kind === "echo" ? {
                knockback: this.setting("echo.knockback", 5), disruption: this.setting("echo.disruption", 60),
                control: this.setting("echo.control", 0.25), sway: this.setting("echo.sway", 1.4)
            } : {}) };
    }

    /**
     * Throws `count` projectiles in a fan centered on (dx, dy).
     * @param {number} spread - Angle in radians between neighboring projectiles.
     */
    throwVolley(projectiles, x, y, dx, dy, kind, count, spread) {
        const angle = Math.atan2(dy, dx);
        for (let i = 0; i < count; i++) {
            const a = angle + (i - (count - 1) / 2) * spread;
            const shot = new EnemyProjectile(x, y, Math.cos(a), Math.sin(a), kind, this.damage * this.setting((kind === "bone" ? "sword" : kind) + ".damage", 1), this.projectileOptions(kind));
            shot.roomId = this.roomId;
            shot.friendly=Boolean(this.friendly);shot.alternateTarget=this.alternateTarget;
            projectiles.push(shot);
        }
    }

    randomInterval(minKey, maxKey, fallbackMin, fallbackMax) {
        const a=this.setting(minKey,fallbackMin), b=this.setting(maxKey,fallbackMax);
        return (Math.min(a,b)+this.random()*Math.abs(a-b))*this.attackRate;
    }
    nextAttack() { return this.randomInterval("attackMin","attackMax",90,150); }
    secondaryAttack() { return this.random() < this.setting("secondaryChance",0.35); }
    startBurst(kind, count) { this.burst = {kind, remaining:count, timer:0}; }
    updateBurst(player, projectiles, time) {
        if(!this.burst) return false;
        this.burst.timer-=time;
        if(this.burst.timer<=0) {
            const x=this.x+this.size/2,y=this.y+this.size/2;
            this.throwVolley(projectiles,x,y,player.x+player.size/2-x,player.y+player.size/2-y,this.burst.kind,1,0);
            if(--this.burst.remaining<=0) this.burst=null;
            else this.burst.timer=this.setting("burstSpacing",10);
        }
        return true;
    }

    withinHome(world,tileSize,x,y) {
        return world.confineEnemies === false || boxInRoom(world,this.roomId,
            {x,y,w:this.size,h:this.size},tileSize);
    }

    // Test the full body, not just its center. Also prevent walking across holes
    // or into other enemies when taking a diagonal route around an obstacle.
    canMoveTo(x, y, world, tileSize, walls, others) {
        if (!this.withinHome(world, tileSize, x, y) || walls.overlaps({ x, y, w: this.size, h: this.size })) return false;
        const right = Math.floor((x + this.size - 0.001) / tileSize);
        const bottom = Math.floor((y + this.size - 0.001) / tileSize);
        for (let row = Math.floor(y / tileSize); row <= bottom; row++) {
            for (let col = Math.floor(x / tileSize); col <= right; col++) {
                if (!world.isFloor(col, row)) return false;
            }
        }
        return !others.some(other => other !== this && other.isAlive() &&
            x < other.x + other.size && x + this.size > other.x &&
            y < other.y + other.size && y + this.size > other.y);
    }

    // Choose among nearby clear headings. Favor circling the player while
    // correcting distance, rather than always chasing or retreating.
    chooseCombatHeading(player, world, tileSize, walls, others) {
        const dx = player.x + player.size / 2 - this.x - this.size / 2;
        const dy = player.y + player.size / 2 - this.y - this.size / 2;
        const distance = Math.hypot(dx, dy);
        const spacing = this.setting("movement.spacing", 85);
        const toward = Math.atan2(dy, dx);
        const radial = Math.max(-0.8, Math.min(0.8, (distance - spacing) / Math.max(spacing, 1)));
        if (this.orbitSide === undefined || this.random() < 0.18) this.orbitSide = this.random() < 0.5 ? -1 : 1;
        const desired = toward + this.orbitSide * Math.acos(radial) + (this.random() - 0.5) * 0.7;
        let best = null, score = -Infinity;
        // Check near and farther points, favoring directions with room to move.
        for (let i = 0; i < 16; i++) {
            const angle = (i < 8 ? desired : 0) + (i % 8) * Math.PI / 4;
            const vx = Math.abs(Math.cos(angle)) < 1e-9 ? 0 : Math.cos(angle);
            const vy = Math.abs(Math.sin(angle)) < 1e-9 ? 0 : Math.sin(angle);
            if (!this.canMoveTo(this.x + vx * 2, this.y + vy * 2, world, tileSize, walls, others)) continue;
            let clearance = 0;
            for (const reach of [tileSize / 2, tileSize]) {
                if (!this.canMoveTo(this.x + vx * reach, this.y + vy * reach, world, tileSize, walls, others)) break;
                clearance++;
            }
            const value = Math.cos(angle - desired) + 0.35 * clearance +
                0.25 * Math.cos(angle - (this.combatHeading ?? angle));
            if (value > score) { best = angle; score = value; }
        }
        return best;
    }

    /** Direction away from the other living enemies, measured from the player. */
    flankDirection(player, others) {
        const px = player.x + player.size / 2, py = player.y + player.size / 2;
        let dx = 0, dy = 0;
        for (const other of others) {
            if (other === this || !other.isAlive()) continue;
            const x = other.x + other.size / 2 - px, y = other.y + other.size / 2 - py;
            const distance = Math.hypot(x, y);
            if (distance < 1) continue;
            // Nearby threats matter more than enemies far across the room.
            const weight = 1 / Math.max(40, distance);
            dx -= x / distance * weight;
            dy -= y / distance * weight;
        }
        const length = Math.hypot(dx, dy);
        return length > 0.0001 ? [dx / length, dy / length] : null;
    }

    isFlanking(player, others) {
        const direction = this.flankDirection(player, others);
        if (!direction) return true;
        const dx = this.x + this.size / 2 - player.x - player.size / 2;
        const dy = this.y + this.size / 2 - player.y - player.size / 2;
        return (dx * direction[0] + dy * direction[1]) / Math.max(1, Math.hypot(dx, dy)) >= 0.7;
    }

    /** Find a reachable opposite-side tile, routing around the player. */
    planBatFlank(player, world, tileSize, walls, others) {
        const direction = this.flankDirection(player, others);
        if (!direction) return null;
        const px = player.x + player.size / 2, py = player.y + player.size / 2;
        const half = this.size / 2;
        const start = [Math.floor((this.x + half) / tileSize), Math.floor((this.y + half) / tileSize)];
        const open = (col, row) => {
            if (col === start[0] && row === start[1]) return true;
            const x = (col + 0.5) * tileSize, y = (row + 0.5) * tileSize;
            return Math.hypot(x - px, y - py) >= (player.size + this.size) / 2 + 6 &&
                this.canMoveTo(x - half, y - half, world, tileSize, walls, others);
        };
        const angle = Math.atan2(direction[1], direction[0]);
        const radius = Math.min(this.setting("movement.spacing", 100), this.setting("swoop.range", 140) * 0.75);
        for (const offset of [0, Math.PI / 6, -Math.PI / 6]) {
            for (const distance of [radius, radius * 0.7]) {
                const goal = [Math.floor((px + Math.cos(angle + offset) * distance) / tileSize),
                    Math.floor((py + Math.sin(angle + offset) * distance) / tileSize)];
                if (!open(...goal)) continue;
                const path = findPath(world.cols, world.rows, open, start, goal, 240);
                if (path?.length > 1) return path.slice(1);
            }
        }
        return null;
    }

    /** Replan periodically, not every frame, and stop at walls or moving enemies. */
    moveBatFlank(player, world, tileSize, walls, others, time) {
        if (!this.detectedPlayer || !this.flankDirection(player, others)) return false;
        if (this.isFlanking(player, others)) {
            const distance = Math.hypot(this.x + this.size / 2 - player.x - player.size / 2,
                this.y + this.size / 2 - player.y - player.size / 2);
            if (distance >= this.setting("movement.spacing", 100) * 0.55 &&
                distance <= this.setting("swoop.range", 140) * 0.9) {
                this.updateAnimation(false, time);
                return true;
            }
        }
        this.flankPlanTime = (this.flankPlanTime ?? 0) - time;
        if (this.flankPlanTime <= 0) {
            this.flankPath = this.planBatFlank(player, world, tileSize, walls, others);
            this.flankPlanTime = 30;
        }
        if (!this.flankPath?.length) return false;
        const [col, row] = this.flankPath[0];
        const dx = (col + 0.5) * tileSize - this.size / 2 - this.x;
        const dy = (row + 0.5) * tileSize - this.size / 2 - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1) { this.flankPath.shift(); return true; }
        const travel = Math.min(distance, this.speed * time * 1.4);
        const steps = Math.max(1, Math.ceil(travel / 2));
        let moved = false;
        for (let i = 0; i < steps; i++) {
            const x = this.x + dx / distance * travel / steps;
            const y = this.y + dy / distance * travel / steps;
            const px = player.x + player.size / 2, py = player.y + player.size / 2;
            const nextDistance = Math.hypot(x + this.size / 2 - px, y + this.size / 2 - py);
            const oldDistance = Math.hypot(this.x + this.size / 2 - px, this.y + this.size / 2 - py);
            const crossesPlayer = nextDistance < (player.size + this.size) / 2 && nextDistance < oldDistance;
            if (crossesPlayer || !this.canMoveTo(x, y, world, tileSize, walls, others)) {
                this.flankPath = null; break;
            }
            this.x = x; this.y = y; moved = true;
        }
        if (moved) this.updateDirection(dx, dy);
        this.updateAnimation(moved, time);
        return moved;
    }

    /** Smooth, collision-checked steering during an active encounter. */
    updateCombatMovement(player, world, tileSize, walls, others = [], frameScale = 1) {
        if (!this.isAlive()) return false;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time) return false;
        if (this.type === "bat" && this.enhancedCombat && this.moveBatFlank(player, world, tileSize, walls, others, time)) return false;
        if (this.type === "slime" && this.hopPause > 0) {
            this.hopPause = Math.max(0, this.hopPause - time);
            this.updateAnimation(false, time);
            return false;
        }
        this.combatDirectionTime = (this.combatDirectionTime ?? 0) - time;
        if (this.combatDirectionTime <= 0 || this.combatDirectionTime === undefined) {
            this.combatTargetHeading = this.chooseCombatHeading(player, world, tileSize, walls, others);
            this.combatDirectionTime = this.combatTargetHeading == null ? 10 :
                this.setting("movement.directionTime", 40) * (0.75 + this.random() * 0.5);
        }
        if (this.combatTargetHeading == null) { this.updateAnimation(false, time); return false; }
        if (this.combatHeading == null) this.combatHeading = this.combatTargetHeading;
        const delta = this.combatTargetHeading - this.combatHeading;
        const difference = Math.atan2(Math.sin(delta), Math.cos(delta));
        const turn = this.setting("movement.turnRate", 8) * Math.PI / 180 * time;
        this.combatHeading += Math.max(-turn, Math.min(turn, difference));
        const vx = Math.abs(Math.cos(this.combatHeading)) < 1e-9 ? 0 : Math.cos(this.combatHeading);
        const vy = Math.abs(Math.sin(this.combatHeading)) < 1e-9 ? 0 : Math.sin(this.combatHeading);
        const travel = this.speed * time;
        const steps = Math.max(1, Math.ceil(travel / 2));
        let moved = 0;
        for (let i = 0; i < steps; i++) {
            const x = this.x + vx * travel / steps, y = this.y + vy * travel / steps;
            if (!this.canMoveTo(x, y, world, tileSize, walls, others)) {
                // Keep turning, but avoid rescoring every direction each frame
                // when several enemies are blocked in the same area.
                if (Math.abs(difference) <= turn) this.combatDirectionTime = Math.min(this.combatDirectionTime, 6);
                break;
            }
            this.x = x; this.y = y;
            moved += travel / steps;
        }
        if (moved) this.updateDirection(vx, vy);
        this.updateAnimation(moved > 0, time);
        if (this.type !== "slime") return false;
        // Slimes still land and fire their distinctive bouncing projectiles.
        this.hopDistance = (this.hopDistance ?? 0) + moved;
        if (this.hopDistance >= tileSize || (this.hopDistance > 0 && !moved)) {
            this.hopDistance = 0;
            return true;
        }
        return false;
    }

    /** Move one tile at a time, selecting neighboring floor tiles at random. */
    updateWander(world, tileSize, walls, others = [], frameScale = 1) {
        if (!this.isAlive()) return;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 1;
        if (time === 0) return;
        if (this.type === "slime" && this.hopPause > 0) {
            this.hopPause = Math.max(0, this.hopPause - time);
            this.updateAnimation(false, time);
            return;
        }

        if (!this.wanderTarget) {
            const col = Math.floor((this.x + this.size / 2) / tileSize);
            const row = Math.floor((this.y + this.size / 2) / tileSize);
            const choices = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
                if (!world.isFloor(col + dx, row + dy)) return false;
                const x = (col + dx + 0.5) * tileSize - this.size / 2;
                const y = (row + dy + 0.5) * tileSize - this.size / 2;
                return this.withinHome(world,tileSize,x,y) && !walls.overlaps({ x, y, w: this.size, h: this.size });
            });
            if (!choices.length) {
                this.updateAnimation(false, time);
                return;
            }
            const [dx, dy] = choices[Math.floor(this.random() * choices.length)];
            this.wanderTarget = [
                (col + dx + 0.5) * tileSize - this.size / 2,
                (row + dy + 0.5) * tileSize - this.size / 2
            ];
        }

        const [targetX, targetY] = this.wanderTarget;
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const distance = Math.hypot(dx, dy);
        const step = Math.min(distance, this.speed * time);
        if (step === 0) {
            this.wanderTarget = null;
            this.updateAnimation(false, time);
            return;
        }
        const x = this.x + dx / distance * step;
        const y = this.y + dy / distance * step;
        const overlapping = others.some(other => other !== this && other.isAlive() &&
            x < other.x + other.size && x + this.size > other.x &&
            y < other.y + other.size && y + this.size > other.y);
        if (overlapping || !this.withinHome(world,tileSize,x,y) || walls.overlaps({ x, y, w: this.size, h: this.size })) {
            this.wanderTarget = null; // Pick a different route next update.
            this.updateAnimation(false, time);
            return;
        }
        this.x = x;
        this.y = y;
        this.updateDirection(dx, dy);
        this.updateAnimation(true, time);
        if (step === distance) {
            this.wanderTarget = null;
            return true; // Reached the next tile: a slime has landed.
        }
    }

    /** Throw a spinning bone toward the player every two seconds while in range. */
    updateSkeletonAttack(player, projectiles, frameScale = 1) {
        if (this.type !== "skeleton" || !this.isAlive()) return;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time) return;
        if(this.enhancedCombat && this.updateBurst(player,projectiles,time)) return;
        this.throwCooldown -= time;
        if (this.throwCooldown > 0) return;

        const x = this.x + this.size / 2;
        const y = this.y + this.size / 2;
        const dx = player.x + player.size / 2 - x;
        const dy = player.y + player.size / 2 - y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1 || distance > this.setting("sword.range", 220)) return;

        if (this.enhancedCombat) {
            if(this.secondaryAttack()) {this.startBurst("bone",this.setting("burstCount",5)); this.updateBurst(player,projectiles,time);}
            else this.throwVolley(projectiles,x,y,dx,dy,"bone",this.setting("primaryCount",3),0.3);
            this.throwCooldown=this.nextAttack();
        } else {
            this.throwVolley(projectiles,x,y,dx,dy,"bone",this.volley,0.3);
            this.throwCooldown=this.setting("sword.cooldown",120)*this.attackRate;
        } // Two seconds at 60 FPS.
        this.updateDirection(dx, dy);
    }

    /** Goblins throw knives while wandering instead of chasing the player. */
    updateGoblinAttack(player, projectiles, frameScale = 1) {
        if (this.type !== "goblin" || !this.isAlive()) return;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time || this.rushFrames > 0 || (player.stats && !player.stats.isAlive())) return;
        if(this.enhancedCombat && this.updateBurst(player,projectiles,time)) return;
        this.knifeCooldown -= time;
        if (this.knifeCooldown > 0) return;

        const x = this.x + this.size / 2;
        const y = this.y + this.size / 2;
        const dx = player.x + player.size / 2 - x;
        const dy = player.y + player.size / 2 - y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1 || distance > this.setting("knife.range", 220)) return;

        if(this.enhancedCombat && this.secondaryAttack() && distance<=this.setting("rush.range",180)) {
            this.wantRush=true; this.rushCooldown=0; this.knifeCooldown=this.nextAttack(); return;
        }
        if(this.enhancedCombat) {
            this.startBurst("knife",this.setting("burstCount",3)); this.updateBurst(player,projectiles,time);
            this.knifeCooldown=this.nextAttack();
        } else {
            this.throwVolley(projectiles,x,y,dx,dy,"knife",this.volley,0.3);
            this.knifeCooldown=this.setting("knife.cooldown",150)*this.attackRate;
        } // Two and a half seconds at 60 FPS.
        this.updateDirection(dx, dy);
    }

    /** Rush toward a nearby player, dropping one timed bomb when the rush ends. */
    updateGoblinRush(player, world, tileSize, walls, others = [], bombs = [], frameScale = 1) {
        if (this.type !== "goblin" || !this.isAlive()) return false;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time) return this.rushFrames > 0;
        if (player.stats && !player.stats.isAlive()) return false;
        if (this.enhancedCombat && this.burst) return false;
        if (this.rushFrames <= 0) {
            if(this.enhancedCombat && !this.wantRush) return false;
            this.rushCooldown -= time;
            if (this.rushCooldown > 0) return false;
            const dx = player.x + player.size / 2 - this.x - this.size / 2;
            const dy = player.y + player.size / 2 - this.y - this.size / 2;
            const distance = Math.hypot(dx, dy);
            if (distance < 1 || distance > this.setting("rush.range", 180)) return false;
            this.wantRush=false;
            this.rushDx = dx / distance;
            this.rushDy = dy / distance;
            this.rushFrames = this.setting("rush.duration", 60);
            this.rushCooldown = this.enhancedCombat ? this.nextAttack()*2 : this.setting("rush.cooldown",300)*this.attackRate;
            this.wanderTarget = null;
            this.combatTargetHeading = null;
            this.combatDirectionTime = 0;
        }
        const travel = Math.min(time, this.rushFrames) * this.setting("rush.speed", 5);
        const steps = Math.ceil(travel / 2); // Check collision in small steps.
        for (let i = 0; i < steps; i++) {
            const dx = player.x + player.size / 2 - this.x - this.size / 2;
            const dy = player.y + player.size / 2 - this.y - this.size / 2;
            const distance = Math.hypot(dx, dy);
            // Allow space for both sprites even if the developer changes their size.
            const spacing = Math.max(this.setting("rush.approachDistance", 42),
                (this.size + player.size) / Math.SQRT2 + 2);
            if (distance <= spacing) { this.rushFrames = 0; break; }
            this.rushDx = dx / distance;
            this.rushDy = dy / distance;
            const step = Math.min(travel / steps, distance - spacing);
            const x = this.x + this.rushDx * step;
            const y = this.y + this.rushDy * step;
            const corners = [[0, 0], [this.size, 0], [0, this.size], [this.size, this.size]];
            const floor = corners.every(([ox, oy]) => world.isFloor(
                Math.floor((x + ox - (ox ? 0.01 : 0)) / tileSize),
                Math.floor((y + oy - (oy ? 0.01 : 0)) / tileSize)));
            const overlap = others.some(other => other !== this && other.isAlive() &&
                x < other.x + other.size && x + this.size > other.x &&
                y < other.y + other.size && y + this.size > other.y);
            if (!floor || overlap || !this.withinHome(world,tileSize,x,y) || walls.overlaps({ x, y, w: this.size, h: this.size })) {
                this.rushFrames = 0;
                break;
            }
            this.x = x;
            this.y = y;
        }
        this.rushFrames = Math.max(0, this.rushFrames - time);
        this.updateDirection(this.rushDx, this.rushDy);
        this.updateAnimation(true, time);
        if (!this.rushFrames) for(let i=0;i<(this.enhancedCombat?this.setting("rushBombCount",2):1);i++) bombs.push(new EnemyBomb(
            this.x + this.size / 2, this.y + this.size / 2, this.damage * this.setting("bomb.damage", 1), {
                size: this.setting("bomb.size", 20), radius: this.setting("bomb.radius", 50),
                brightness: this.setting("bomb.brightness", 1), fuse: this.setting("bomb.fuse", 120) + i*this.setting("burstSpacing",9),
                fireRadius: this.setting("bomb.fireRadius", 45),
                fireDamage: this.damage * this.setting("bomb.fireDamage", 0.5),
                fireInterval: this.setting("bomb.fireInterval", 0.5) * 60,
                fireDuration: this.setting("bomb.fireDuration", 2) * 60
            }));
        return true;
    }

    /** Two bouncing slime balls spread toward the player on each landing. */
    updateSlimeAttack(player, projectiles, landed) {
        if (this.type !== "slime" || !this.isAlive() || !landed) return;
        this.hopPause = this.enhancedCombat ? this.nextAttack() : this.setting("slime.cooldown",45)*this.attackRate;
        const x = this.x + this.size / 2;
        const y = this.y + this.size / 2;
        const range = this.setting("slime.range", 0);
        if (range > 0 && Math.hypot(player.x + player.size / 2 - x, player.y + player.size / 2 - y) > range) return;
        if(this.enhancedCombat && this.secondaryAttack()) {
            const n=this.setting("radialCount",6);
            this.throwVolley(projectiles,x,y,1,0,"slime",n,Math.PI*2/n);
            return;
        }
        // Two balls 0.9 radians apart; a miniboss's volley adds more to the fan.
        this.throwVolley(projectiles, x, y, player.x + player.size / 2 - x,
            player.y + player.size / 2 - y, "slime", (this.setting("slime.count", 1 + this.volley) || 1 + this.volley), this.setting("slime.spread", 0.9));
    }

    /** Rush along a fixed direction, checking walls and other enemies each step. */
    updateBatSwoop(player, world, tileSize, walls, others = [], frameScale = 1, projectiles = null) {
        if (this.type !== "bat" || !this.isAlive()) return false;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time) return this.swoopFrames > 0;
        if (this.swoopFrames <= 0) {
            if(this.enhancedCombat && !this.detectedPlayer) {
                const dx=player.x+player.size/2-this.x-this.size/2, dy=player.y+player.size/2-this.y-this.size/2;
                if(Math.hypot(dx,dy)>this.setting("swoop.range",200)) return false;
                this.detectedPlayer=true;
                this.swoopCooldown=this.randomInterval("firstWaitMin","firstWaitMax",36,108);
            }
            this.swoopCooldown -= time;
            if (this.swoopCooldown > 0) return false;
            if (player.stats && !player.stats.isAlive()) return false;
            const dx = player.x + player.size / 2 - this.x - this.size / 2;
            const dy = player.y + player.size / 2 - this.y - this.size / 2;
            const distance = Math.hypot(dx, dy);
            if (distance < 1 || distance > this.setting("swoop.range", 200)) return false;
            if (this.enhancedCombat && this.pendingBatAttack === undefined) {
                this.pendingBatAttack = projectiles && this.didFirstSwoop && this.secondaryAttack() ? "echo" : "swoop";
                this.flankWait = 0;
            }
            if(this.enhancedCombat && projectiles && this.pendingBatAttack === "echo") {
                this.throwVolley(projectiles,this.x+this.size/2,this.y+this.size/2,dx,dy,"echo",
                    this.setting("echo.count",2),this.setting("echo.spread",0.35));
                this.swoopCooldown=this.nextAttack(); this.pendingBatAttack = undefined; return false;
            }
            if (this.enhancedCombat && !this.isFlanking(player, others) &&
                this.flankWait < this.setting("swoop.flankWait", 180)) {
                this.flankWait += time;
                return false;
            }
            this.pendingBatAttack = undefined;
            this.flankPath = null;
            this.flankPlanTime = 0;
            this.didFirstSwoop=true;
            this.swoopDx = dx / distance;
            this.swoopDy = dy / distance;
            const speed = this.setting("swoop.speed", 8);
            const travel = Math.min(this.setting("swoop.distance", 240), Math.max(
                speed * this.setting("swoop.duration", 25), distance + this.setting("swoop.overshoot", 45)));
            this.swoopFrames = travel / speed;
            this.swoopCooldown = this.enhancedCombat ? this.nextAttack() : this.setting("swoop.cooldown",180)*this.attackRate;
            this.swoopHit = false;
            this.wanderTarget = null;
            this.combatTargetHeading = null;
            this.combatDirectionTime = 0;
        }
        const travel = Math.min(time, this.swoopFrames) * this.setting("swoop.speed", 8);
        const steps = Math.ceil(travel / 2); // Don't skip narrow walls or player hits.
        for (let i = 0; i < steps; i++) {
            const x = this.x + this.swoopDx * travel / steps;
            const y = this.y + this.swoopDy * travel / steps;
            const corners = [[0, 0], [this.size, 0], [0, this.size], [this.size, this.size]];
            const floor = corners.every(([ox, oy]) => world.isFloor(
                Math.floor((x + ox - (ox ? 0.01 : 0)) / tileSize),
                Math.floor((y + oy - (oy ? 0.01 : 0)) / tileSize)));
            const overlap = others.some(other => other !== this && other.isAlive() &&
                x < other.x + other.size && x + this.size > other.x &&
                y < other.y + other.size && y + this.size > other.y);
            if (!floor || overlap || !this.withinHome(world,tileSize,x,y) || walls.overlaps({ x, y, w: this.size, h: this.size })) {
                this.swoopFrames = 0;
                break;
            }
            this.x = x;
            this.y = y;
            if (!this.swoopHit && (!player.stats || player.stats.isAlive()) &&
                Math.hypot(this.x + this.size / 2 - player.x - player.size / 2,
                    this.y + this.size / 2 - player.y - player.size / 2) < this.size / 2 + player.size * 0.35) {
                player.takeDamage(this.damage);
                if (this.enhancedCombat) player.applyKnockback?.(this.swoopDx, this.swoopDy,
                    this.setting("swoop.knockback", 7));
                this.swoopHit = true; // Only once during this rush.
            }
        }
        this.swoopFrames = Math.max(0, this.swoopFrames - time);
        this.updateDirection(this.swoopDx, this.swoopDy);
        this.updateAnimation(this.swoopFrames > 0, time);
        return true;
    }

    /** Use the lifted enemy sprite during slime hops and bat swoops. */
    getCurrentSprite() {
        const frames = this.sprites[this.direction];
        if (((this.type === "slime" && this.isMoving) ||
            (this.type === "bat" && this.swoopFrames > 0)) && Array.isArray(frames) && frames[2]) {
            return brightSprite(frames[2], this.brightness);
        }
        return brightSprite(super.getCurrentSprite(), this.brightness);
    }

    /** Draw a directional echo behind the bat, then the bat itself. */
    display(items = {}) {
        if (this.type === "bat" && this.swoopFrames > 0 && items.echo?.length) {
            const frame = items.echo[Math.floor(this.swoopFrames / 3) % items.echo.length];
            const offset = this.setting("swoop.trailLength", 18);
            const size = this.setting("swoop.trailSize", 20);
            push();
            translate(this.x + this.size / 2 - this.swoopDx * offset,
                this.y + this.size / 2 - this.swoopDy * offset);
            rotate(Math.atan2(this.swoopDy, this.swoopDx));
            imageMode(CENTER);
            tint(255, 255 * this.setting("swoop.trailOpacity", 0.7));
            image(brightSprite(frame, this.brightness), 0, 0, size, size);
            pop();
        }
        push();
        if (this.hitFlash > 0) tint(255, 60, 60);
        else if(this.friendly)tint(155,220,255);
        else if(this.pacified&&this.type==="skeleton")tint(130,130,130);
        if(this.pacified&&this.type==="goblin") {
            translate(0,(this.y+this.size)*.25);scale(1,.75);
        }
        super.display();
        pop();
    }

    /** Lowers health without allowing it to go below zero. */
    takeDamage(amount, source = {}) {
        if (source.spell === "fire_bolt" && this.balance) amount *= 1 - this.setting("fireResistance", 0.2);
        if (amount > 0 && this.isAlive()) {
            this.health = Math.max(0, this.health - amount);
            this.hitFlash = 12;
        }
    }

    /** @returns {boolean} Whether this enemy still has health remaining. */
    isAlive() {
        return this.health > 0;
    }
}
