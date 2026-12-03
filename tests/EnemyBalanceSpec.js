import { Enemy } from "../src/entities/enemy.js";
import { EnemyBomb } from "../src/combat/enemyBomb.js";

const floor = { isFloor: () => true };
const clear = { overlaps: () => false };

describe("Live enemy balancing", () => {
    it("changes only its own type and preserves the living health fraction", () => {
        const values = { "Enemies.skeleton.health": 10, "Enemies.skeleton.damage": 4 };
        const balance = { get: key => values[key] };
        const skeleton = new Enemy(50, 50, {}, { type: "skeleton", health: 2, balance });
        const goblin = new Enemy(100, 50, {}, { type: "goblin", health: 2, balance });
        skeleton.takeDamage(1);
        skeleton.syncBalance(floor, 25, clear, [], null);
        goblin.syncBalance(floor, 25, clear, [], null);
        expect(skeleton.maxHealth).toBe(10);
        expect(skeleton.health).toBe(5);
        expect(skeleton.damage).toBe(4);
        expect(goblin.maxHealth).toBe(2);
        skeleton.takeDamage(10);
        values["Enemies.skeleton.health"] = 20;
        skeleton.syncBalance(floor, 25, clear, [], null);
        expect(skeleton.health).toBe(0);
    });
    it("defers blocked or mid-attack size changes, then updates the physical hitbox", () => {
        const enemy = new Enemy(50, 50);
        expect(enemy.tryResize(40, floor, 25, { overlaps: () => true })).toBeFalse();
        expect(enemy.size).toBe(25);
        expect(enemy.pendingSize).toBe(40);
        enemy.rushFrames = 3;
        expect(enemy.tryResize(40, floor, 25, clear)).toBeFalse();
        enemy.rushFrames = 0;
        expect(enemy.tryResize(40, floor, 25, clear)).toBeTrue();
        expect(enemy.x + enemy.size / 2).toBe(62.5);
        expect(enemy.getHitbox().w).toBe(40);
        expect(enemy.pendingSize).toBeNull();
    });
    it("takes a snapshot of attack-specific projectile properties", () => {
        const values = { "Enemies.goblin.knife.damage": 2, "Enemies.goblin.knife.speed": 7, "Enemies.goblin.knife.size": 32 };
        const goblin = new Enemy(0, 0, {}, { type: "goblin", balance: { get: key => values[key] } });
        const shots = [];
        goblin.throwVolley(shots, 0, 0, 1, 0, "knife", 1, 0);
        values["Enemies.goblin.knife.speed"] = 10;
        goblin.throwVolley(shots, 0, 0, 1, 0, "knife", 1, 0);
        expect(shots[0].speed).toBe(7);
        expect(shots[1].speed).toBe(10);
        expect(shots[0].damage).toBe(2);
        expect(shots[0].radius).toBe(6);
    });
    it("supports independent bomb fuse, explosion size and damage", () => {
        const bomb = new EnemyBomb(0, 0, 9, { fuse: 30, radius: 80, size: 25 });
        expect(bomb.fuse).toBe(30);
        expect(bomb.radius).toBe(80);
        expect(bomb.damage).toBe(9);
        expect(bomb.size).toBe(25);
    });
});
