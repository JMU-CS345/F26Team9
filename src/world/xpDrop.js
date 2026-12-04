import { gameSettings } from "../config/gameSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
gameSettings.define("Drops & objects.xpSize", "XP crystal size", 12, 6, 30, 2, { priority: 0 });
gameSettings.define("Drops & objects.xpRadius", "XP pickup radius (extra)", 7, 0, 50, 1);

/** A small pickup left where a defeated enemy stood. */
export class XpDrop {
    constructor(x, y, amount = 20) {
        this.x = x;
        this.y = y;
        this.amount = amount;
        this.collected = false;
    }

    get size() { return gameSettings.get("Drops & objects.xpSize"); }

    /** Collect once when the player's body touches the pickup. */
    collect(player) {
        if (this.collected) return false;
        const centerX = player.x + player.size / 2;
        const centerY = player.y + player.size / 2;
        if (Math.hypot(this.x - centerX, this.y - centerY) > player.size / 2 + gameSettings.get("Drops & objects.xpRadius")) return false;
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
