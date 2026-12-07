import { drawArt } from "../rendering/spriteArt.js";
import { doorAnchor } from "./templateGenerator.js";
import { Camera } from "../rendering/camera.js";
import { WALL_SOURCE_TILE } from "./worldGenerator.js";

/** Ordinary proximity doors never override combat seals or puzzle locks. */
export class HallwayDoors {
    constructor(world, tileSize, walls) {
        this.t = tileSize;
        this.doors = [];
        for (const room of world.rooms) for (const entry of room.doors.filter(d => d.used)) {
            const tiles = entry.tiles.map(([x,y]) => [room.x + x, room.y + y]);
            const horizontal = entry.side === "N" || entry.side === "S";
            const x = Math.min(...tiles.map(tile => tile[0])) * tileSize;
            const y = Math.min(...tiles.map(tile => tile[1])) * tileSize;
            const locked = world.vaults.some(vault => vault.templateRoomId === room.id);
            const gate = {tiles, horizontal, closed: !locked};
            const door = {room, entry, gate, locked, x, y, w: horizontal ? 2 * tileSize : tileSize,
                h: horizontal ? tileSize : 2 * tileSize, progress: locked ? 1 : 0, opened: locked};
            // A corridor's first/last anchor identifies this exact door, even in loops.
            const [ax,ay] = doorAnchor(room,entry);
            door.corridor = world.corridors?.find(route => {
                const point = route.from === room.id ? route.points[0]
                    : route.to === room.id ? route.points.at(-1) : null;
                return point && point[0] === ax && point[1] === ay;
            });
            const otherId = door.corridor?.from === room.id ? door.corridor.to : door.corridor?.from;
            door.requiresBoss = room.category === "Dungeon exit" || world.rooms[otherId]?.category === "Dungeon exit";
            door.bossUnlocked = false;
            door.combatGate = room.gates?.find(g => g.tiles.some(([c,r]) => tiles.some(([x,y]) => x === c && y === r)));
            // Re-texture the actual wall geometry immediately beside the opening.
            door.trim = this.wallTrim(world, door);
            this.doors.push(door);
            if (!locked) walls.addGate(gate);
        }
    }

    wallTrim(world, door) {
        const {x,y,w,h} = door, t = this.t, unit = t / WALL_SOURCE_TILE;
        const col = x/t, row = y/t;
        const tiles = door.gate.horizontal ? [[col-1,row],[col+w/t,row]] : [[col,row-1],[col,row+h/t]];
        const trim = [];
        for (const [c,r] of tiles) for (const piece of world.wallPieces(c,r)) {
            for (const part of piece.rects) trim.push({x:c*t+part.x*unit,y:r*t+part.y*unit,w:part.w*unit,h:part.h*unit});
        }
        return trim;
    }

    update(player, frames, distance, seconds) {
        const box = player.getHitbox(), px = box.x + box.w / 2, py = box.y + box.h / 2;
        for (const door of this.doors) {
            if (door.opened || (door.requiresBoss && !door.bossUnlocked)) continue;
            const dx = Math.max(door.x - px, 0, px - door.x - door.w);
            const dy = Math.max(door.y - py, 0, py - door.y - door.h);
            if (door.progress === 0 && Math.hypot(dx, dy) > distance) continue;
            door.progress = Math.min(1, door.progress + frames / (60 * seconds));
            if (door.progress === 1) {
                door.opened = true;
                door.gate.closed = false;
            }
        }
    }

    unlockExit() {
        for (const door of this.doors) if (door.requiresBoss) door.bossUnlocked = true;
    }

    display(view) {
        push(); noStroke();
        for (const door of this.doors) {
            const {x,y,w,h,progress,gate} = door, t = this.t;
            if (!Camera.visible(view,x-t,y-t,w+2*t,h+2*t)) continue;
            // Cut-stone blocks distinguish the doorway from the surrounding wall.
            for (const part of door.trim) {
                fill(58, 54, 65); rect(part.x,part.y,part.w,part.h);
                fill(115, 105, 111); rect(part.x+1,part.y+1,part.w-2,part.h-2);
                fill(78, 72, 85);
                for (let offset=6; offset<part.h-1; offset+=7) {
                    rect(part.x+1,part.y+offset,part.w-2,1);
                }
                fill(151, 136, 129); rect(part.x+1,part.y+1,part.w-2,1);
            }
            push(); translate(x+w/2,y+h/2);
            if (!gate.horizontal) rotate(Math.PI/2);
            if (door.room.category === "Miniboss" && !door.requiresBoss && !door.combatGate?.closed) {
                const art = door.opened ? "v12/boss-open.png" : "v12/boss-closed.png";
                if (drawArt(art,0,0,1,1,-t*1.4,-t*1.6,t*2.8,t*1.8)) { pop(); continue; }
            }
            const half = t, thickness = 4;
            fill(72, 65, 73); rect(-half,-7,thickness,14); rect(half-thickness,-7,thickness,14);
            fill(146, 132, 121); rect(-half,-7,thickness,2); rect(half-thickness,-7,thickness,2);
            if (!door.locked && !door.combatGate?.closed) {
                const inward = door.entry.side === "N" || door.entry.side === "E" ? 1 : -1;
                for (const side of [-1,1]) {
                    push(); translate(side*(half-thickness),0);
                    rotate(-side*inward*progress*Math.PI/2);
                    const length = half-thickness;
                    const start = side === -1 ? 0 : -length;
                    fill(56, 39, 36); rect(start,-4,length,8);
                    fill(133, 91, 60); rect(start,-4,length,2);
                    fill(95, 63, 46);
                    for (let i=2;i<length-1;i+=5) rect(start+i,-2,1,6);
                    fill(184, 145, 85); rect(side===-1 ? length-4 : -length+2,-1,2,2);
                    pop();
                }
            }
            pop();
        }
        pop();
    }
}
