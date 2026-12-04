import { LightingRenderer } from "../src/lighting/lightingRenderer.js";
import { MAX_LIGHTS } from "../src/lighting/shaders/lighting.js";

/** Jasmine unit tests for packing lights into shader uniforms. */
describe("LightingRenderer.packLights", function () {
    it("flattens positions, radii, and colors", function () {
        const packed = LightingRenderer.packLights([
            { x: 10, y: 20, radius: 30, color: [1, 0.5, 0.25] },
            { x: 40, y: 50, radius: 60, color: [0, 0, 1] }
        ]);
        expect(packed.count).toBe(2);
        expect(packed.positions.slice(0, 6)).toEqual([10, 20, 30, 40, 50, 60]);
        expect(packed.colors.slice(0, 6)).toEqual([1, 0.5, 0.25, 0, 0, 1]);
    });

    it("always returns arrays sized for the shader", function () {
        const packed = LightingRenderer.packLights([]);
        expect(packed.count).toBe(0);
        expect(packed.positions.length).toBe(MAX_LIGHTS * 3);
        expect(packed.colors.length).toBe(MAX_LIGHTS * 3);
        expect(packed.positions.every(v => v === 0)).toBe(true);
    });

    it("drops lights beyond the shader's limit", function () {
        const lights = [];
        for (let i = 0; i < MAX_LIGHTS + 5; i++) {
            lights.push({ x: i, y: i, radius: 10, color: [1, 1, 1] });
        }
        const packed = LightingRenderer.packLights(lights);
        expect(packed.count).toBe(MAX_LIGHTS);
        expect(packed.positions.length).toBe(MAX_LIGHTS * 3);
    });

    it("keeps the radius above zero so the shader never divides by zero", function () {
        const packed = LightingRenderer.packLights([{ x: 0, y: 0, radius: 0, color: [1, 1, 1] }]);
        expect(packed.positions[2]).toBe(1);
    });
});

/** Tests light selection without needing a canvas or WebGL context. */
describe("LightingRenderer.placeLights", function () {
    function renderer(dungeon = false) {
        const result = Object.create(LightingRenderer.prototype);
        result.layer = { width: 100, height: 100 };
        result.resolution = 0.5;
        result.tileSize = 25;
        result.gridSize = [8, 8];
        result.occlusion = dungeon ? {} : null;
        result.blocked = new Array(64).fill(false);
        return result;
    }

    function light(x, y, radius = 10, color = [1, 0.5, 0.2]) {
        return { x, y, radius, color };
    }

    it("keeps lights intersecting each edge, even when their centers are outside", function () {
        const lights = [light(-8, 50), light(108, 50), light(50, -8), light(50, 108)];
        expect(renderer().placeLights(lights, [0, 0], 1)).toEqual(lights);
    });

    it("rejects distant lights and circles missing a corner of the view", function () {
        const lights = [light(-100, 50), light(118, 118), light(50, 50)];
        expect(renderer().placeLights(lights, [0, 0], 1)).toEqual([lights[2]]);
    });

    it("keeps padding for the shadow blur, smooth upscaling and minimum radius", function () {
        const lights = [light(-17, 50), light(-8.5, 50, 0)];
        expect(renderer().placeLights(lights, [0, 0], 1)).toEqual(lights);
    });

    it("drops exactly zero-color lights without dropping faint lights", function () {
        const lights = [light(50, 50, 20, [0, 0, 0]), light(50, 50, 20, [0, 0, 0.00001])];
        expect(renderer().placeLights(lights, [0, 0], 1)).toEqual([lights[1]]);
    });

    it("fills freed slots with visible lights in input priority order", function () {
        const visible = Array.from({ length: MAX_LIGHTS + 5 }, (_, i) => light(i, 50));
        const lights = [light(-1000, 50), light(0, 0, 10, [0, 0, 0]), ...visible];
        expect(renderer().placeLights(lights, [0, 0], 1)).toEqual(visible.slice(0, MAX_LIGHTS));
    });

    it("keeps a wall light that moves into view at a non-unit zoom and scroll", function () {
        const result = renderer(true);
        // World tile (1,1) is blocked; its right neighbor is open.
        result.blocked[9] = true;
        const original = light(-18, 25, 5);
        // Screen origin = world (50,25); light world position = (41,37.5).
        const placed = result.placeLights([original], [100, 50], 2);
        expect(placed.length).toBe(1);
        expect(placed[0].x).toBe(1);
        expect(placed[0].y).toBe(25);
        expect(placed[0].shadows).toBe(true);
        expect(original).toEqual(light(-18, 25, 5));
    });

    it("rejects a conservatively retained light if it still misses the view after placement", function () {
        const result = renderer(true);
        const original = light(-25, 50, 5);
        expect(result.mayReachView(original, 1)).toBe(true);
        expect(result.placeLights([original], [100, 50], 1)).toEqual([]);
    });

    it("does not perform wall-radius checks for invisible or excess lights", function () {
        const result = renderer(true);
        const oldWallWithin = LightingRenderer.wallWithin;
        let calls = 0;
        LightingRenderer.wallWithin = (...args) => {
            calls++;
            return oldWallWithin(...args);
        };
        try {
            const visible = Array.from({ length: MAX_LIGHTS + 10 }, () => light(50, 50));
            const placed = result.placeLights([light(-1000, 50), ...visible], [50, 50], 1);
            expect(placed.length).toBe(MAX_LIGHTS);
            expect(calls).toBe(MAX_LIGHTS);
        } finally {
            LightingRenderer.wallWithin = oldWallWithin;
        }
    });

    it("limits only visible projectile lights, leaving slots for environmental lights", function () {
        const result = renderer();
        result.maxProjectileLights = 1;
        const distant = { ...light(-1000, 50), projectile: true };
        const bolt = { ...light(50, 50), projectile: true };
        const extra = { ...light(60, 50), projectile: true };
        const torch = light(70, 50);
        expect(result.placeLights([distant, bolt, extra, torch], [0, 0], 1)).toEqual([bolt, torch]);
    });

    it("does not trace shadows for a light with shadows disabled", function () {
        const result = renderer(true);
        const original = { ...light(45, 37.5), projectile: true, shadows: false };
        const oldWallWithin = LightingRenderer.wallWithin;
        LightingRenderer.wallWithin = () => { throw new Error("unexpected shadow check"); };
        try { expect(result.placeLights([original], [0, 0], 1)[0].shadows).toBe(false); }
        finally { LightingRenderer.wallWithin = oldWallWithin; }
    });

    it("uses current view dimensions after a resize", function () {
        const result = renderer();
        const original = light(150, 50);
        expect(result.placeLights([original], [0, 0], 1)).toEqual([]);
        result.layer.width = 200;
        expect(result.placeLights([original], [0, 0], 1)).toEqual([original]);
    });

    it("does not reuse dungeon occlusion after switching to town", function () {
        const result = renderer(true);
        result.blocked[9] = true;
        const original = light(45, 37.5);
        expect(result.placeLights([original], [0, 0], 1)[0].x).toBe(50.5);
        result.occlusion = null;
        expect(result.placeLights([original], [0, 0], 1)).toEqual([original]);
    });
});
