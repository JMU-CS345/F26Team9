import { drawArt } from "../rendering/spriteArt.js";

/** A short, input-locked descent into the dedicated starting room. */
export class DungeonEntrance {
    constructor(room, tileSize, walls, player, enabled) {
        this.t = tileSize;
        this.center = (room.x + Math.floor(room.w / 2) + 0.5) * tileSize;
        this.top = (room.y + 1) * tileSize;
        this.bottom = (room.y + 5) * tileSize;
        this.landing = player.y;
        this.wide = room.w > 11;
        this.halfWidth = this.wide ? 2 : 1;
        const col = room.x + Math.floor(room.w / 2);
        this.gate = { tiles: Array.from({length: 2*this.halfWidth+1}, (_, i) => [col + i-this.halfWidth, room.y + 4]), closed: !enabled, horizontal: true };
        walls.addGate(this.gate);
        this.closure = enabled ? 0 : 1;
        this.active = Boolean(enabled);
        if (this.active) {
            player.y = this.top + 3;
            player.direction = "south";
            player.stop();
        }
    }

    update(player, frames, speed, gateSeconds) {
        if (!this.active) return;
        if (player.y < this.landing) {
            player.y = Math.min(this.landing, player.y + speed * frames);
            player.updateAnimation(true, frames);
            return;
        }
        player.stop();
        this.closure = Math.min(1, this.closure + frames / (60 * gateSeconds));
        // The entire character is already past the gate before it becomes solid.
        this.gate.closed = true;
        this.active = this.closure < 1;
    }

    display() {
        const t = this.t, w = t * (2*this.halfWidth+1), x = this.center - w/2;
        push(); noStroke();
        if (!drawArt("v12/stairs-down.png",0,0,1,1,x,this.top,w,t*4)) {
        fill(35, 30, 39); rect(x, this.top, w, t * 4);
        const step = this.wide ? 9 : 12;
        for (let y = this.top; y < this.bottom; y += step) {
            fill(this.wide ? 102 : 89, 89, 94); rect(x + 4, y, w - 8, Math.min(step - 2, this.bottom - y));
            fill(153, 131, 112); rect(x + 4, y, w - 8, 2);
        }
        fill(75, 59, 60); rect(x, this.top, 4, t * 4); rect(x + w - 4, this.top, 4, t * 4);
        }
        if (this.closure > 0) {
            // Slide the two halves together across the stair opening.
            const length = w * this.closure / 2, y = this.bottom - t;
            for (const left of [x, x + w - length]) {
                fill(43, 34, 41); rect(left, y + 6, length, t - 10);
                fill(161, 111, 70); rect(left, y + 6, length, 3);
                for (let i = 2; i < length - 1; i += 5) rect(left + i, y + 9, 2, t - 13);
            }
        }
        pop();
    }
}
