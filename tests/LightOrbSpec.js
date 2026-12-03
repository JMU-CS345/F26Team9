import { LightOrb } from "../src/lighting/lightOrb.js";
import { Player } from "../src/entities/player.js";
import { WallCollider } from "../src/world/wallCollider.js";
import { World, WALL, FLOOR } from "../src/world/worldGenerator.js";

/** Jasmine unit tests for the floating light orb. */
describe("LightOrb", function () {
    function target(x = 200, y = 200) {
        return { x, y, size: 32 };
    }

    function settle(orb, hero, frames = 200) {
        for (let i = 0; i < frames; i++) orb.update(hero, 1);
    }

    it("floats above the player once it catches up", function () {
        const hero = target();
        const orb = new LightOrb(0, 0);
        settle(orb, hero);
        const centerX = hero.x + hero.size / 2;
        const centerY = hero.y + hero.size / 2;
        expect(Math.abs(orb.x - centerX)).toBeLessThanOrEqual(LightOrb.ORBIT_X + 1);
        expect(orb.y).toBeLessThan(centerY);
    });

    it("trails behind instead of jumping when the player moves", function () {
        const hero = target();
        const orb = new LightOrb(0, 0);
        settle(orb, hero);
        const before = orb.x;
        hero.x += 300;
        orb.update(hero, 1);
        expect(orb.x).toBeGreaterThan(before);
        expect(orb.x).toBeLessThan(before + 300);
    });

    it("moves the same distance at any frame rate", function () {
        const hero = target(500, 500);
        const oneStep = new LightOrb(0, 0);
        const halfSteps = new LightOrb(0, 0);
        oneStep.update(hero, 1);
        halfSteps.update(hero, 0.5);
        halfSteps.update(hero, 0.5);
        expect(halfSteps.x).toBeCloseTo(oneStep.x, 1);
        expect(halfSteps.y).toBeCloseTo(oneStep.y, 1);
    });

    it("gives off one light centered on the orb", function () {
        const orb = new LightOrb(0, 0);
        settle(orb, target());
        const lights = orb.getLights();
        expect(lights.length).toBe(1);
        expect(lights[0].x).toBe(orb.x);
        expect(lights[0].y).toBe(orb.drawY);
        expect(lights[0].radius).toBeGreaterThan(LightOrb.LIGHT_RADIUS * 0.9);
        expect(lights[0].radius).toBeLessThan(LightOrb.LIGHT_RADIUS * 1.1);
    });
});

