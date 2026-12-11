// Run with: node tests/RockfallRegression.mjs
import assert from 'node:assert/strict';
import { gameSettings } from '../src/config/gameSettings.js';
import { Earthquake, rollFloorHazards, QUAKE_MIN_GAP, QUAKE_MAX_GAP,
    QUAKE_WARNING_FRAMES, ROCK_FALL_FRAMES } from '../src/world/floorHazards.js';

const prefix = 'Dungeon.Hazards.';
const saved = gameSettings.snapshot();
const room = { id: 1, state: 'active', gates: [{closed: true}, {closed: true}], x: 0, y: 0, w: 10, h: 10 };
const other = { ...room, id: 2, x: 10 };
const world = { rooms: [room, other], roomIds: {get: (c,r) => r >= 0 && r < 10 && c >= 0 && c < 20 ? (c < 10 ? 1 : 2) : -1},
    isFloor: (c,r) => c >= 0 && c < 20 && r >= 0 && r < 10, isWall: () => false };
const player = { col: 5, row: 5, damage: 0,
    getHitbox() { return {x: this.col * 25 + 7, y: this.row * 25 + 7, w: 11, h: 11}; },
    takeDamage(damage) { this.damage += damage; } };
const camera = { calls: 0, shake() { this.calls++; } };
const ctx = { player, world, room, tileSize: 25, enemies: [], camera };
const update = (quake, frames) => { for (let i = 0; i < frames; i++) quake.update(1, ctx); };
try {
    gameSettings.reset(prefix.slice(0,-1));
    assert.equal(gameSettings.get(prefix+'earthquakeChance'), .02);
    assert.equal(new Earthquake(() => 0).timer, QUAKE_MIN_GAP);
    assert.ok(Math.abs(new Earthquake(() => .999999).timer - QUAKE_MAX_GAP) < .01);
    assert.equal(rollFloorHazards(world, 25, () => .02).earthquake, null);
    assert.ok(rollFloorHazards(world, 25, () => .019).earthquake);
    gameSettings.set(prefix+'quakeInterval', 5);
    gameSettings.set(prefix+'quakeVariability', 0);
    const quake = new Earthquake(() => .5);
    assert.equal(quake.timer, 300);
    room.gates[0].closed = false;
    update(quake, 2000);
    assert.equal(quake.timer, 300);
    assert.equal(camera.calls, 0);
    room.gates[0].closed = true;
    ctx.room = null;
    update(quake, 2000);
    assert.equal(quake.timer, 300);
    ctx.room = room;
    player.col = 12; // outside the active sealed room
    update(quake, 2000);
    assert.equal(quake.timer, 300);
    player.col = 5;
    update(quake, 299);
    assert.equal(quake.phase, 'calm');
    update(quake, 1);
    assert.equal(quake.phase, 'warning');
    update(quake, QUAKE_WARNING_FRAMES + 1);
    assert.equal(quake.phase, 'shaking');
    quake.dropRock(ctx, true);
    assert.ok(quake.rocks.length > 0);
    room.gates[0].closed = false;
    const damageBefore = player.damage;
    update(quake, ROCK_FALL_FRAMES + 1);
    assert.equal(quake.phase, 'calm');
    assert.equal(quake.rocks.length, 0);
    assert.equal(player.damage, damageBefore);
    assert.equal(quake.timer, 300);
    room.gates[0].closed = true;
    update(quake, 150);
    gameSettings.set(prefix+'quakeInterval', 10);
    update(quake, 1);
    assert.equal(quake.timer, 299); // half of the new interval remains
    gameSettings.set(prefix+'quakeVariability', 3);
    assert.equal(new Earthquake(() => 0).timer, 7*60);
    assert.equal(new Earthquake(() => .5).timer, 10*60);
    gameSettings.set(prefix+'quakeVariability', 300);
    assert.equal(new Earthquake(() => 0).timer, 60); // never a negative interval
    // Near the edge, random targets must never cross into a different room.
    player.col = 9;
    const edge = new Earthquake(() => .99);
    edge.dropRock(ctx, false);
    assert.equal(edge.rocks.length, 0);
    edge.dropRock(ctx, true);
    assert.equal(edge.rocks.length, 1);
    assert.equal(world.roomIds.get(Math.floor(edge.rocks[0].x/25), Math.floor(edge.rocks[0].y/25)), room.id);
    edge.room = room;
    edge.phase = 'shaking';
    player.col = 12;
    ctx.room = other;
    update(edge, 1);
    assert.equal(edge.phase, 'calm');
    assert.equal(edge.rocks.length, 0);
    assert.equal(edge.room, other);
    gameSettings.set(prefix+'earthquakeChance', 0);
    assert.equal(rollFloorHazards(world,25,()=>0).earthquake, null);
    gameSettings.set(prefix+'earthquakeChance', 1);
    assert.ok(rollFloorHazards(world,25,()=>.999).earthquake);
    // Both controls use normal settings definitions and persist through export/import.
    const snapshot = gameSettings.snapshot();
    gameSettings.reset(prefix.slice(0,-1));
    assert.ok(gameSettings.import(snapshot));
    assert.equal(gameSettings.get(prefix+'quakeInterval'), 10);
    assert.equal(gameSettings.get(prefix+'quakeVariability'), 300);
    console.log('PASS: rare floor odds, full first interval, actual sealed gates, corridor exclusion, cancellation, room-local targets, live timing and variability, settings persistence');
} finally { gameSettings.import(saved); }
