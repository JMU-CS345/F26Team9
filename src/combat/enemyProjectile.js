import { brightSprite } from "../rendering/spriteArt.js";

/** Shared movement and sprite drawing for thrown enemy attacks. */
export class EnemyProjectile {
    constructor(x, y, dx, dy, kind = "sword", damage = 1, options = {}) {
        const length = Math.hypot(dx, dy);
        if (!length) throw new Error("Projectile needs a direction");
        this.x = x;
        this.y = y;
        this.dx = dx / length;
        this.dy = dy / length;
        this.kind = kind;
        this.damage = damage;
        this.speed = options.speed ?? (kind === "slime" ? 2.6 : 4);
        this.size = options.size ?? 16;
        this.brightness = options.brightness ?? 1;
        this.maxBounces = options.bounces ?? 2;
        this.radius = options.radius ?? (kind === "slime" ? 4 : 3) * this.size / 16;
        this.bounces = 0;
        this.distance = 0;
        this.maxDistance = options.maxDistance ?? (kind === "slime" ? Infinity : 220);
        this.life = options.life ?? (kind === "slime" ? 200 : 80);
        this.frame = 0;
        this.spinRate = options.spinRate ?? 18;
        this.done = false;
        this.knockback = options.knockback ?? 0;
        this.disruption = options.disruption ?? 0;
        this.control = options.control ?? 1;
        this.sway = options.sway ?? 0;
    }

    /** A hit counts if any corner leaves the floor or touches a solid wall. */
    blocked(x, y, walls, world, tileSize) {
        const r = this.radius;
        for (const ox of [-r, r]) {
            for (const oy of [-r, r]) {
                const col=Math.floor((x+ox)/tileSize), row=Math.floor((y+oy)/tileSize);
                if (!world.isFloor(col,row)) return true;
                if (world.roomIds && this.roomId!==undefined && world.roomIds.get(col,row)!==this.roomId) return true;
            }
        }
        return walls.overlaps({ x: x - r, y: y - r, w: 2 * r, h: 2 * r });
    }

    /** Aim at the character's body, not the feet-only wall hitbox. */
    hitsPlayer(player) {
        if (!player || !player.stats.isAlive()) return false;
        const centerX = player.x + player.size / 2;
        const centerY = player.y + player.size / 2;
        return Math.hypot(this.x - centerX, this.y - centerY)
            <= this.radius + (player.combatRadius ?? player.size * 0.35);
    }

    /** Small substeps prevent fast throws from passing through thin walls. */
    update(frameScale, walls, world, tileSize, player = null, enemies = [], onDefeat = null) {
        if (this.done) return;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 1;
        if (!time) return;
        this.frame += time;
        this.life -= time;
        if (this.life <= 0) { this.done = true; return; }
        const travel = this.speed * time;
        const steps = Math.ceil(travel / 2);
        const step = travel / steps;
        for (let i = 0; i < steps && !this.done; i++) {
            const nextX = this.x + this.dx * step;
            const nextY = this.y + this.dy * step;
            const hitX = this.blocked(nextX, this.y, walls, world, tileSize);
            const hitY = this.blocked(this.x, nextY, walls, world, tileSize);
            const corner = !hitX && !hitY && this.blocked(nextX, nextY, walls, world, tileSize);
            if (hitX || hitY || corner) {
                if (this.kind !== "slime" || ++this.bounces > this.maxBounces) {
                    this.done = true;
                } else {
                    if (hitX || corner) this.dx *= -1;
                    if (hitY || corner) this.dy *= -1;
                }
            } else {
                this.x = nextX;
                this.y = nextY;
                const victim=enemies.find(e=>e.isAlive()&&((this.friendly&&!e.friendly)||(!this.friendly&&e.friendly)||this.alternateTarget===e)&&
                    Math.hypot(this.x-e.x-e.size/2,this.y-e.y-e.size/2)<=this.radius+e.size*.35);
                if(victim){victim.takeDamage(this.damage,{x:this.x,y:this.y});if(!victim.isAlive())onDefeat?.(victim);this.done=true;}
                if (!this.done && !this.friendly && this.hitsPlayer(player)) {
                    player.takeDamage(this.damage);
                    if (this.knockback || this.disruption) player.applyKnockback?.(this.dx, this.dy,
                        this.knockback, this.disruption, this.control, this.sway);
                    this.done = true; // Only one hit per projectile.
                }
            }
            this.distance += step;
            if (this.distance >= this.maxDistance) this.done = true;
        }
    }

    /** Draw an animated frame from enemy_items.png in world coordinates. */
    display(sprites) {
        const frames = sprites[this.kind];
        if (!frames || !frames.length || this.done) return;
        const sprite = frames[this.kind === "bone" ? 0 : Math.floor(this.frame / 6) % frames.length];
        push();
        translate(this.x, this.y);
        if (this.kind === "bone") rotate(this.frame * this.spinRate * Math.PI / 180);
        else if (this.kind === "sword" || this.kind === "knife" || this.kind === "echo") {
            rotate(Math.atan2(this.dy, this.dx) + Math.PI / 2);
        }
        imageMode(CENTER);
        image(brightSprite(sprite, this.brightness), 0, 0, this.size, this.size);
        pop();
    }
}
