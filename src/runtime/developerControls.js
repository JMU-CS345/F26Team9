import { combatRoom, roomAtPlayer } from "../world/roomEncounter.js";
import { TILE_SIZE } from "./constants.js";
import { gameSettings } from "../config/gameSettings.js";
import { clearEnemyBombs, showMessage } from "./common.js";
import { markDebugProgress } from "./checkpoints.js";
import { debugEnabled, killAllEnemies, safePlacement } from "../config/debugSettings.js";
import { dropXp } from "./combatRewards.js";
import { refreshGateLighting } from "./worldLifecycle.js";
import { startBossTest, startSpellTest, teleportToBossRoom, teleportToRiddleStatue } from "./playtesting.js";
import { bossTestingRows } from "../entities/floorBoss.js";
import { exitSpellTest } from "./playtestState.js";
import { ENEMY_TYPES } from "../entities/enemyRegistry.js";
import { Enemy } from "../entities/enemyActor.js";
import { Projectile } from "../combat/projectile.js";

/** Runtime controls are not exported as shared balancing defaults. */
export function addPlayerControls(game) {
    const stats = game.player.stats;
    const adjust = (value, delta, max) => Math.max(0, Math.min(max, value + delta));
    game.ui.developerMenu.addPage("Player", [
        { label: "Current health", priority: 1, value: () => `${Math.ceil(stats.health)}/${stats.maxHealth}`,
            change: dir => { stats.health = adjust(stats.health, dir * 5, stats.maxHealth); } },
        { label: "Current mana", priority: 3, value: () => `${Math.floor(stats.mana)}/${stats.maxMana}`,
            change: dir => { stats.mana = adjust(stats.mana, dir * 5, stats.maxMana); } },
        { label: "Level", priority: 6, value: () => stats.level, change: dir => stats.changeLevel(dir), noRepeat: true },
        { label: "Gold", priority: 7, value: () => game.progress.inventory.gold, change: dir => game.progress.inventory.setGold(game.progress.inventory.gold + dir * 25) },
        { label: "Current XP", priority: 8, value: () => `${Math.floor(stats.experience)}/${stats.experienceToNext}`,
            change: dir => { stats.experience = adjust(stats.experience, dir * 10, stats.experienceToNext - 1); } },
        { label: "Reset spell cooldowns", priority: 9, action: () => { game.combat.spellCaster.cooldowns = {}; } }
    ]);
}

