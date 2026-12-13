import { playSound } from "../sounds/sounds.js";
import { itemSetting } from "../combat/itemEffects.js";
import { earnBattlePassXp } from "./battlePassRewards.js";
import { splitXpDrops } from "../world/xpDrop.js";
import { TutorialCoin } from "../world/tutorial.js";
import { clearEnemyBombs, showMessage } from "./common.js";
import { refreshGateLighting } from "./worldLifecycle.js";
import { minibossReward } from "../entities/miniboss.js";
import { TILE_SIZE } from "./constants.js";
import { safePlacement } from "../config/debugSettings.js";
import { center } from "../combat/expandedEffects.js";
import { SaveGame } from "../progression/saveGame.js";
import { GameOver } from "../ui/gameOver.js";
import { Credits } from "../ui/credits.js";

/** Adds XP pickups where an enemy was defeated. */
export function dropXp(game, dead) {
    if (dead.rewarded) return;
    if (game.spellTest && game.spellTest.bossSlot === undefined) {dead.rewarded=true;return;}
    // The boss reward is delayed until every surviving reinforcement is defeated.
    if (dead.isBoss && game.area.enemies.some(e=>e!==dead && e.roomId===dead.roomId && e.isAlive())) return;
    dead.rewarded = true;
    // Heard from where the enemy fell; quick multi-kills climb in pitch.
    const offset = game.player && Number.isFinite(dead.x) ? dead.x - game.player.x : 0;
    playSound("pickup", { pan: Math.max(-0.6, Math.min(0.6, offset / 300)) });
    if (dead.isBoss) {
        for(const member of game.area.floorBosses)member.rewarded=true;
        defeatBoss(game, dead);
        return;
    }
    const amount = Math.round((dead.xpAmount ?? 20) * dead.setting("xp", 20) / 20 * (1+(game.player.gearXp??0)+(game.player.xpRooms>0?itemSetting("xp_potion"):0)));
    if(!dead.tutorialDummy&&game.player.gearLeech)game.player.stats.heal(game.player.gearLeech);
    // Goblin Mining Co. loses a worker.
    if (dead.type === "goblin" && !game.area.tutorial && !dead.tutorialDummy) game.progress.stockMarket?.note("goblin_killed");
    if (!game.area.tutorial && !dead.tutorialDummy) earnBattlePassXp(game, amount);
    const drops = splitXpDrops(dead.x + dead.size / 2, dead.y + dead.size / 2, amount, game.area.walls);
    for (const drop of drops) drop.roomId = dead.roomId;
    game.area.xpDrops.push(...drops);
    if (game.area.tutorial && !dead.tutorialDummy) {
        const coin = new TutorialCoin(dead.x+dead.size/2, dead.y+dead.size/2, 5, game.progress.inventory);
        coin.roomId = dead.roomId;
        game.area.xpDrops.push(coin);
    }
}

/**
 * Rewards the player for a miniboss, which clears the floor, and asks whether
 * to go deeper or back to town.
 * @param {Miniboss} dead - The defeated boss.
 */
export function defeatBoss(game, dead) {
    if (game.area.encounter?.clearIfEmpty(game.area.enemies)) {
        game.area.earthquake?.cancel();
        game.area.enemyProjectiles = [];
        clearEnemyBombs(game);
        // Do not mutate the caster being iterated by a spell update.
        game.combat.bossCaster.effects = [];
        refreshGateLighting(game);
    }
    const reward = game.area.floorBosses.map(member=>minibossReward(member.tier,member)).reduce((sum,r)=>({xp:sum.xp+r.xp,gold:sum.gold+r.gold}),{xp:0,gold:0});
    // Given straight away, since the player leaves before pickups could be collected.
    game.player.stats.gainExperience(reward.xp);
    game.progress.inventory.addGold(reward.gold);
    game.progress.bossesDefeated++;
    earnBattlePassXp(game, reward.xp);
    const encounterName=game.area.floorBosses.length===2?(game.area.floorBosses[0].milestone==="frost"?"Twin Wardens":"Abyssal Twins"):dead.name;
    game.transition.gateMessage = encounterName + " defeated!   +" + reward.xp + " XP   +" + reward.gold + " gold";
    game.area.specialRooms.unlocked = true;
    game.area.hallwayDoors.unlockExit();
    if(dead.tier===10)game.transition.gateMessage="Dungeon conquered! "+game.transition.gateMessage;
    showMessage(game, game.transition.gateMessage + " — Exit unlocked!", 240);
    // Beating the Eternal Architect ends the game: roll the credits.
    if (dead.milestone === "architect") game.ui.credits = new Credits();
}

/**
 * Called when health hits zero. Immortal Rock can revive the player; otherwise
 * the Game Over screen offers to restore the last checkpoint.
 */
export function playerDied(game) {
    if(!game.area.inTown&&game.progress.inventory.isEquipped("immortal_rock")){
        game.progress.inventory.consume("immortal_rock");game.area.encounter?.leave();
        const point=game.area.lastClearedRoom?[game.area.lastClearedRoom.x+game.area.lastClearedRoom.focus[0],game.area.lastClearedRoom.y+game.area.lastClearedRoom.focus[1]]:game.area.world.start;
        if(point){
            const x=(point[0]+.5)*TILE_SIZE-game.player.size/2,y=(point[1]+.5)*TILE_SIZE-game.player.size/2;
            const position=game.area.lastClearedRoom?safePlacement(game.area.world,game.area.walls,TILE_SIZE,game.area.lastClearedRoom,game.player.size,[],{x,y}):null;
            game.player.x=position?.x??x;game.player.y=position?.y??y;
        }
        game.player.stats.health=game.player.stats.maxHealth*itemSetting("immortal_rock");game.player.stop();game.player.clearKnockback();
        game.area.enemyProjectiles=[];clearEnemyBombs(game);game.combat.spellCaster.effects=[];game.combat.bossCaster.effects=[];refreshGateLighting(game);game.render.camera.snapTo(...center(game.player));game.render.lightOrb.snapTo(game.player,game.area.walls);
        showMessage(game, "Immortal Rock saved you",180);return;
    }
    game.player.magicBuffs={};game.player.xpRooms=game.player.fortuneRooms=0;
    // Anything mid-transition is cancelled; the player is going back to town instead.
    game.ui.floorChoice = null;
    game.ui.shop = null;
    game.ui.fishing = null;
    game.transition.gateTimer = 0;
    game.player.stop();
    game.player.speedBoostFrames = 0;
    game.player.shieldFrames = 0;
    game.player.clearKnockback();
    const diedOn = game.area.inTown ? 0 : game.progress.dungeonLevel;
    const checkpoint = new SaveGame({ getItem: key => game.progress.checkpointStorage.saved[key] ?? null }).load();
    game.ui.gameOver = new GameOver(diedOn, { checkpoint: true, respawnLevel: checkpoint?.dungeonLevel ?? 1 });
}
