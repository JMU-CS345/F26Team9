import { SodaMachine, BubbleStorm, sodaMachineBoxes } from "../src/world/sodaMachine.js";
import { SodaAd, SODA_AD, adUrl } from "../src/ui/sodaAd.js";
import { Town } from "../src/world/town.js";

describe("Soda machine", function () {
    const spot = { x: 100, y: 50, w: 16, h: 28 };
    const feetAt = (x, y) => ({ getHitbox: () => ({ x: x - 7, y: y - 4, w: 14, h: 8 }) });

    it("is solid in the body and usable from just in front", function () {
        const { solid, use } = sodaMachineBoxes(spot);
        expect(solid.y).toBeGreaterThan(spot.y);
        expect(solid.y + solid.h).toBeLessThan(spot.y + spot.h);
        expect(use.y).toBeLessThan(solid.y + solid.h);
        expect(use.y + use.h).toBeGreaterThan(spot.y + spot.h);
    });

    it("knows when the player is standing in front of it", function () {
        const machine = new SodaMachine(spot);
        expect(machine.isNear(feetAt(108, 86))).toBe(true);
        expect(machine.isNear(feetAt(108, 130))).toBe(false);
        expect(machine.isNear(feetAt(160, 86))).toBe(false);
    });

    it("makes its body solid in the town without changing the original cells", function () {
        const data = { width: 200, height: 100, cellSize: 5, spawn: [5, 5],
            entrance: { x: 0, y: 0, w: 1, h: 1 }, sodaMachine: spot };
        const cells = new Uint8Array(40 * 20);
        const town = new Town(data, cells);
        expect(town.sodaMachine).toEqual(spot);
        expect(town.collider.blocksPoint(108, 65)).toBe(true);
        expect(town.collider.blocksPoint(108, 90)).toBe(false);
        expect(cells.every(cell => cell === 0)).toBe(true);
    });

    it("leaves towns without a soda machine alone", function () {
        const data = { width: 30, height: 30, cellSize: 5, spawn: [5, 5],
            entrance: { x: 0, y: 0, w: 1, h: 1 } };
        const town = new Town(data, new Uint8Array(36));
        expect(town.sodaMachine).toBeNull();
        expect(town.collider.blocksPoint(12, 12)).toBe(false);
    });

    it("fills a box of cells as solid", function () {
        const cells = Town.withSolidBox(new Uint8Array(16), 4, 5, { x: 5, y: 5, w: 6, h: 4 });
        expect(Array.from(cells)).toEqual([
            0, 0, 0, 0,
            0, 1, 1, 0,
            0, 0, 0, 0,
            0, 0, 0, 0]);
    });
});

describe("Bubble storm", function () {
    it("makes bubbles around the player that rise, pop, and disappear", function () {
        const storm = new BubbleStorm(() => 0.5);
        expect(storm.active).toBe(false);
        storm.start();
        storm.update(1, 100, 100);
        expect(storm.bubbles.length).toBe(1);
        const bubble = storm.bubbles[0];
        storm.update(1, 100, 100);
        expect(bubble.y).toBeLessThan(100);
        expect(storm.active).toBe(true);
        for (let i = 0; i < 400; i++) storm.update(1, 100, 100);
        expect(storm.bubbles.length).toBe(0);
        expect(storm.active).toBe(false);
    });

    it("stops making bubbles when the storm runs out", function () {
        const storm = new BubbleStorm(() => 0.5);
        storm.start();
        for (let i = 0; i < BubbleStorm.FRAMES; i++) storm.update(1, 0, 0);
        const made = storm.bubbles.length;
        storm.update(1, 0, 0);
        expect(storm.bubbles.length).toBeLessThanOrEqual(made);
        expect(storm.framesLeft).toBe(0);
    });

    it("clears every bubble at once", function () {
        const storm = new BubbleStorm(() => 0.5);
        storm.start();
        storm.update(3, 0, 0);
        storm.clear();
        expect(storm.active).toBe(false);
    });
});

describe("Soda commercial", function () {
    function fakeFrame() {
        const frame = { removed: false, style: {}, remove() { this.removed = true; } };
        return { frame, make: url => { frame.url = url; return frame; } };
    }

    it("plays the video through YouTube's embedded player", function () {
        expect(adUrl("abc")).toContain("youtube-nocookie.com/embed/abc");
        expect(adUrl("abc")).toContain("autoplay=1");
        const { frame, make } = fakeFrame();
        new SodaAd(SODA_AD, make);
        expect(frame.url).toBe(adUrl(SODA_AD.videoId));
    });

    it("cannot be skipped until the countdown ends", function () {
        const { frame, make } = fakeFrame();
        const ad = new SodaAd({ videoId: "x", skipAfter: 5, maxSeconds: 60 }, make);
        expect(ad.skipIn).toBe(5);
        expect(ad.handleKey(" ")).toBe(false);
        expect(ad.handleClick()).toBe(false);
        ad.update(60 * 5);
        expect(ad.canSkip).toBe(true);
        expect(ad.handleKey("w")).toBe(false);
        expect(ad.handleKey(" ")).toBe(true);
        expect(frame.removed).toBe(true);
    });

    it("closes by itself if the video runs too long", function () {
        const { frame, make } = fakeFrame();
        const ad = new SodaAd({ videoId: "x", skipAfter: 5, maxSeconds: 10 }, make);
        expect(ad.update(60 * 9)).toBe(false);
        expect(ad.update(60)).toBe(true);
        expect(frame.removed).toBe(true);
    });

    it("fits a 16:9 screen inside the TV on small and large windows", function () {
        const ad = new SodaAd(SODA_AD, () => null);
        for (const [w, h] of [[1280, 800], [640, 400], [3000, 2000]]) {
            const { tv, video } = ad.layout(w, h);
            expect(Math.abs(video.w / video.h - 16 / 9)).toBeLessThan(0.05);
            expect(video.w).toBeLessThanOrEqual(SodaAd.MAX_WIDTH);
            expect(tv.x).toBeGreaterThanOrEqual(0);
            expect(tv.y).toBeGreaterThanOrEqual(0);
            expect(tv.x + tv.w).toBeLessThanOrEqual(w);
            expect(tv.y + tv.h).toBeLessThanOrEqual(h);
        }
    });
});
