import { HidingBarrels, BARREL_LINES, POP_OUT_LINES } from "../src/world/hidingBarrels.js";

describe("Hiding barrels", function () {
    function player(fx, fy) {
        // A 32 px player whose 14x8 feet box is centered at (fx, fy).
        return {
            x: fx - 16, y: fy - 26, stopped: false,
            getHitbox() { return { x: this.x + 9, y: this.y + 22, w: 14, h: 8 }; },
            stop() { this.stopped = true; }
        };
    }
    function villager(x, y) {
        return { feet: [x, y], speech: null, said: [], say(text) { this.said.push(text); this.speech = { text }; } };
    }

    it("finds the closest barrel within reach of the player's feet", function () {
        const barrels = new HidingBarrels([[100, 100], [100, 115]]);
        expect(barrels.nearest(player(110, 113))).toBe(1);
        expect(barrels.nearest(player(110, 101))).toBe(0);
        expect(barrels.nearest(player(200, 200))).toBe(-1);
    });

    it("hides the player and puts them back where they were", function () {
        const barrels = new HidingBarrels([[100, 100]]);
        const p = player(110, 105);
        expect(barrels.hide(p, 0)).toBe(true);
        expect(barrels.isHidden).toBe(true);
        expect(p.stopped).toBe(true);
        expect(barrels.hide(p, 0)).toBe(false);
        p.x += 50;
        barrels.popOut(p);
        expect(barrels.isHidden).toBe(false);
        expect(p.x).toBe(110 - 16);
        expect(barrels.popping).not.toBeNull();
    });

    it("wiggles only while a movement key is held, then settles", function () {
        const barrels = new HidingBarrels([[100, 100]]);
        barrels.hide(player(110, 105), 0);
        barrels.update(1, false, []);
        expect(barrels.wiggle).toBe(0);
        barrels.update(1, true, []);
        expect(barrels.wiggle).toBe(HidingBarrels.WIGGLE_FRAMES);
        for (let i = 0; i < 20; i++) barrels.update(1, false, []);
        expect(barrels.wiggle).toBe(0);
    });

    it("makes nearby villagers comment on the wiggling barrel, once in a while", function () {
        const barrels = new HidingBarrels([[100, 100]], () => 0);
        const near = villager(150, 120);
        const far = villager(600, 600);
        barrels.update(1, true, [near, far]);
        expect(near.said).toEqual([]);
        barrels.hide(player(110, 105), 0);
        barrels.update(1, true, [near, far]);
        expect(near.said).toEqual([BARREL_LINES[0]]);
        expect(far.said).toEqual([]);
        near.speech = null;
        barrels.update(1, true, [near]);
        expect(near.said.length).toBe(1);
        for (let i = 0; i < HidingBarrels.NOTICE_COOLDOWN; i++) barrels.update(1, false, [near]);
        barrels.update(1, true, [near]);
        expect(near.said.length).toBe(2);
    });

    it("sends the nearest villager in range over to look, one at a time", function () {
        const barrels = new HidingBarrels([[100, 100]], () => 0);
        const visitor = (x, y) => ({ ...villager(x, y), visit: null, calls: [],
            investigate(fx, fy, look, line) { this.calls.push([fx, fy, look, line]); this.visit = { phase: "going" }; return true; } });
        const close = visitor(400, 100);
        const closer = visitor(300, 100);
        const tooFar = visitor(900, 900);
        barrels.hide(player(110, 105), 0);
        barrels.update(1, true, [close, closer, tooFar]);
        expect(closer.calls).toEqual([[100 + HidingBarrels.LOOK_OFFSET, 100, [100, 100], BARREL_LINES[0]]]);
        expect(close.calls).toEqual([]);
        expect(tooFar.calls).toEqual([]);
        // Nobody else is sent while the first one is on the way.
        for (let i = 0; i < HidingBarrels.SUMMON_COOLDOWN + 5; i++) barrels.update(1, true, [close, closer]);
        expect(close.calls).toEqual([]);
        // A villager on the way does not talk before arriving.
        expect(closer.said).toEqual([]);
    });

    it("gives nearby villagers a fright when the player pops out", function () {
        const barrels = new HidingBarrels([[100, 100]], () => 0);
        const near = villager(140, 100);
        const far = villager(600, 600);
        const p = player(110, 105);
        barrels.hide(p, 0);
        barrels.popOut(p, [near, far]);
        expect(near.said).toEqual([POP_OUT_LINES[0]]);
        expect(far.said).toEqual([]);
    });

    it("lets go of everything on reset", function () {
        const barrels = new HidingBarrels([[100, 100]]);
        barrels.hide(player(110, 105), 0);
        barrels.reset();
        expect(barrels.isHidden).toBe(false);
        expect(barrels.popping).toBeNull();
    });
});
