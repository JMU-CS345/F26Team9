import { gameSettings } from "../src/config/gameSettings.js";
import { XpDrop, splitXpDrops } from "../src/world/xpDrop.js";
import { Player } from "../src/entities/player.js";
import { Enemy } from "../src/entities/enemy.js";
import { SpellCaster } from "../src/combat/spellCaster.js";

describe("Enemy XP drops", function () {
    it("stays on the floor until the player walks close enough", function () {
        const player = new Player(0, 0);
        const drop = new XpDrop(100, 100);
        expect(drop.collect(player)).toBe(false);
        expect(player.stats.experience).toBe(0);
        player.x = 85;
        player.y = 85;
        expect(drop.collect(player)).toBe(true);
        expect(player.stats.experience).toBe(20);
    });
    it("can only be collected once", function () {
        const player = new Player(0, 0);
        const drop = new XpDrop(16, 16, 35);
        expect(drop.collect(player)).toBe(true);
        expect(drop.collect(player)).toBe(false);
        expect(player.stats.experience).toBe(35);
    });
    it("uses the existing XP bar and level-up rules", function () {
        const player = new Player(0, 0);
        const drop = new XpDrop(16, 16, 120);
        drop.collect(player);
        expect(player.stats.level).toBe(2);
        expect(player.stats.experience).toBe(20);
    });
    it("reports a fireball kill once and allows collecting its XP", function () {
        const player = new Player(0, 0);
        const enemy = new Enemy(90, 25, {}, { health: 2 });
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        const drops = [];
        spells.cast("fire_bolt", { x: 10, y: 30, size: 20, direction: "east" });
        for (let i = 0; i < 30; i++) {
            spells.update(1, 600, 400, [enemy], dead => {
                drops.push(new XpDrop(dead.x + dead.size / 2, dead.y + dead.size / 2));
            });
        }
        expect(enemy.health).toBe(0.5); // First hit should not kill the enemy.
        expect(drops.length).toBe(0);
        expect(spells.cast("fire_bolt", { x: 10, y: 30, size: 20, direction: "east" })).toBe(true);
        for (let i = 0; i < 20; i++) spells.update(1, 600, 400, [enemy], dead => {
            drops.push(new XpDrop(dead.x + dead.size / 2, dead.y + dead.size / 2));
        });
        expect(drops.length).toBe(1);
        expect(enemy.isAlive()).toBe(false);
        player.x = 85;
        player.y = 22;
        expect(drops[0].collect(player)).toBe(true);
        expect(player.stats.experience).toBe(20);
    });
    it("draws the XP pickup with visible pixel-art squares", function () {
        const drop = new XpDrop(50, 60);
        const previous = {};
        const squares = [];
        for (const name of ["push", "pop", "noStroke", "fill", "rect"]) {
            previous[name] = globalThis[name];
            globalThis[name] = (...args) => { if (name === "rect") squares.push(args); };
        }
        gameSettings.set("Drops & objects.xpSize", 12);
        try {
            drop.display();
            expect(squares).toEqual([[45, 55, 10, 10], [48, 58, 4, 4]]);
        } finally {
            gameSettings.reset("Drops & objects.xpSize");
            for (const name of Object.keys(previous)) globalThis[name] = previous[name];
        }
    });
    it("does not drop XP for a surviving enemy", function () {
        const enemy = new Enemy(90, 25);
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        let kills = 0;
        spells.cast("fire_bolt", { x: 10, y: 30, size: 20, direction: "east" });
        for (let i = 0; i < 20; i++) spells.update(1, 600, 400, [enemy], () => kills++);
        expect(kills).toBe(0);
        expect(enemy.health).toBe(1.5);
    });
});


