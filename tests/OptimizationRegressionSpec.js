import { Blast, PotionGlow } from "../src/combat/itemEffects.js";
import { loadArt, drawArt } from "../src/rendering/spriteArt.js";
import { SPELLS } from "../src/combat/spellCaster.js";
import { Projectile } from "../src/combat/spellEffects.js";
import { WallCollider } from "../src/world/wallCollider.js";
import { World, FLOOR, WALL } from "../src/world/worldGenerator.js";

describe("Optimization regression contracts", function () {
    it("preserves each projectile's speed, range, cooldown, cost and damage", function () {
        const expected = {
            fire_bolt: [7, 520, 30, 8, 1.5],
            ice_shard: [8, 460, 30, 8, 1],
            mind_spike: [9, 520, 36, 12, 2],
            stone_shot: [5, 340, 40, 8, 3]
        };
        for (const [id, values] of Object.entries(expected)) {
            const spell = SPELLS[id];
            const shot = spell.create({}, 100, 100, [1, 0], {});
            expect([shot.style.speed, shot.style.range, spell.cooldown,
                spell.manaCost, shot.style.damage]).toEqual(values);
        }
    });

    it("samples a thin wall even with a three-tick projectile step", function () {
        const shot = SPELLS.fire_bolt.create({}, 100, 100, [1, 0], {});
        const samples = [];
        const walls = { blocksPoint: (x, y) => {
            samples.push([x, y]);
            return x >= 110 && x < 112;
        } };
        shot.update(3, 1000, 1000, walls);
        expect(shot.exploding).toBe(true);
        expect(shot.x).toBeLessThan(112);
        for (let i = 1; i < samples.length; i++) {
            expect(Math.hypot(samples[i][0] - samples[i - 1][0],
                samples[i][1] - samples[i - 1][1])).toBeLessThanOrEqual(2.000001);
        }
    });

    it("keeps static wall geometry separate from live gate state", function () {
        const world = new World(4, 4);
        world.floor.set(1, 1, FLOOR.BRICK);
        world.walls.set(2, 1, WALL.STONE);
        const walls = new WallCollider(world, 25);
        const original = walls.solidRects(2, 1);
        const gate = { tiles: [[2, 1]], closed: true };
        walls.addGate(gate);
        expect(walls.solidRects(2, 1)).toEqual([{ x: 50, y: 25, w: 25, h: 25 }]);
        gate.closed = false;
        expect(walls.solidRects(2, 1)).toEqual(original);
        gate.closed = true;
        expect(walls.blocksPoint(74, 49)).toBe(true);
    });

    it("preserves the logical travel and impact durations", function () {
        expect(Projectile.TRAVEL_COUNT * Projectile.FRAME_TIME).toBe(48);
        expect(Projectile.EXPLODE_COUNT * Projectile.FRAME_TIME).toBe(36);
        const shot = SPELLS.fire_bolt.create({}, 100, 100, [1, 0], {});
        shot.update(1, 1000, 1000, { blocksPoint: () => true });
        for (let i = 0; i < 35; i++) shot.update(1, 1000, 1000);
        expect(shot.done).toBe(false);
        shot.update(1, 1000, 1000);
        expect(shot.done).toBe(true);
    });
});

describe("Cached collision geometry", function () {
    it("caches empty tiles and invalidates after tile edits", function () {
        const world = new World(4, 4);
        const walls = new WallCollider(world, 25);
        expect(walls.solidRects(2, 1)).toEqual([]);
        world.floor.set(1, 1, FLOOR.BRICK);
        world.walls.set(2, 1, WALL.STONE);
        const result = walls.solidRects(2, 1);
        expect(result.length).toBeGreaterThan(0);
        result[0].x = -1000;
        expect(walls.solidRects(2, 1)[0].x).toBeGreaterThanOrEqual(50);
    });
    it("agrees with full intersections including live gates", function () {
        const world = new World(4, 4);
        world.floor.set(1, 1, FLOOR.BRICK);
        world.walls.set(2, 1, WALL.STONE);
        const walls = new WallCollider(world, 25);
        const gate = { tiles: [[2, 1]], closed: true };
        walls.addGate(gate);
        for (const closed of [true, false]) {
            gate.closed = closed;
            for (let x = -5; x < 105; x += 3) {
                const box = { x, y: 26, w: 5, h: 8 };
                expect(walls.overlaps(box)).toBe(walls.hits(box).length > 0);
            }
        }
    });
});

