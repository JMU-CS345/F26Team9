/**
 * Permanent upgrades bought with XP. The XP is spent from the player's progress
 * toward their next level (never their level itself). Upgrade ranks are saved
 * apart from the inventory, so they survive death and every new run.
 * - health/mana: added to the class's starting maximums.
 * - gold: added to the gold each new run starts with.
 */
export const UPGRADES = [
    { id: "vitality", name: "Vitality", stat: "health", amount: 10, maxRank: 5, baseCost: 30,
        describe: amount => "+" + amount + " max health" },
    { id: "wisdom", name: "Wisdom", stat: "mana", amount: 5, maxRank: 5, baseCost: 30,
        describe: amount => "+" + amount + " max mana" },
    { id: "inheritance", name: "Inheritance", stat: "gold", amount: 25, maxRank: 4, baseCost: 40,
        describe: amount => "+" + amount + " starting gold each run" }
];

/** Upgrade ranks that carry over between runs. */
export class Upgrades {
    /**
     * @param {Storage} storage - Browser storage or test substitute.
     */
    constructor(storage = localStorage) {
        this.storage = storage;
        this.storageKey = "mageQuestUpgrades_v1";
        this.ranks = {};
        for (const upgrade of UPGRADES) this.ranks[upgrade.id] = 0;
        this.load();
    }

    /** @returns {Object|undefined} The upgrade with the given ID. */
    getUpgrade(id) {
        return UPGRADES.find(upgrade => upgrade.id === id);
    }

    /** @returns {number} How many times an upgrade has been bought. */
    rank(id) {
        return this.getUpgrade(id) ? this.ranks[id] : 0;
    }

    /**
     * @param {string} id - Upgrade ID.
     * @returns {number|null} XP for the next rank, or null once maxed out.
     */
    cost(id) {
        const upgrade = this.getUpgrade(id);
        if (!upgrade || this.ranks[id] >= upgrade.maxRank) return null;
        return upgrade.baseCost * (this.ranks[id] + 1);
    }

    /**
     * @param {string} stat - "health", "mana", or "gold".
     * @returns {number} Total bonus from every owned rank that raises that stat.
     */
    bonus(stat) {
        return UPGRADES.filter(upgrade => upgrade.stat === stat)
            .reduce((sum, upgrade) => sum + upgrade.amount * this.ranks[upgrade.id], 0);
    }

    /**
     * Buys the next rank of an upgrade with the player's XP. Health and mana
     * ranks also raise the current run's maximums right away; gold ranks wait
     * for the next run.
     * @param {string} id - Upgrade ID.
     * @param {PlayerStats} stats - The player's stats: XP is spent from here.
     * @returns {{ok: boolean, message: string}} Whether it was bought, and a line to show.
     */
    buy(id, stats) {
        const upgrade = this.getUpgrade(id);
        if (!upgrade) return { ok: false, message: "Unknown upgrade" };
        const cost = this.cost(id);
        if (cost === null) return { ok: false, message: upgrade.name + " is maxed out" };
        if (stats.experience < cost) {
            return { ok: false, message: "Not enough XP for " + upgrade.name + " (need " + cost + ")" };
        }
        stats.experience -= cost;
        this.ranks[id]++;
        this.save();
        raiseStat(stats, upgrade.stat, upgrade.amount);
        return { ok: true, message: upgrade.name + " is now rank " + this.ranks[id] + "!" };
    }

    /**
     * Gives a new run every owned upgrade. Call after the class sets the
     * starting stats and the inventory is reset.
     * @param {PlayerStats} stats - The new run's stats.
     * @param {Inventory} inventory - The new run's items and gold.
     */
    applyToRun(stats, inventory) {
        raiseStat(stats, "health", this.bonus("health"));
        raiseStat(stats, "mana", this.bonus("mana"));
        inventory.addGold(this.bonus("gold"));
    }

    /**
     * Builds the upgrade offers for a Shop.
     * @param {PlayerStats} stats - The player's stats: pays the XP, and is raised right away by health and mana ranks.
     * @returns {Object[]} One offer per upgrade.
     */
    offers(stats) {
        return UPGRADES.map(upgrade => ({
            name: upgrade.name,
            detail: () => upgrade.describe(upgrade.amount) + " per rank    Rank "
                + this.rank(upgrade.id) + " / " + upgrade.maxRank,
            price: () => this.cost(upgrade.id),
            buy: () => this.buy(upgrade.id, stats)
        }));
    }

    /** Saves upgrade ranks. */
    save() {
        try {
            this.storage.setItem(this.storageKey, JSON.stringify({ ranks: this.ranks }));
        } catch (error) {
            console.warn("Could not save upgrades:", error);
        }
    }

    /** Restores valid data only; unknown upgrades and bad values are ignored. */
    load() {
        try {
            const raw = this.storage.getItem(this.storageKey);
            if (!raw) return;
            const data = JSON.parse(raw);
            if (!data || typeof data !== "object") return;
            if (data.ranks && typeof data.ranks === "object") {
                for (const upgrade of UPGRADES) {
                    const rank = data.ranks[upgrade.id];
                    if (Number.isInteger(rank)) this.ranks[upgrade.id] = Math.max(0, Math.min(upgrade.maxRank, rank));
                }
            }
        } catch (error) {
            console.warn("Could not load upgrades:", error);
        }
    }
}

/** Raises max health or mana by an amount and refills it by the same amount. */
function raiseStat(stats, stat, amount) {
    if (!(amount > 0)) return;
    if (stat === "health") {
        stats.upgradeHealth = (stats.upgradeHealth || 0) + amount;
        stats.maxHealth += amount;
        stats.heal(amount);
    } else if (stat === "mana") {
        stats.upgradeMana = (stats.upgradeMana || 0) + amount;
        stats.maxMana += amount;
        stats.restoreMana(amount);
    }
}
