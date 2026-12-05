import { TownMap, townDestinations, clampToBox } from "../src/ui/townMap.js";

describe("Town map", function () {
    const town = {
        width: 3000, height: 2400,
        shops: [{ id: "merchant", x: 100, y: 100, w: 60, h: 170 },
            { id: "shrine", x: 300, y: 300, w: 100, h: 100 }],
        entrance: { x: 500, y: 0, w: 100, h: 40 }
    };

    it("marks the fountain, the market stall, and the dungeon stairs", function () {
        const found = townDestinations(town);
        expect(found.map(d => d.id)).toEqual(["merchant", "shrine", "entrance"]);
        expect(found.map(d => d.icon)).toEqual(["ui/waypoint-stall.png",
            "ui/waypoint-fountain.png", "ui/waypoint-stairs.png"]);
        expect(found[2].x).toBe(550);
        expect(found[2].y).toBe(20);
        expect(found[0].y).toBe(185);
    });

    it("leaves icons inside the map alone and pins the rest to its edge", function () {
        const box = { left: 0, top: 0, right: 200, bottom: 100 };
        expect(clampToBox(40, 70, box)).toEqual({ x: 40, y: 70, inside: true });
        const right = clampToBox(1100, 50, box);
        expect(right.inside).toBe(false);
        expect(right.x).toBeCloseTo(200);
        expect(right.y).toBeCloseTo(50);
        const above = clampToBox(100, -1000, box);
        expect(above.x).toBeCloseTo(100);
        expect(above.y).toBeCloseTo(0);
    });

    it("centers the small map on the player and fits the whole town when expanded", function () {
        const map = new TownMap(town, null);
        const x = 10, y = 20, w = 160, h = 140, px = 300, py = 240;
        const local = map.mapView(px, py, x, y, w, h);
        expect(local.ox + px * local.scale).toBeCloseTo(x + w / 2, 8);
        expect(local.oy + py * local.scale).toBeCloseTo(y + h / 2, 8);
        expect(map.mapView(1, 1, x, y, w, h).scale).toBe(local.scale);
        map.expanded = true;
        const full = map.mapView(px, py, x, y, w, h);
        expect(full.ox).toBeGreaterThanOrEqual(x);
        expect(full.oy).toBeGreaterThanOrEqual(y);
        expect(full.ox + map.cols * full.scale).toBeLessThanOrEqual(x + w + 1e-9);
        expect(full.oy + map.rows * full.scale).toBeLessThanOrEqual(y + h + 1e-9);
    });

    it("measures the map in whole cells of the town", function () {
        const map = new TownMap(town, null);
        expect(map.cols).toBe(3000 / TownMap.CELL);
        expect(map.rows).toBe(2400 / TownMap.CELL);
    });
});
