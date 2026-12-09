import { gameSettings } from "../src/config/gameSettings.js";
import "../src/entities/miniboss.js";
import { tickBuffs } from "../src/combat/expandedEffects.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { Projectile, assistedDirection } from "../src/combat/spellEffects.js";
import { Enemy } from "../src/entities/enemy.js";
import { Player } from "../src/entities/player.js";

describe("Spell balance profiles", () => {
    it("snapshots configurable cost, speed, damage, size and cooldown on cast", () => {
        const values = { "Spells.fire_bolt.damage": 4, "Spells.fire_bolt.speed": 12,
            "Spells.fire_bolt.size": 2, "Spells.fire_bolt.manaCost": 3, "Spells.fire_bolt.cooldown": 5 };
        const caster = new SpellCaster({}, { get: key => values[key] });
        const player = new Player(100, 100);
        player.spellPower = 1;
        expect(caster.cast("fire_bolt", player)).toBeTrue();
        expect(player.stats.mana).toBe(47);
        expect(caster.cooldownRemaining("fire_bolt")).toBe(5);
        const bolt = caster.effects[0];
        expect(bolt.style.damage).toBe(5);
        expect(bolt.style.speed).toBe(12);
        expect(bolt.style.size).toEqual([96, 72]);
        values["Spells.fire_bolt.speed"] = 7;
        expect(bolt.style.speed).toBe(12);
    });
    it("makes a collision radius meaningful without changing the default point hit", () => {
        const enemy = new Enemy(10, 7, {}, { health: 2 });
        const style = { speed: 20, range: 100, damage: 1, lightRadius: 20, lightColor: [1,1,1] };
        const point = new Projectile(0, 0, [1,0], style);
        point.update(1, 100, 100, null, [enemy]);
        expect(enemy.health).toBe(2);
        const wide = new Projectile(0, 0, [1,0], { ...style, collisionRadius: 8 });
        wide.update(1, 100, 100, null, [enemy]);
        expect(enemy.health).toBe(1);
        expect(wide.exploding).toBeTrue();
    });
    it("allows a zero-damage projectile to collide harmlessly", () => {
        const enemy = new Enemy(10, 0);
        const bolt = new Projectile(0, 0, [1,0], { speed: 20, range: 100, damage: 0 });
        bolt.update(1, 100, 100, null, [enemy]);
        expect(bolt.exploding).toBeTrue();
        expect(enemy.health).toBe(3);
    });
    it("registers independent new controls and supports import and reset", () => {
        const prior = gameSettings.snapshot();
        try {
            const key = "Spells.fire_bolt.aimStrength";
            expect(gameSettings.get(key)).toBe(0.08);
            expect(gameSettings.import({ [key]: 0, "Enemies.goblin.bomb.fireDuration": 3 })).toBeTrue();
            expect(gameSettings.get(key)).toBe(0);
            expect(gameSettings.get("Spells.ice_shard.aimStrength")).toBe(0.08);
            expect(gameSettings.get("Enemies.goblin.bomb.fireDuration")).toBe(3);
            expect(gameSettings.get("Minibosses.goblin.bomb.fireDuration")).toBe(2);
            gameSettings.reset("Spells.fire_bolt");
            expect(gameSettings.get(key)).toBe(0.08);
        } finally { gameSettings.import(prior); }
    });
    it("gently assists the nearest visible enemy, not one behind a wall", () => {
        const tuning = { aimStrength: 0.08, aimAngle: 20, aimRange: 240 };
        const close = new Enemy(80, 5), far = new Enemy(130, -30);
        const clear = assistedDirection(0, 0, [1, 0], [far, close], null, tuning);
        expect(clear[1]).toBeGreaterThan(0);
        expect(clear[1]).toBeLessThan(0.04);
        const walls = { castRay: (x, y, dir, distance) => dir[1] > 0 ? 10 : distance };
        expect(assistedDirection(0, 0, [1, 0], [close, far], walls, tuning)[1]).toBeLessThan(0);
        expect(assistedDirection(0, 0, [1, 0], [close], null, { ...tuning, aimStrength: 0 })).toEqual([1, 0]);
    });
    it("curves the bolt without teleporting it or changing its travel speed", () => {
        const bolt = new Projectile(0, 0, [1, 0], { speed: 7, range: 300,
            aimStrength: 0.08, aimAngle: 20, aimRange: 200 });
        const enemy = new Enemy(150, 20);
        bolt.aimTarget = enemy;
        for (let i = 0; i < 12; i++) {
            const x = bolt.x, y = bolt.y;
            bolt.update(1, 500, 500, null, [enemy]);
            expect(Math.hypot(bolt.x - x, bolt.y - y)).toBeCloseTo(7, 5);
        }
        expect(bolt.y).toBeGreaterThan(0);
        expect(bolt.y).toBeLessThan(5);
    });
    it("locks every traveling player spell to its original target even if another becomes closer", () => {
        for (const id of ["fire_bolt", "ice_shard", "mind_spike", "stone_shot"]) {
            const caster = new SpellCaster({});
            const player = new Player(100, 100);
            player.direction = "east";
            const target = new Enemy(240, 108), other = new Enemy(290, 110);
            expect(caster.cast(id, player, null, [other, target])).toBeTrue();
            const bolt = caster.effects[0];
            expect(bolt.aimTarget).toBe(target);
            other.x = 180;
            other.y = 145;
            for (let i = 0; i < 8; i++) bolt.update(1, 600, 600, null, [other, target]);
            expect(bolt.aimTarget).toBe(target);
        }
    });
    it("does not retarget when the locked enemy dies or leaves the active encounter", () => {
        for (const dead of [true, false]) {
            const target = new Enemy(200, 10), other = new Enemy(170, 10);
            const bolt = new Projectile(0, 0, [1, 0], { speed: 7, range: 300, aimStrength: 0.08 });
            bolt.aimTarget = target;
            if (dead) target.takeDamage(target.health);
            bolt.update(1, 500, 500, null, dead ? [target, other] : [other]);
            expect(bolt.aimTarget).toBeNull();
            for (let i = 0; i < 8; i++) bolt.update(1, 500, 500, null, [other, target]);
            expect(bolt.aimTarget).toBeNull();
            expect(bolt.dy).toBe(0);
        }
    });
    it("never acquires a target after launch, and avoids midflight targeting rays", () => {
        const caster = new SpellCaster({});
        const player = new Player(100, 100);
        player.direction = "east";
        const target = new Enemy(240, 110);
        let rays = 0;
        const walls = { castRay: (x, y, dir, distance) => { rays++; return distance; }, blocksPoint: () => false };
        caster.walls = walls;
        caster.cast("fire_bolt", player, null, []);
        const bolt = caster.effects[0];
        const initialRays = rays;
        for (let i = 0; i < 8; i++) bolt.update(1, 600, 600, walls, [target]);
        expect(bolt.aimTarget).toBeNull();
        expect(rays).toBe(initialRays);
        caster.cast("ice_shard", player, null, [target]);
        const locked = caster.effects[1];
        expect(locked.aimTarget).toBe(target);
        const castRays = rays;
        for (let i = 0; i < 8; i++) locked.update(1, 600, 600, walls, [target]);
        expect(rays).toBe(castRays);
    });
    it("respects disabled assist and explicit miniboss aim", () => {
        const player = new Player(100, 100);
        player.direction = "east";
        const target = new Enemy(240, 110);
        const caster = new SpellCaster({}, { get: key => key === "Spells.fire_bolt.aimStrength" ? 0 : undefined });
        caster.cast("fire_bolt", player, null, [target]);
        expect(caster.effects[0].aimTarget).toBeNull();
        const boss = { x: 100, y: 100, size: 25, isBoss: true, type: "skeleton" };
        caster.cast("ice_shard", boss, [1, 0], [target]);
        expect(caster.effects[1].aimTarget).toBeNull();
    });
    it("applies a configured heal amount to the caster", () => {
        const player = new Player(100, 100);
        player.stats.health = 40;
        const caster = new SpellCaster({}, { get: key => key === "Spells.heal_spell.heal" ? 12 : undefined });
        expect(caster.cast("heal_spell", player)).toBeTrue();
        expect(player.stats.health).toBe(40);
        tickBuffs(player, 240);
        expect(player.stats.health).toBeCloseTo(46, 5);
        tickBuffs(player, 240);
        expect(player.stats.health).toBeCloseTo(52, 5);
        tickBuffs(player, 60);
        expect(player.stats.health).toBeCloseTo(52, 5);
    });
});
