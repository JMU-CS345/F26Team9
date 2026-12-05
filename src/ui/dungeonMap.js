import { UI } from "./pixelUI.js";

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
    text(expanded ? "Full map  [M: shrink]" : "Map  [M: expand]",x+7,y+11);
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
        this.seen = new Set();
        this.expanded = false;
        this.pending = [];
        this.lastCol = null;
        this.lastRow = null;
        this.exploredCanvas = null;
    }

    reveal(col, row) {
        if (!this.world.isFloor(col,row)) return;
        const index = row * this.world.cols + col;
        if (this.seen.has(index)) return;
        this.seen.add(index);
        this.pending.push(index);
    }

    playerTile(player) {
        const box = player.getHitbox();
        return [(box.x + box.w/2)/this.t, (box.y + box.h/2)/this.t];
    }

    update(player) {
        const [px,py] = this.playerTile(player);
        const col = Math.floor(px), row = Math.floor(py);
        if (col === this.lastCol && row === this.lastRow) return;
        this.lastCol = col; this.lastRow = row;
        const id = this.world.roomIds.get(col,row);
        const room = this.world.rooms[id];
        if (room && !this.visited.has(id)) {
            this.visited.add(id);
            for (const [x,y] of room.floor) this.reveal(room.x+x,room.y+y);
            for (const door of room.doors.filter(d=>d.used)) {
                for (const [x,y] of door.tiles) this.reveal(room.x+x,room.y+y);
            }
        }
        // Reveal the corridor immediately around the feet, not the next room.
        if (!room) for (let y=row-1;y<=row+1;y++) for (let x=col-1;x<=col+1;x++) {
            if (this.world.roomIds.get(x,y) < 0) this.reveal(x,y);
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

    display(player, hallwayDoors, vaults, viewWidth, top, size, highlight) {
        if (size < 60 || !this.seen.size) return;
        this.cacheMaps();
        push();
        const {mapX, mapY, mapW, mapH} = drawMapPanel(viewWidth, top, size, this.expanded);
        const [px,py] = this.playerTile(player);
        const {scale,ox,oy} = this.mapView(px,py,mapX,mapY,mapW,mapH);
        const ctx = drawingContext;
        ctx.save(); ctx.beginPath(); ctx.rect(mapX,mapY,mapW,mapH); ctx.clip();
        ctx.imageSmoothingEnabled = false;
        this.drawMap(this.exploredCanvas,ctx,ox,oy,scale,mapX,mapY,mapW,mapH);
        if (highlight) {
            fill(255,188,65);
            for (const door of hallwayDoors?.doors ?? []) {
                const dx = ox+(door.x+door.w/2)/this.t*scale;
                const dy = oy+(door.y+door.h/2)/this.t*scale;
                if (dx < mapX || dx > mapX+mapW || dy < mapY || dy > mapY+mapH) continue;
                if (!door.gate.tiles.some(([c,r])=>this.seen.has(r*this.world.cols+c))) continue;
                const vault = door.locked ? vaults.find(v=>v.data.templateRoomId===door.room.id) : null;
                if (door.opened && !vault?.gate.closed) continue;
                const dw = Math.max(3,door.w/this.t*scale), dh = Math.max(3,door.h/this.t*scale);
                rect(dx-dw/2,dy-dh/2,dw,dh);
            }
        }
        const dot = Math.max(3,Math.min(6,scale*2));
        fill(90,220,255); rect(ox+px*scale-dot/2,oy+py*scale-dot/2,dot,dot);
        ctx.restore();
        pop();
    }
}
