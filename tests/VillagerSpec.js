import { Villager, VILLAGER_LINES, VILLAGER_PATIENCE, nearbyVillager } from "../src/entities/villager.js";
import { TownCollider } from "../src/world/town.js";
import { Projectile, LightningStrike } from "../src/combat/spellEffects.js";
import { useItem, PotionGlow } from "../src/combat/itemEffects.js";

describe("Villagers", function () {
    // Always 0.5, so wandering and line choices are repeatable.
    const steady = () => 0.5;

    function villager(type = "farmer", extra = {}) {
        return new Villager({ type, name: "Test " + type, x: 100, y: 100, wander: 60, ...extra }, {}, steady);
    }

    function playerAt(x, y) {
        return { x, y, size: 32, getHitbox() { return { x: this.x + 9, y: this.y + 22, w: 14, h: 8 }; } };
    }

    it("starts with its feet on its spot", function () {
        const v = villager();
        expect(v.feet).toEqual([100, 100]);
    });

    it("never dies, however hard it is hit", function () {
        const v = villager();
        for (let i = 0; i < 20; i++) v.takeDamage(999, { spell: "fire_bolt" });
        expect(v.isAlive()).toBe(true);
    });

    it("reacts differently to each spell", function () {
        const cases = { fire_bolt: "burning", ice_shard: "frozen", mind_spike: "dazed",
            stone_shot: "stunned", lightning: "shocked", fire_bomb: "stunned" };
        for (const [spell, state] of Object.entries(cases)) {
            const v = villager();
            v.takeDamage(1, { spell, x: 0, y: 0, dx: 1, dy: 0 });
            expect(v.state).withContext(spell).toBe(state);
            expect(VILLAGER_LINES.farmer[spell]).withContext(spell).toContain(v.speech.text);
        }
    });

    it("treats an unknown hit as a plain hit", function () {
        const v = villager();
        v.takeDamage(1);
        expect(v.state).toBe("stunned");
        expect(v.speech.text).toBe("Hey!");
    });

    it("stays put while frozen", function () {
        const v = villager();
        v.takeDamage(1, { spell: "ice_shard" });
        const [x, y] = [v.x, v.y];
        for (let i = 0; i < 100; i++) v.update(1);
        expect([v.x, v.y]).toEqual([x, y]);
        expect(v.state).toBe("frozen");
        for (let i = 0; i < 100; i++) v.update(1);
        expect(v.state).toBeNull();
    });

    it("is knocked back along a stone shot", function () {
        const v = villager();
        v.takeDamage(2, { spell: "stone_shot", dx: 1, dy: 0 });
        const x = v.x;
        for (let i = 0; i < 20; i++) v.update(1);
        expect(v.x).toBeGreaterThan(x + 10);
    });

    it("is blown away from a fire bomb and stops at walls", function () {
        // A wall 20 px to the right of the villager's feet.
        const cells = new Uint8Array(100 * 100);
        for (let row = 0; row < 100; row++) cells[row * 100 + 24] = 1;
        const walls = new TownCollider(cells, 100, 100, 5);
        const v = villager();
        v.takeDamage(3, { spell: "fire_bomb", x: v.x, y: v.y + v.size / 2 });
        for (let i = 0; i < 40; i++) v.update(1, walls);
        expect(walls.overlaps(v.getHitbox())).toBe(false);
        expect(v.getHitbox().x + v.getHitbox().w).toBeLessThanOrEqual(120);
        expect(v.sootFrames).toBeGreaterThan(0);
    });

    it("runs around while burning", function () {
        const v = villager();
        v.takeDamage(1, { spell: "fire_bolt" });
        const [x, y] = [v.x, v.y];
        for (let i = 0; i < 30; i++) v.update(1);
        expect(Math.hypot(v.x - x, v.y - y)).toBeGreaterThan(20);
        expect(v.getLights().length).toBe(1);
    });

    it("loses patience after repeated hits: guards chase, others flee", function () {
        const player = playerAt(200, 84);
        const guard = villager("guard");
        const baker = villager("baker");
        for (let i = 0; i < VILLAGER_PATIENCE; i++) {
            guard.takeDamage(1, { spell: "hit" });
            baker.takeDamage(1, { spell: "hit" });
        }
        expect(guard.temper).toBeGreaterThan(0);
        expect(VILLAGER_LINES.guard.fed_up).toContain(guard.speech.text);
        const startGuard = guard.playerDistance.call(Object.assign(guard, { player }));
        const startBaker = baker.playerDistance.call(Object.assign(baker, { player }));
        for (let i = 0; i < 40; i++) {
            guard.update(1, null, player);
            baker.update(1, null, player);
        }
        expect(guard.playerDistance()).toBeLessThan(startGuard);
        expect(baker.playerDistance()).toBeGreaterThan(startBaker);
    });

    it("cycles through its lines when talked to, facing the player", function () {
        const v = villager("elder");
        const player = playerAt(v.x, v.y - 30);
        const said = VILLAGER_LINES.elder.talk.map(() => v.talkTo(player));
        expect(said).toEqual(VILLAGER_LINES.elder.talk);
        expect(v.direction).toBe("north");
        expect(v.talkTo(player)).toBe(VILLAGER_LINES.elder.talk[0]);
    });

    it("finds only villagers within talking range", function () {
        const near = villager();
        const far = villager("guard", { x: 400 });
        const player = playerAt(near.x + 10, near.y);
        expect(nearbyVillager([far, near], player)).toBe(near);
        expect(nearbyVillager([far], player)).toBeNull();
    });

    it("wanders near home without walking into walls", function () {
        const cells = new Uint8Array(100 * 100);
        for (let col = 0; col < 100; col++) cells[25 * 100 + col] = 1; // wall at y = 125
        const walls = new TownCollider(cells, 100, 100, 5);
        let seed = 1;
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const v = new Villager({ type: "farmer", x: 100, y: 100, wander: 60 }, {}, random);
        let moved = false;
        for (let i = 0; i < 2000; i++) {
            v.update(1, walls);
            expect(walls.overlaps(v.getHitbox())).toBe(false);
            if (Math.hypot(v.feet[0] - 100, v.feet[1] - 100) > 5) moved = true;
        }
        expect(moved).toBe(true);
        expect(Math.hypot(v.x - v.home.x, v.y - v.home.y)).toBeLessThanOrEqual(61);
    });

    it("walks around a wall to look at something, says a line, then goes home", function () {
        // A wall across the map at y = 200, with a gap from x = 350 to 400.
        const cells = new Uint8Array(100 * 100);
        for (let col = 0; col < 100; col++) if (col < 70 || col >= 80) cells[40 * 100 + col] = 1;
        const walls = new TownCollider(cells, 100, 100, 5);
        const v = villager();
        v.update(1, walls);
        expect(v.investigate(100, 300, [80, 300], "...that barrel just moved.")).toBe(true);
        expect(v.isVisiting).toBe(true);
        expect(v.investigate(100, 300, [80, 300], "again")).toBe(false);
        let looked = false;
        for (let i = 0; i < 4000 && v.isVisiting; i++) {
            v.update(1, walls);
            expect(walls.overlaps(v.getHitbox())).toBe(false);
            if (v.visit?.phase === "looking" && !looked) {
                looked = true;
                expect(Math.hypot(v.feet[0] - 100, v.feet[1] - 300)).toBeLessThan(2);
                expect(v.speech.text).toBe("...that barrel just moved.");
                expect(v.direction).toContain("west");
            }
        }
        expect(looked).toBe(true);
        expect(v.isVisiting).toBe(false);
        expect(Math.hypot(v.x - v.home.x, v.y - v.home.y)).toBeLessThan(2);
    });

    it("does not set off to look at something it cannot reach", function () {
        const cells = new Uint8Array(100 * 100);
        for (let col = 0; col < 100; col++) cells[40 * 100 + col] = 1;
        const walls = new TownCollider(cells, 100, 100, 5);
        const v = villager();
        v.update(1, walls);
        expect(v.investigate(100, 300, [80, 300], "hm")).toBe(false);
        expect(v.isVisiting).toBe(false);
    });

    it("is hit by projectiles, which say which spell they are", function () {
        const v = villager();
        const bolt = new Projectile(v.x - 20, v.y + 16, [1, 0], { speed: 8, range: 200, damage: 1 });
        bolt.spell = "ice_shard";
        for (let i = 0; i < 10 && !v.state; i++) bolt.update(1, 1000, 1000, null, [v]);
        expect(v.state).toBe("frozen");
        expect(bolt.exploding).toBe(true);
    });

    it("is shocked by lightning", function () {
        const v = villager();
        const strike = new LightningStrike(v.x - 40, v.y + 16, v.x + 60, v.y + 16, null, 2);
        strike.update(1, 1000, 1000, null, [v]);
        expect(v.state).toBe("shocked");
    });

    it("is caught by fire bombs", function () {
        const v = villager();
        const player = Object.assign(playerAt(v.x + 20, v.y), { stats: {} });
        const inventory = { has: () => true, consume() {} };
        const result = useItem("fire_bomb", { player, inventory, enemies: [v] });
        expect(result.used).toBe(true);
        expect(v.state).toBe("stunned");
        expect(v.knockX).toBeLessThan(0);
    });

    it("cheers at a heal spell and looks at a potion nearby, once each", function () {
        const v = villager();
        const heal = { spell: "heal_spell", center: [v.x + 30, v.y + 16] };
        v.noticeEffects([heal]);
        expect(v.state).toBe("healed");
        v.reaction = null;
        v.noticeEffects([heal]);
        expect(v.state).toBeNull();

        const player = playerAt(v.x + 40, v.y);
        v.noticeEffects([new PotionGlow(player, [110, 255, 140])]);
        expect(v.state).toBe("curious");
        expect(v.direction).toBe("east");

        const far = villager("guard", { x: 900 });
        far.noticeEffects([heal, new PotionGlow(player, [110, 255, 140])]);
        expect(far.state).toBeNull();
    });

    it("goes back home, calm, when reset", function () {
        const v = villager();
        v.takeDamage(1, { spell: "fire_bolt" });
        for (let i = 0; i < 30; i++) v.update(1);
        v.reset();
        expect(v.feet).toEqual([100, 100]);
        expect(v.state).toBeNull();
        expect(v.sootFrames).toBe(0);
    });
});
