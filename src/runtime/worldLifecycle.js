import { createActiveArea } from "./session.js";
import { ambientColor } from "../config/lightingSettings.js";
import { ARRIVE_FRAMES, DUNGEON_AMBIENT, TILE_SIZE, TOWN_AMBIENT } from "./constants.js";
import { createRandom, generateTemplateWorld } from "../world/worldGenerator.js";
import { MAX_CHESTS, MIN_CHESTS, spawnChests } from "../world/chest.js";
import { roomCountForLevel } from "../world/templateGenerator.js";
import { clearEnemyBombs, dungeonValue, showMessage, worldHeight, worldWidth } from "./common.js";
import { bossArenaForTier, shuffleBossOrder } from "../world/floorBossRooms.js";
import { WallCollider } from "../world/wallCollider.js";
import { RoomEncounter, allocateRoomXp, combatRoom } from "../world/roomEncounter.js";
import { spawnEnemies } from "../entities/enemySpawn.js";
import { gameSettings } from "../config/gameSettings.js";
import { chooseBossRoom, inRoom } from "../entities/miniboss.js";
import { spawnFloorBosses } from "../entities/floorBoss.js";
import { SpecialRooms } from "../world/specialRooms.js";
import { rollFloorHazards } from "../world/floorHazards.js";
import { createVaults } from "../world/vault.js";
import { placeRiddleStatue } from "../world/riddleStatue.js";
import { Torch } from "../world/torch.js";
import { DungeonEntrance } from "../world/dungeonEntrance.js";
import { HallwayDoors } from "../world/hallwayDoors.js";
import { DungeonMap } from "../ui/dungeonMap.js";
import { Tutorial, createTutorialWorld } from "../world/tutorial.js";
import { PlayerStats } from "../entities/playerStats.js";
import { StatBars } from "../ui/statBars.js";
import { restoreCheckpoint, saveProgress } from "./checkpoints.js";
import { showParodyAd, startLoading } from "./transitions.js";
import { pickDeal } from "../progression/merchant.js";
import { CASTS_PER_VISIT } from "../world/fishing.js";
import { exitSpellTest } from "./playtestState.js";
import { FloorChoice } from "../ui/floorChoice.js";
import { applyGear } from "../combat/itemEffects.js";

/**
 * Generates a new world, moves the player to the middle of the starting room,
 * and points the camera at them.
 */
