import { TownMap, townDestinations, clampToBox, spreadOut } from "../src/ui/townMap.js";

describe("Town map", function () {
    const town = {
        width: 3000, height: 2400,
        shops: [{ id: "merchant", x: 100, y: 100, w: 60, h: 170 },
            { id: "shrine", x: 300, y: 300, w: 100, h: 100 }],
        entrance: { x: 500, y: 0, w: 100, h: 40 }
    };

    it("marks the duck pond in the middle of its water", function () {
        const found = townDestinations({ ...town, critters: { ducks: 3,
            ponds: [{ x: 100, y: 100, rx: 50, ry: 40 }, { x: 180, y: 110, rx: 30, ry: 30 }] } });
        const pond = found.find(d => d.id === "ducks");
        expect(pond.icon).toBe("ui/waypoint-duck.png");
        expect([pond.x, pond.y]).toEqual([130, 100]);
        expect(townDestinations({ ...town, critters: { ducks: 0, ponds: [{ x: 1, y: 1, rx: 1, ry: 1 }] } })
            .some(d => d.id === "ducks")).toBe(false);
    });

    it("marks the fishing spot on the pond's south shore, with or without ducks", function () {
        const found = townDestinations({ ...town, critters: { ducks: 0,
            ponds: [{ x: 100, y: 100, rx: 50, ry: 40 }, { x: 180, y: 110, rx: 30, ry: 50 }] } });
        const spot = found.find(d => d.id === "fishing");
        expect(spot.icon).toBe("ui/waypoint-fishing.png");
        expect([spot.x, spot.y]).toEqual([180, 160]);
        expect(townDestinations(town).some(d => d.id === "fishing")).toBe(false);
    });

    it("spreads out icons stuck on the same edge so none overlap", function () {
        const box = { left: 10, top: 10, right: 200, bottom: 200 };
        const spots = [
            { x: 100, y: 10, inside: false },
            { x: 104, y: 10, inside: false },
            { x: 98, y: 10, inside: false },
            { x: 200, y: 50, inside: false },
            { x: 200, y: 52, inside: false }];
        spreadOut(spots, box, 20);
        for (let i = 0; i < spots.length; i++) {
            for (let j = i + 1; j < spots.length; j++) {
                const apart = Math.abs(spots[i].x - spots[j].x) >= 20 || Math.abs(spots[i].y - spots[j].y) >= 20;
                expect(apart).toBe(true);
            }
        }
        // Top-edge icons stay on the top edge; side icons stay on the side.
        expect(spots.slice(0, 3).every(s => s.y === 10)).toBe(true);
        expect(spots.slice(3).every(s => s.x === 200)).toBe(true);
    });

    it("never moves icons inside the map, even when they touch", function () {
        const spots = [{ x: 50, y: 50, inside: true }, { x: 60, y: 50, inside: true }];
        spreadOut(spots, { left: 0, top: 0, right: 100, bottom: 100 }, 20);
        expect(spots).toEqual([{ x: 50, y: 50, inside: true }, { x: 60, y: 50, inside: true }]);
    });

    it("puts a shop's icon on its map point when it has one", function () {
        const found = townDestinations({ ...town, shops: [{ id: "merchant", x: 100, y: 100, w: 60, h: 170, map: [400, 180] }] });
        expect([found[0].x, found[0].y]).toEqual([400, 180]);
    });

    it("gives the side stalls no map icon", function () {
        const found = townDestinations({ ...town, shops: [...town.shops,
            { id: "spoon", x: 0, y: 0, w: 10, h: 10 }, { id: "fork", x: 0, y: 0, w: 10, h: 10 },
            { id: "antivirus", x: 0, y: 0, w: 10, h: 10 }] });
        expect(found.map(d => d.id)).toEqual(["merchant", "shrine", "entrance"]);
    });

    it("leaves an icon alone when nothing is in its way", function () {
        const spots = [{ x: 50, y: 50, inside: true }];
        spreadOut(spots, { left: 0, top: 0, right: 100, bottom: 100 }, 20);
        expect(spots[0]).toEqual({ x: 50, y: 50, inside: true });
    });

    it("also marks the soda machine and the barrels when the town has them", function () {
        const found = townDestinations({ ...town,
            sodaMachine: { x: 100, y: 200, w: 16, h: 28 },
            barrels: [[300, 400], [300, 420]] });
        const soda = found.find(d => d.id === "soda");
        const barrels = found.find(d => d.id === "barrels");
        expect(soda.icon).toBe("ui/waypoint-soda.png");
        expect([soda.x, soda.y]).toEqual([108, 214]);
        expect(barrels.icon).toBe("ui/waypoint-barrel.png");
        expect([barrels.x, barrels.y]).toEqual([300, 410]);
    });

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
