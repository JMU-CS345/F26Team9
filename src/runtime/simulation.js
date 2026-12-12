import { clearEnemyBombs, dungeonValue, gameplayWidth, showMessage, walkingThroughGates, worldHeight, worldWidth } from "./common.js";
import { enterDungeon, refreshGateLighting } from "./worldLifecycle.js";
import { applyGear } from "../combat/itemEffects.js";
import { gameSettings } from "../config/gameSettings.js";
import { chooseAfterFloor, showParodyAd } from "./transitions.js";
import { debugEnabled } from "../config/debugSettings.js";
import { TILE_SIZE } from "./constants.js";
import { buff, tickBuffs } from "../combat/expandedEffects.js";
import { redirectShot, selectEnemyTarget, specialEnemyState, updateTrinity } from "../combat/encounterMagic.js";
import { recoverEnemy, roomAtPlayer } from "../world/roomEncounter.js";
import { dropXp, playerDied } from "./combatRewards.js";
import { updateInteractPrompt } from "./interactions.js";
import { startBossTest, startSpellTest } from "./playtesting.js";
import { keyBindings } from "../config/accessibility.js";

/** Updates the active area; false means a transition has started. */
export function simulateWorld(game, paused, frameScale) {
    if (!paused && game.area.dungeonEntrance?.active && !walkingThroughGates(game)) {
        game.area.dungeonEntrance.update(game.player, frameScale, dungeonValue(game, "entranceSpeed", 1.8), dungeonValue(game, "entranceGateTime", 0.6));
        refreshGateLighting(game);
        if (game.area.dungeonEntrance.gate.closed) game.render.lightOrb.snapTo(game.player, game.area.walls);
        else game.render.lightOrb.update(game.player, frameScale, game.area.walls);
        game.render.camera.followRoom(game.player.x+game.player.size/2,game.player.y+game.player.size/2,null,0,frameScale);
    } else if (!paused && !walkingThroughGates(game)) {
        // Gear bonuses follow equipped items and live developer settings.
        applyGear(game.player, game.progress.inventory);
        game.render.camera.setZoom(gameSettings.get("Movement & camera.zoom")/(1+(game.player.gearView??0)));
        // Movement and spells are limited to the world, not the screen.
        game.area.hallwayDoors?.update(game.player, frameScale, dungeonValue(game, "doorDistance",45), dungeonValue(game, "doorSpeed",0.22));
        // In a barrel, movement keys only wiggle the lid.
        if (game.area.inTown && game.hub.hidingBarrels.isHidden) game.player.stop();
        else if (game.ui.emoteWheel.isOpen) {
            // While Q is held, WASD picks an emote instead of walking.
            game.ui.emoteWheel.steer({ w: keyBindings.isDown("moveUp"), a: keyBindings.isDown("moveLeft"), s: keyBindings.isDown("moveDown"), d: keyBindings.isDown("moveRight") });
            if (millis() - game.ui.mouseMovedAt < 50) game.ui.emoteWheel.pointAt(mouseX - gameplayWidth(game) / 2, mouseY - height / 2);
            game.player.stop();
        } else {
            const previous = {x: game.player.x, y: game.player.y};
            game.player.handleInput(worldWidth(game), worldHeight(game), game.area.tutorial || gameSettings.get("Playtesting.wallCollisions") ? game.area.walls : null);
            game.area.tutorial?.constrainMovement(previous);
        }
        if (game.area.inTown && game.hub.town.atEntrance(game.player) && !game.hub.hidingBarrels.isHidden) { showParodyAd(game, enterDungeon.bind(null, game)); return false; }
        if(!game.area.walls.overlaps(game.player.getHitbox())) game.area.lastSafePosition={x:game.player.x,y:game.player.y};
        const destination = game.area.specialRooms?.exitAt(game.player);
        if (destination && !game.transition.gateTimer) { chooseAfterFloor(game, destination); return false; }

        // Same 60 FPS frame units the player uses, so spells keep pace with movement.
        const previousRoom = game.area.encounter?.activeRoom;
        if (game.area.encounter) {
            game.area.world.confineEnemies=Boolean(game.area.tutorial || dungeonValue(game, "confineEnemies",1));
            game.area.encounter.enter(game.player,Boolean(game.area.tutorial || dungeonValue(game, "sealDoors",1)));
        }
        if (game.area.encounter && previousRoom !== game.area.encounter.activeRoom) {
            if (previousRoom===game.area.bossRoom) for(const b of game.area.floorBosses)b.resetAttack();
            if (game.area.encounter.activeRoom) game.render.lightOrb.snapTo(game.player,game.area.walls);
            game.area.enemyProjectiles = [];
            clearEnemyBombs(game);
            game.combat.bossCaster.effects = [];
        }
        const activeEnemies = game.area.encounter ? game.area.encounter.targets(game.area.enemies) : game.area.enemies;
        const freeze = debugEnabled("freeze"), disableAttacks = debugEnabled("disableAttacks");
        if (!freeze && game.area.encounter && !dungeonValue(game, "activeOnly",1)) {
            for (const enemy of game.area.enemies) {
                if (!enemy.isAlive() || enemy.tutorialDummy || activeEnemies.includes(enemy) || game.area.tutorial) continue;
                // Debug mode simulates wandering, never attacks from another room.
                enemy.updateWander(game.area.world,TILE_SIZE,game.area.walls,game.area.enemies,frameScale);
            }
        }
        const hostileFrames=frameScale*(1-(buff(game.player,"time_warp")?.slow??0));
        for (const enemy of activeEnemies) {
            if (enemy.isAlive() && enemy.pendingSize != null && frameCount % 15 === 0) {
                enemy.tryResize(enemy.pendingSize, game.area.world, TILE_SIZE, game.area.walls, activeEnemies, game.player);
            }
            enemy.hitFlash = Math.max(0, enemy.hitFlash - frameScale);
            if (freeze || enemy.tutorialDummy) continue;
            if(!game.area.tutorial && specialEnemyState(enemy,game.player,game.area.world,game.area.walls,activeEnemies,hostileFrames,game.area.encounter?.activeRoom===game.area.bossRoom,game.area.enemyProjectiles))continue;
            if (disableAttacks) {
                if (enemy.isBoss) enemy.resetAttack();
                enemy.swoopFrames = 0; enemy.rushFrames = 0;
                enemy.updateWander(game.area.world, TILE_SIZE, game.area.walls, activeEnemies, frameScale);
                continue;
            }
            if (enemy.isBoss) {
                enemy.updatePattern(game.player,game.area.world,game.area.walls,TILE_SIZE,activeEnemies,game.area.enemies,game.area.enemyProjectiles,game.area.enemyBombs,game.assets.enemySprites,hostileFrames);
                // Do not teleport the boss during legitimate stationary windups.
                if(game.area.encounter && enemy.state==='MOVE') recoverEnemy(enemy,game.area.encounter.activeRoom,game.area.world,game.area.walls,game.player,activeEnemies,TILE_SIZE,frameScale);
                continue;
            }
            enemy.enhancedCombat = true;
            const target=selectEnemyTarget(enemy,game.player,activeEnemies,hostileFrames);
            if(!target)continue;
            const moveFrames=hostileFrames*(enemy.friendly?1:1-(game.player.gearEnemySpeed??0));
            const attackFrames=hostileFrames*(enemy.friendly?1:1-(game.player.gearEnemyAttack??0));
            const swooping=target===game.player&&enemy.updateBatSwoop(target,game.area.world,TILE_SIZE,game.area.walls,activeEnemies,moveFrames,game.area.enemyProjectiles);
            const rushing=target===game.player&&enemy.updateGoblinRush(target,game.area.world,TILE_SIZE,game.area.walls,activeEnemies,game.area.enemyBombs,moveFrames);
            if(target!==game.player){enemy.rushFrames=enemy.swoopFrames=0;enemy.wantRush=false;}
            const landed=swooping||rushing?false:enemy.updateCombatMovement(target,game.area.world,TILE_SIZE,game.area.walls,activeEnemies,moveFrames);
            enemy.updateSlimeAttack(target,game.area.enemyProjectiles,landed);
            enemy.updateSkeletonAttack(target,game.area.enemyProjectiles,attackFrames);
            enemy.updateGoblinAttack(target,game.area.enemyProjectiles,attackFrames);
            if (game.area.encounter) recoverEnemy(enemy,game.area.encounter.activeRoom,game.area.world,game.area.walls,game.player,activeEnemies,TILE_SIZE,frameScale);
        }
        for(const shot of game.area.enemyProjectiles){
            redirectShot(shot,game.player,game.combat.spellCaster.effects,hostileFrames,game.render.camera.viewBounds);
            shot.update(shot.friendly?frameScale:hostileFrames,game.area.walls,game.area.world,TILE_SIZE,game.player,activeEnemies,dropXp.bind(null, game));
        }
        game.player.repelShots=false;
        if(!game.area.tutorial&&!game.area.inTown)updateTrinity(game.player,game.progress.inventory,game.combat.spellCaster,activeEnemies,frameScale,game.area.walls);
        game.area.enemyProjectiles = game.area.enemyProjectiles.filter(shot => !shot.done);
        for (const bomb of game.area.enemyBombs) bomb.update(hostileFrames, game.player, game.area.walls, game.area.world, TILE_SIZE);
        game.area.enemyBombs = game.area.enemyBombs.filter(bomb => !bomb.done);
        // In town, spells land on the villagers instead (they react but never get hurt).
        game.combat.spellCaster.update(frameScale, worldWidth(game), worldHeight(game), game.area.inTown ? game.hub.villagers : activeEnemies, dropXp.bind(null, game));
        if (game.area.inTown) {
            for (const villager of game.hub.villagers) {
                villager.noticeEffects(game.combat.spellCaster.effects);
                // Villagers walk right past a player hiding in a barrel.
                villager.update(frameScale, game.area.walls, game.hub.hidingBarrels.isHidden ? null : game.player, worldWidth(game), worldHeight(game));
            }
            game.hub.critters.update(frameScale, game.player, game.area.walls);
            game.hub.sideQuests.update(frameScale);
            game.hub.sodaBubbles.update(frameScale, game.player.x + game.player.size / 2, game.player.y + game.player.size / 2);
            const wiggling = ["moveUp", "moveLeft", "moveDown", "moveRight"].some(id => keyBindings.isDown(id));
            game.hub.hidingBarrels.update(frameScale, wiggling, game.hub.villagers);
        }
        game.combat.bossCaster.update(hostileFrames, worldWidth(game), worldHeight(game), [game.combat.bossTarget]);
        if (game.area.earthquake) {
            const quakeMessage = game.area.earthquake.update(frameScale, { player: game.player, enemies: activeEnemies, world: game.area.world, tileSize: TILE_SIZE, camera: game.render.camera, room: game.area.encounter?.activeRoom });
            if (quakeMessage) showMessage(game, quakeMessage, 150);
            // Falling rocks can finish enemies off; they still drop their XP.
            for (const enemy of activeEnemies) if (!enemy.isAlive() && !enemy.rewarded) dropXp(game, enemy);
        }
        game.area.riddleStatue?.update(frameScale);
        if (game.area.lavaRoom) {
            const lavaMessage = game.area.lavaRoom.update(frameScale, game.area.encounter?.activeRoom === game.area.lavaRoom.room, game.player, TILE_SIZE);
            if (lavaMessage) showMessage(game, lavaMessage, 180);
        }
        const completedRoom=game.area.encounter?.activeRoom;
        if(completedRoom&&!game.area.enemies.some(e=>e.roomId===completedRoom.id&&e.isAlive()&&!e.friendly)){
            for(const e of game.area.enemies)if(e.roomId===completedRoom.id&&e.friendly&&e.isAlive()){e.friendly=false;e.takeDamage(e.health);dropXp(game, e);}
        }
        if (game.area.encounter?.clearIfEmpty(game.area.enemies)) {
            game.area.earthquake?.cancel();
            if(completedRoom&&!game.area.tutorial){game.area.lastClearedRoom=completedRoom;game.player.xpRooms=Math.max(0,(game.player.xpRooms??0)-1);game.player.fortuneRooms=Math.max(0,(game.player.fortuneRooms??0)-1);}
            game.area.enemyProjectiles = [];
            clearEnemyBombs(game);
            game.combat.bossCaster.effects = [];
            if (completedRoom?.category==="Miniboss") {
                const defeated = game.area.floorBosses.find(b => !b.isAlive() && !b.rewarded);
                if (defeated) dropXp(game, defeated);
            }
        }
        for (const drop of game.area.xpDrops) drop.update(game.player, frameScale, game.area.walls, game.area.world.rooms);
        game.area.xpDrops = game.area.xpDrops.filter(drop => !drop.collected);
        for (const chest of game.area.chests) chest.update(frameScale);
        game.ui.itemToasts.update(frameScale);
        game.ui.emoteWheel.update(frameScale);
        for (const vault of game.area.vaults) {
            const message = vault.update(game.player, frameScale);
            if (message) showMessage(game, message, 180);
        }
        updateInteractPrompt(game);
        tickBuffs(game.player,frameScale);
        game.player.updateBuffs(frameScale);
        game.render.lightOrb.update(game.player, frameScale, game.area.walls);
        for (const torch of game.area.torches) torch.update(frameScale);
        game.player.stats.update(frameScale);
        game.ui.statBars.update(frameScale);
        const room=game.area.encounter ? roomAtPlayer(game.area.world,game.player,TILE_SIZE) : null;
        const focus=room ? [(room.x+room.focus[0]+0.5)*TILE_SIZE,(room.y+room.focus[1]+0.5)*TILE_SIZE] : null;
        game.render.camera.followRoom(game.player.x+game.player.size/2,game.player.y+game.player.size/2,focus,dungeonValue(game, "roomFocus",0.3),frameScale,dungeonValue(game, "cameraEase",0.08));
        if (!game.player.stats.isAlive()) {
            if (game.spellTest) {
                if (game.spellTest.bossSlot !== undefined) startBossTest(game, game.spellTest.bossSlot);
                else startSpellTest(game);
            }
            else if (game.area.tutorial) {
                // Practice is repeatable without triggering the real floor-death flow.
                game.player.stats.heal(game.player.stats.maxHealth);
                game.player.stats.restoreMana(game.player.stats.maxMana);
                game.area.enemyProjectiles = []; clearEnemyBombs(game);
            } else playerDied(game);
        }
    } else {
        game.player.stop();
        // Menus and cutscenes close the wheel rather than leave it hanging.
        game.ui.emoteWheel.cancel();
    }
    return true;
}
