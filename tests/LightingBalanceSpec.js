import { ambientColor, tuneLight } from "../src/config/lightingSettings.js";
import { LightingRenderer } from "../src/lighting/lightingRenderer.js";
import { gameSettings } from "../src/config/gameSettings.js";

describe("Lighting balance", () => {
    it("preserves colors and scales ambient for each area independently", () => {
        gameSettings.set("Lighting.ambient", 1);
        gameSettings.set("Lighting.dungeonAmbient", 1);
        gameSettings.set("Lighting.townAmbient", 0.5);
        try {
            expect(ambientColor([0.2, 0.3, 0.4], false)).toEqual([0.2, 0.3, 0.4]);
            expect(ambientColor([0.2, 0.4, 0.6], true)).toEqual([0.1, 0.2, 0.3]);
            expect(ambientColor([0.2, 0.4, 0.6], false)).toEqual([0.2, 0.4, 0.6]);
        } finally { gameSettings.reset("Lighting"); }
    });
    it("scales radius and brightness without changing the original light", () => {
        const light = { x: 1, y: 2, radius: 10, color: [1, 0.5, 0.25] };
        expect(tuneLight(light, 2, 0.5)).toEqual({ x: 1, y: 2, radius: 5, color: [2, 1, 0.5] });
        expect(light.radius).toBe(10);
    });
    it("honors a zero light cap and records capacity skips", () => {
        const renderer = Object.create(LightingRenderer.prototype);
        Object.assign(renderer, { maxLights: 0, gridSize: [1, 1] });
        expect(renderer.placeLights([{ x: 0, y: 0, radius: 10, color: [1, 1, 1] }], [0, 0], 1, true)).toEqual([]);
        expect(renderer.diagnostics.skipped).toBe(1);
    });
});