export function addDungeonControls(game) {
    const currentRoom = () => game.area.encounter ? roomAtPlayer(game.area.world, game.player, TILE_SIZE) : null;
    game.ui.developerMenu.addPage("Dungeon", [
        { label: "Dungeon seed", value: () => game.area.inTown ? "Town" : game.area.world.seed ?? "Legacy" },
        { label: "Current room", value: () => currentRoom()?.templateId ?? (game.area.inTown ? "Town" : "Hallway") },
        { label: "Encounter state", value: () => currentRoom()?.state ?? "None" },
        { label: "Enemies remaining", value: () => game.area.encounter?.targets(game.area.enemies).length ?? 0 },
        { label: "Map size (tiles)", value: () => `${game.area.world.cols} x ${game.area.world.rows}` },
        { label: "Generation time", value: () => game.area.inTown ? "N/A" : `${game.area.generationMs.toFixed(0)} ms` },
        { label: "Hostile objects", value: () => game.area.enemyProjectiles.length + game.area.enemyBombs.length },
        { label: "Dungeon cache", value: () => `${(game.render.worldRenderer.cacheBytes / 1048576).toFixed(1)} MiB` }
    ]);
    let mapWorld = null, mapRevision = -1, floorRuns = [];
    game.ui.developerMenu.setPageHeader("Dungeon", ({ x, y, width, height }) => {
        fill(20, 24, 32);
        stroke(88, 96, 116);
        strokeWeight(1);
        rect(x - 5, y, width, height, 4);
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        textSize(12);
        text("Floor overview", x + 6, y + 12);
        if (game.area.inTown || !game.area.world?.floor) {
            fill(180);
            textAlign(CENTER, CENTER);
            text("Town / no dungeon floor", x - 5 + width / 2, y + height / 2 + 8);
            return;
        }
        const pad = 8;
        const innerW = width - pad * 2, innerH = height - 26 - pad;
        // Fit the entire floor, even when a large map needs subpixel tiles.
        const scale = Math.min(innerW / game.area.world.cols, innerH / game.area.world.rows);
        const mapW = game.area.world.cols * scale, mapH = game.area.world.rows * scale;
        const mapX = x - 5 + (width - mapW) / 2;
        const mapY = y + 26 + (innerH - mapH) / 2;
        noStroke();
        fill(10, 12, 18);
        rect(mapX, mapY, mapW, mapH);
        // Cache contiguous floor runs; the preview need not scan every tile every frame.
        if (mapWorld !== game.area.world || mapRevision !== game.area.world.floor.revision) {
            mapWorld = game.area.world;
            mapRevision = game.area.world.floor.revision;
            floorRuns = [];
            for (let row = 0; row < game.area.world.rows; row++) {
                let col = 0;
                while (col < game.area.world.cols) {
                    if (!game.area.world.isFloor(col, row)) { col++; continue; }
                    const start = col;
                    while (col < game.area.world.cols && game.area.world.isFloor(col, row)) col++;
                    floorRuns.push([start, row, col - start]);
                }
            }
        }
        fill(194, 184, 160);
        for (const [col, row, length] of floorRuns) {
            rect(mapX + col * scale, mapY + row * scale, length * scale, scale);
        }
        const active = currentRoom();
        if (active) {
            noFill();
            stroke(255, 210, 90);
            strokeWeight(Math.max(1, scale * 0.75));
            rect(mapX + active.x * scale, mapY + active.y * scale, active.w * scale, active.h * scale);
        }
        const px = (game.player.x + game.player.size / 2) / TILE_SIZE;
        const py = (game.player.y + game.player.size / 2) / TILE_SIZE;
        noStroke();
        fill(90, 220, 255);
        const dot = Math.max(3, Math.min(6, scale * 2));
        rect(mapX + px * scale - dot / 2, mapY + py * scale - dot / 2, dot, dot, 1);
        const labelRoom = (room, label, color) => {
            if (!room) return;
            const [fx, fy] = room.focus ?? [room.w / 2 - 0.5, room.h / 2 - 0.5];
            textAlign(CENTER, CENTER);
            textSize(8);
            stroke(15, 17, 23);
            strokeWeight(2);
            fill(color);
            const half = textWidth(label) / 2 + 2;
            const labelX = Math.max(x - 5 + half, Math.min(x - 5 + width - half,
                mapX + (room.x + fx + 0.5) * scale));
            text(label, labelX, mapY + (room.y + fy + 0.5) * scale);
        };
        labelRoom(game.area.world.rooms[0], "START", "#a5efa9");
        labelRoom(game.area.bossRoom, "BOSS", "#ff9696");
        for (const room of game.area.world.rooms) {
            if (room.category === "Treasure / utility" || (!game.area.world.roomIds && game.area.chests.some(chest =>
                chest.x / TILE_SIZE >= room.x && chest.x / TILE_SIZE < room.x + room.w &&
                chest.y / TILE_SIZE >= room.y && chest.y / TILE_SIZE < room.y + room.h))) {
                labelRoom(room, "CHEST", "#ffe099");
            }
        }
        if (!game.area.world.roomIds) for (const vault of game.area.world.vaults) labelRoom(vault, "CHEST", "#ffe099");
    }, 282);
}

