import { Town, TownCollider, Lantern } from "../src/world/town.js";

describe("Town collision and entrance", function () {
    function collider() {
        const cells = new Uint8Array(36);
        cells[2 * 6 + 2] = 1;
        return new TownCollider(cells, 6, 6, 5);
    }

    it("decodes dark mask pixels as solid", function () {
        const image = { width: 2, height: 1, loadPixels() {},
            pixels: [0, 0, 0, 255, 255, 255, 255, 255] };
        expect(Array.from(Town.cellsFromImage(image))).toEqual([1, 0]);
    });

    it("preserves strict edge overlap and half-open point bounds", function () {
        const walls = collider();
        expect(walls.hits({ x: 5, y: 10, w: 5, h: 5 })).toEqual([]);
        expect(walls.hits({ x: 6, y: 10, w: 5, h: 5 }))
            .toEqual([{ x: 10, y: 10, w: 5, h: 5 }]);
        expect(walls.blocksPoint(10, 10)).toBe(true);
        expect(walls.blocksPoint(15, 10)).toBe(false);
        expect(walls.blocksPoint(-1, 10)).toBe(false);
    });

    it("stops rays at the first solid cell", function () {
        const walls = collider();
        expect(walls.castRay(0, 12, [1, 0], 30)).toBe(8);
        expect(walls.castRay(0, 2, [1, 0], 30)).toBe(30);
    });

    it("checks entrance using the center of the player's feet", function () {
        const data = { width: 30, height: 30, cellSize: 5, spawn: [5, 5],
            entrance: { x: 10, y: 10, w: 5, h: 5 } };
        const town = new Town(data, new Uint8Array(36));
        const player = { getHitbox: () => ({ x: 8, y: 10, w: 4, h: 4 }) };
        expect(town.atEntrance(player)).toBe(true);
        player.getHitbox = () => ({ x: 6, y: 10, w: 4, h: 4 });
        expect(town.atEntrance(player)).toBe(false);
    });

    it("reports which shop the player is standing at", function () {
        const data = { width: 30, height: 30, cellSize: 5, spawn: [5, 5],
            entrance: { x: 0, y: 0, w: 1, h: 1 },
            shops: [{ id: "merchant", x: 10, y: 10, w: 5, h: 5 }] };
        const town = new Town(data, new Uint8Array(36));
        const player = { getHitbox: () => ({ x: 10, y: 10, w: 4, h: 4 }) };
        expect(town.shopAt(player)).toBe("merchant");
        player.getHitbox = () => ({ x: 20, y: 20, w: 4, h: 4 });
        expect(town.shopAt(player)).toBeNull();
    });

    it("lets the player walk past lantern posts but not fires", function () {
        // A 10x10 grid of 5px cells, solid under a post's base at (25, 10) and a fire's at (25, 20).
        const cells = new Uint8Array(100);
        const baseRow = y => Math.floor((y + 21) / 5);
        cells[baseRow(10) * 10 + 5] = 1;
        cells[baseRow(20) * 10 + 5] = 1;
        cells[0] = 1;
        const data = { width: 50, height: 50, cellSize: 5, spawn: [0, 0],
            entrance: { x: 0, y: 0, w: 1, h: 1 }, lanterns: [[25, 10, "l"], [25, 20, "f"]] };
        const town = new Town(data, cells);
        expect(town.collider.isSolid(5, baseRow(10))).toBe(false);
        expect(town.collider.isSolid(5, baseRow(20))).toBe(true);
        expect(town.collider.isSolid(0, 0)).toBe(true);
    });

    it("lets the player hide in every barrel, but only maps the store's", function () {
        const data = { width: 30, height: 30, cellSize: 5, spawn: [5, 5],
            entrance: { x: 0, y: 0, w: 1, h: 1 },
            barrels: [[10, 10]], outdoorBarrels: [[20, 20], [25, 5]] };
        const town = new Town(data, new Uint8Array(36));
        expect(town.barrels).toEqual([[10, 10]]);
        expect(town.hidingSpots).toEqual([[10, 10], [20, 20], [25, 5]]);
    });

    it("sorts lantern posts by where they meet the ground", function () {
        const post = new Lantern(100, 200, "l");
        expect(post.isPost).toBe(true);
        expect(post.footY).toBe(200 + Lantern.BASE_BOTTOM);
        expect(new Lantern(100, 200, "f").isPost).toBe(false);
    });
});
