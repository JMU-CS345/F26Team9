import { boxInRoom } from "../world/roomEncounter.js";
import { gameSettings } from "./gameSettings.js";

for (const [key, label] of [
    ["freeze", "Freeze enemies"], ["disableAttacks", "Disable enemy attacks"],
    ["playerHitbox", "Show player hitbox"], ["enemyHitboxes", "Show enemy hitboxes"],
    ["projectileHitboxes", "Show projectile hitboxes"], ["attackRanges", "Show attack ranges"],
    ["lightRadii", "Show light radii"]
]) gameSettings.define("Debugging." + key, label + " (0 off / 1 on)", 0, 0, 1, 1,
    { sessionOnly: true, priority: key === "freeze" || key === "disableAttacks" ? 0 : 10 });

export const debugEnabled = key => Boolean(gameSettings.get("Debugging." + key));

// Find a floor tile whose full body fits, not just its center.
export function safePlacement(world, walls, tileSize, room, size, occupied, origin) {
    const candidates = [];
    for (let row = room.y; row < room.y + room.h; row++) {
        for (let col = room.x; col < room.x + room.w; col++) {
            const x = (col + 0.5) * tileSize - size / 2;
            const y = (row + 0.5) * tileSize - size / 2;
            if (!world.isFloor(col, row)) continue;
            let floor = true;
            for (let r = Math.floor(y / tileSize); r <= Math.floor((y + size - 0.001) / tileSize); r++)
                for (let c = Math.floor(x / tileSize); c <= Math.floor((x + size - 0.001) / tileSize); c++)
                    if (!world.isFloor(c, r)) floor = false;
            if (!floor || !boxInRoom(world, room.id, { x, y, w: size, h: size }, tileSize) ||
                walls.overlaps({ x, y, w: size, h: size })) continue;
            if (occupied.some(e => x < e.x + e.size && x + size > e.x && y < e.y + e.size && y + size > e.y)) continue;
            candidates.push({ x, y });
        }
    }
    candidates.sort((a, b) => Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(b.x - origin.x, b.y - origin.y));
    return candidates[0] || null;
}

export function removeOrdinaryEnemies(enemies) {
    let count = 0;
    for (const enemy of enemies) {
        if (!enemy.isBoss && enemy.isAlive()) { enemy.health = 0; count++; }
    }
    return count;
}
<<<<<<< Updated upstream
=======

// Ordinary enemies give no debug XP. Bosses must use the normal defeat handler
// even when the player is outside their room, so progression is not skipped.
export function killAllEnemies(enemies, encounter, onBossDefeat) {
    let count = removeOrdinaryEnemies(enemies);
    const bosses = enemies.filter(enemy => enemy.isBoss && !enemy.rewarded);
    for (const boss of bosses) {
        if (boss.isAlive()) { boss.takeDamage(boss.health); count++; }
    }
    encounter?.clearIfEmpty(enemies);
    for (const boss of bosses) {
        if (!boss.isAlive()) onBossDefeat(boss);
    }
    return count;
}

// Shared by the current-room shortcut and fresh boss test fights.
export function teleportPlayerToBossRoom(world, walls, tileSize, encounter, room, boss, player, enemies, seal = true) {
    if (!room || !boss?.isAlive()) return false;
    const position = safePlacement(world, walls, tileSize, room, player.size,
        enemies.filter(enemy => enemy.isAlive()),
        { x: (room.x + 1) * tileSize, y: (room.y + 1) * tileSize });
    if (!position) return false;
    encounter?.leave();
    boss.resetAttack();
    Object.assign(player, position);
    player.stop();
    encounter?.enter(player, seal);
    return true;
}
>>>>>>> Stashed changes