describe("LightOrb with walls", function () {
    // A walled room: floor in columns 1-10 and rows 2-9 of a 12 x 12 world of 25px tiles,
    // with a ring of walls around it.
    const TILE = 25;

    function room() {
        const world = new World(12, 12);
        for (let row = 1; row <= 10; row++) {
            for (let col = 0; col <= 11; col++) {
                const inside = row >= 2 && row <= 9 && col >= 1 && col <= 10;
                if (inside) world.floor.set(col, row, FLOOR.BRICK);
                else world.walls.set(col, row, WALL.STONE);
            }
        }
        return new WallCollider(world, TILE);
    }

    // A player standing with their feet against the room's top wall.
    function playerAtTopWall(walls) {
        const player = new Player(5 * TILE, 4 * TILE);
        for (let i = 0; i < 200; i++) player.moveSmooth(0, -1, 1000, 1000, 1, walls);
        return player;
    }

    function overlapsWall(orb, walls) {
        return walls.hits(orb.getHitbox()).length > 0;
    }

    it("never floats into the wall when the player stands right under it", function () {
        const walls = room();
        const player = playerAtTopWall(walls);
        const orb = new LightOrb(player.x, player.y + 50);
        for (let i = 0; i < 400; i++) {
            orb.update(player, 1, walls);
            expect(overlapsWall(orb, walls)).toBe(false);
            expect(walls.blocksPoint(orb.x, orb.drawY)).toBe(false);
        }
    });

    it("gets out of a wall it starts inside", function () {
        const walls = room();
        const player = playerAtTopWall(walls);
        const orb = new LightOrb(player.x, player.y + 20);
        expect(overlapsWall(orb, walls)).toBe(true);
        for (let i = 0; i < 30; i++) orb.update(player, 1, walls);
        expect(overlapsWall(orb, walls)).toBe(false);
    });

    it("stays on the player's side of the wall", function () {
        const walls = room();
        const player = playerAtTopWall(walls);
        const orb = new LightOrb(player.x, player.y + 50);
        for (let i = 0; i < 400; i++) orb.update(player, 1, walls);
        // The room's top wall ends at the bottom of row 1; the orb must be below it.
        expect(orb.y).toBeGreaterThan(2 * TILE);
    });

    it("keeps clear of walls while the player walks around the room", function () {
        const walls = room();
        const player = new Player(5 * TILE, 5 * TILE);
        const orb = new LightOrb(player.x, player.y);
        const path = [[1, 0], [0, -1], [-1, 0], [0, 1], [1, 1], [-1, -1]];
        for (const [dx, dy] of path) {
            for (let i = 0; i < 90; i++) {
                player.moveSmooth(dx, dy, 1000, 1000, 1, walls);
                orb.update(player, 1, walls);
                expect(overlapsWall(orb, walls)).toBe(false);
            }
        }
    });

    it("jumps back if it ends up stranded far from the player", function () {
        const walls = room();
        const player = new Player(5 * TILE, 5 * TILE);
        const orb = new LightOrb(5 * TILE, 5 * TILE);
        orb.x = 11 * TILE;
        orb.y = 11 * TILE;
        orb.update(player, 1, walls);
        expect(Math.hypot(orb.x - (player.x + 16), orb.y - (player.y + 16))).toBeLessThan(60);
    });

    describe("following through a doorway", function () {
        // Two rooms side by side, floor in columns 1-6 and 8-13, rows 1-8, with a
        // wall in column 7 that has a two-tile doorway at rows 4 and 5.
        function twoRooms() {
            const world = new World(15, 10);
            for (let row = 1; row <= 8; row++) {
                for (let col = 1; col <= 13; col++) {
                    if (col !== 7 || row === 4 || row === 5) world.floor.set(col, row, FLOOR.BRICK);
                }
            }
            for (let row = 0; row < 10; row++) {
                for (let col = 0; col < 15; col++) {
                    if (!world.isFloor(col, row)) world.walls.set(col, row, WALL.STONE);
                }
            }
            return new WallCollider(world, TILE);
        }

        // Player in the far corner of the right room; orb in the left room's top corner,
        // with the wall between them.
        function chase() {
            const walls = twoRooms();
            const player = new Player(12 * TILE, 7 * TILE);
            const orb = new LightOrb(2 * TILE, 2 * TILE);
            const frames = [];
            for (let i = 0; i < 600; i++) {
                const before = { x: orb.x, y: orb.y, vx: orb.vx, vy: orb.vy };
                orb.update(player, 1, walls);
                frames.push({ before, after: { x: orb.x, y: orb.y, vx: orb.vx, vy: orb.vy } });
            }
            return { walls, player, orb, frames };
        }

        it("finds its way around the wall to the player", function () {
            const { player, orb } = chase();
            const distance = Math.hypot(orb.x - (player.x + 16), orb.y - (player.y + 16));
            expect(distance).toBeLessThan(50);
        });

        it("never touches a wall on the way", function () {
            const walls = twoRooms();
            const player = new Player(12 * TILE, 7 * TILE);
            const orb = new LightOrb(2 * TILE, 2 * TILE);
            for (let i = 0; i < 600; i++) {
                orb.update(player, 1, walls);
                expect(overlapsWall(orb, walls)).toBe(false);
            }
        });

        it("moves smoothly: no jumps and no sudden changes of speed", function () {
            const { frames } = chase();
            for (const { before, after } of frames) {
                const moved = Math.hypot(after.x - before.x, after.y - before.y);
                expect(moved).toBeLessThanOrEqual(LightOrb.MAX_SPEED + 1e-9);
                const turned = Math.hypot(after.vx - before.vx, after.vy - before.vy);
                expect(turned).toBeLessThan(1);
            }
        });

        it("settles near a player standing by a wall without switching how it moves", function () {
            const { walls, player, orb } = chase();
            let switches = 0;
            let following = orb.path !== null;
            for (let i = 0; i < 600; i++) {
                orb.update(player, 1, walls);
                if ((orb.path !== null) !== following) switches++;
                following = orb.path !== null;
            }
            expect(switches).toBe(0);
        });

        it("moves the same at any frame rate", function () {
            const walls = twoRooms();
            const player = new Player(4 * TILE, 4 * TILE);
            const oneStep = new LightOrb(2 * TILE, 4 * TILE);
            const halfSteps = new LightOrb(2 * TILE, 4 * TILE);
            for (let i = 0; i < 30; i++) {
                oneStep.update(player, 1, walls);
                halfSteps.update(player, 0.5, walls);
                halfSteps.update(player, 0.5, walls);
            }
            expect(Math.hypot(halfSteps.x - oneStep.x, halfSteps.y - oneStep.y)).toBeLessThan(1);
        });
    });
});
