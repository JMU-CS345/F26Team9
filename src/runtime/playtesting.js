import { createActiveArea } from "./session.js";
import { clearEnemyBombs, dungeonValue, showMessage, worldHeight, worldWidth } from "./common.js";
import { captureTestState, exitSpellTest } from "./playtestState.js";
import { createSpellTestWorld, fillTestInventory } from "../world/spellTest.js";
import { WallCollider } from "../world/wallCollider.js";
import { DUNGEON_AMBIENT, TILE_SIZE } from "./constants.js";
import { RoomEncounter } from "../world/roomEncounter.js";
import { ENEMY_TYPES } from "../entities/enemyRegistry.js";
import { Enemy } from "../entities/enemyActor.js";
import { gameSettings } from "../config/gameSettings.js";
import { Torch } from "../world/torch.js";
import { applyGear } from "../combat/itemEffects.js";
import { DungeonMap } from "../ui/dungeonMap.js";
import { ambientColor } from "../config/lightingSettings.js";
import { createWorld, refreshGateLighting, syncEnemies } from "./worldLifecycle.js";
import { center } from "../combat/expandedEffects.js";
import { StatBars } from "../ui/statBars.js";
import { teleportPlayerToBossRoom } from "../config/debugSettings.js";
import { updateInteractPrompt } from "./interactions.js";

export function startSpellTest(game) {
    if (game.area.tutorial || game.ui.gameOver || game.ui.floorChoice || game.transition.gateTimer || game.ui.shop || game.ui.fishing || game.ui.sodaAd || game.ui.parodyAd || game.ui.loadingScreen || game.progress.selectedClass === null) {
        showMessage(game, "Finish the current transition before testing spells",120); return;
    }
    game.ui.emoteWheel.cancel();
    if (game.spellTest?.bossSlot !== undefined) exitSpellTest(game);
    if (!game.spellTest) {
        captureTestState(game, true);
    } else {
        clearEnemyBombs(game);
        game.area = createActiveArea();
        fillTestInventory(game.progress.inventory);
    }
    game.area.world=createSpellTestWorld();game.render.worldRenderer.build(game.area.world,0,0);game.area.walls=new WallCollider(game.area.world,TILE_SIZE);
    game.area.encounter=new RoomEncounter(game.area.world,TILE_SIZE,game.area.walls);
    for(let i=0;i<8;i++){
        const type=ENEMY_TYPES[i%ENEMY_TYPES.length], col=5+(i%4)*5,row=6+Math.floor(i/4)*4;
        const e=new Enemy((col+.5)*TILE_SIZE-12.5,(row+.5)*TILE_SIZE-12.5,game.assets.enemySprites[type],{type,balance:gameSettings});
        e.roomId=0;game.area.enemies.push(e);
    }
    game.area.torches=game.area.world.torches.map(({col,row},i)=>new Torch((col+.5)*TILE_SIZE,(row+.5)*TILE_SIZE+10,i*37));
    game.player.x=(game.area.world.start[0]+.5)*TILE_SIZE-game.player.size/2;game.player.y=(game.area.world.start[1]+.5)*TILE_SIZE-game.player.size/2;
    game.player.stop();game.player.clearKnockback();game.player.magicBuffs={};game.player.xpRooms=game.player.fortuneRooms=0;game.player.trinity=null;game.player.speedBoostFrames=game.player.shieldFrames=0;
    applyGear(game.player,game.progress.inventory);game.player.stats.heal(game.player.stats.maxHealth);game.player.stats.restoreMana(game.player.stats.maxMana);
    game.combat.spellCaster.effects=[];game.combat.spellCaster.cooldowns={};game.combat.spellCaster.cooldownTotals={};game.combat.spellCaster.walls=game.area.walls;
    game.combat.bossCaster.effects=[];game.combat.bossCaster.cooldowns={};game.combat.bossCaster.cooldownTotals={};game.combat.bossCaster.walls=game.area.walls;
    game.area.dungeonMap=new DungeonMap(game.area.world,TILE_SIZE);game.area.lastSafePosition=null;game.area.lastClearedRoom=null;
    game.render.lighting.ambient=ambientColor(DUNGEON_AMBIENT,false);game.render.lighting.setWorld(game.area.world,TILE_SIZE,game.area.walls.gates);
    game.area.gateLightState="";game.render.lightOrb.snapTo(game.player,game.area.walls);syncEnemies(game);
    game.render.camera.setBounds(worldWidth(game),worldHeight(game));game.render.camera.snapTo(...center(game.player));
    game.ui.statBars=new StatBars(game.player.stats);game.transition.arriveTimer=0;game.ui.interactPrompt=null;
    showMessage(game, "Spell Test: all spells and items available",180);
}

