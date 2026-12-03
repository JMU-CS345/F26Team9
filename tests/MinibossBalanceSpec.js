import { Miniboss, minibossReward, minibossStats } from "../src/entities/miniboss.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { gameSettings } from "../src/config/gameSettings.js";

describe("Miniboss balance profiles", () => {
    const floor = { isFloor: () => true };
    const clear = { overlaps: () => false };
    it("preserves tier scaling and ignores ordinary enemy controls", () => {
        const values = { "Enemies.skeleton.health": 100, "Minibosses.skeleton.health": 2,
            "Minibosses.skeleton.damage": 3, "Minibosses.skeleton.xp": 2 };
        const boss = new Miniboss(50, 50, {}, 5, () => 0.5, { get: key => values[key] });
        boss.syncBalance(floor, 25, clear, [], null);
        expect(boss.maxHealth).toBe(2 * minibossStats(5).health);
        expect(boss.damage).toBe(3 * minibossStats(5).damage);
        expect(minibossReward(5, boss)).toEqual({ xp: 520, gold: 125 });
    });
    it("retains boss volley and all baseline values when settings are at default", () => {
        const boss = new Miniboss(50, 50, {}, 7, () => 0.5, gameSettings);
        boss.syncBalance(floor, 25, clear, [], null);
        expect(boss.maxHealth).toBe(minibossStats(7).health);
        expect(boss.size).toBe(50);
        const shots = [];
        boss.updateSlimeAttack({ x: 200, y: 200, size: 32 }, shots, true);
        expect(shots.length).toBe(1 + minibossStats(7).volley);
    });
    it("does not apply the player's spell settings to the same boss spell", () => {
        const values = { "Spells.fire_bolt.damage": 50, "Minibosses.goblin.Spells.fire_bolt.damage": 4,
            "Minibosses.goblin.spellDamage": 2 };
        const balance = { get: key => values[key] };
        const boss = new Miniboss(50, 50, {}, 2, () => 0.5, balance);
        const caster = new SpellCaster({}, balance);
        caster.cast("fire_bolt", boss);
        expect(caster.effects[0].style.damage).toBe(2 * (4 + minibossStats(2).spellPower));
    });
});
