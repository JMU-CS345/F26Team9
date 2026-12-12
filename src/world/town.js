import { sodaMachineBoxes } from "./sodaMachine.js";

/**
 * Hub level where the player starts, walks around, and
 * finds the dungeon entrance.
 */
export class Town {
    /**
     * @param {Object} data - Parsed town.json.
     * @param {Uint8Array|boolean[]} solidCells - One value per collision cell, row by row; truthy is solid.
     * @param {number} tileSize - Size of one world tile in world pixels.
     */
    constructor(data, solidCells, tileSize = 25) {
        this.width = data.width;
        this.height = data.height;
        // Same shape as a dungeon World, so the camera and movement code works unchanged.
        this.cols = Math.ceil(data.width / tileSize);
        this.rows = Math.ceil(data.height / tileSize);
        this.spawn = data.spawn;
        this.entrance = data.entrance;
        // Spots where the player can shop: {id, x, y, w, h, map}, where map is an
        // optional [x, y] for the town map's icon. See shopAt() and townDestinations().
        this.shops = data.shops || [];
        // Townsfolk: {type, name, x, y, wander}, with x and y where their feet start.
        this.villagers = data.villagers || [];
        // Ducks, birds, and cats: see Critters in critters.js.
        this.critters = data.critters || {};
        // The soda machine in the library: {x, y, w, h} of its art, or null. See sodaMachine.js.
        this.sodaMachine = data.sodaMachine || null;
        // Centers of the store's barrels, [x, y]. The town map marks these. See hidingBarrels.js.
        this.barrels = data.barrels || [];
        // Centers of the barrels around town, [x, y], outside the store.
        this.outdoorBarrels = data.outdoorBarrels || [];
        // Every barrel the player can hide in: the store's and the ones around town.
        this.hidingSpots = [...this.barrels, ...this.outdoorBarrels];
        // Out-of-the-way places villagers lose things, for side quests: {id, where, x, y}. See sideQuests.js.
        this.questSpots = data.questSpots || [];

        const cellSize = data.cellSize;
        // Lantern posts are thin and stand at the edges of streets; let the player walk past
        // them, behind or in front, instead of snagging on their bases.
        solidCells = Town.withoutLanternPosts(solidCells, Math.floor(data.width / cellSize),
            cellSize, (data.lanterns || []).filter(([, , kind]) => kind !== "f"));
        if (this.sodaMachine) {
            solidCells = Town.withSolidBox(solidCells, Math.floor(data.width / cellSize),
                cellSize, sodaMachineBoxes(this.sodaMachine).solid);
        }
        this.collider = new TownCollider(solidCells,
            Math.floor(data.width / cellSize), Math.floor(data.height / cellSize), cellSize);

        // Lantern posts and fires, out of sync so they do not flicker together and act natural.
        this.lanterns = (data.lanterns || []).map(([x, y, kind], i) => new Lantern(x, y, kind, i * 37));
    }

    /**
     * Marks every cell a box touches as solid, for props that are drawn on top
     * of the town art instead of being part of it.
     * @param {Uint8Array|boolean[]} cells - Collision cells, row by row; left unchanged.
     * @param {number} cols - Cells per row.
     * @param {number} cellSize - Size of one cell in world pixels.
     * @param {{x: number, y: number, w: number, h: number}} box - Solid area in world pixels.
     * @returns {Uint8Array} A copy of the cells with the box filled in.
     */
    static withSolidBox(cells, cols, cellSize, box) {
        const copy = Uint8Array.from(cells, cell => (cell ? 1 : 0));
        const rows = Math.floor(copy.length / cols);
        const left = Math.max(0, Math.floor(box.x / cellSize));
        const top = Math.max(0, Math.floor(box.y / cellSize));
        const right = Math.min(cols - 1, Math.ceil((box.x + box.w) / cellSize) - 1);
        const bottom = Math.min(rows - 1, Math.ceil((box.y + box.h) / cellSize) - 1);
        for (let row = top; row <= bottom; row++) {
            for (let col = left; col <= right; col++) copy[row * cols + col] = 1;
        }
        return copy;
    }