describe("Split XP rewards and attraction", function () {
    const prefix = "Drops & objects.";
    it("splits the same integer reward among a random count within the configured range", function () {
        try {
            gameSettings.set(prefix + "xpMinCount", 2);
            gameSettings.set(prefix + "xpMaxCount", 4);
            const few = splitXpDrops(100, 100, 23, null, () => 0);
            const many = splitXpDrops(100, 100, 23, null, () => 0.99);
            expect(few.length).toBe(2);
            expect(many.length).toBe(4);
            for (const drops of [few, many]) {
                expect(drops.reduce((sum, drop) => sum + drop.amount, 0)).toBe(23);
                expect(drops.every(drop => drop.amount > 0)).toBe(true);
                expect(new Set(drops.map(drop => drop.x + "," + drop.y)).size).toBe(drops.length);
            }
        } finally { gameSettings.reset("Drops & objects"); }
    });

    it("handles small or zero rewards and reversed count bounds", function () {
        try {
            gameSettings.set(prefix + "xpMinCount", 8);
            gameSettings.set(prefix + "xpMaxCount", 3);
            expect(splitXpDrops(0, 0, 0).length).toBe(0);
            const drops = splitXpDrops(0, 0, 2);
            expect(drops.length).toBe(2);
            expect(drops.map(drop => drop.amount)).toEqual([1, 1]);
            expect(splitXpDrops(0, 0, 20, null, () => 0).length).toBe(3);
        } finally { gameSettings.reset("Drops & objects"); }
    });

    it("keeps pickups out of walls when scattering", function () {
        const walls = { castRay: () => 0, blocksPoint: () => false };
        const drops = splitXpDrops(50, 50, 20, walls);
        expect(drops.every(drop => drop.x === 50 && drop.y === 50)).toBe(true);
    });

    it("acquires within range, uses elapsed frame time, and keeps its target", function () {
        const player = new Player(0, 0);
        const x = player.size / 2;
        const near = new XpDrop(x + 70, x, 5);
        const far = new XpDrop(x + 200, x, 5);
        try {
            gameSettings.set(prefix + "xpAttractRadius", 100);
            gameSettings.set(prefix + "xpDriftSpeed", 2);
            expect(near.update(player, 2)).toBe(false);
            expect(near.x).toBeCloseTo(x + 65.93, 2);
            expect(far.update(player, 2)).toBe(false);
            expect(far.x).toBe(x + 200);
            gameSettings.set(prefix + "xpAttractRadius", 0);
            near.update(player, 2);
            expect(near.x).toBeLessThan(x + 62);
        } finally { gameSettings.reset("Drops & objects"); }
    });

    it("keeps drifting inside the player's body until it reaches the pickup radius", function () {
        const player = new Player(0, 0);
        const center = player.size / 2;
        const drop = new XpDrop(center + 12, center, 5);
        try {
            gameSettings.set(prefix + "xpRadius", 7);
            gameSettings.set(prefix + "xpAttractRadius", 90);
            gameSettings.set(prefix + "xpDriftSpeed", 2);
            expect(drop.update(player)).toBe(false);
            expect(drop.x).toBeCloseTo(center + 9.9825, 3);
            expect(drop.update(player)).toBe(false);
            expect(drop.x).toBeCloseTo(center + 7.93, 2);
            expect(player.stats.experience).toBe(0);
            expect(drop.update(player)).toBe(true);
            expect(drop.x).toBeCloseTo(center + 5.8425, 3);
            expect(player.stats.experience).toBe(5);
            expect(drop.update(player)).toBe(false);
        } finally { gameSettings.reset("Drops & objects"); }
    });

    it("does not attract or collect through a closed wall", function () {
        const player = new Player(0, 0);
        const drop = new XpDrop(player.size / 2 + 20, player.size / 2, 10);
        const walls = { castRay: () => 0 };
        const start = drop.x;
        expect(drop.update(player, 3, walls)).toBe(false);
        expect(drop.x).toBe(start);
        expect(player.stats.experience).toBe(0);
    });

    it("collects the complete reward exactly once as nearby orbs drift in", function () {
        const player = new Player(0, 0);
        const drops = splitXpDrops(player.size / 2 + 40, player.size / 2, 23, null, () => 0.5);
        for (let i = 0; i < 100; i++) for (const drop of drops) drop.update(player, 1);
        expect(drops.every(drop => drop.collected)).toBe(true);
        expect(player.stats.experience).toBe(23);
    });

    it("supports registry import, save, reset and safety bounds", function () {
        const before = gameSettings.snapshot();
        const data = {};
        const storage = { getItem: k => data[k] || null, setItem: (k,v) => { data[k] = v; } };
        try {
            gameSettings.set(prefix + "xpMaxCount", 200);
            expect(gameSettings.get(prefix + "xpMaxCount")).toBe(12);
            gameSettings.set(prefix + "xpDriftSpeed", 3.5);
            expect(gameSettings.save(storage)).toBe(true);
            gameSettings.reset(prefix + "xpDriftSpeed");
            expect(gameSettings.load(storage)).toBe(true);
            expect(gameSettings.get(prefix + "xpDriftSpeed")).toBe(3.5);
            expect(gameSettings.import({ [prefix + "xpMinCount"]: 5 })).toBe(true);
            expect(gameSettings.get(prefix + "xpMinCount")).toBe(5);
            gameSettings.reset(prefix + "xpMinCount");
            expect(gameSettings.get(prefix + "xpMinCount")).toBe(gameSettings.defaultValue(prefix + "xpMinCount"));
        } finally { gameSettings.import(before); }
    });
});
