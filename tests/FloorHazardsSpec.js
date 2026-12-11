import { Earthquake, LavaRoom, roomFloorTiles, rollFloorHazards, QUAKE_WARNING_FRAMES, QUAKE_SHAKE_FRAMES,
    STUN_FRAMES, ROCK_FALL_FRAMES, LAVA_FRAMES, LAVA_TICK_FRAMES, STANDING_HEAT } from "../src/world/floorHazards.js";

/** Jasmine unit tests for earthquake floors and lava rooms. */
const TILE = 25;

function fakePlayer(col = 5, row = 5) {
    return {
        damage: 0,
        // A 10x10 hitbox centered on the tile.
        getHitbox() { return { x: (col + 0.5) * TILE - 5, y: (row + 0.5) * TILE - 5, w: 10, h: 10 }; },
        takeDamage(amount) { this.damage += amount; },
        moveTo(c, r) { col = c; row = r; }
    };
}

function fakeEnemy(options = {}) {
    return { x: 100, y: 100, size: 20, health: 50, isBoss: false, ...options,
        isAlive() { return this.health > 0; },
        takeDamage(amount) { this.health = Math.max(0, this.health - amount); } };
}

// A 10x10 open floor where every tile belongs to room 1.
const openWorld = {
    rooms: [{ id: 0, x: 0, y: 0, w: 1, h: 1 }, { id: 1, x: 0, y: 0, w: 10, h: 10, state: "active", gates: [{ closed: true }] }],
    roomIds: { get: (c, r) => (c >= 0 && r >= 0 && c < 10 && r < 10 ? 1 : -1) },
    isFloor: (c, r) => c >= 0 && r >= 0 && c < 10 && r < 10,
    isWall: () => false
};

function runQuakeUntil(quake, ctx, phase) {
    for (let i = 0; i < 12000 && quake.phase !== phase; i++) quake.update(1, ctx);
}

describe("Earthquake floors", function () {
    it("warns, then shakes, then calms down again", function () {
        const quake = new Earthquake(() => 0.5);
        const ctx = { player: fakePlayer(), enemies: [], world: openWorld, tileSize: TILE, room: openWorld.rooms[1] };
        runQuakeUntil(quake, ctx, "warning");
        expect(quake.phase).toBe("warning");
        for (let i = 0; i < QUAKE_WARNING_FRAMES; i++) quake.update(1, ctx);
        expect(quake.phase).toBe("shaking");
        for (let i = 0; i < QUAKE_SHAKE_FRAMES; i++) quake.update(1, ctx);
        expect(quake.phase).toBe("calm");
    });

    it("shakes the camera", function () {
        const quake = new Earthquake(() => 0.5);
        const camera = jasmine.createSpyObj("camera", ["shake"]);
        runQuakeUntil(quake, { player: fakePlayer(), enemies: [], world: openWorld, tileSize: TILE, room: openWorld.rooms[1], camera }, "shaking");
        expect(camera.shake).toHaveBeenCalled();
    });

    it("stuns enemies, and bosses for less time", function () {
        const quake = new Earthquake(() => 0.5);
        const grunt = fakeEnemy(), boss = fakeEnemy({ isBoss: true });
        runQuakeUntil(quake, { player: fakePlayer(), enemies: [grunt, boss], world: openWorld, tileSize: TILE, room: openWorld.rooms[1] }, "shaking");
        expect(grunt.stunFrames).toBeGreaterThan(STUN_FRAMES - 2);
        expect(boss.stunFrames).toBeLessThanOrEqual(STUN_FRAMES / 2);
    });

    it("stops drawing stars once the game has counted the stun down", function () {
        const quake = new Earthquake(() => 0.5);
        const enemy = fakeEnemy();
        quake.stun([enemy]);
        expect(quake.stunned).toContain(enemy);
        enemy.stunFrames = 0;
        quake.update(1, { player: fakePlayer(), enemies: [], world: openWorld, tileSize: TILE, room: openWorld.rooms[1] });
        expect(quake.stunned).not.toContain(enemy);
    });

    it("does not shorten a longer stun", function () {
        const quake = new Earthquake(() => 0.5);
        const enemy = fakeEnemy({ stunFrames: STUN_FRAMES * 3 });
        quake.stun([enemy]);
        expect(enemy.stunFrames).toBe(STUN_FRAMES * 3);
    });

    it("drops rocks that hurt a player who stands still", function () {
        const quake = new Earthquake(() => 0.5);
        const player = fakePlayer();
        const ctx = { player, enemies: [], world: openWorld, tileSize: TILE, room: openWorld.rooms[1] };
        runQuakeUntil(quake, ctx, "shaking");
        for (let i = 0; i < QUAKE_SHAKE_FRAMES + ROCK_FALL_FRAMES; i++) quake.update(1, ctx);
        expect(player.damage).toBeGreaterThan(0);
    });

    it("rocks only land on floor tiles", function () {
        const quake = new Earthquake(Math.random);
        const ctx = { player: fakePlayer(), enemies: [], world: openWorld, tileSize: TILE, room: openWorld.rooms[1] };
        for (let i = 0; i < 30; i++) quake.dropRock(ctx, false);
        for (const rock of quake.rocks) {
            expect(openWorld.isFloor(Math.floor(rock.x / TILE), Math.floor(rock.y / TILE))).toBeTrue();
        }
    });
});