describe("Compact spell artwork", function () {
    it("maps all logical frames without wrapping into another animation", function () {
        const maps = {
            elemental: [0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13],
            mind: [0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,2,3,4,5,6,7,8,9,10,11,11,11],
            stone: [0,1,2,3,0,1,2,3,0,1,2,3,0,1,2,3,4,5,6,7,8,9,10,11,12,13,13,13]
        };
        for (const [compact, expected] of Object.entries(maps)) {
            const bolt = new Projectile(0, 0, [1, 0], { compact });
            expect(expected.map((_, i) => bolt.spriteFrame(12 + i + 0.5))).toEqual(expected);
        }
    });
    it("keeps bounded trail points on the actual curved trajectory", function () {
        const shot = SPELLS.fire_bolt.create({ fireTrail: {}, compact: true }, 50, 50, [1, 0], {});
        const previous = [];
        for (let i = 0; i < 30; i++) {
            previous.push([shot.x, shot.y]);
            shot.update(1, 1000, 1000);
        }
        expect(shot.trailPoints.length).toBe(4);
        for (const point of shot.trailPoints) {
            expect(previous.some(([x, y]) => x === point.x && y === point.y)).toBe(true);
        }
        shot.update(3, 1000, 1000, { blocksPoint: () => true });
        expect(shot.exploding).toBe(true);
        expect(shot.trailPoints.length).toBe(4);
    });
});

describe("Optional sheet drawing", function () {
    it("uses the specified row and column and restores drawing state", function () {
        const names = ["loadImage", "push", "pop", "imageMode", "image", "tint", "noTint", "CORNER"];
        const saved = names.map(name => globalThis[name]);
        const calls = [];
        const img = { width: 48, height: 32 };
        try {
            globalThis.loadImage = (path, success) => success(img);
            globalThis.push = () => calls.push("push");
            globalThis.pop = () => calls.push("pop");
            globalThis.CORNER = "corner";
            globalThis.imageMode = () => {};
            globalThis.tint = () => {};
            globalThis.noTint = () => {};
            globalThis.image = (...args) => calls.push(args);
            loadArt("test-sheet.png");
            expect(drawArt("test-sheet.png", 2, 1, 3, 2, 10, 20, 16, 16)).toBe(true);
            expect(calls).toEqual(["push", [img, 10, 20, 16, 16, 32, 16, 16, 16], "pop"]);
            expect(drawArt("not-loaded.png", 0, 0, 1, 1, 0, 0, 1, 1)).toBe(false);
        } finally {
            names.forEach((name, i) => { globalThis[name] = saved[i]; });
        }
    });
});

describe("Status effect animation contracts", function () {
    it("preserves the bomb and potion durations and light strengths", function () {
        const blast = new Blast(10, 20, 50);
        const glow = new PotionGlow({ x: 0, y: 0, size: 32 }, [100, 200, 255]);
        expect(blast.getLights()[0].radius).toBe(100);
        blast.update(23);
        glow.update(23);
        expect(blast.done).toBe(false);
        expect(glow.done).toBe(false);
        blast.update(1);
        expect(blast.done).toBe(true);
        glow.update(7);
        expect(glow.done).toBe(true);
    });
    it("uses the dedicated green heal sheet when supplied", function () {
        const healing = {};
        const sparkle = {};
        const effect = SPELLS.heal_spell.create({ healing, sparkle }, 0, 0, [1, 0], {});
        expect(effect.sparkle).toBe(healing);
        effect.update(69);
        expect(effect.done).toBe(false);
        effect.update(1);
        expect(effect.done).toBe(true);
    });
});

describe("Spell art fallback", function () {
    it("preserves legacy grids and uses the appropriate compact fallback for missing dedicated art", function () {
        const fireball = {};
        const iceball = {};
        const art = { fireball, iceball, fireCompact: false, iceCompact: true };
        const fire = SPELLS.fire_bolt.create(art, 0, 0, [1, 0], {});
        const mind = SPELLS.mind_spike.create(art, 0, 0, [1, 0], {});
        const stone = SPELLS.stone_shot.create(art, 0, 0, [1, 0], {});
        expect(fire.spriteFrame(28)).toBe(28);
        expect(mind.style.sheet).toBe(iceball);
        expect(mind.spriteFrame(28)).toBe(8);
        expect(stone.style.sheet).toBe(fireball);
        expect(stone.spriteFrame(28)).toBe(28);
    });
});
