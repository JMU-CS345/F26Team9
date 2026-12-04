import { Intro, INTRO_TIMES, fadeProgress, torchFlicker } from "../src/ui/intro.js";

/** Jasmine unit tests for the opening sequence's timeline and skipping. */
describe("Intro", function () {
    function runFor(intro, ms) {
        for (let t = 0; t < ms; t += 16) intro.update(16);
    }

    it("starts on the studio sting", function () {
        const intro = new Intro();
        expect(intro.phase).toBe("sting");
        expect(intro.done).toBeFalse();
    });

    it("moves from the sting to the opening to the title over time", function () {
        const intro = new Intro();
        runFor(intro, INTRO_TIMES.stingEnd + 50);
        expect(intro.phase).toBe("opening");
        runFor(intro, INTRO_TIMES.titleStart - INTRO_TIMES.stingEnd);
        expect(intro.phase).toBe("title");
    });

    it("waits on the title until a key is pressed", function () {
        const intro = new Intro();
        runFor(intro, 60000);
        expect(intro.phase).toBe("title");
        expect(intro.done).toBeFalse();
    });

    it("skips straight to the fully shown title on the first key", function () {
        const intro = new Intro();
        runFor(intro, 500);
        expect(intro.handleKey()).toBeTrue();
        expect(intro.time).toBe(INTRO_TIMES.titleReady);
        expect(intro.titleAlpha()).toBe(1);
        expect(intro.done).toBeFalse();
    });

    it("fades out and finishes after a key on the title", function () {
        const intro = new Intro();
        intro.handleKey();
        intro.handleKey();
        expect(intro.phase).toBe("leaving");
        runFor(intro, INTRO_TIMES.exit + 20);
        expect(intro.done).toBeTrue();
        expect(intro.phase).toBe("done");
    });

    it("ignores extra keys while fading out", function () {
        const intro = new Intro();
        intro.handleKey();
        intro.handleKey();
        expect(intro.handleKey()).toBeFalse();
    });

    it("does not jump ahead after a long pause between frames", function () {
        const intro = new Intro();
        intro.update(10000);
        expect(intro.phase).toBe("sting");
    });

    it("shows the lore lines one after another, then hides them all", function () {
        const intro = new Intro();
        intro.time = INTRO_TIMES.loreStart + 900;
        expect(intro.loreAlpha(0)).toBe(1);
        expect(intro.loreAlpha(1)).toBe(0);
        intro.time = INTRO_TIMES.loreStart + 2 * INTRO_TIMES.loreGap + 900;
        expect(intro.loreAlpha(2)).toBe(1);
        intro.time = INTRO_TIMES.loreEnd;
        expect(intro.loreAlpha(0)).toBe(0);
    });

    it("clamps fade progress between 0 and 1", function () {
        expect(fadeProgress(0, 100, 100)).toBe(0);
        expect(fadeProgress(150, 100, 100)).toBe(0.5);
        expect(fadeProgress(500, 100, 100)).toBe(1);
    });

    it("flickers the torchlight within a fixed range", function () {
        const values = [];
        for (let t = 0; t < 20000; t += 7) values.push(torchFlicker(t));
        expect(Math.min(...values)).toBeGreaterThan(0.6);
        expect(Math.max(...values)).toBeLessThanOrEqual(1);
        expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.2);
    });
});
