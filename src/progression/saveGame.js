import { PlayerStats } from "../entities/player.js";

/** Player stats kept in a save. Health and mana are not kept: loading refills both. */
const STAT_FIELDS = ["level", "experience", "maxHealth", "maxMana", "attack", "defense",
    "upgradeHealth", "upgradeMana"];

/**
 * The current run's progress: class, stats, dungeon level, and bosses defeated.
 * The game saves at town checkpoints, and a loaded game resumes in town.
 * Inventory, upgrades and Battle Pass serialize their own fields into the same
 * CheckpointStorage working copy, which is committed together.
 */
export class SaveGame {
    /**
     * @param {Storage} storage - Browser storage or test substitute.
     */
    constructor(storage = localStorage) {
        this.storage = storage;
        this.storageKey = "mageQuestSave_v1";
    }

    /**
     * Saves the run's progress, replacing any earlier save.
     * @param {Object} progress - {stats, dungeonLevel, bossesDefeated, bossOrder}.
     */
    save({ stats, dungeonLevel, bossesDefeated, bossOrder }) {
        const data = { wizardClass: stats.wizardClass, dungeonLevel, bossesDefeated, bossOrder, stats: {} };
        for (const field of STAT_FIELDS) data.stats[field] = stats[field];
        // Equipment is saved by Inventory, not as permanent stat growth.
        data.stats.maxHealth -= stats.gearHealth ?? 0;
        data.stats.maxMana -= stats.gearMana ?? 0;
        try {
            this.storage.setItem(this.storageKey, JSON.stringify(data));
        } catch (error) {
            console.warn("Could not save game:", error);
        }
    }

    /** @returns {Object|null} The saved progress, or null if there is none or it is invalid. */
    load() {
        try {
            const data = JSON.parse(this.storage.getItem(this.storageKey));
            if (!data || !PlayerStats.CLASSES[data.wizardClass]) return null;
            if (!(Number.isInteger(data.dungeonLevel) && data.dungeonLevel >= 1)) return null;
            if (!(Number.isInteger(data.bossesDefeated) && data.bossesDefeated >= 0)) return null;
            if (!data.stats || STAT_FIELDS.some(field => !Number.isFinite(data.stats[field]))) return null;
            if (data.stats.level < 1 || data.stats.maxHealth <= 0) return null;
            const order = data.bossOrder;
            if (!Array.isArray(order) || [...order].sort().join() !== "0,1,2,3") data.bossOrder = null;
            return data;
        } catch (error) {
            console.warn("Could not load game:", error);
            return null;
        }
    }

    /** Deletes the save, such as when a new game starts. */
    clear() {
        try {
            this.storage.removeItem(this.storageKey);
        } catch (error) {
            console.warn("Could not clear saved game:", error);
        }
    }

    /**
     * Puts saved stats onto the player, with full health and mana.
     * @param {PlayerStats} stats - The player's stats.
     * @param {Object} data - Progress returned by load().
     */
    static restoreStats(stats, data) {
        stats.gearHealth = 0;
        stats.gearMana = 0;
        stats.applyClass(data.wizardClass);
        for (const field of STAT_FIELDS) stats[field] = data.stats[field];
        stats.health = stats.maxHealth;
        stats.mana = stats.maxMana;
    }
}