export function addDebugControls(game) {
    const toggle = (key, label) => ({label, value: () => gameSettings.get(key) ? "On" : "Off", noRepeat: true,
        change: () => {
            const next=1-gameSettings.get(key);
            if(key==="Playtesting.wallCollisions" && next && game.area.walls.overlaps(game.player.getHitbox())) {
                if(game.area.lastSafePosition) {game.player.x=game.area.lastSafePosition.x; game.player.y=game.area.lastSafePosition.y; game.player.stop();}
                if(game.area.walls.overlaps(game.player.getHitbox())) {showMessage(game, "Move onto clear floor first",120); return;}
            }
            gameSettings.set(key,next); game.ui.developerMenu.saveSettings();
        }});
    game.ui.developerMenu.addPage("Playtesting", [...(game.ui.developerMenu.pages.get("Playtesting") || []),
        toggle("Player.invincible", "Infinite Health"), toggle("Player.infiniteMana", "Infinite Mana"),
        toggle("Dungeon.sealDoors", "Lock Room Gates"), toggle("Playtesting.wallCollisions", "Wall Collisions")]);
    const activeDungeon = () => !game.area.inTown && !game.transition.gateTimer && !game.ui.floorChoice && !game.ui.gameOver;
    const living = () => game.area.enemies.filter(enemy => enemy.isAlive());
    game.ui.developerMenu.addPage("Enemies", [
        { label: "Kill All Enemies (includes boss)", confirm: true, priority: 0, action: () => {
            if (!activeDungeon()) { showMessage(game, "Only available in an active dungeon", 120); return; }
            game.area.enemyProjectiles = [];
            clearEnemyBombs(game);
            game.combat.bossCaster.effects = [];
            if (!markDebugProgress(game)) return;
            const count = killAllEnemies(game.area.enemies, game.area.encounter, dropXp.bind(null, game));
            game.area.earthquake?.cancel();
            refreshGateLighting(game);
            showMessage(game, `Removed ${count} enemies`, 120);
        } }
    ]);
    game.ui.developerMenu.addAction("Teleport to miniboss room", () => {
        if (activeDungeon()) teleportToBossRoom(game);
    }, true);
    game.ui.developerMenu.addAction("Teleport to riddle statue", () => {
        if (activeDungeon()) teleportToRiddleStatue(game);
    }, true);
    game.ui.developerMenu.addPage("Playtesting.Boss Testing", bossTestingRows(startBossTest.bind(null, game)));
    game.ui.developerMenu.addAction("Spell Test", startSpellTest.bind(null, game), true);
    game.ui.developerMenu.addAction("Reset Spell Test", () => { if (game.spellTest) startSpellTest(game); });
    game.ui.developerMenu.addAction("Exit Spell Test", exitSpellTest.bind(null, game), true);
    game.ui.developerMenu.addPage("Enemies.Spawn enemy", ENEMY_TYPES.map(type => ({ label: type, action: () => {
        if (!activeDungeon()) { showMessage(game, "Spawn only in an active dungeon", 120); return; }
        const col = Math.floor((game.player.x + game.player.size / 2) / TILE_SIZE);
        const row = Math.floor((game.player.y + game.player.size / 2) / TILE_SIZE);
        const room = game.area.encounter ? roomAtPlayer(game.area.world, game.player, TILE_SIZE) :
            game.area.world.rooms.find(room => col >= room.x && col < room.x + room.w && row >= room.y && row < room.y + room.h);
        if (!room) { showMessage(game, "Move into a room to spawn an enemy", 120); return; }
        if (game.area.encounter && !combatRoom(room)) { showMessage(game, "Spawn in a combat room", 120); return; }
        const size = gameSettings.get("Enemies." + type + ".size");
        const position = safePlacement(game.area.world, game.area.walls, TILE_SIZE, room, size, [...living(), game.player], game.player);
        if (!position) { showMessage(game, "No safe spawn position", 120); return; }
        if (!markDebugProgress(game)) return;
        const enemy = new Enemy(position.x + (size - 25) / 2, position.y + (size - 25) / 2,
            game.assets.enemySprites[type] || {}, { type, health: 2, balance: gameSettings });
        if (game.area.encounter) {
            enemy.roomId = room.id;
            if (room.state === "cleared") room.state = "unvisited";
        }
        game.area.enemies.push(enemy);
        enemy.syncBalance(game.area.world, TILE_SIZE, game.area.walls, game.area.enemies, game.player);
        showMessage(game, "Spawned " + type, 120);
    } })));
}

/** Draw debug geometry in world coordinates, without changing collisions. */
export function drawDebugGeometry(game) {
    const playerBox = debugEnabled("playerHitbox"), enemyBoxes = debugEnabled("enemyHitboxes");
    const shots = debugEnabled("projectileHitboxes"), ranges = debugEnabled("attackRanges");
    if (!playerBox && !enemyBoxes && !shots && !ranges) return;
    push();
    noFill();
    strokeWeight(1 / game.render.camera.zoom);
    const box = entity => { const b = entity.getHitbox(); rect(b.x, b.y, b.w, b.h); };
    if (playerBox) { stroke(100, 255, 180); box(game.player); }
    if (enemyBoxes) { stroke(255, 100, 100); for (const enemy of game.area.enemies) if (enemy.isAlive()) box(enemy); }
    if (shots) {
        stroke(255, 200, 80);
        for (const shot of game.area.enemyProjectiles) circle(shot.x, shot.y, shot.radius * 2);
        for (const bomb of game.area.enemyBombs) circle(bomb.x, bomb.y, bomb.radius * 2);
        for (const caster of [game.combat.spellCaster, game.combat.bossCaster]) for (const effect of caster.effects) {
            if (effect instanceof Projectile && !effect.exploding) circle(effect.x, effect.y, Math.max(1, effect.style.collisionRadius * 2 || 0));
        }
    }
    if (ranges) {
        stroke(175, 125, 255, 150);
        for (const enemy of game.area.enemies) if (enemy.isAlive()) {
            const kinds = { skeleton: ["sword"], goblin: ["knife", "rush"], slime: ["slime"], bat: ["swoop"] };
            for (const kind of kinds[enemy.type] || []) {
                const range = enemy.setting(kind + ".range", 0);
                if (range > 0) circle(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, range * 2);
            }
            if (enemy.isBoss) circle(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, enemy.setting("spellRange", 240) * 2);
        }
    }
    pop();
}