describe("Lava rooms", function () {
    const room = openWorld.rooms[1];
    const tiles = () => roomFloorTiles(openWorld, room);

    it("finds every floor tile of the room", function () {
        expect(tiles().length).toBe(100);
    });

    it("melts the tile under a player who stands still, then burns them", function () {
        const lava = new LavaRoom(room, tiles(), () => 0.99);
        const player = fakePlayer(3, 3);
        const toMelt = Math.ceil(1 / STANDING_HEAT);
        for (let i = 0; i < toMelt; i++) lava.update(1, true, player, TILE);
        expect(lava.tileAt(3.5 * TILE, 3.5 * TILE, TILE).lava).toBeGreaterThan(0);
        for (let i = 0; i < LAVA_TICK_FRAMES * 3; i++) lava.update(1, true, player, TILE);
        expect(player.damage).toBeGreaterThan(0);
    });

    it("does not burn a player who keeps moving", function () {
        const lava = new LavaRoom(room, tiles(), () => 0.99);
        const player = fakePlayer(0, 0);
        for (let i = 0; i < 600; i++) {
            // A new tile every half second.
            const step = Math.floor(i / 30);
            player.moveTo(step % 10, Math.floor(step / 10) % 10);
            lava.update(1, true, player, TILE);
        }
        expect(player.damage).toBe(0);
    });

    it("does nothing until the fight starts, and announces itself once", function () {
        const lava = new LavaRoom(room, tiles(), () => 0.5);
        const player = fakePlayer();
        for (let i = 0; i < 300; i++) expect(lava.update(1, false, player, TILE)).toBeNull();
        expect(lava.warm).toBeFalse();
        expect(lava.update(1, true, player, TILE)).toContain("lava");
        expect(lava.update(1, true, player, TILE)).toBeNull();
    });

    it("lava cools after a while, and everything cools once the room is cleared", function () {
        const lava = new LavaRoom(room, tiles(), () => 0.5);
        const player = fakePlayer(3, 3);
        const tile = lava.tileAt(3.5 * TILE, 3.5 * TILE, TILE);
        tile.heat = 1; tile.lava = LAVA_FRAMES;
        player.moveTo(8, 8);
        for (let i = 0; i < LAVA_FRAMES; i++) lava.update(1, true, player, TILE);
        expect(tile.lava).toBe(0);
        for (let i = 0; i < 600; i++) lava.update(1, false, player, TILE);
        expect(lava.warm).toBeFalse();
    });
});

describe("Rolling floor hazards", function () {
    it("never makes the starting room lava", function () {
        for (let i = 0; i < 20; i++) {
            const { lavaRoom } = rollFloorHazards(openWorld, TILE, () => 0);
            if (lavaRoom) expect(lavaRoom.room.id).not.toBe(0);
        }
    });

    it("can roll no hazards at all", function () {
        const { earthquake, lavaRoom } = rollFloorHazards(openWorld, TILE, () => 0.99);
        expect(earthquake).toBeNull();
        expect(lavaRoom).toBeNull();
    });
});
