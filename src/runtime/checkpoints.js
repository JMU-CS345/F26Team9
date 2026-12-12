import { showMessage } from "./common.js";
import { Inventory } from "../progression/inventory.js";
import { Upgrades } from "../progression/upgrades.js";
import { BattlePass } from "../progression/battlePass.js";
import { SaveGame } from "../progression/saveGame.js";
import { applyGear } from "../combat/itemEffects.js";

// Resource-changing debug actions are sandboxed by discarding their run progress
// at the next checkpoint. Ordinary balance preferences remain separate.
export function markDebugProgress(game) {
    if (game.spellTest) return true;
    if (game.area.tutorial || game.progress.selectedClass === null) {
        showMessage(game, "Finish the tutorial before changing debug inventory or enemies", 180);
        return false;
    }
    if (!game.progress.debugProgress) showMessage(game, "Debug changes will not be saved", 240);
    game.progress.debugProgress = true;
    return true;
}

/**
 * Saves the run at a checkpoint. Does nothing before a class is chosen or
 * during the tutorial, so a new game is saved only once the tutorial ends.
 */
export function saveProgress(game) {
    if (game.progress.selectedClass === null || game.area.tutorial || game.spellTest) return;
    if (game.progress.debugProgress) {
        // Discard debug-granted resources before the next real checkpoint.
        game.progress.checkpointStorage.restore();
        const saved = game.progress.saveGame.load();
        if (saved) restoreCheckpoint(game, saved);
        game.progress.debugProgress = false;
        showMessage(game, "Debug progress discarded; previous checkpoint restored", 240);
        return;
    }
    game.progress.inventory.save(); game.progress.upgrades.save(); game.progress.battlePass.save();
    for (const stall of Object.values(game.progress.utensilStalls)) stall.save();
    game.progress.antivirusStall.save();
    game.progress.stockMarket.save();
    game.progress.saveGame.save({ stats: game.player.stats, dungeonLevel: game.progress.dungeonLevel, bossesDefeated: game.progress.bossesDefeated, bossOrder: game.progress.bossOrder });
    if (!game.progress.checkpointStorage.commit()) showMessage(game, "Could not save progress to this browser", 240);
}

/** Restore model contents in place, keeping references used by menus and shops. */
export function restoreCheckpoint(game, saved) {
    Object.assign(game.progress.inventory, new Inventory(game.progress.checkpointStorage));
    Object.assign(game.progress.upgrades, new Upgrades(game.progress.checkpointStorage));
    Object.assign(game.progress.battlePass, new BattlePass(game.progress.checkpointStorage));
    for (const stall of Object.values(game.progress.utensilStalls)) stall.load();
    game.progress.antivirusStall.load();
    game.progress.stockMarket.load();
    game.progress.selectedClass = saved.wizardClass;
    SaveGame.restoreStats(game.player.stats, saved);
    game.progress.inventory.school = game.progress.selectedClass;
    game.player.magicBuffs = {};
    game.player.xpRooms = game.player.fortuneRooms = 0;
    game.player.trinity = null;
    game.player.speedBoostFrames = game.player.shieldFrames = 0;
    game.combat.spellCaster.effects = []; game.combat.spellCaster.cooldowns = {}; game.combat.spellCaster.cooldownTotals = {};
    game.combat.bossCaster.effects = []; game.combat.bossCaster.cooldowns = {}; game.combat.bossCaster.cooldownTotals = {};
    applyGear(game.player, game.progress.inventory);
    game.player.stats.heal(game.player.stats.maxHealth);
    game.player.stats.restoreMana(game.player.stats.maxMana);
    game.progress.dungeonLevel = saved.dungeonLevel;
    game.progress.bossesDefeated = saved.bossesDefeated;
    if (saved.bossOrder) game.progress.bossOrder = saved.bossOrder;
}
