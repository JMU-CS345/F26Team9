import { arenaArtIndex } from "./floorBossRooms.js";
import { FLOOR, WALL, WALL_SHEET_COLS, WALL_ROWS_PER_MATERIAL } from "./worldGenerator.js";

/**
 * Draws a World's tile layers: floor first, then walls on top.
 * The world does not change while playing, so it is drawn once into an
 * offscreen image and that image is copied to the canvas each frame.
 * View only: reads the world but never changes it.
 */
export class WorldRenderer {
    // Size of one tile in the sprite sheets, in pixels.
    static SOURCE_TILE = 25;

    // Tiles per row in the floor sheet.
    static FLOOR_SHEET_COLS = 8;

    // Darkness (0-255) of the shadow a wall casts on the floor beside it, one
    // value per sheet pixel moving away from the wall. Front faces cast a longer
    // shadow than the thin tops of side walls, which makes the walls stand out.
    static FACE_SHADOW = [120, 95, 70, 50, 32, 18, 8];
    static SIDE_SHADOW = [90, 55, 28, 10];

    /**
     * @param {p5.Image} floorSheet - floor-tiles.png: one material per row.
     * @param {p5.Image} wallSheet - wall_tiles_final.png: 12 tiles per material.
     * @param {number} tileSize - Drawn size of one tile in pixels.
     */
    constructor(floorSheet, wallSheet, tileSize = WorldRenderer.SOURCE_TILE) {
        this.floorSheet = floorSheet;
        this.wallSheet = wallSheet;
        this.tileSize = tileSize;
        this.cache = null;
        this.chunks = [];
        this.cacheBytes = 0;
        this.x = 0;
        this.y = 0;
    }

    /**
     * Draws a world into the offscreen image. Call again whenever the world changes.
     * @param {World} world - World to draw.
     * @param {number} x - Canvas x-coordinate of the world's top-left corner.
     * @param {number} y - Canvas y-coordinate of the world's top-left corner.
     */
    build(world, x, y) {
        this.x = x;
        this.y = y;
        for (const chunk of this.chunks) chunk.graphics.remove();
        this.chunks = [];
        this.cache = null;
        this.cacheBytes = 0;

        const size = this.tileSize;
        const fullWidth = world.cols * size;
        const fullHeight = world.rows * size;
        // Large/elongated maps can exceed browser canvas or GPU texture limits.
        // Cache only nonempty chunks when the full buffer would exceed 16 MiB or 4096px.
        const chunkSize = fullWidth > 4096 || fullHeight > 4096 || fullWidth * fullHeight * 4 > 16 * 1024 * 1024
            ? 32 : Math.max(world.cols, world.rows);
        for (let top = 0; top < world.rows; top += chunkSize) {
            for (let left = 0; left < world.cols; left += chunkSize) {
                const right = Math.min(left + chunkSize, world.cols);
                const bottom = Math.min(top + chunkSize, world.rows);
                let hasTiles = false;
                for (let row = top; row < bottom && !hasTiles; row++) {
                    for (let col = left; col < right; col++) {
                        if (world.isFloor(col, row) || world.isWall(col, row)) { hasTiles = true; break; }
                    }
                }
                if (!hasTiles) continue;
                const w = (right - left) * size, h = (bottom - top) * size;
                this.cache = createGraphics(w, h);
                this.cache.pixelDensity(1);
                this.cache.noSmooth();
                this.cache.push();
                this.cache.translate(-left * size, -top * size);
                this.drawRegion(world, left, top, right, bottom);
                this.cache.pop();
                this.chunks.push({ graphics: this.cache, x: left * size, y: top * size, w, h });
                this.cacheBytes += w * h * 4;
            }
        }
    }

