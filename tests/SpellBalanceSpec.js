import { SpellCaster } from "../src/combat/spellCaster.js";
import { Projectile } from "../src/combat/spellEffects.js";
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
    it("applies a configured heal amount to the caster", () => {
        const player = new Player(100, 100);
        player.stats.health = 40;
        const caster = new SpellCaster({}, { get: key => key === "Spells.heal_spell.heal" ? 12 : undefined });
        caster.cast("heal_spell", player);
        expect(player.stats.health).toBe(52);
    });
});
