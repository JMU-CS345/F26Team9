import { EmoteWheel, EMOTES, EMOTE_FRAMES, slotForKeys } from "../src/ui/emoteWheel.js";

/** Jasmine unit tests for the hold-Q emote wheel. */
describe("Emote wheel", function () {
    const none = { w: false, a: false, s: false, d: false };

    it("maps WASD and diagonals to eight slots clockwise from up", function () {
        expect(slotForKeys(none)).toBe(-1);
        expect(slotForKeys({ ...none, w: true })).toBe(0);
        expect(slotForKeys({ ...none, w: true, d: true })).toBe(1);
        expect(slotForKeys({ ...none, d: true })).toBe(2);
        expect(slotForKeys({ ...none, s: true, d: true })).toBe(3);
        expect(slotForKeys({ ...none, s: true })).toBe(4);
        expect(slotForKeys({ ...none, s: true, a: true })).toBe(5);
        expect(slotForKeys({ ...none, a: true })).toBe(6);
        expect(slotForKeys({ ...none, w: true, a: true })).toBe(7);
    });

    it("lets opposite keys cancel out", function () {
        expect(slotForKeys({ w: true, a: false, s: true, d: false })).toBe(-1);
        expect(slotForKeys({ w: true, a: true, s: false, d: true })).toBe(0);
    });

    it("has one emote per slot", function () {
        expect(EMOTES.length).toBe(8);
    });

    it("plays the selected emote when Q is released", function () {
        const wheel = new EmoteWheel();
        wheel.open();
        wheel.steer({ ...none, d: true });
        expect(wheel.release()).toBe(EMOTES[2]);
        expect(wheel.isOpen).toBeFalse();
        expect(wheel.current).toBe(EMOTES[2]);
    });

    it("keeps the last direction after WASD is let go", function () {
        const wheel = new EmoteWheel();
        wheel.open();
        wheel.steer({ ...none, s: true });
        wheel.steer(none);
        expect(wheel.release()).toBe(EMOTES[4]);
    });

    it("stays on a diagonal when its keys are let go one at a time", function () {
        const wheel = new EmoteWheel();
        wheel.open();
        wheel.steer({ ...none, w: true, d: true });
        wheel.steer({ ...none, d: true });
        wheel.steer(none);
        expect(wheel.release()).toBe(EMOTES[1]);
    });

    it("switches when a new direction is pressed", function () {
        const wheel = new EmoteWheel();
        wheel.open();
        wheel.steer({ ...none, w: true });
        wheel.steer(none);
        wheel.steer({ ...none, a: true });
        expect(wheel.release()).toBe(EMOTES[6]);
    });

    it("does nothing when released with no selection", function () {
        const wheel = new EmoteWheel();
        wheel.open();
        expect(wheel.release()).toBeNull();
        expect(wheel.current).toBeNull();
    });

    it("ignores steering while closed", function () {
        const wheel = new EmoteWheel();
        wheel.steer({ ...none, w: true });
        expect(wheel.selected).toBe(-1);
    });

    it("shows the bubble for a while, then clears it", function () {
        const wheel = new EmoteWheel();
        wheel.play(EMOTES[0]);
        expect(wheel.visibility()).toBe(0);
        wheel.update(EMOTE_FRAMES / 2);
        expect(wheel.visibility()).toBe(1);
        wheel.update(EMOTE_FRAMES);
        expect(wheel.current).toBeNull();
    });
});