/** Developer-only fresh encounter, keeping the selected floor and boss tier in sync. */
export function startBossTest(game, slot) {
    const tier=slot<=8?slot:slot<=10?5:10;
    if (game.area.tutorial || game.progress.selectedClass === null || game.ui.gameOver || game.ui.floorChoice || game.transition.gateTimer || game.ui.shop || game.ui.fishing || game.ui.sodaAd || game.ui.parodyAd || game.ui.loadingScreen) {
        showMessage(game, "Finish the current transition before testing a boss", 120);
        return;
    }
    if (game.spellTest) exitSpellTest(game);
    captureTestState(game, false);
    game.spellTest.bossSlot = slot;
    game.progress.dungeonLevel = tier;
    game.progress.bossesDefeated = tier - 1;
    game.player.stats.heal(game.player.stats.maxHealth);
    game.player.stats.restoreMana(game.player.stats.maxMana);
    game.combat.spellCaster.cooldowns = {};
    game.combat.bossCaster.cooldowns = {};
    game.combat.spellCaster.cooldownTotals = {};
    game.combat.bossCaster.cooldownTotals = {};
    game.player.speedBoostFrames = 0;
    game.player.shieldFrames = 0;
    game.player.magicBuffs = {};
    game.player.trinity = null;
    game.player.xpRooms = game.player.fortuneRooms = 0;
    game.player.repelShots = false;
    createWorld(game, true, Math.min(slot,11));
    game.ui.statBars = new StatBars(game.player.stats);
    if(slot>=12){game.area.boss.stage=slot-10;game.area.boss.health=game.area.boss.maxHealth*(slot===12?.69:.34);}
    game.transition.arriveTimer = 0;
    if (teleportToBossRoom(game)) showMessage(game, "Boss Testing: " + game.area.boss.name, 180);
}

/** Developer shortcut: stands the player just in front of this floor's riddle statue. */
export function teleportToRiddleStatue(game) {
    if (!game.area.riddleStatue) {
        showMessage(game, "No riddle statue on this floor. Raise Dungeon > Riddles > statue chance, then start a new floor.", 240);
        return;
    }
    if (game.ui.developerMenu.isOpen) game.ui.developerMenu.toggle();
    const box = game.player.getHitbox();
    // Feet just below the statue's base, inside its talking range.
    game.player.x += game.area.riddleStatue.x - (box.x + box.w / 2);
    game.player.y += game.area.riddleStatue.y + 14 - (box.y + box.h / 2);
    game.player.stop();
    game.player.clearKnockback();
    game.area.earthquake?.cancel();
    game.area.lastSafePosition = { x: game.player.x, y: game.player.y };
    game.render.lightOrb.snapTo(game.player, game.area.walls);
    game.render.camera.snapTo(game.player.x + game.player.size / 2, game.player.y + game.player.size / 2);
    showMessage(game, "Teleported to the riddle statue", 120);
}

/** Place the player inside the arena and activate its normal encounter gates. */
export function teleportToBossRoom(game) {
    if (!teleportPlayerToBossRoom(game.area.world, game.area.walls, TILE_SIZE, game.area.encounter, game.area.bossRoom, game.area.floorBosses.find(b=>b.isAlive()),
        game.player, game.area.enemies, Boolean(dungeonValue(game, "sealDoors", 1)))) {
        showMessage(game, "No safe boss teleport position", 120);
        return false;
    }
    for(const b of game.area.floorBosses)b.resetAttack();
    game.area.earthquake?.cancel();
    game.area.enemyProjectiles = [];
    clearEnemyBombs(game);
    game.combat.bossCaster.effects = [];
    game.combat.spellCaster.effects = [];
    refreshGateLighting(game);
    game.render.camera.snapTo(game.player.x + game.player.size / 2, game.player.y + game.player.size / 2);
    game.render.lightOrb.snapTo(game.player, game.area.walls);
    updateInteractPrompt(game);
    return true;
}
