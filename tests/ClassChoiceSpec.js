import { ClassChoice } from "../src/ui/classChoice.js";

describe("Starting class selection", function () {
    it("defaults to Rock (Earth internally) and only confirms on Space", function () {
        const choice = new ClassChoice();
        expect(choice.handleKey("w")).toBe(null);
        expect(choice.handleKey("s")).toBe(null);
        expect(choice.handleKey("enter")).toBe(null);
        expect(choice.handleKey(" ")).toBe("Earth");
    });

    it("moves with A/D and stops at either end", function () {
        const choice = new ClassChoice();
        choice.handleKey("a");
        expect(choice.handleKey(" ")).toBe("Earth");
        choice.handleKey("d");
        expect(choice.handleKey(" ")).toBe("Mind");
        choice.handleKey("d");
        choice.handleKey("d");
        expect(choice.handleKey(" ")).toBe("Fire");
        choice.handleKey("a");
        expect(choice.handleKey(" ")).toBe("Mind");
    });
});
