import { showMessage } from "./common.js";
import { MAX_ITEMS } from "../progression/inventory.js";

/** Adds Battle Pass XP and announces any tier reached. */
export function earnBattlePassXp(game, amount) {
    if (game.spellTest || !game.progress.battlePass) return;
    const reached = game.progress.battlePass.addXp(amount);
    if (!reached.length) return;
    const tier = reached[reached.length - 1];
    showMessage(game, "BATTLE PASS TIER " + tier + " REACHED!  Press B to claim your rewards", 200);
}

/** Whether a Battle Pass reward fits: item stacks stop at MAX_ITEMS. */
export function hasRoomFor(game, reward) {
    return reward.kind !== "item" || game.progress.inventory.getQuantity(reward.id) + reward.amount <= MAX_ITEMS;
}

/** Gives the player rewards claimed from the Battle Pass. */
export function grantBattlePassRewards(game, rewards) {
    for (const reward of rewards) {
        if (reward.kind === "gold") game.progress.inventory.addGold(reward.amount);
        else if (reward.kind === "xp") game.player.stats.gainExperience(reward.amount);
        else if (reward.kind === "item" && game.progress.inventory.add(reward.id, reward.amount)) {
            const item = game.progress.inventory.getItem(reward.id);
            if (item) game.ui.itemToasts.push(item);
        }
    }
}