    /**
     * Clears the solid cells under each lantern post's base, so the post never blocks the player.
     * @param {Uint8Array|boolean[]} cells - Collision cells, row by row; left unchanged.
     * @param {number} cols - Cells per row.
     * @param {number} cellSize - Size of one cell in world pixels.
     * @param {number[][]} posts - Lantern flames as [x, y]; the post's base is just below.
     * @returns {Uint8Array} A copy of the cells with the post bases cleared.
     */
    static withoutLanternPosts(cells, cols, cellSize, posts) {
        const copy = Uint8Array.from(cells, cell => (cell ? 1 : 0));
        const rows = Math.floor(copy.length / cols);
        for (const [x, y] of posts) {
            const left = Math.max(0, Math.floor((x - 2) / cellSize));
            const right = Math.min(cols - 1, Math.floor((x + 2) / cellSize));
            const top = Math.max(0, Math.floor((y + Lantern.BASE_TOP) / cellSize));
            const bottom = Math.min(rows - 1, Math.floor((y + Lantern.BASE_BOTTOM) / cellSize));
            for (let row = top; row <= bottom; row++) {
                for (let col = left; col <= right; col++) copy[row * cols + col] = 0;
            }
        }
        return copy;
    }

    /**
     * Reads the collision mask image: dark pixels are solid.
     * @param {p5.Image} image - Loaded town_collision.png, one pixel per cell.
     * @returns {Uint8Array} 1 for solid cells, 0 for open ones, row by row.
     */
    static cellsFromImage(image) {
        image.loadPixels();
        const cells = new Uint8Array(image.width * image.height);
        for (let i = 0; i < cells.length; i++) {
            cells[i] = image.pixels[i * 4] < 128 ? 1 : 0;
        }
        return cells;
    }

    /**
     * Where the player stands, measured at the middle of their feet.
     * @param {Entity} player - Player to check.
     * @returns {number[]} [x, y] in world pixels.
     */
    static feet(player) {
        const box = player.getHitbox();
        return [box.x + box.w / 2, box.y + box.h / 2];
    }

    /**
     * @param {Entity} player - Player to check.
     * @returns {boolean} True if the player is standing on the dungeon stairs.
     */
    atEntrance(player) {
        const [x, y] = Town.feet(player);
        const e = this.entrance;
        return x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h;
    }

    /**
     * @param {Entity} player - Player to check.
     * @returns {string|null} ID of the shop the player is standing at
     *   ("merchant" for the market stall, "shrine" for the wishing fountain,
     *   "spoon" and "fork" for the utensil stalls, "antivirus" for the antivirus booth,
     *   "exchange" for the stock exchange), or null.
     */
    shopAt(player) {
        const [x, y] = Town.feet(player);
        const shop = this.shops.find(s => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
        return shop ? shop.id : null;
    }
}

/**
 * Solid areas of the town, stored as a grid of small square cells.
 * Has the same methods as WallCollider, so the player, spells, and projectiles
 * collide with the town exactly as they do with dungeon walls.
 */
export class TownCollider {
    /**
     * @param {Uint8Array|boolean[]} cells - One value per cell, row by row; truthy is solid.
     * @param {number} cols - Cells per row.
     * @param {number} rows - Number of rows.
     * @param {number} cellSize - Size of one cell in world pixels.
     * @param {number} tileSize - Size of one tile in the floor grid, in world pixels.
     * @param {number} roomNeeded - Size of the clear square a tile's center needs to count as floor.
     */
    constructor(cells, cols, rows, cellSize, tileSize = 10, roomNeeded = 20) {
        this.cells = cells;
        this.cols = cols;
        this.rows = rows;
        this.cellSize = cellSize;
        // Kept for WallCollider compatibility; the town has no vault gates.
        this.gates = [];

        // Like WallCollider's tileSize and world: a grid of floor tiles the light orb
        // pathfinds over. Tiles are small so it fits through gaps between buildings,
        // but a tile only counts as floor if a roomNeeded square around its center is
        // clear, so the orb can sit at any floor tile's center without touching anything.
        this.tileSize = tileSize;
        const tileCols = Math.ceil(cols * cellSize / tileSize);
        const tileRows = Math.ceil(rows * cellSize / tileSize);
        const floor = new Uint8Array(tileCols * tileRows);
        for (let row = 0; row < tileRows; row++) {
            for (let col = 0; col < tileCols; col++) {
                const box = {
                    x: (col + 0.5) * tileSize - roomNeeded / 2,
                    y: (row + 0.5) * tileSize - roomNeeded / 2,
                    w: roomNeeded,
                    h: roomNeeded
                };
                floor[row * tileCols + col] = !this.overlaps(box) ? 1 : 0;
            }
        }
        this.world = {
            cols: tileCols,
            rows: tileRows,
            isFloor: (col, row) => col >= 0 && row >= 0 && col < tileCols && row < tileRows
                && floor[row * tileCols + col] === 1
        };
    }

    /** Ignored: the town has no gates. Present so code written for WallCollider still works. */
    addGate(gate) {
        this.gates.push(gate);
    }

