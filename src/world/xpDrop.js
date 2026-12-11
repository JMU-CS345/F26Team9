import { gameSettings } from "../config/gameSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
gameSettings.define("Drops & objects.xpSize", "XP crystal size", 12, 6, 30, 2, { priority: 0, integer: false });
gameSettings.define("Drops & objects.xpRadius", "XP pickup radius from center (px)", 7, 0, 100, 1, { integer: false });
gameSettings.define("Drops & objects.xpMinCount", "XP orbs minimum", 2, 1, 12, 1, { integer: true });
gameSettings.define("Drops & objects.xpMaxCount", "XP orbs maximum", 4, 1, 12, 1, { integer: true });
gameSettings.define("Drops & objects.xpAttractRadius", "XP attraction radius (px)", 90, 0, 240, 5, { integer: false });
gameSettings.define("Drops & objects.xpDriftSpeed", "XP drift (px/frame)", 1.6, 0, 8, 0.1);
gameSettings.define("Drops & objects.xpAcceleration", "XP attraction acceleration", 0.035, 0, 0.2, 0.005);

/** Divide an enemy's existing integer reward among a random number of pickups. */
export function splitXpDrops(x, y, amount, walls = null, random = Math.random) {
    if (!Number.isFinite(amount) || amount <= 0) return [];
    amount = Math.round(amount);
    if (amount === 0) return [];
    const a = gameSettings.get("Drops & objects.xpMinCount");
    const b = gameSettings.get("Drops & objects.xpMaxCount");
    // Reversed developer bounds are safe; never create zero-value orbs.
    const min = Math.min(amount, a, b);
    const max = Math.min(amount, Math.max(a, b));
    const count = min + Math.floor(random() * (max - min + 1));
    const drops = [];
    const start = random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
        const angle = start + i * Math.PI * 2 / count;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const spread = count === 1 ? 0 : 12 + random() * 7;
        const distance = walls ? walls.castRay(x, y, [dx, dy], spread) : spread;
        const px = x + dx * distance, py = y + dy * distance;
        const blocked = walls?.blocksPoint(px, py);
        const value = Math.floor(amount / count) + (i < amount % count ? 1 : 0);
        drops.push(new XpDrop(blocked ? x : px, blocked ? y : py, value));
    }
    return drops;
}

/** A small pickup left where a defeated enemy stood. */
export class XpDrop {
    constructor(x, y, amount = 20) {
        this.x = x;
        this.y = y;
        this.amount = amount;
        this.collected = false;
        this.following = false;
        this.roomId = null;
        this.followFrames = 0;
    }

    get size() { return gameSettings.get("Drops & objects.xpSize"); }

    /** Acquire nearby players in sight or automatically when the source room clears. */
    update(player, frameScale = 1, walls = null, rooms = null) {
        if (this.collected) return false;
        if (rooms?.[this.roomId]?.state === "cleared") this.following = true;
        const dx = player.x + player.size / 2 - this.x;
        const dy = player.y + player.size / 2 - this.y;
        const distance = Math.hypot(dx, dy);
        const pickupRadius = gameSettings.get("Drops & objects.xpRadius");
        const attractionRadius = gameSettings.get("Drops & objects.xpAttractRadius");
        if (!this.following) {
            if (distance > Math.max(pickupRadius, attractionRadius)) return false;
            if (distance > 0 && walls && (
                walls.castRay(this.x, this.y, [dx / distance, dy / distance], distance) < distance ||
                walls.blocksPoint?.(player.x + player.size / 2, player.y + player.size / 2)
            )) return false;
            if (this.collect(player)) return true;
            if (distance > attractionRadius || distance === 0) return false;
            this.following = true;
        }
        if (this.collect(player)) return true;
        if (distance === 0) return false;
        // Once attracted, crystals are non-solid and can follow around/through walls.
        // Acceleration is based on elapsed simulation time, not the render rate.
        const frames = Math.max(0, frameScale);
        const speed = gameSettings.get("Drops & objects.xpDriftSpeed") +
            gameSettings.get("Drops & objects.xpAcceleration") * (this.followFrames + frames / 2);
        this.followFrames += frames;
        const step = Math.min(distance, speed * frames);
        this.x += dx / distance * step;
        this.y += dy / distance * step;
        return this.collect(player);
    }

    /** Collect once when the pickup reaches the player's center. */
    collect(player) {
        if (this.collected) return false;
        const centerX = player.x + player.size / 2;
        const centerY = player.y + player.size / 2;
        if (Math.hypot(this.x - centerX, this.y - centerY) > gameSettings.get("Drops & objects.xpRadius")) return false;
        player.stats.gainExperience(this.amount);
        this.collected = true;
        return true;
    }

    /** Draws the blue XP crystal, with a procedural fallback. */
    display() {
        if (drawArt("pickups/xp-crystal.png", 0, 0, 1, 1, this.x - this.size / 2, this.y - this.size / 2, this.size, this.size)) return;
        push();
        noStroke();
        fill(65, 150, 245);
        const scale = this.size / 12;
        rect(this.x - 5 * scale, this.y - 5 * scale, 10 * scale, 10 * scale);
        fill(180, 230, 255);
        rect(this.x - 2 * scale, this.y - 2 * scale, 4 * scale, 4 * scale);
        pop();
    }
}
