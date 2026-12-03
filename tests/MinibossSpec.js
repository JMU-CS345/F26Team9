import { Miniboss, minibossStats, chooseBossRoom, spawnMiniboss, playerAsTarget,
    minibossReward, MINIBOSS_TYPES, MINIBOSS_SPELLS } from "../src/entities/miniboss.js";
import { Enemy } from "../src/entities/enemy.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { World, FLOOR, createRandom, generateWorld } from "../src/world/worldGenerator.js";

const fakeSheet = { drawFrame() {} };
const art = { fireball: fakeSheet, iceball: fakeSheet, sparkle: fakeSheet };

function fakePlayer(x, y) {
    let hurt = 0;
    return {
        x, y, size: 32,
        stats: { isAlive: () => true },
        takeDamage(amount) { hurt += amount; },
        get hurt() { return hurt; }
    };
}

describe("Minibosses", function () {
    it("are the normal enemy types drawn twice as large", function () {
        const boss = new Miniboss(0, 0, {}, 1);
        expect(boss instanceof Enemy).toBe(true);
        expect(boss.isBoss).toBe(true);
        expect(boss.size).toBe(50);
        expect(MINIBOSS_TYPES).toContain(boss.type);
    });

    it("are stronger than normal enemies", function () {
        const normal = new Enemy(0, 0, {}, { health: 2 });
        const boss = new Miniboss(0, 0, {}, 1);
        expect(boss.maxHealth).toBeGreaterThan(normal.maxHealth * 5);
        expect(boss.damage).toBeGreaterThan(normal.damage);
        expect(boss.attackRate).toBeLessThan(normal.attackRate);
        expect(boss.volley).toBeGreaterThan(normal.volley);
    });

    it("get harder with every tier", function () {
        for (let tier = 1; tier < 12; tier++) {
            const now = minibossStats(tier);
            const next = minibossStats(tier + 1);
            expect(next.health).toBeGreaterThan(now.health);
            expect(next.damage).toBeGreaterThan(now.damage);
            expect(next.spellPower).toBeGreaterThan(now.spellPower);
            expect(next.attackRate).toBeLessThanOrEqual(now.attackRate);
            expect(next.spellCooldown).toBeLessThanOrEqual(now.spellCooldown);
        }
    });

    it("cycle through every type and only use player spells", function () {
        const types = [1, 2, 3, 4].map(tier => minibossStats(tier).type);
        expect(new Set(types).size).toBe(4);
        const caster = new SpellCaster(art);
        for (const type of MINIBOSS_TYPES) {
            for (const id of MINIBOSS_SPELLS[type]) expect(caster.knows(id)).toBe(true);
        }
        expect(minibossStats(1).spells.length).toBe(1);
        expect(minibossStats(5).spells.length).toBe(2);
    });

    it("casts spells at the player that damage the player, not enemies", function () {
        const boss = new Miniboss(100, 100, {}, 1);
        boss.spellCooldown = 0;
        const player = fakePlayer(200, 110);
        const caster = new SpellCaster(art);
        const cast = boss.updateSpells(player, caster, 1);
        expect(cast).toBe(minibossStats(1).spells[0]);
        expect(caster.effects.length).toBe(1);
        // The spell flies right, toward the player.
        expect(caster.effects[0].dx).toBeGreaterThan(0.9);
        for (let i = 0; i < 60; i++) caster.update(1, 1000, 1000, [playerAsTarget(player)]);
        expect(player.hurt).toBeGreaterThan(0);
        expect(boss.health).toBe(boss.maxHealth);
    });

    it("does not cast while recharging or when the player is far away", function () {
        const boss = new Miniboss(100, 100, {}, 1);
        const caster = new SpellCaster(art);
        boss.spellCooldown = 50;
        expect(boss.updateSpells(fakePlayer(150, 100), caster, 1)).toBeNull();
        boss.spellCooldown = 0;
        expect(boss.updateSpells(fakePlayer(900, 100), caster, 1)).toBeNull();
    });

    it("King Slime heals only when hurt", function () {
        const boss = new Miniboss(0, 0, {}, 7); // Tier 7: slime, both spells.
        expect(boss.type).toBe("slime");
        expect(boss.spells).toContain("heal_spell");
        expect(boss.chooseSpell()).toBe("ice_shard");
        expect(boss.chooseSpell()).toBe("ice_shard");
        boss.health = 2;
        expect(boss.chooseSpell()).toBe("heal_spell");
        boss.heal();
        expect(boss.health).toBe(2 + Math.ceil(boss.maxHealth / 4));
    });

    it("throws a volley of projectiles", function () {
        const boss = new Miniboss(0, 0, {}, 1); // Tier 1: skeleton.
        boss.throwCooldown = 0;
        const projectiles = [];
        boss.updateSkeletonAttack(fakePlayer(100, 0), projectiles, 1);
        expect(projectiles.length).toBe(boss.volley);
        expect(projectiles[0].damage).toBe(boss.damage);
    });

    it("guard the room farthest from the start", function () {
        const world = new World(40, 10);
        world.rooms = [{ x: 1, y: 1, w: 6, h: 5 }, { x: 12, y: 1, w: 6, h: 5 }, { x: 30, y: 1, w: 7, h: 6 }];
        for (const room of world.rooms)
            for (let x = room.x; x < room.x + room.w; x++)
                for (let y = room.y; y < room.y + room.h; y++) world.floor.set(x, y, FLOOR.BRICK);
        const room = chooseBossRoom(world);
        expect(room).toBe(world.rooms[2]);
        const boss = spawnMiniboss(world, room, 25, {}, 3);
        expect(boss.tier).toBe(3);
        const col = Math.floor((boss.x + boss.size / 2) / 25);
        const row = Math.floor((boss.y + boss.size / 2) / 25);
        expect(world.isFloor(col, row)).toBe(true);
    });

    it("always find a room in generated dungeons", function () {
        for (let seed = 1; seed <= 10; seed++) {
            const world = generateWorld(64, 40, createRandom(seed), { maxRooms: 14 });
            const room = chooseBossRoom(world);
            expect(room).not.toBeNull();
            expect(room).not.toBe(world.rooms[0]);
        }
    });

    it("give bigger rewards at higher tiers", function () {
        expect(minibossReward(2).xp).toBeGreaterThan(minibossReward(1).xp);
        expect(minibossReward(2).gold).toBeGreaterThan(minibossReward(1).gold);
    });
});