    /** @returns {boolean} Always false: the town has no gates. */
    gateBlocks() {
        return false;
    }

    /**
     * @param {number} col - Cell column.
     * @param {number} row - Cell row.
     * @returns {boolean} True if the cell is solid. Outside the map is open; movement is clamped to the map anyway.
     */
    isSolid(col, row) {
        if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return false;
        return Boolean(this.cells[row * this.cols + col]);
    }

    /**
     * Finds every solid cell that overlaps a box. Touching edges do not count.
     * @param {Object} box - {x, y, w, h} in world pixels.
     * @returns {Object[]} Overlapping solid cells as {x, y, w, h}.
     */
    hits(box) {
        return this.findHits(box, false);
    }

    /** True if any solid cell overlaps the box. */
    overlaps(box) {
        return this.findHits(box, true);
    }

    findHits(box, firstOnly) {
        const size = this.cellSize;
        const firstCol = Math.floor(box.x / size);
        const lastCol = Math.ceil((box.x + box.w) / size) - 1;
        const firstRow = Math.floor(box.y / size);
        const lastRow = Math.ceil((box.y + box.h) / size) - 1;

        const found = [];
        for (let row = firstRow; row <= lastRow; row++) {
            for (let col = firstCol; col <= lastCol; col++) {
                if (this.isSolid(col, row)) {
                    if (firstOnly) return true;
                    found.push({ x: col * size, y: row * size, w: size, h: size });
                }
            }
        }
        return firstOnly ? false : found;
    }

    /**
     * @param {number} x - World x-coordinate.
     * @param {number} y - World y-coordinate.
     * @returns {boolean} True if the point is inside a solid cell.
     */
    blocksPoint(x, y) {
        return this.isSolid(Math.floor(x / this.cellSize), Math.floor(y / this.cellSize));
    }

    /**
     * How far a straight line can travel before entering something solid.
     * @param {number} x - Start x-coordinate.
     * @param {number} y - Start y-coordinate.
     * @param {number[]} direction - Unit vector [dx, dy].
     * @param {number} maxDistance - Longest distance to check.
     * @returns {number} Distance to the first solid cell, or maxDistance if the line is clear.
     */
    castRay(x, y, direction, maxDistance) {
        const step = 2;
        for (let distance = 0; distance <= maxDistance; distance += step) {
            if (this.blocksPoint(x + direction[0] * distance, y + direction[1] * distance)) {
                return Math.max(0, distance - step);
            }
        }
        return maxDistance;
    }
}

/**
 * A lantern on a post, or an open fire, already painted into the town art.
 * It only adds a flickering light, so its display() draws nothing.
 * Works anywhere a Torch does (update, getLights, display).
 * A post is also redrawn over the player while they stand behind it: see TownRenderer.displayLanternPost().
 */
export class Lantern {
    // Rows of a post's base below its flame, in world pixels; the post stands on these.
    static BASE_TOP = 19;
    static BASE_BOTTOM = 24;

    static LIGHTS = {
        l: { radius: 75, color: [1.0, 0.78, 0.45] },   // lantern post
        f: { radius: 105, color: [1.0, 0.6, 0.25] }    // brazier, forge, or hearth
    };

    /**
     * @param {number} x - World x-coordinate of the flame.
     * @param {number} y - World y-coordinate of the flame.
     * @param {string} kind - "l" for a lantern, "f" for a fire.
     * @param {number} phase - Starting time offset, so lights do not flicker in sync.
     */
    constructor(x, y, kind = "l", phase = 0) {
        this.x = x;
        this.y = y;
        this.kind = Lantern.LIGHTS[kind] ? kind : "l";
        this.age = phase;
    }

    /**
     * Advances the flicker.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        this.age += frameScale;
    }

    /** @returns {Object[]} One light as {x, y, radius, color}, wavering slightly. */
    getLights() {
        const { radius, color } = Lantern.LIGHTS[this.kind];
        const flicker = 1 + 0.05 * Math.sin(this.age * 0.09) + 0.03 * Math.sin(this.age * 0.31);
        return [{ x: this.x, y: this.y, radius: radius * flicker, color }];
    }

    /** @returns {boolean} True for a lantern on a post, false for an open fire. */
    get isPost() {
        return this.kind === "l";
    }

    /** @returns {number} World y-coordinate where the post meets the ground, for depth sorting. */
    get footY() {
        return this.y + Lantern.BASE_BOTTOM;
    }

    /** Nothing to draw: the lantern is part of the town art. */
    display() {}
}
