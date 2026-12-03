import { FloorChoice } from "../src/ui/floorChoice.js";

describe("Floor transition choice", function () {
    it("defaults to continuing and confirms only on a confirmation key", function () {
        const choice = new FloorChoice(2);
        expect(choice.options[0].label).toBe("Continue to dungeon level 3");
        expect(choice.handleKey("q")).toBeNull();
        expect(choice.handleKey(" ")).toBe(FloorChoice.CONTINUE);
    });

    it("wraps selection in both directions", function () {
        const choice = new FloorChoice(2);
        expect(choice.handleKey("w")).toBeNull();
        expect(choice.handleKey("enter")).toBe(FloorChoice.TOWN);
        choice.handleKey("arrowdown");
        expect(choice.handleKey("enter")).toBe(FloorChoice.CONTINUE);
    });

    it("keeps clickable options aligned after viewport resize", function () {
        const choice = new FloorChoice(2);
        for (const [w, h] of [[800, 600], [1920, 1080]]) {
            const { buttons } = choice.layout(w, h);
            buttons.forEach((button, i) => {
                expect(choice.optionAt(button.x + button.w / 2,
                    button.y + button.h / 2, w, h)).toBe(i);
            });
            expect(choice.optionAt(0, 0, w, h)).toBe(-1);
        }
    });
});
