import { gameSettings } from "../config/gameSettings.js";

// Developer-tunable odds and strengths, under Dungeon > Hazards in the P menu.
gameSettings.define("Dungeon.Hazards.earthquakeChance", "Earthquake floor chance", 0.02, 0, 1, 0.01);
gameSettings.define("Dungeon.Hazards.quakeInterval", "Rockfall interval (seconds)", 120, 5, 600, 5);
gameSettings.define("Dungeon.Hazards.quakeVariability", "Rockfall interval variability (± seconds)", 45, 0, 300, 5);
gameSettings.define("Dungeon.Hazards.lavaChance", "Lava room chance per floor", 0.15, 0, 1, 0.05);
gameSettings.define("Dungeon.Hazards.rockDamage", "Falling rock damage", 10, 0, 100, 1);
gameSettings.define("Dungeon.Hazards.lavaDamage", "Lava damage per tick", 4, 0, 50, 1);

// Earthquake timing, in 60 FPS frames.
export const QUAKE_WARNING_FRAMES = 60;
export const QUAKE_SHAKE_FRAMES = 150;
export const QUAKE_MIN_GAP = 75 * 60;
export const QUAKE_MAX_GAP = 165 * 60;
export const STUN_FRAMES = 120;
export const ROCK_FALL_FRAMES = 50;
export const ROCK_DEBRIS_FRAMES = 45;
export const ROCKS_PER_QUAKE = 7;
// How close to a rock's landing spot, in world pixels, still gets hit.
export const ROCK_RADIUS = 16;

// Lava timing, in 60 FPS frames.
export const LAVA_FRAMES = 240;
export const LAVA_TICK_FRAMES = 20;
// Heat added each frame to the tile the player is standing on: about 1.4 s to lava.
export const STANDING_HEAT = 0.012;
// Heat added each frame to tiles picked to warm up on their own: about 2 s to lava.
export const RANDOM_HEAT = 0.008;
export const COOL_RATE = 0.006;
export const HEAT_PICK_FRAMES = 30;

const setting = (key, fallback) => gameSettings.get("Dungeon.Hazards." + key) ?? fallback;

/**
 * The floor tiles of one room, as {col, row} objects.
 * @param {Object} world - Generated world with roomIds, isFloor and isWall.
 * @param {Object} room - One of world.rooms.
 */
export function roomFloorTiles(world, room) {
    const tiles = [];
    for (let row = room.y; row < room.y + room.h; row++) {
        for (let col = room.x; col < room.x + room.w; col++) {
            if (world.roomIds.get(col, row) !== room.id) continue;
            if (!world.isFloor(col, row) || world.isWall(col, row)) continue;
            tiles.push({ col, row });
        }
    }
    return tiles;
}