export function createWorld(game, skipEntrance = false, testArena = null) {
    // A new seed every time, so each run gets a different layout.
    const seed = Date.now() >>> 0;
    const random = createRandom(seed);
    // 2-3 chests per level. One is locked in a vault; with three, two are.
    const chestCount = MIN_CHESTS + Math.floor(random() * (MAX_CHESTS - MIN_CHESTS + 1));
    const started=performance.now();
    const roomCount = roomCountForLevel(dungeonValue(game, "roomCount",12), dungeonValue(game, "roomGrowth",1.1), game.progress.dungeonLevel);
    const bossTier = game.progress.dungeonLevel;
    const bossArena = testArena ?? bossArenaForTier(game.progress.bossOrder, bossTier);
    const world = generateTemplateWorld(seed, { bossTier, bossArena, roomCount, chestCount, chestScale: dungeonValue(game, "chestScale", 0.75), extended: true });
    if (!world) throw new Error("Could not generate a dungeon with the required boss route");
    clearEnemyBombs(game);
    game.area = createActiveArea();
    game.area.world = world;
    game.player.magicBuffs = {};
    game.render.lighting.ambient = ambientColor(DUNGEON_AMBIENT, false);
    game.area.generationMs=performance.now()-started;
    game.render.worldRenderer.build(game.area.world, 0, 0);
    game.area.walls = new WallCollider(game.area.world, TILE_SIZE);
    game.area.encounter = game.area.world.roomIds ? new RoomEncounter(game.area.world,TILE_SIZE,game.area.walls) : null;
    if (game.combat.spellCaster) game.combat.spellCaster.walls = game.area.walls;
    game.area.enemies = spawnEnemies(game.area.world, TILE_SIZE, game.assets.enemySprites, random, gameSettings, dungeonValue(game, "enemyMultiplier",1));
    if (game.area.world.roomIds) for (const room of game.area.world.rooms) allocateRoomXp(room,game.area.enemies);

    // The miniboss occupies its dedicated arena beyond the mandatory combat rooms.
    game.area.bossRoom = chooseBossRoom(game.area.world);
    game.area.boss = null;
    game.area.floorBosses = [];
    if (game.area.bossRoom) {
        game.area.enemies = game.area.enemies.filter(enemy =>
            !inRoom(game.area.bossRoom, enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, TILE_SIZE));
        game.area.floorBosses = spawnFloorBosses(game.area.world, game.area.bossRoom, TILE_SIZE, game.assets.enemySprites, bossTier, random, gameSettings);
        game.area.boss = game.area.floorBosses[0];
        game.area.enemies.push(...game.area.floorBosses);
    }
    game.area.specialRooms = new SpecialRooms(game.area.world, TILE_SIZE, game.area.boss?.type ?? "goblin");
    // Some floors quake, and some have a room where the floor turns to lava.
    ({ earthquake: game.area.earthquake, lavaRoom: game.area.lavaRoom } = rollFloorHazards(game.area.world, TILE_SIZE, random,
        room => combatRoom(room) && room !== game.area.bossRoom && room.category !== "Miniboss"));
    // Spells still flying on the old level must not carry over.
    if (game.combat.spellCaster) game.combat.spellCaster.effects = [];
    if (game.combat.bossCaster) {
        game.combat.bossCaster.effects = [];
        game.combat.bossCaster.walls = game.area.walls;
    }

    // Vault gates join the walls; plates, keys, and levers claim their tiles first.
    const usedTiles = new Set(game.area.enemies.map(enemy =>
        `${Math.floor((enemy.x+enemy.size/2)/TILE_SIZE)},${Math.floor((enemy.y+enemy.size/2)/TILE_SIZE)}`));
    game.area.vaults = createVaults(game.area.world, TILE_SIZE, game.area.walls, random, usedTiles);
    game.area.chests = [...game.area.vaults.map(vault => vault.chest),
        ...spawnChests(game.area.world, TILE_SIZE, random, Math.max(0, chestCount - game.area.vaults.length), usedTiles)];
    // Statues stand in rooms without a fight, so the player can think in peace.
    game.area.riddleStatue = placeRiddleStatue(game.area.world, TILE_SIZE, random,
        room => !combatRoom(room) && room !== game.area.bossRoom && !["Miniboss", "Boss entrance", "Dungeon exit"].includes(room.category),
        usedTiles);

    // Each torch hangs just below the wall line of its tile, flickering out of sync.
    game.area.torches = game.area.world.torches.map(({ col, row }, i) =>
        new Torch((col + 0.5) * TILE_SIZE, (row + 0.5) * TILE_SIZE + 10, i * 37));

    if (game.area.world.start) {
        const [col, row] = game.area.world.start;
        game.player.x = (col + 0.5) * TILE_SIZE - game.player.size / 2;
        game.player.y = (row + 0.5) * TILE_SIZE - game.player.size / 2;
        game.player.stop();
        game.player.clearKnockback();
    }
    game.area.dungeonEntrance = new DungeonEntrance(game.area.world.rooms[0], TILE_SIZE, game.area.walls, game.player, !skipEntrance && dungeonValue(game, "entranceEnabled", 1));
    game.area.hallwayDoors = new HallwayDoors(game.area.world, TILE_SIZE, game.area.walls);
    game.area.dungeonMap = new DungeonMap(game.area.world, TILE_SIZE);
    game.render.lighting.setWorld(game.area.world, TILE_SIZE, game.area.walls.gates);
    game.area.gateLightState = game.area.walls.gates.map(gate => gate.closed ? '1' : '0').join('');
    // The orb would otherwise fly in from where the player stood on the old level.
    if (game.render.lightOrb) game.render.lightOrb.snapTo(game.player, game.area.walls);

    game.ui.interactPrompt = null;
    syncEnemies(game);
    game.render.camera.setBounds(worldWidth(game), worldHeight(game));
    game.render.camera.snapTo(game.player.x + game.player.size / 2, game.player.y + game.player.size / 2);
}

