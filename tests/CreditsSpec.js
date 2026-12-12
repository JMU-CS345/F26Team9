import { Credits, CREDITS_ART, CREDIT_USERNAMES } from "../src/ui/credits.js";

describe("End credits", function () {
    it("credits every team member's GitHub username", function () {
        expect(CREDIT_USERNAMES).toEqual(["KevinScafe", "mcrouton", "lukem570", "adefender3"]);
    });

    it("uses only PNG artwork", function () {
        for (const path of Object.values(CREDITS_ART)) expect(path).toMatch(/\.png$/);
    });

    it("scrolls only after the fade to black", function () {
        const credits = new Credits();
        credits.update(Credits.FADE_FRAMES);
        expect(credits.scroll).toBe(0);
        credits.update(10);
        expect(credits.scroll).toBeCloseTo(10 * Credits.SCROLL_SPEED);
    });

    it("shrinks the credits on narrow screens but never enlarges them", function () {
        expect(Credits.scale(1600)).toBe(1);
        expect(Credits.scale(400)).toBeLessThan(1);
    });

    it("finishes once the credits have scrolled off the screen", function () {
        const credits = new Credits();
        expect(credits.finished(800, 600)).toBeFalse();
        credits.update(Credits.FADE_FRAMES + 2000 / Credits.SCROLL_SPEED);
        expect(credits.finished(800, 600)).toBeTrue();
    });

    it("ignores skips until the input delay passes", function () {
        const credits = new Credits();
        expect(credits.handleKey(" ")).toBeFalse();
        expect(credits.handleClick()).toBeFalse();
        credits.update(Credits.INPUT_DELAY);
        expect(credits.handleKey("w")).toBeFalse();
        expect(credits.handleKey("enter")).toBeTrue();
        expect(credits.finished(800, 600)).toBeTrue();
    });
});