/** @returns {Object} The player's feet in world pixels. */
function feetOf(player) {
    const box = player.getHitbox();
    return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/**
 * An earthquake floor: every so often the ground rumbles, the screen shakes,
 * rocks fall near the player, and every enemy nearby is stunned for a moment.
 */
export class Earthquake {
    /**
     * @param {Function} random - Returns numbers in [0, 1).
     */
    constructor(random = Math.random) {
        this.random = random;
        this.phase = "calm";
        this.timer = this.nextGap();
        this.room = null;
        this.rocks = [];
        this.stunned = [];
        this.time = 0;
    }

    /** Frames until the next quake. */
    nextGap() {
        this.gapRoll = this.random() * 2 - 1;
        this.gap = this.gapFrames();
        return this.gap;
    }

    gapFrames() {
        const interval = setting("quakeInterval", 120);
        const variability = Math.min(setting("quakeVariability", 45), interval - 1);
        return 60 * (interval + this.gapRoll * variability);
    }

    // A room must actually be locked, with the player inside its owned floor.
    sealedRoom({room, player, world, tileSize}) {
        if (!room || room.state !== "active" || !room.gates?.length || !room.gates.every(gate => gate.closed)) return null;
        const feet = feetOf(player);
        return world.roomIds?.get(Math.floor(feet.x / tileSize), Math.floor(feet.y / tileSize)) === room.id ? room : null;
    }

    // Calm time pauses outside sealed rooms; an interrupted quake never carries
    // falling rocks or its warning into another room.
    cancel() {
        if (this.phase !== "calm" || this.rocks.length) this.timer = this.nextGap();
        this.phase = "calm";
        this.rocksLeft = 0;
        this.rocks = [];
        this.stunned = [];
        this.room = null;
    }

    /**
     * Advances the quake cycle and any falling rocks.
     * @param {number} frameScale - Frames passed since the last update (1 at 60 FPS).
     * @param {Object} ctx - {player, enemies, world, tileSize, camera, room}.
     * @returns {string|null} A message to show, when a quake begins or ends.
     */
    update(frameScale, ctx) {
        const room = this.sealedRoom(ctx);
        if (!room || (this.room && this.room !== room)) this.cancel();
        if (!room) return null;
        this.room = room;
        // Apply developer timing changes live, keeping the fraction of the
        // sampled interval already elapsed instead of rolling every frame.
        if (this.phase === "calm") {
            const gap = this.gapFrames();
            if (gap !== this.gap) {
                this.timer *= gap / this.gap;
                this.gap = gap;
            }
        }
        this.time += frameScale;
        let message = null;
        this.timer -= frameScale;
        if (this.phase === "calm" && this.timer <= 0) {
            this.phase = "warning";
            this.timer = QUAKE_WARNING_FRAMES;
            message = "The ground rumbles...";
            ctx.camera?.shake(1.5, QUAKE_WARNING_FRAMES);
        } else if (this.phase === "warning") {
            ctx.camera?.shake(1.5, 10);
            if (this.timer <= 0) {
                this.phase = "shaking";
                this.timer = QUAKE_SHAKE_FRAMES;
                this.rocksLeft = ROCKS_PER_QUAKE;
                message = "EARTHQUAKE! Watch for falling rocks!";
                this.stun(ctx.enemies);
            }
        } else if (this.phase === "shaking") {
            ctx.camera?.shake(6, 20);
            // Rocks drop one after another across the quake, not all at once.
            const due = Math.ceil(ROCKS_PER_QUAKE * (1 - this.timer / QUAKE_SHAKE_FRAMES));
            while (this.rocksLeft > 0 && ROCKS_PER_QUAKE - this.rocksLeft < due) {
                // Every third rock aims right at the player, so standing still is risky.
                this.dropRock(ctx, this.rocksLeft % 3 === 0);
                this.rocksLeft--;
            }
            if (this.timer <= 0) {
                this.phase = "calm";
                this.timer = this.nextGap();
            }
        }
        this.updateRocks(frameScale, ctx);
        // The game counts stunFrames down (slower under Time Warp); this only
        // keeps track of who to draw stars over.
        this.stunned = this.stunned.filter(enemy => enemy.stunFrames > 0 && enemy.isAlive());
        return message;
    }

    /** Stuns every living enemy given; bosses shake it off twice as fast. */
    stun(enemies = []) {
        for (const enemy of enemies) {
            if (!enemy.isAlive() || enemy.tutorialDummy) continue;
            // Never shortens a longer stun from a spell.
            enemy.stunFrames = Math.max(enemy.stunFrames ?? 0, enemy.isBoss ? STUN_FRAMES / 2 : STUN_FRAMES);
            if (!this.stunned.includes(enemy)) this.stunned.push(enemy);
        }
    }

    /**
     * Picks a floor tile near the player for a rock to land on.
     * @param {boolean} aimed - Land on the player's current spot.
     */
    dropRock(ctx, aimed) {
        const { player, world, tileSize } = ctx;
        const room = this.sealedRoom(ctx);
        if (!room) return;
        const feet = feetOf(player);
        const validTile = (col, row) => world.roomIds.get(col, row) === room.id && world.isFloor(col, row) && !world.isWall(col, row);
        let target = null;
        if (aimed && validTile(Math.floor(feet.x / tileSize), Math.floor(feet.y / tileSize))) target = { x: feet.x, y: feet.y };
        for (let tries = 0; !target && tries < 20; tries++) {
            const col = Math.floor(feet.x / tileSize + (this.random() * 2 - 1) * 6);
            const row = Math.floor(feet.y / tileSize + (this.random() * 2 - 1) * 5);
            if (validTile(col, row)) {
                target = { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize };
            }
        }
        if (target) this.rocks.push({ ...target, fall: ROCK_FALL_FRAMES, debris: 0, spin: this.random() * 6 });
    }

    /** Lands rocks whose fall is over: they hurt the player and enemies they hit. */
    updateRocks(frameScale, ctx) {
        for (const rock of this.rocks) {
            if (rock.fall > 0) {
                rock.fall = Math.max(0, rock.fall - frameScale);
                if (rock.fall === 0) this.land(rock, ctx);
            } else rock.debris = Math.max(0, rock.debris - frameScale);
        }
        this.rocks = this.rocks.filter(rock => rock.fall > 0 || rock.debris > 0);
    }

    land(rock, ctx) {
        rock.debris = ROCK_DEBRIS_FRAMES;
        ctx.camera?.shake(4, 10);
        const damage = setting("rockDamage", 15);
        const feet = feetOf(ctx.player);
        if (Math.hypot(feet.x - rock.x, feet.y - rock.y) < ROCK_RADIUS) ctx.player.takeDamage(damage);
        for (const enemy of ctx.enemies ?? []) {
            if (!enemy.isAlive()) continue;
            const ex = enemy.x + enemy.size / 2, ey = enemy.y + enemy.size / 2;
            if (Math.hypot(ex - rock.x, ey - rock.y) < ROCK_RADIUS + enemy.size / 3) enemy.takeDamage(damage);
        }
    }

    /** Draws shadows, falling rocks, debris and stun stars. Call with the camera applied. */
    display() {
        push();
        noStroke();
        for (const rock of this.rocks) {
            if (rock.fall > 0) {
                // The shadow grows as the rock gets closer.
                const t = 1 - rock.fall / ROCK_FALL_FRAMES;
                fill(0, 0, 0, 60 + 110 * t);
                ellipse(rock.x, rock.y, 8 + 18 * t, 4 + 9 * t);
                const height = rock.fall * 6;
                this.drawRock(rock.x, rock.y - height - 6, rock.spin + rock.fall * 0.15);
            } else {
                // Debris chips fly outward and fade.
                const t = 1 - rock.debris / ROCK_DEBRIS_FRAMES;
                fill(120, 105, 90, 255 * (1 - t));
                for (let i = 0; i < 6; i++) {
                    const angle = i * Math.PI / 3 + rock.spin;
                    rect(rock.x + Math.cos(angle) * 16 * t - 2, rock.y + Math.sin(angle) * 10 * t - 2 - 8 * Math.sin(t * Math.PI), 4, 4);
                }
                fill(70, 62, 55, 200 * (1 - t));
                ellipse(rock.x, rock.y, 22, 10);
            }
        }
        // Little stars circle the heads of stunned enemies.
        for (const enemy of this.stunned) {
            const cx = enemy.x + enemy.size / 2, top = enemy.y - 4;
            for (let i = 0; i < 3; i++) {
                const angle = this.time * 0.12 + i * Math.PI * 2 / 3;
                fill(255, 230, 90);
                this.drawStar(cx + Math.cos(angle) * enemy.size * 0.35, top + Math.sin(angle) * 3);
            }
        }
        pop();
    }

    drawRock(x, y, spin) {
        push();
        translate(x, y);
        rotate(spin);
        fill(95, 85, 78);
        stroke(55, 48, 44);
        strokeWeight(1);
        beginShape();
        for (const [px, py] of [[-7, -3], [-3, -7], [4, -6], [8, -1], [5, 6], [-2, 7], [-8, 3]]) vertex(px, py);
        endShape(CLOSE);
        noStroke();
        fill(140, 128, 118);
        rect(-3, -4, 4, 3);
        pop();
    }

    drawStar(x, y) {
        rect(x - 1, y - 3, 2, 6);
        rect(x - 3, y - 1, 6, 2);
    }
}

/**
 * A "floor is lava" room. While its fight is on, random tiles heat up and turn
 * to lava, and the tile under the player heats up fastest, so standing still
 * burns. Lava cools again after a while, and the whole room cools once cleared.
 */
export class LavaRoom {
    /**
     * @param {Object} room - The room the lava is in.
     * @param {Object[]} tiles - Its floor tiles, from roomFloorTiles().
     * @param {Function} random - Returns numbers in [0, 1).
     */
    constructor(room, tiles, random = Math.random) {
        this.room = room;
        this.random = random;
        this.tiles = tiles.map(({ col, row }) => ({ col, row, heat: 0, lava: 0, heating: false }));
        this.byKey = new Map(this.tiles.map(tile => [tile.col + "," + tile.row, tile]));
        this.pickTimer = 0;
        this.burnTimer = 0;
        this.announced = false;
        this.time = 0;
    }

    /** @returns {Object|undefined} The tile at a world position, if it is in this room. */
    tileAt(x, y, tileSize) {
        return this.byKey.get(Math.floor(x / tileSize) + "," + Math.floor(y / tileSize));
    }

    /**
     * Heats and cools the floor and burns the player standing on lava.
     * @param {number} frameScale - Frames passed since the last update (1 at 60 FPS).
     * @param {boolean} active - Whether the room's fight is on.
     * @param {Object} player - The player.
     * @param {number} tileSize - Tile size in world pixels.
     * @returns {string|null} A message to show the first time the floor heats up.
     */
    update(frameScale, active, player, tileSize) {
        this.time += frameScale;
        let message = null;
        if (active && !this.announced) {
            this.announced = true;
            message = "The floor is turning to lava! Keep moving!";
        }
        const feet = feetOf(player);
        const underfoot = active ? this.tileAt(feet.x, feet.y, tileSize) : null;
        if (active) {
            this.pickTimer -= frameScale;
            if (this.pickTimer <= 0) {
                this.pickTimer = HEAT_PICK_FRAMES;
                // A couple of tiles start warming up on their own every half second.
                for (let i = 0; i < 2; i++) {
                    const tile = this.tiles[Math.floor(this.random() * this.tiles.length)];
                    if (tile && tile.lava <= 0) tile.heating = true;
                }
            }
        }
        for (const tile of this.tiles) {
            if (tile.lava > 0) {
                tile.lava = Math.max(0, tile.lava - frameScale);
                if (tile.lava === 0 || !active) { tile.lava = 0; tile.heat = 0.99; tile.heating = false; }
                continue;
            }
            const rate = !active ? 0 : tile === underfoot ? STANDING_HEAT : tile.heating ? RANDOM_HEAT : 0;
            if (rate > 0) tile.heat += rate * frameScale;
            else tile.heat = Math.max(0, tile.heat - COOL_RATE * frameScale);
            if (tile.heat >= 1) {
                tile.heat = 1;
                tile.lava = LAVA_FRAMES;
                tile.heating = false;
            }
        }
        // Lava burns in ticks rather than every frame.
        if (underfoot && underfoot.lava > 0) {
            this.burnTimer -= frameScale;
            if (this.burnTimer <= 0) {
                this.burnTimer = LAVA_TICK_FRAMES;
                player.takeDamage(setting("lavaDamage", 4));
            }
        } else this.burnTimer = 0;
        return message;
    }

    /** @returns {boolean} Whether any tile is still warm, so it needs drawing. */
    get warm() {
        return this.tiles.some(tile => tile.heat > 0 || tile.lava > 0);
    }

    /**
     * Draws warm and molten tiles. Call with the camera applied, after lighting,
     * so lava glows in the dark.
     * @param {number} tileSize - Tile size in world pixels.
     * @param {Function} visible - (x, y, w, h) => whether that area is on screen.
     */
    display(tileSize, visible = () => true) {
        if (!this.warm) return;
        push();
        noStroke();
        for (const tile of this.tiles) {
            if (tile.heat <= 0 && tile.lava <= 0) continue;
            const x = tile.col * tileSize, y = tile.row * tileSize;
            if (!visible(x, y, tileSize, tileSize)) continue;
            if (tile.lava > 0) {
                const pulse = 0.5 + 0.5 * Math.sin(this.time * 0.08 + tile.col * 1.3 + tile.row * 0.7);
                // Fades back to warm stone over its last half second.
                const fade = Math.min(1, tile.lava / 30);
                fill(200 + 40 * pulse, 60 + 50 * pulse, 20, 230 * fade);
                rect(x, y, tileSize, tileSize);
                fill(255, 200, 80, 200 * fade);
                const bubble = (this.time * 0.05 + tile.col * 0.37 + tile.row * 0.61) % 1;
                rect(x + ((tile.col * 7 + tile.row * 3) % (tileSize - 6)) + 1, y + tileSize * (1 - bubble) - 3, 3, 3);
                fill(255, 240, 160, 120 * pulse * fade);
                rect(x + 4, y + 4, tileSize - 8, 2);
            } else {
                // Warming tiles glow from dull red to bright orange, and flicker near the end.
                const flicker = tile.heat > 0.75 && Math.floor(this.time / 6) % 2 === 0 ? 40 : 0;
                fill(180 + flicker, 50 + 60 * tile.heat, 20, 40 + 140 * tile.heat);
                rect(x + 1, y + 1, tileSize - 2, tileSize - 2);
            }
        }
        pop();
    }
}

/**
 * Rolls this floor's hazards.
 * @param {Object} world - The generated floor.
 * @param {number} tileSize - Tile size in world pixels.
 * @param {Function} random - Returns numbers in [0, 1).
 * @param {Function} canBeLava - Whether a room may become a lava room.
 * @returns {{earthquake: Earthquake|null, lavaRoom: LavaRoom|null}}
 */
export function rollFloorHazards(world, tileSize, random = Math.random, canBeLava = () => true) {
    const earthquake = random() < setting("earthquakeChance", 0.02) ? new Earthquake(random) : null;
    let lavaRoom = null;
    if (world.roomIds && random() < setting("lavaChance", 0.35)) {
        const options = world.rooms.filter(room => room.id !== 0 && canBeLava(room));
        const room = options[Math.floor(random() * options.length)];
        const tiles = room ? roomFloorTiles(world, room) : [];
        if (tiles.length) lavaRoom = new LavaRoom(room, tiles, random);
    }
    return { earthquake, lavaRoom };
}