export function startTutorial(game) {
    const world = createTutorialWorld();
    clearEnemyBombs(game);
    game.area = createActiveArea();
    game.area.world = world;
    game.render.worldRenderer.build(game.area.world, 0, 0);
    game.area.walls = new WallCollider(game.area.world, TILE_SIZE);
    game.area.encounter = new RoomEncounter(game.area.world, TILE_SIZE, game.area.walls);
    game.area.tutorial = new Tutorial(game.area.world, TILE_SIZE, game.area.walls, game.assets.enemySprites, game.progress.inventory, game.player);
    game.area.enemies = game.area.tutorial.enemies;
    game.area.torches = game.area.world.torches.map(({col,row},i) => new Torch((col+.5)*TILE_SIZE,(row+.5)*TILE_SIZE+10,i*37));
    game.combat.spellCaster.effects = []; game.combat.spellCaster.cooldowns = {}; game.combat.spellCaster.walls = game.area.walls;
    game.combat.bossCaster.effects = []; game.combat.bossCaster.walls = game.area.walls;
    game.player.x = game.area.tutorial.start[0] - game.player.size/2;
    game.player.y = game.area.tutorial.start[1] - game.player.size/2;
    game.player.stop(); game.player.clearKnockback();
    game.area.lastSafePosition = null;
    game.area.dungeonMap = new DungeonMap(game.area.world, TILE_SIZE);
    game.render.lighting.setWorld(game.area.world, TILE_SIZE, game.area.walls.gates);
    game.area.gateLightState = game.area.walls.gates.map(gate => gate.closed ? '1' : '0').join('');
    game.render.lightOrb.snapTo(game.player, game.area.walls);
    game.render.camera.setBounds(worldWidth(game), worldHeight(game));
    game.render.camera.snapTo(...game.area.tutorial.start);
    game.ui.interactPrompt = null;
}

export function finishTutorial(game) {
    game.area.tutorial = null;
    game.player.stats.heal(game.player.stats.maxHealth);
    game.player.stats.restoreMana(game.player.stats.maxMana);
    game.progress.inventory.restoreFirstFloorPotions();
    if(!game.progress.inventory.has("heal_spell")) game.progress.inventory.add("heal_spell");
    game.progress.inventory.assign("heal_spell","g");
    game.combat.spellCaster.cooldowns = {};
    game.ui.statBars = new StatBars(game.player.stats);
    saveProgress(game);
    showParodyAd(game, enterDungeon.bind(null, game));
}

export function syncEnemies(game) {
    for (const enemy of game.area.enemies) {
        enemy.enhancedCombat = !enemy.isBoss;
        enemy.floorDamageScale = 1 + (game.progress.dungeonLevel - 1) * gameSettings.get("Dungeon.damageGrowth");
        enemy.syncBalance(game.area.world, TILE_SIZE, game.area.walls, game.area.enemies, game.player);
    }
}

/**
 * Moves the player to the town's spawn point. The town has no enemies, chests,
 * vaults, or boss; its lanterns stand in for the dungeon's torches.
 */
export function enterTown(game, save = true) {
    game.area.tutorial = null;
    game.area.inTown = true;
    if (save) saveProgress(game);
    clearEnemyBombs(game);
    game.area = createActiveArea();
    game.area.inTown = true;
    game.area.world = game.hub.town;
    game.area.dungeonMap = game.hub.townMap;
    game.area.walls = game.hub.town.collider;
    game.render.lighting.ambient = ambientColor(TOWN_AMBIENT, true);
    // The town has no floor/wall tiles, so lights are not blocked there.
    game.render.lighting.occlusion = null;
    game.area.torches = game.hub.town.lanterns;
    // Spells still flying in the dungeon must not carry over.
    if (game.combat.spellCaster) {
        game.combat.spellCaster.effects = [];
        game.combat.spellCaster.walls = game.area.walls;
    }
    if (game.combat.bossCaster) {
        game.combat.bossCaster.effects = [];
        game.combat.bossCaster.walls = game.area.walls;
    }

    // The spawn point is where the player's feet go.
    const [x, y] = game.hub.town.spawn;
    game.player.x = x - (game.player.hitbox.x + game.player.hitbox.w / 2);
    game.player.y = y - (game.player.hitbox.y + game.player.hitbox.h / 2);
    game.player.stop();
    game.player.clearKnockback();
    if (game.render.lightOrb) game.render.lightOrb.snapTo(game.player, game.area.walls);

    game.render.camera.setBounds(worldWidth(game), worldHeight(game));
    game.render.camera.snapTo(game.player.x + game.player.size / 2, game.player.y + game.player.size / 2);
    for (const villager of game.hub.villagers) villager.reset();
    // New jobs around town each visit; an accepted job carries over.
    game.hub.sideQuests.refresh(game.hub.villagers);
    game.hub.critters.reset();
    game.hub.hidingBarrels.reset();
    // Every trip back to town brings a new deal at the market and rested fish.
    game.hub.marketDeal = pickDeal(Math.random, game.hub.marketDeal);
    game.hub.fishingCasts.left = CASTS_PER_VISIT;
    game.ui.fishing = null;
}

