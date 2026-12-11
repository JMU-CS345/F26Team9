import { Enemy } from "../src/entities/enemy.js";
import { SpellCaster, SPELLS } from "../src/combat/spellCaster.js";

function fire(enemies, walls = null, step = 1) {
    const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
    spells.walls = walls;
    spells.cast("fire_bolt", { x: 10, y: 30, size: 20, direction: "east" });
    for (let i = 0; i < 30 && !spells.effects[0].exploding; i++) {
        spells.update(step, 600, 400, enemies);
    }
    return spells.effects[0];
}

describe("Fireball enemy combat", function () {
    it("deals 1.5 damage and triggers a red flash", function () {
        const target = new Enemy(90, 25);
        const shot = fire([target]);
        expect(target.health).toBe(1.5);
        expect(target.hitFlash).toBe(12);
        expect(shot.exploding).toBe(true);
        for (let i = 0; i < 10; i++) shot.update(1, 600, 400, null, [target]);
        expect(target.health).toBe(1.5); // Explosion doesn't deal damage repeatedly.
    });
    it("kills low-health enemies and records the defeat once", function () {
        const target = new Enemy(90, 25, {}, { health: 1 });
        const shot = fire([target], null, 3);
        expect(target.isAlive()).toBe(false);
        expect(shot.defeatedEnemy).toBe(target);
    });
    it("hits only the first enemy in its flight path", function () {
        const front = new Enemy(90, 25);
        const back = new Enemy(120, 25);
        fire([front, back], null, 3);
        expect(front.health).toBe(1.5);
        expect(back.health).toBe(3);
    });
    it("renders a temporary red tint after damage", function () {
        const enemy = new Enemy(90, 25);
        const previous = {};
        const calls = [];
        for (const name of ["push", "pop", "tint", "fill", "rect"]) {
            previous[name] = globalThis[name];
            globalThis[name] = (...args) => { if (name === "tint") calls.push(args); };
        }
        try {
            enemy.takeDamage(1);
            enemy.display();
            expect(calls.length).toBe(1);
            expect(calls[0]).toEqual([255, 60, 60]);
            enemy.hitFlash = 0;
            enemy.display();
            expect(calls.length).toBe(1);
        } finally {
            for (const name of Object.keys(previous)) globalThis[name] = previous[name];
        }
    });
    it("cannot hit an enemy behind a solid wall", function () {
        const target = new Enemy(110, 25);
        const walls = { blocksPoint: (x) => x >= 80 && x <= 90,
            castRay: () => 22 };
        const shot = fire([target], walls);
        expect(shot.exploding).toBe(true);
        expect(target.health).toBe(3);
    });
    it("deals one damage with the ice shard", function () {
        const target = new Enemy(90, 25);
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        spells.cast("ice_shard", { x: 10, y: 30, size: 20, direction: "east" });
        for (let i = 0; i < 25; i++) spells.update(1, 600, 400, [target]);
        expect(target.health).toBe(2);
    });
    it("adds the caster's spell power (Arcane Staff) to spell damage", function () {
        const target = new Enemy(90, 25);
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        spells.cast("fire_bolt", { x: 10, y: 30, size: 20, direction: "east", spellPower: 1 });
        for (let i = 0; i < 25; i++) spells.update(1, 600, 400, [target]);
        expect(target.health).toBe(0.5);
    });
    it("lightning zap hits only the first enemy and reports its kill once", function () {
        const near = new Enemy(45, 25, {}, { health: 2 });
        const far = new Enemy(110, 25, {}, { health: 5 });
        const behind = new Enemy(10, 200, {}, { health: 2 });
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        const defeated = [];
        spells.cast("lightning", { x: 10, y: 30, size: 20, direction: "east" });
        for (let i = 0; i < 30; i++) spells.update(1, 600, 400, [near, far, behind], e => defeated.push(e));
        expect(near.isAlive()).toBe(false);
        expect(far.health).toBe(5);
        expect(behind.health).toBe(2);
        expect(defeated).toEqual([near]);
    });
    it("keeps miniboss lightning as a piercing attack", function () {
        const near = new Enemy(45, 25, {}, { health: 2 });
        const far = new Enemy(110, 25, {}, { health: 5 });
        const spells = new SpellCaster({ sparkle: {} });
        const defeated = [];
        spells.cast("lightning", { x: 10, y: 30, size: 20, direction: "east", isBoss: true, type: "skeleton" });
        for (let i = 0; i < 30; i++) spells.update(1, 600, 400, [near, far], e => defeated.push(e));
        expect(near.isAlive()).toBeFalse();
        expect(far.health).toBe(3);
        expect(defeated).toEqual([near]);
    });
});

describe("Class starting spells", function () {
    /** Casts a spell east at an enemy and steps it until it hits. */
    function castAt(id, target) {
        const spells = new SpellCaster({ fireball: {}, iceball: {}, sparkle: {} });
        spells.cast(id, { x: 10, y: 30, size: 20, direction: "east" });
        for (let i = 0; i < 60 && !spells.effects[0].exploding; i++) {
            spells.update(1, 600, 400, [target]);
        }
        return spells.effects[0];
    }

    it("Mind Spike deals 2 damage and Stone Shot deals 3 damage", function () {
        for (const [id, damage] of [["mind_spike", 2], ["stone_shot", 3]]) {
            const target = new Enemy(90, 25, {}, { health: 5 });
            expect(castAt(id, target).exploding).toBe(true);
            expect(target.health).toBe(5 - damage);
        }
    });

    it("Stone Shot has a shorter reach than Fire Bolt", function () {
        expect(SPELLS.stone_shot.create({}, 0, 0, [1, 0], {}).style.range)
            .toBeLessThan(SPELLS.fire_bolt.create({}, 0, 0, [1, 0], {}).style.range);
    });
});