    /** Draw using world coordinates; the chunk's transform translates to local pixels. */
    drawRegion(world, left, top, right, bottom) {
        for (let row = top; row < bottom; row++) {
            for (let col = left; col < right; col++) {
                const floor = world.floor.get(col, row);
                if (floor !== FLOOR.EMPTY) {
                    const room=world.rooms?.[world.roomIds?.get(col,row)];
                    const index=room?.category==='Miniboss' ? arenaArtIndex(room.templateId) : -1;
                    const art=this.bossFloors?.[index];
                    if(art) {
                        this.cache.image(art,col*this.tileSize,row*this.tileSize,this.tileSize,this.tileSize);
                        const motif=this.bossMotifs?.[index];
                        const dx=col-room.x-room.focus[0]+1,dy=row-room.y-room.focus[1]+1;
                        if(motif&&dx>=0&&dx<3&&dy>=0&&dy<3) {
                            this.cache.image(motif,col*this.tileSize,row*this.tileSize,this.tileSize,this.tileSize,dx*25,dy*25,25,25);
                        }
                    }
                    else this.drawTile(this.floorSheet, WorldRenderer.FLOOR_SHEET_COLS, floor, col, row);
                    this.drawWallShadows(world, col, row);
                }
            }
        }
        for (let row = top; row < bottom; row++) {
            for (let col = left; col < right; col++) {
                const wall = world.walls.get(col, row);
                if (wall === WALL.NONE) continue;
                const materialOffset = (wall - 1) * WALL_ROWS_PER_MATERIAL * WALL_SHEET_COLS;
                for (const piece of world.wallPieces(col, row)) {
                    this.drawTile(this.wallSheet, WALL_SHEET_COLS, materialOffset + piece.index, col, row);
                }
            }
        }
    }

    /**
     * Darkens the edges of a floor tile that touch a wall, as if the wall casts a shadow.
     * @param {World} world - World being drawn.
     * @param {number} col - Column of the floor tile.
     * @param {number} row - Row of the floor tile.
     */
    drawWallShadows(world, col, row) {
        const size = this.tileSize;
        const unit = size / WorldRenderer.SOURCE_TILE;
        const left = col * size;
        const top = row * size;
        const g = this.cache;
        g.noStroke();

        const shade = (steps, band) => {
            steps.forEach((alpha, i) => {
                g.fill(0, alpha);
                band(i * unit, unit);
            });
        };
        // A wall above shows its front face, so it casts the longest shadow.
        if (world.isWall(col, row - 1)) {
            shade(WorldRenderer.FACE_SHADOW, (d, w) => g.rect(left, top + d, size, w));
        }
        if (world.isWall(col - 1, row)) {
            shade(WorldRenderer.SIDE_SHADOW, (d, w) => g.rect(left + d, top, w, size));
        }
        if (world.isWall(col + 1, row)) {
            shade(WorldRenderer.SIDE_SHADOW, (d, w) => g.rect(left + size - d - w, top, w, size));
        }
        if (world.isWall(col, row + 1)) {
            shade(WorldRenderer.SIDE_SHADOW, (d, w) => g.rect(left, top + size - d - w, size, w));
        }
    }

    /**
     * Copies one tile from a sheet into the offscreen image.
     * @param {p5.Image} sheet - Sprite sheet to copy from.
     * @param {number} sheetCols - Tiles per row in the sheet.
     * @param {number} index - Tile number in the sheet, read left to right.
     * @param {number} col - Tile column in the world.
     * @param {number} row - Tile row in the world.
     */
    drawTile(sheet, sheetCols, index, col, row) {
        const source = WorldRenderer.SOURCE_TILE;
        const sx = (index % sheetCols) * source;
        const sy = Math.floor(index / sheetCols) * source;
        this.cache.image(sheet, col * this.tileSize, row * this.tileSize,
            this.tileSize, this.tileSize, sx, sy, source, source);
    }

    /** Draws the world onto the canvas. */
    display(view = null) {
        for (const chunk of this.chunks) {
            const x = this.x + chunk.x, y = this.y + chunk.y;
            if (view && (x + chunk.w < view.left || x > view.right ||
                y + chunk.h < view.top || y > view.bottom)) continue;
            image(chunk.graphics, x, y);
        }
    }
}
