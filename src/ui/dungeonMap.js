import { drawArt } from "../rendering/spriteArt.js";
import { UI } from "./pixelUI.js";
import { keyBindings } from "../config/accessibility.js";

/**
 * Side length of the map panel in screen pixels, shared by the dungeon and town maps.
 * @param {boolean} expanded - True for the large map.
 * @param {number} viewWidth - Width of the gameplay area.
 * @param {number} viewHeight - Height of the gameplay area.
 * @param {number} top - Screen y of the panel's top edge.
 * @param {number} small - Requested size of the small map.
 * @param {number} large - Requested size of the large map.
 * @returns {number} Panel size, shrunk to fit the screen.
 */
export function mapPanelSize(expanded, viewWidth, viewHeight, top, small, large) {
    const requested = expanded ? large : small;
    return Math.max(0, Math.min(requested, viewWidth * 0.43, viewHeight - top - 145));
}

/**
 * Draws the map panel's frame, title, and dark background in the top-right corner.
 * Call inside push()/pop().
 * @returns {{mapX: number, mapY: number, mapW: number, mapH: number}} The area to draw the map in.
 */
export function drawMapPanel(viewWidth, top, size, expanded) {
    const x = viewWidth-size-12, y = top;
    const header = 23, pad = 6;
    fill(UI.panel); stroke(UI.edge); strokeWeight(1);
    rect(x,y,size,size);
    noStroke(); fill(255); textAlign(LEFT,CENTER); textSize(11);
    const mapKey = keyBindings.label("map");
    text(expanded ? "Full map  [" + mapKey + ": shrink]" : "Map  [" + mapKey + ": expand]",x+7,y+11);
    const mapX = x+pad, mapY = y+header, mapW = size-2*pad, mapH = size-header-pad;
    fill(12,14,20); rect(mapX,mapY,mapW,mapH);
    return {mapX, mapY, mapW, mapH};
}

/** Player-only exploration history, discarded when a new floor is generated. */
export class DungeonMap {
    constructor(world, tileSize) {
        this.world = world;
        this.t = tileSize;
        this.visited = new Set();
        this.revealedRooms = new Set();
        this.seen = new Set();
        this.expanded = false;
        this.pending = [];
        this.lastCol = null;
        this.lastRow = null;
        this.exploredCanvas = null;
        this.revealedCorridors = new Set();
    }

    revealAll() {
        this.knowledge=true;
        this.knowledgeCanvas=this.makeCanvas();
        const ctx=this.knowledgeCanvas.getContext("2d");ctx.fillStyle="#666a75";
        for(let y=0;y<this.world.rows;y++)for(let x=0;x<this.world.cols;x++)if(this.world.isFloor(x,y))ctx.fillRect(x,y,1,1);
        this.expanded=true;
    }
    reveal(col, row) {
        if (!this.world.isFloor(col,row)) return;
        const index = row * this.world.cols + col;
        if (this.seen.has(index)) return;
        this.seen.add(index);
        this.pending.push(index);
    }

    revealRoom(room) {
        if (!room || this.revealedRooms.has(room.id)) return;
        this.revealedRooms.add(room.id);
        for (const [x,y] of room.floor) this.reveal(room.x+x,room.y+y);
        for (const door of room.doors.filter(d=>d.used)) {
            for (const [x,y] of door.tiles) this.reveal(room.x+x,room.y+y);
        }
    }

    playerTile(player) {
        const box = player.getHitbox();
        return [(box.x + box.w/2)/this.t, (box.y + box.h/2)/this.t];
    }

    update(player, hallwayDoors, vaults = []) {
        const doors = hallwayDoors?.doors ?? [];
        for (const door of doors) {
            const route = door.corridor;
            if (!route || !door.opened || door.gate.closed || door.combatGate?.closed) continue;
            if (door.locked && vaults.some(v => v.data.templateRoomId === door.room.id && v.gate.closed)) continue;
            // Don't reveal remote doors initialized as open before the player sees them.
            if (!this.visited.has(door.room.id) && !door.gate.tiles.some(([x,y]) => this.seen.has(y*this.world.cols+x))) continue;
            // An open doorway reveals its own room even if the hallway is already known.
            this.revealRoom(door.room);
            if (this.revealedCorridors.has(route)) continue;
            this.revealedCorridors.add(route);
            for (const [x,y] of route.cells) this.reveal(x,y);
            for (const end of doors) if (end.corridor === route) {
                for (const [x,y] of end.gate.tiles) this.reveal(x,y);
            }
        }
        const [px,py] = this.playerTile(player);
        const col = Math.floor(px), row = Math.floor(py);
        if (col === this.lastCol && row === this.lastRow) return;
        this.lastCol = col; this.lastRow = row;
        const id = this.world.roomIds.get(col,row);
        const room = this.world.rooms[id];
        if (room && !this.visited.has(id)) {
            this.visited.add(id);
            this.revealRoom(room);
        }
        // Reveal the corridor immediately around the feet, not the next room.
        if (!room) {
            for (const corridor of this.world.corridors ?? []) {
                if (corridor.cells.some(([x,y])=>x===col&&y===row)) {
                    for (const [x,y] of corridor.cells) this.reveal(x,y);
                }
            }
            this.reveal(col,row);
        }
    }

    // One pixel per tile, independent of screen size. Native canvases are small
    // and don't add another p5 renderer or require drawing every room each frame.
    makeCanvas() {
        const canvas = document.createElement("canvas");
        canvas.width = this.world.cols;
        canvas.height = this.world.rows;
        return canvas;
    }

