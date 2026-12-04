import { TownWaypoints, townDestinations, clampToScreen, WAYPOINT_INSET } from "../src/ui/townWaypoints.js";
import { Camera } from "../src/rendering/camera.js";

describe("Town waypoints", function () {
    const town = {
        shops: [{ id: "merchant", x: 100, y: 100, w: 60, h: 170 },
            { id: "shrine", x: 300, y: 300, w: 100, h: 100 }],
        entrance: { x: 500, y: 0, w: 100, h: 40 }
    };

    it("points to the fountain, the market stall, and the dungeon stairs", function () {
        const found = townDestinations(town);
        expect(found.map(d => d.id)).toEqual(["merchant", "shrine", "entrance"]);
        expect(found.map(d => d.icon)).toEqual(["ui/waypoint-stall.png",
            "ui/waypoint-fountain.png", "ui/waypoint-stairs.png"]);
        expect(found[2].x).toBe(550);
        expect(found[2].y).toBe(20);
        expect(found[0].y).toBe(185);
    });

    it("leaves points that are already on screen alone", function () {
        const box = { left: 10, top: 10, right: 110, bottom: 110 };
        expect(clampToScreen(40, 70, box)).toEqual(jasmine.objectContaining({ x: 40, y: 70, inside: true }));
    });

    it("moves off-screen points to the edge in the same direction", function () {
        const box = { left: 0, top: 0, right: 200, bottom: 100 };
        const right = clampToScreen(1100, 50, box);
        expect(right.inside).toBe(false);
        expect(right.x).toBeCloseTo(200);
        expect(right.y).toBeCloseTo(50);
        const corner = clampToScreen(-900, -450, box);
        expect(corner.x).toBeCloseTo(0);
        expect(corner.y).toBeCloseTo(0);
        const above = clampToScreen(100, -1000, box);
        expect(above.x).toBeCloseTo(100);
        expect(above.y).toBeCloseTo(0);
    });

    function setup() {
        const camera = new Camera(2);
        camera.setView(800, 600);
        camera.setBounds(3000, 3000);
        camera.snapTo(330, 330);
        return { camera, waypoints: new TownWaypoints(town) };
    }

    it("keeps every marker inside the screen, even far-away ones", function () {
        const { camera, waypoints } = setup();
        camera.snapTo(2500, 2500);
        waypoints.update(camera, 800, 600, [2500, 2500], 1);
        for (const m of waypoints.markers) {
            expect(m.inside).toBe(false);
            expect(m.sx).toBeGreaterThanOrEqual(WAYPOINT_INSET.left - 0.001);
            expect(m.sx).toBeLessThanOrEqual(800 - WAYPOINT_INSET.right + 0.001);
            expect(m.sy).toBeGreaterThanOrEqual(WAYPOINT_INSET.top - 0.001);
            expect(m.sy).toBeLessThanOrEqual(600 - WAYPOINT_INSET.bottom + 0.001);
        }
    });

    it("glides toward a destination that comes into view instead of jumping", function () {
        const { camera, waypoints } = setup();
        camera.snapTo(2500, 2500);
        waypoints.update(camera, 800, 600, [2500, 2500], 1);
        const shrine = waypoints.markers.find(m => m.id === "shrine");
        const before = [shrine.sx, shrine.sy];
        camera.snapTo(350, 350);
        waypoints.update(camera, 800, 600, [0, 0], 1);
        const [tx, ty] = camera.toScreen(shrine.x, shrine.y);
        expect(shrine.inside).toBe(true);
        expect(Math.hypot(shrine.sx - tx, shrine.sy - TownWaypoints.HOVER - ty))
            .toBeLessThan(Math.hypot(before[0] - tx, before[1] - TownWaypoints.HOVER - ty));
        expect(shrine.sx).not.toBeCloseTo(tx);
        for (let i = 0; i < 120; i++) waypoints.update(camera, 800, 600, [0, 0], 1);
        expect(shrine.sx).toBeCloseTo(tx, 1);
        expect(shrine.sy).toBeCloseTo(ty - TownWaypoints.HOVER, 1);
        expect(shrine.angle).toBeCloseTo(Math.PI / 2, 2);
    });

    it("fades out the marker for the place the player is standing at", function () {
        const { camera, waypoints } = setup();
        for (let i = 0; i < 120; i++) waypoints.update(camera, 800, 600, [350, 350], 1);
        const byId = id => waypoints.markers.find(m => m.id === id);
        expect(byId("shrine").alpha).toBeLessThan(0.05);
        expect(byId("merchant").alpha).toBeGreaterThan(0.95);
    });
});

describe("Town waypoint spacing", function () {
    it("pushes markers that would overlap apart, staying in the allowed area", function () {
        const box = { left: 0, top: 0, right: 400, bottom: 300 };
        const points = [{ x: 200, y: 0 }, { x: 200, y: 0 }, { x: 210, y: 0 }];
        TownWaypoints.spread(points, box);
        for (let i = 0; i < points.length; i++) {
            expect(points[i].y).toBeGreaterThanOrEqual(0);
            for (let j = i + 1; j < points.length; j++) {
                expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y))
                    .toBeGreaterThanOrEqual(TownWaypoints.SPACING - 0.5);
            }
        }
    });
});
