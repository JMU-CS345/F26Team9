import { GameplayControls } from "../src/ui/gameplayControls.js";

describe("Gameplay controls popup", function () {
    it("starts closed and does not consume gameplay input", function () {
        const controls = new GameplayControls();
        expect(controls.isOpen).toBe(false);
        expect(controls.handleKey(" ")).toBe(false);
    });

    it("consumes other keys and repeated Space without closing", function () {
        const controls = new GameplayControls();
        controls.show();
        for (const key of ["w", "h", "q", "tab"]) {
            expect(controls.handleKey(key)).toBe(true);
            expect(controls.isOpen).toBe(true);
        }
        expect(controls.handleKey(" ", true)).toBe(true);
        expect(controls.isOpen).toBe(true);
    });

    it("consumes a fresh Space to close, then lets gameplay handle the next key", function () {
        const controls = new GameplayControls();
        controls.show();
        expect(controls.handleKey(" ")).toBe(true);
        expect(controls.isOpen).toBe(false);
        expect(controls.handleKey(" ")).toBe(false);
    });
});