/**
 * Developer shortcut: jumps straight to the town from anywhere. The dungeon
 * level is unchanged, so the entrance leads back to the same level.
 */
export function teleportToTown(game) {
    if (game.area.tutorial || game.progress.selectedClass === null) { showMessage(game, "Finish the tutorial first", 120); return; }
    if (game.spellTest) {exitSpellTest(game); return;}
    if (game.ui.developerMenu.isOpen) game.ui.developerMenu.toggle();
    if (game.area.inTown) {
        showMessage(game, "Already in town", 120);
        return;
    }
    // Anything mid-transition is cancelled.
    game.ui.floorChoice = null;
    game.transition.gateTimer = 0;
    game.player.speedBoostFrames = 0;
    game.player.shieldFrames = 0;
    enterTown(game);
    game.transition.arriveTimer = ARRIVE_FRAMES;
    showMessage(game, "Teleported to town. The dungeon entrance leads to level " + game.progress.dungeonLevel + ".", 240);
}

/** Takes the stairs down to the current dungeon level, behind a loading screen. */
export function enterDungeon(game) {
    if (game.area.inTown) saveProgress(game);
    // The stock market takes a step every time the player heads down.
    game.progress.stockMarket?.step();
    startLoading(game, "dungeon", loadDungeon.bind(null, game));
}

/** Builds the current dungeon level and puts the player at its start. */
export function loadDungeon(game) {
    game.hub.sodaBubbles.clear();
    game.hub.hidingBarrels.reset();
    // Leaving town ends any side quest unfinished, and what the villager was saying.
    const dropped = game.hub.sideQuests.abandon();
    game.ui.dialogueFrames = 0;
    createWorld(game);
    game.transition.arriveTimer = ARRIVE_FRAMES;
    showMessage(game, "Dungeon level " + game.progress.dungeonLevel
        + (dropped ? "   (Quest for " + dropped.giver.name + " abandoned)" : ""), dropped ? 240 : 180);
}

// Gate tiles occlude light only when their state changes, not on every frame.
export function refreshGateLighting(game) {
    if (!game.area.walls?.gates || !game.render.lighting || game.area.inTown) return;
    const state=game.area.walls.gates.map(gate=>gate.dynamic?`${gate.tiles[0].join(',')}:${Number(gate.closed)}`:gate.closed?'1':'0').join('|');
    if (state===game.area.gateLightState) return;
    game.area.gateLightState=state;
    game.render.lighting.updateGateTiles(game.area.world, game.area.walls.gates);
}

/**
 * Counts down the gate sequence and moves the player on when it ends.
 * @param {number} frameScale - Elapsed time in 60 FPS frames.
 */
export function updateGates(game, frameScale) {
    game.transition.arriveTimer = Math.max(0, game.transition.arriveTimer - frameScale);
    if (game.transition.gateTimer <= 0) return;
    game.transition.gateTimer = Math.max(0, game.transition.gateTimer - frameScale);
    if (game.transition.gateTimer === 0) {
        // Going deeper goes straight to the next floor, without an ad in between.
        if (game.transition.gateDestination === FloorChoice.TOWN) startLoading(game, "town", returnToTown.bind(null, game));
        else startLoading(game, "dungeon", goToNextLevel.bind(null, game), { floor: game.progress.dungeonLevel + 1 });
    }
}

