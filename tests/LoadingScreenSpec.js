import { LoadingScreen, LOADING_TIPS } from "../src/ui/loadingScreen.js";

describe("Loading screen", function () {
    function screen(options = {}) {
        let built = 0;
        const s = new LoadingScreen({ kind: "dungeon", floor: 3, action: () => built++, random: () => 0, ...options });
        return { s, built: () => built };
    }

    it("shows one frame before building the new area, then builds it once", function () {
        const { s, built } = screen();
        expect(s.update(16)).toBe(false);
        expect(built()).toBe(0);
        s.update(16);
        expect(built()).toBe(1);
        expect(s.needsSnapshot()).toBe(true);
        s.update(16);
        expect(built()).toBe(1);
    });

    it("stays up for the minimum time, then fades out and finishes", function () {
        const { s } = screen();
        s.update(16); s.update(16);
        let done = false, ms = 0;
        while (!done && ms < 10000) { done = s.update(50); ms += 50; }
        expect(done).toBe(true);
        expect(ms).toBeGreaterThanOrEqual(LoadingScreen.MIN_MS - LoadingScreen.FADE_IN_MS);
    });

    it("can only be skipped once the area is built and a moment has passed", function () {
        const { s } = screen();
        s.update(16);
        s.skip();
        expect(s.endAt).toBe(LoadingScreen.MIN_MS);
        s.update(16);
        for (let i = 0; i < 6; i++) s.update(100);
        s.skip();
        expect(s.endAt).toBe(s.elapsed);
        let done = false;
        for (let i = 0; i < 20 && !done; i++) done = s.update(50);
        expect(done).toBe(true);
    });

    it("titles the screen for where the player is going", function () {
        expect(screen().s.title).toBe("Floor 3");
        expect(screen().s.label).toBe("DESCENDING TO");
        const town = screen({ kind: "town", label: "WAKING UP IN" }).s;
        expect(town.title).toBe("The Town");
        expect(town.label).toBe("WAKING UP IN");
        expect(LOADING_TIPS[town.tipIndex]).toBeDefined();
    });

    it("fills the progress bar as time passes", function () {
        const { s } = screen();
        s.update(16); s.update(16);
        const early = s.progress();
        s.update(1000);
        expect(s.progress()).toBeGreaterThan(early);
        expect(s.progress()).toBeLessThanOrEqual(1);
    });
});