    cacheMaps() {
        if (!this.exploredCanvas) this.exploredCanvas = this.makeCanvas();
        if (this.pending.length) {
            const ctx = this.exploredCanvas.getContext("2d");
            ctx.fillStyle = "#c2b8a0";
            for (const index of this.pending) {
                ctx.fillRect(index % this.world.cols, Math.floor(index/this.world.cols), 1, 1);
            }
            this.pending.length = 0;
        }

    }

    panelSize(viewWidth, viewHeight, top, small, large) {
        return mapPanelSize(this.expanded, viewWidth, viewHeight, top, small, large);
    }

    mapView(px, py, x, y, w, h) {
        // The small map has a constant local zoom; the large map fits the entire floor.
        const scale = this.expanded ? Math.min(w/this.world.cols, h/this.world.rows) : Math.min(w,h)/24;
        const centerX = this.expanded ? this.world.cols/2 : px;
        const centerY = this.expanded ? this.world.rows/2 : py;
        return {scale, ox: x+w/2-centerX*scale, oy: y+h/2-centerY*scale};
    }

    // Crop before scaling so the local map never draws the entire dungeon at high zoom.
    drawMap(canvas, ctx, ox, oy, scale, x, y, w, h) {
        const left = Math.max(0, Math.floor((x-ox)/scale));
        const top = Math.max(0, Math.floor((y-oy)/scale));
        const right = Math.min(canvas.width, Math.ceil((x+w-ox)/scale));
        const bottom = Math.min(canvas.height, Math.ceil((y+h-oy)/scale));
        if (right <= left || bottom <= top) return;
        const sw = right-left, sh = bottom-top;
        ctx.drawImage(canvas,left,top,sw,sh,ox+left*scale,oy+top*scale,sw*scale,sh*scale);
    }

    display(player, hallwayDoors, vaults, viewWidth, top, size, highlight, chests = [], specialRooms = null) {
        if (size < 60 || !this.seen.size) return;
        this.cacheMaps();
        push();
        const {mapX, mapY, mapW, mapH} = drawMapPanel(viewWidth, top, size, this.expanded);
        const [px,py] = this.playerTile(player);
        const {scale,ox,oy} = this.mapView(px,py,mapX,mapY,mapW,mapH);
        const ctx = drawingContext;
        ctx.save(); ctx.beginPath(); ctx.rect(mapX,mapY,mapW,mapH); ctx.clip();
        ctx.imageSmoothingEnabled = false;
        if(this.knowledgeCanvas)this.drawMap(this.knowledgeCanvas,ctx,ox,oy,scale,mapX,mapY,mapW,mapH);
        this.drawMap(this.exploredCanvas,ctx,ox,oy,scale,mapX,mapY,mapW,mapH);
        {
            fill(255,188,65);
            for (const door of hallwayDoors?.doors ?? []) {
                const dx = ox+(door.x+door.w/2)/this.t*scale;
                const dy = oy+(door.y+door.h/2)/this.t*scale;
                if (dx < mapX || dx > mapX+mapW || dy < mapY || dy > mapY+mapH) continue;
                const linked = door.room && vaults.some(v=>v.data.templateRoomId===door.room.id && this.visited.has(v.data.roomIndex) && v.gate.closed);
                if (!linked && !door.gate.tiles.some(([c,r])=>this.seen.has(r*this.world.cols+c))) continue;
                const vault = door.locked && door.room ? vaults.find(v=>v.data.templateRoomId===door.room.id) : null;
                if (door.opened && !vault?.gate.closed && !door.combatGate?.closed) continue;
                if (linked) fill(185,130,255);
                else if (door.requiresBoss && door.bossUnlocked) fill(95,220,150);
                else if (door.room?.category === "Miniboss") fill(238,80,91);
                else fill(255,188,65);
                const dw = Math.max(3,door.w/this.t*scale), dh = Math.max(3,door.h/this.t*scale);
                rect(dx-dw/2,dy-dh/2,dw,dh);
            }
        }
        const iconSize = this.expanded ? 18 : 13;
        const icon = (path, x, y, cols = 1) => {
            const sx = ox+x/this.t*scale, sy = oy+y/this.t*scale;
            drawArt(path,0,0,cols,1,sx-iconSize/2,sy-iconSize/2,iconSize,iconSize);
        };
        const seenAt = (x,y) => this.seen.has(Math.floor(y/this.t)*this.world.cols+Math.floor(x/this.t));
        for (const chest of chests) if (!chest.opened && seenAt(chest.x,chest.y)) icon("standard/map-chest.png",chest.x,chest.y);
        if (specialRooms?.camp && !specialRooms.used && this.revealedRooms.has(specialRooms.camp.id)) {
            icon("standard/map-camp.png",...specialRooms.center(specialRooms.camp));
        }
        const boss = this.world.rooms.find(room => room.category === "Miniboss");
        if (boss && this.revealedRooms.has(boss.id)) icon("standard/map-boss.png",(boss.x+boss.focus[0]+.5)*this.t,(boss.y+boss.focus[1]+.5)*this.t);
        if (specialRooms?.exit && specialRooms.unlocked && (this.revealedRooms.has(specialRooms.exit.id) || this.revealedRooms.has(boss?.id))) {
            icon("standard/map-exit.png",...specialRooms.center(specialRooms.exit));
        }
        const dot = Math.max(3,Math.min(6,scale*2));
        fill(90,220,255); rect(ox+px*scale-dot/2,oy+py*scale-dot/2,dot,dot);
        ctx.restore();
        pop();
    }
}
