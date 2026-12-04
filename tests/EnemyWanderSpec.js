import { Enemy, spawnEnemies } from "../src/entities/enemy.js";
import { World, FLOOR, WALL, createRandom, generateWorld } from "../src/world/worldGenerator.js";
import { WallCollider } from "../src/world/wallCollider.js";

/** A narrow floor strip makes the possible movement directions predictable. */
function strip() {
    const world = new World(9, 5);
    for (let col = 1; col <= 7; col++) world.floor.set(col, 2, FLOOR.BRICK);
    return world;
}

describe("Enemy wandering", function () {
    it("moves between floor centers at its configured speed", function () {
        const world = strip();
        const walls = new WallCollider(world, 25);
        const slow = new Enemy(50, 50, {}, { speed: 1, random: () => 0 });
        const fast = new Enemy(50, 50, {}, { speed: 2, random: () => 0 });
        for (let i = 0; i < 10; i++) {
            slow.updateWander(world, 25, walls);
            fast.updateWander(world, 25, walls);
        }
        expect(slow.x).toBe(60);
        expect(fast.x).toBe(70);
        expect(slow.direction).toBe("east");
        expect(slow.isMoving).toBe(true);
    });

    it("uses frame time and stays frozen without an update", function () {
        const world = strip();
        const walls = new WallCollider(world, 25);
        const enemy = new Enemy(50, 50, {}, { speed: 1, random: () => 0 });
        enemy.updateWander(world, 25, walls, [], 2);
        expect(enemy.x).toBe(52);
        enemy.updateWander(world, 25, walls, [], 0);
        expect(enemy.x).toBe(52);
        enemy.updateWander(world, 25, walls, [], 100);
        expect(enemy.x).toBe(55); // Large frame delays are capped at 3.
    });

    it("never moves through the wall at the end of a corridor", function () {
        const world = strip();
        world.walls.set(8, 2, WALL.STONE);
        const walls = new WallCollider(world, 25);
        const enemy = new Enemy(150, 50, {}, { random: () => 0 });
        for (let i = 0; i < 250; i++) {
            enemy.updateWander(world, 25, walls);
            expect(walls.hits(enemy.getHitbox()).length).toBe(0);
            expect(enemy.x).toBeLessThanOrEqual(175);
            expect(enemy.x).toBeGreaterThanOrEqual(25);
        }
    });

    it("keeps two enemies from overlapping while they walk", function () {
        const world = strip();
        const walls = new WallCollider(world, 25);
        const left = new Enemy(50, 50, {}, { random: () => 0 });
        const right = new Enemy(100, 50, {}, { random: () => 0.75 });
        const enemies = [left, right];
        for (let frame = 0; frame < 120; frame++) {
            for (const enemy of enemies) enemy.updateWander(world, 25, walls, enemies);
            expect(left.x + left.size <= right.x || right.x + right.size <= left.x).toBe(true);
        }
    });

    it("steers around a player while respecting room boundaries and collision", function () {
        const world = new World(15, 15);
        for (let row = 2; row < 13; row++) for (let col = 2; col < 13; col++) world.floor.set(col, row, FLOOR.BRICK);
        const walls = new WallCollider(world, 25);
        const enemy = new Enemy(100, 100, {}, { random: () => 0.4 });
        const player = { x: 175, y: 175, size: 25 };
        const positions = new Set();
        for (let frame = 0; frame < 500; frame++) {
            enemy.updateCombatMovement(player, world, 25, walls, [], 1);
            expect(enemy.x).toBeGreaterThanOrEqual(50);
            expect(enemy.y).toBeGreaterThanOrEqual(50);
            expect(enemy.x + enemy.size).toBeLessThanOrEqual(325);
            expect(enemy.y + enemy.size).toBeLessThanOrEqual(325);
            expect(walls.overlaps(enemy.getHitbox())).toBeFalse();
            positions.add(Math.floor(enemy.x / 25) + "," + Math.floor(enemy.y / 25));
        }
        expect(positions.size).toBeGreaterThan(5);
    });
    it("limits expensive heading searches when an enemy remains blocked", function () {
        const enemy = new Enemy(100, 100, {}, { random: () => 0.4 });
        let searches = 0;
        enemy.chooseCombatHeading = () => { searches++; return 0; };
        enemy.canMoveTo = () => false;
        for (let frame = 0; frame < 30; frame++) {
            enemy.updateCombatMovement({}, {}, 25, {}, [], 1);
        }
        expect(searches).toBe(5);
        expect(enemy.x).toBe(100);
    });
    it("preserves slime landings with the new movement", function () {
        const world = strip(), walls = new WallCollider(world, 25);
        const slime = new Enemy(75, 50, {}, { type: "slime", random: () => 0.4 });
        const player = { x: 150, y: 50, size: 25 };
        let landed = false;
        for (let i = 0; i < 100 && !landed; i++) landed = slime.updateCombatMovement(player, world, 25, walls);
        expect(landed).toBeTrue();
    });
    it("stays on valid, non-overlapping tiles in generated dungeons", function () {
        for (let seed = 1; seed <= 12; seed++) {
            const world = generateWorld(64, 40, createRandom(seed), { maxRooms: 14 });
            const walls = new WallCollider(world, 25);
            const enemies = spawnEnemies(world, 25, {}, createRandom(seed + 30));
            for (let frame = 0; frame < 100; frame++) {
                for (const enemy of enemies) enemy.updateWander(world, 25, walls, enemies);
                for (let i = 0; i < enemies.length; i++) {
                    const a = enemies[i];
                    expect(walls.hits(a.getHitbox()).length).toBe(0);
                    expect(world.isFloor(Math.floor((a.x + 12.5) / 25),
                        Math.floor((a.y + 12.5) / 25))).toBe(true);
                    for (let j = i + 1; j < enemies.length; j++) {
                        const b = enemies[j];
                        expect(a.x + a.size <= b.x || b.x + b.size <= a.x ||
                            a.y + a.size <= b.y || b.y + b.size <= a.y).toBe(true);
                    }
                }
            }
        }
    });
});