/** Moves the player down to a new, harder dungeon level, keeping their stats and items. */
export function goToNextLevel(game) {
    if (game.spellTest) { exitSpellTest(game); return; }
    game.progress.dungeonLevel++;
    game.player.stats.heal(game.player.stats.maxHealth);
    game.player.stats.restoreMana(game.player.stats.maxMana);
    createWorld(game);
    game.transition.arriveTimer = ARRIVE_FRAMES;
    showMessage(game, "Dungeon level " + game.progress.dungeonLevel, 180);
}

/**
 * Brings the player back to town after a cleared floor, healed. The dungeon
 * entrance then leads to the next level down.
 */
export function returnToTown(game) {
    if (game.spellTest) { exitSpellTest(game); return; }
    game.progress.dungeonLevel++;
    game.player.stats.heal(game.player.stats.maxHealth);
    game.player.stats.restoreMana(game.player.stats.maxMana);
    enterTown(game);
    game.transition.arriveTimer = ARRIVE_FRAMES;
    showMessage(game, "Back in town. The dungeon entrance leads to level " + game.progress.dungeonLevel + ".", 240);
}

/** Restore the previous checkpoint, without applying the old death penalty. */
export function finishDeathScreen(game) {
    respawnAfterDeath(game);
}

export function respawnAfterDeath(game) {
    const restart = game.ui.gameOver.diedOn === 1;
    game.ui.gameOver = null;
    game.progress.checkpointStorage.restore();
    game.progress.debugProgress = false;
    const saved = game.progress.saveGame.load();
    if (saved) restoreCheckpoint(game, saved);
    else {
        // A missing checkpoint should never force class selection or an ad.
        game.player.stats.heal(game.player.stats.maxHealth);
        game.player.stats.restoreMana(game.player.stats.maxMana);
        game.progress.dungeonLevel = 1;
        game.progress.bossesDefeated = 0;
    }
    // Back to the checkpoint's prices, then the market reacts to the death.
    game.progress.stockMarket?.note("death");
    game.ui.statBars = new StatBars(game.player.stats);
    if (restart) startLoading(game, "dungeon", loadDungeon.bind(null, game));
    else startLoading(game, "town", () => {
        enterTown(game, false);
        showMessage(game, "You wake up in town. The dungeon entrance leads to level " + game.progress.dungeonLevel + ".", 240);
    }, { label: "WAKING UP IN" });
}

/** Resumes a saved game in town, with full health and mana. */
export function continueGame(game, saved) {
    game.progress.checkpointStorage.restore();
    restoreCheckpoint(game, saved);
    game.ui.statBars = new StatBars(game.player.stats);
    startLoading(game, "town", () => {
        enterTown(game, false);
        showMessage(game, "Welcome back! The dungeon entrance leads to level " + game.progress.dungeonLevel + ".", 240);
    }, { label: "WELCOME BACK TO" });
}

/** Applies the class and sets up the new player's starting kit. */
export function chooseClass(game, name) {
    // A new game replaces any saved one.
    game.progress.checkpointStorage.restore();
    game.progress.saveGame.clear();
    game.progress.checkpointStorage.commit();
    game.progress.debugProgress = false;
    game.progress.dungeonLevel = 1; game.progress.bossesDefeated = 0; game.progress.bossOrder = shuffleBossOrder();
    game.ui.classChoice.saved = null;
    game.progress.selectedClass = name;
    game.progress.inventory.startNewGame(PlayerStats.CLASSES[game.progress.selectedClass].spell);
    applyGear(game.player, game.progress.inventory);
    game.player.stats.applyClass(game.progress.selectedClass);
    // Permanent upgrades from earlier runs apply from the start of this one.
    game.progress.upgrades.applyToRun(game.player.stats, game.progress.inventory);
    const startingMana = gameSettings.get("Player.startingMana");
    if (startingMana >= 0) game.player.stats.mana = Math.min(startingMana, game.player.stats.maxMana);
    game.ui.statBars = new StatBars(game.player.stats);
    startTutorial(game);
}
