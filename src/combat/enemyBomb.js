import { getItemIcon } from "../ui/itemIcons.js";
import { brightSprite, drawArt } from "../rendering/spriteArt.js";
import { shakeScreenAt } from "../rendering/camera.js";

/** A goblin bomb: two-second fuse, then a short sprite-based explosion. */
export class EnemyBomb {
    constructor(x, y, damage = 1, options = {}) {
        this.x = x;
        this.y = y;
        this.damage = damage;
        this.fuse = options.fuse ?? 120; // Two seconds at 60 FPS.
        this.initialFuse = this.fuse;
        this.radius = options.radius ?? 50;
        this.size = options.size ?? 20;
        this.brightness = options.brightness ?? 1;
        this.exploding = false;
        this.explosionFrames = 0;
        this.done = false;
        this.fireRadius = options.fireRadius ?? 45;
        this.fireDamage = options.fireDamage ?? damage * 0.5;
        this.fireInterval = Math.max(1, options.fireInterval ?? 30);
        this.fireDuration = Math.max(0, options.fireDuration ?? 120);
        this.fireFrames = 0;
        this.fireTick = this.fireInterval;
    }

    /** Apply damage once, at detonation, only with a clear path to the player. */
    hitPlayer(player, walls, world, tileSize, radius = this.radius, damage = this.damage, ground = false) {
        if (!player?.stats?.isAlive() || !walls || !world) return;
        const dx = player.x + player.size / 2 - this.x;
        const dy = player.y + player.size / 2 - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance > radius + (ground ? 0 : (player.combatRadius ?? player.size * 0.35))) return;
        // Sample the blast path so solid walls and empty tiles shield the player.
        const steps = Math.max(1, Math.ceil(distance / 2));
        for (let i = 1; i <= steps; i++) {
            const x = this.x + dx * i / steps;
            const y = this.y + dy * i / steps;
            if (!world.isFloor(Math.floor(x / tileSize), Math.floor(y / tileSize)) ||
                walls.blocksPoint(x, y)) return;
        }
        player.takeDamage(damage);
    }

    update(frameScale = 1, player = null, walls = null, world = null, tileSize = 25) {
        if (this.done) return;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        if (!time) return;
        if (this.exploding) {
            this.explosionFrames = Math.max(0, this.explosionFrames - time);
            const elapsed = Math.min(time, this.fireFrames);
            this.fireFrames -= elapsed;
            this.fireTick -= elapsed;
            while (this.fireTick <= 0) {
                this.hitPlayer(player, walls, world, tileSize, this.fireRadius, this.fireDamage, true);
                this.fireTick += this.fireInterval;
            }
            if (!this.explosionFrames && !this.fireFrames) this.done = true;
            return;
        }
        this.fuse = Math.max(0, this.fuse - time);
        if (this.fuse > 0) return;
        this.exploding = true;
        this.explosionFrames = 24;
        // Boss bombs set a bigger shakeStrength; goblin bombs use the default.
        shakeScreenAt(this.x, this.y, this.shakeStrength ?? 4, 18);
        this.fireFrames = this.fireDuration;
        if (world && walls && this.fireFrames > 0) this.buildFireBoundary(world, walls, tileSize);
        this.hitPlayer(player, walls, world, tileSize);
    }

    // Compute the visible ground area once at detonation, not every frame.
    buildFireBoundary(world, walls, tileSize) {
        this.fireBoundary = [];
        for (let i = 0; i < 32; i++) {
            const angle = i * Math.PI / 16;
            const dx = Math.cos(angle), dy = Math.sin(angle);
            let reach = 0;
            while (reach < this.fireRadius) {
                const next = Math.min(this.fireRadius, reach + 2);
                const x = this.x + dx * next, y = this.y + dy * next;
                if (!world.isFloor(Math.floor(x / tileSize), Math.floor(y / tileSize)) || walls.blocksPoint(x, y)) break;
                reach = next;
            }
            this.fireBoundary.push(reach);
        }
    }

    // World-space fire boundary, drawn on the ground before characters.
    displayFire() {
        if (this.done || this.fireFrames <= 0) return;
        if (typeof drawingContext !== "undefined" && this.fireBoundary?.length) {
            const ctx=drawingContext;ctx.save();ctx.beginPath();
            for (let i=0;i<this.fireBoundary.length;i++) {
                const a=i*Math.PI/16,r=this.fireBoundary[i],x=this.x+Math.cos(a)*r,y=this.y+Math.sin(a)*r;
                if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
            }
            ctx.closePath();ctx.clip();
            const size=this.fireRadius*2,frame=Math.floor((this.fireDuration-this.fireFrames)/10)%2;
            const drawn=drawArt("bosses/fire.png",frame,0,2,1,this.x-size/2,this.y-size/2,size,size);
            ctx.restore(); if(drawn)return;
        }
        push();
        fill(150, 45, 12, 75);
        stroke(255, 130, 42, 220);
        strokeWeight(1.5);
        if (this.fireBoundary) {
            beginShape();
            for (let i = 0; i < this.fireBoundary.length; i++) {
                const angle = i * Math.PI / 16;
                vertex(this.x + Math.cos(angle) * this.fireBoundary[i],
                    this.y + Math.sin(angle) * this.fireBoundary[i]);
            }
            endShape(CLOSE);
        } else circle(this.x, this.y, this.fireRadius * 2);
        noStroke();
        const age = this.fireDuration - this.fireFrames;
        for (let i = 0; i < 10; i++) {
            const angle = i * Math.PI * 0.764;
            const sector = Math.round(angle * 16 / Math.PI) % 32;
            const reach = this.fireBoundary?.[sector] ?? this.fireRadius;
            const distance = reach * (0.2 + (i % 4) * 0.17);
            const height = 3 + Math.floor((age + i * 9) / 5) % 5;
            const x = this.x + Math.cos(angle) * distance;
            const y = this.y + Math.sin(angle) * distance;
            fill(225, 75, 15, 180); rect(x - 2, y - height, 4, height);
            fill(255, 195, 70, 220); rect(x - 1, y - height / 2, 2, height / 2);
        }
        pop();
    }

    display(items = {}) {
        if (this.done) return;
        const frames = this.exploding ? items.explosion : items.bomb;
        if (this.exploding && !this.explosionFrames) return;
        // Reuse the existing detailed player bomb artwork; retain the old sheet as fallback.
        if (this.exploding) {
            const diameter = this.radius * 2;
            const frame = Math.min(5, Math.floor((24 - this.explosionFrames) / 4));
            if (drawArt("effects/fire-bomb-blast.png", frame, 0, 6, 1,
                this.x - this.radius, this.y - this.radius, diameter, diameter, 255, null, this.brightness)) return;
        } else {
            const icon = getItemIcon("fire_bomb");
            if (icon) {
                push(); imageMode(CENTER);
                if (this.fuse < 30 && Math.floor(this.fuse / 5) % 2 === 0) tint(255, 100, 65);
                image(brightSprite(icon, this.brightness), this.x, this.y, this.size, this.size);
                pop();
                return;
            }
        }
        if (!frames?.length) return;
        const index = this.exploding
            ? Math.min(frames.length - 1, Math.floor((24 - this.explosionFrames) / 6))
            : Math.floor((this.initialFuse - this.fuse) / 12) % frames.length;
        const size = this.exploding ? this.radius * 2 : this.size;
        push();
        imageMode(CENTER);
        image(brightSprite(frames[index], this.brightness), this.x, this.y, size, size);
        pop();
    }
}
