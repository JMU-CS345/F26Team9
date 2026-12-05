import { Critters, Pond, Duck, BirdFlock, Cat, BIRD_SCARE_DISTANCE, BIRD_RETURN_DISTANCE,
    FEED_DISTANCE, CRUMBS_PER_TOSS } from "../src/world/critters.js";
import { TownCollider } from "../src/world/town.js";

describe("Town critters", function () {
    function seeded(seed = 7) {
        return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    }

    // A stand-in player whose feet are at (x, y).
    function playerAt(x, y) {
        return { getHitbox: () => ({ x: x - 7, y: y - 4, w: 14, h: 8 }) };
    }

    const farAway = playerAt(-5000, -5000);

    describe("ducks", function () {
        const pond = new Pond([{ x: 100, y: 100, rx: 60, ry: 40 }, { x: 170, y: 100, rx: 30, ry: 30 }]);

        it("only ever swim on the pond", function () {
            const duck = new Duck(pond, 0, seeded());
            for (let i = 0; i < 5000; i++) {
                duck.update(1, farAway);
                expect(pond.contains(duck.x, duck.y)).toBe(true);
            }
        });

        it("get around the pond and sometimes dive", function () {
            const duck = new Duck(pond, 1, seeded(3));
            const start = [duck.x, duck.y];
            let dived = false;
            let farthest = 0;
            for (let i = 0; i < 5000; i++) {
                duck.update(1, farAway);
                if (duck.diveFrames > 0) dived = true;
                farthest = Math.max(farthest, Math.hypot(duck.x - start[0], duck.y - start[1]));
            }
            expect(dived).toBe(true);
            expect(farthest).toBeGreaterThan(30);
        });

        it("paddle away from the player at the shore", function () {
            const duck = new Duck(pond, 0, seeded(11));
            duck.x = 60;
            duck.y = 100;
            duck.diveFrames = 0;
            const player = playerAt(40, 100);
            for (let i = 0; i < 120; i++) duck.update(1, player);
            expect(duck.x).toBeGreaterThan(80);
        });
    });

    describe("feeding the ducks", function () {
        const data = { ponds: [{ x: 100, y: 100, rx: 60, ry: 40 }], ducks: 3 };

        it("can only feed from dry land near the water", function () {
            const critters = new Critters(data, {}, seeded());
            expect(critters.canFeed(playerAt(100 - 60 - 20, 100))).toBe(true);
            expect(critters.canFeed(playerAt(100 - 60 - FEED_DISTANCE - 10, 100))).toBe(false);
            expect(new Critters({ ponds: data.ponds, ducks: 0 }).canFeed(playerAt(20, 100))).toBe(false);
        });

        it("can feed from anywhere along a lake bigger than where the ducks swim", function () {
            const lake = { ponds: data.ponds, ducks: 3, lake: [{ x: 100, y: 100, rx: 120, ry: 80 }] };
            const critters = new Critters(lake, {}, seeded());
            // Next to the lake's far edge, well away from the ducks' water.
            const player = playerAt(100 + 120 + 20, 100);
            expect(critters.canFeed(player)).toBe(true);
            expect(critters.canFeed(playerAt(100, 100 + 80 + FEED_DISTANCE + 10))).toBe(false);
            expect(critters.feed(player)).toBe(CRUMBS_PER_TOSS);
            const pond = new Pond(data.ponds);
            expect(critters.crumbs.every(c => pond.contains(c.x, c.y))).toBe(true);
        });

        it("throws crumbs onto the water near the player", function () {
            const critters = new Critters(data, {}, seeded());
            const pond = new Pond(data.ponds);
            expect(critters.feed(playerAt(25, 100))).toBe(CRUMBS_PER_TOSS);
            expect(critters.crumbs.length).toBe(CRUMBS_PER_TOSS);
            for (const crumb of critters.crumbs) {
                expect(pond.contains(crumb.x, crumb.y)).toBe(true);
                // On the near side of the pond.
                expect(crumb.x).toBeLessThan(100);
            }
            expect(critters.feed(playerAt(100, 300))).toBe(0);
        });

        it("ducks swim over, eat every crumb, and quack", function () {
            const critters = new Critters(data, {}, seeded(5));
            const player = playerAt(25, 100);
            critters.feed(player);
            let quacked = false;
            for (let i = 0; i < 2000 && critters.crumbs.length; i++) {
                critters.update(1, player, null);
                if (critters.ducks.some(d => d.quackFrames > 0)) quacked = true;
            }
            expect(critters.crumbs.length).toBe(0);
            expect(quacked).toBe(true);
        });

        it("does not let the pond fill up with bread", function () {
            const critters = new Critters(data, {}, seeded());
            const player = playerAt(25, 100);
            let total = 0;
            for (let i = 0; i < 20; i++) total += critters.feed(player);
            expect(total).toBeLessThanOrEqual(30);
            critters.reset();
            expect(critters.crumbs).toEqual([]);
        });
    });

    describe("birds", function () {
        it("peck around home until the player comes close, then fly off together", function () {
            const flock = new BirdFlock({ x: 300, y: 300, count: 4 }, seeded());
            for (let i = 0; i < 300; i++) flock.update(1, farAway);
            expect(flock.settled).toBe(true);
            for (const bird of flock.birds) expect(Math.hypot(bird.x - 300, bird.y - 300)).toBeLessThanOrEqual(flock.spread + 0.5);

            const player = playerAt(300 + BIRD_SCARE_DISTANCE - 20, 300);
            flock.update(1, player);
            expect(flock.birds.every(bird => bird.state === "flying")).toBe(true);
            for (let i = 0; i < 40; i++) flock.update(1, player);
            for (const bird of flock.birds) {
                expect(bird.x).toBeLessThan(300 + flock.spread); // Away from the player, on the right.
                expect(bird.height).toBeGreaterThan(0);
            }
        });

        it("come back only once the player has gone", function () {
            const flock = new BirdFlock({ x: 300, y: 300, count: 3 }, seeded(5));
            const nearby = playerAt(300 + BIRD_RETURN_DISTANCE - 20, 300);
            flock.update(1, playerAt(310, 300));
            for (let i = 0; i < 2000; i++) flock.update(1, nearby);
            expect(flock.birds.every(bird => bird.state === "away")).toBe(true);
            for (let i = 0; i < 400; i++) flock.update(1, farAway);
            expect(flock.settled).toBe(true);
        });
    });

    describe("the cat", function () {
        it("never walks into walls while roaming", function () {
            const cells = new Uint8Array(100 * 100);
            for (let row = 0; row < 100; row++) cells[row * 100 + 24] = 1; // wall at x = 120
            const walls = new TownCollider(cells, 100, 100, 5);
            const cat = new Cat({ x: 100, y: 100, wander: 60 }, seeded());
            let moved = false;
            for (let i = 0; i < 6000; i++) {
                cat.update(1, farAway, walls);
                expect(walls.overlaps(cat.hitboxAt(cat.x, cat.y))).toBe(false);
                if (Math.hypot(cat.x - 100, cat.y - 100) > 5) moved = true;
            }
            expect(moved).toBe(true);
        });

        it("stops to watch the player, and darts off if bumped", function () {
            const cat = new Cat({ x: 100, y: 100 }, seeded());
            cat.state = "walk";
            cat.target = { x: 140, y: 100 };
            cat.stateFrames = 600;
            cat.update(1, playerAt(140, 100));
            expect(cat.state).toBe("sit");

            cat.update(1, playerAt(110, 100));
            expect(cat.state).toBe("flee");
            for (let i = 0; i < 20; i++) cat.update(1, playerAt(110, 100));
            expect(cat.x).toBeLessThan(90);
        });
    });

    it("builds everything from town.json data and resets it", function () {
        const critters = new Critters({
            ponds: [{ x: 100, y: 100, rx: 40, ry: 30 }], ducks: 3,
            flocks: [{ x: 300, y: 300, count: 4 }, { x: 500, y: 300 }],
            cats: [{ x: 50, y: 50 }]
        }, {}, seeded());
        expect(critters.ducks.length).toBe(3);
        expect(critters.flocks.map(flock => flock.birds.length)).toEqual([4, 4]);
        expect(critters.cats.length).toBe(1);

        critters.update(1, playerAt(300, 300), null);
        expect(critters.flocks[0].settled).toBe(false);
        critters.reset();
        expect(critters.flocks[0].settled).toBe(true);
        expect([critters.cats[0].x, critters.cats[0].y]).toEqual([50, 50]);

        const all = () => true;
        expect(critters.groundDrawables(all).length).toBe(9);
        expect(new Critters().groundDrawables(all)).toEqual([]);
    });
});
