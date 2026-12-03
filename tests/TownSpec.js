import { Town, TownCollider } from "../src/world/town.js";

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
});
