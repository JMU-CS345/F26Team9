/**
 * The Battle Pass: a season of reward tiers earned by playing. Every enemy,
 * boss and riddle gives Battle Pass XP; each full bar unlocks the next tier.
 * Every tier has a free reward, and owners of the premium pass (bought with
 * in-game gold) also get the premium reward. Rewards are claimed from the
 * Battle Pass screen. Progress is kept across runs, like a real season.
 *
 * Reward kinds:
 * - gold: { kind: "gold", amount }
 * - item: { kind: "item", id, amount } — a catalog item added to the inventory
 * - xp:   { kind: "xp", amount } — player experience
 */

export const SEASON = { number: 1, name: "Dungeon Dive", daysLeft: 42 };

/** Battle Pass XP needed for each tier. */
export const XP_PER_TIER = 100;

/** Gold price of the premium pass. */
export const PREMIUM_PRICE = 100;

/** Rarity names, from most common to rarest, with their card colors. */
export const RARITIES = {
    common: { label: "COMMON", light: [150, 144, 162], dark: [58, 53, 68] },
    uncommon: { label: "UNCOMMON", light: [118, 176, 104], dark: [38, 70, 44] },
    rare: { label: "RARE", light: [98, 160, 214], dark: [34, 54, 98] },
    epic: { label: "EPIC", light: [168, 116, 212], dark: [66, 38, 100] },
    legendary: { label: "LEGENDARY", light: [228, 168, 92], dark: [116, 66, 30] }
};

const gold = (amount, rarity = "common") => ({ kind: "gold", amount, rarity });
const item = (id, amount = 1, rarity = "uncommon") => ({ kind: "item", id, amount, rarity });
const xp = (amount, rarity = "rare") => ({ kind: "xp", amount, rarity });

/** One entry per tier: the free reward and the premium reward. Tier 1 is index 0. */
export const TIERS = [
    { free: gold(25), premium: item("healing_potion", 2) },
    { free: xp(40, "common"), premium: gold(100, "uncommon") },
    { free: item("healing_potion"), premium: item("speed_potion", 2) },
    { free: gold(40), premium: item("xp_potion", 1, "rare") },
    { free: item("mana_potion"), premium: xp(150) },
    { free: gold(50), premium: item("shield_potion", 2, "rare") },
    { free: xp(60, "common"), premium: gold(200, "rare") },
    { free: item("fire_bomb"), premium: item("fortune_potion", 2, "rare") },
    { free: gold(60), premium: item("focus_potion", 2) },
    { free: item("speed_potion"), premium: xp(300, "epic") },
    { free: gold(75, "uncommon"), premium: item("fire_bomb", 3, "rare") },
    { free: xp(80, "uncommon"), premium: gold(350, "epic") },
    { free: item("shield_potion"), premium: item("xp_potion", 3, "epic") },
    { free: gold(90, "uncommon"), premium: item("healing_potion", 5, "epic") },
    { free: item("xp_potion", 1, "rare"), premium: xp(500, "epic") },
    { free: gold(100, "uncommon"), premium: item("fortune_potion", 3, "epic") },
    { free: item("fire_bomb", 2, "rare"), premium: gold(600, "legendary") },
    { free: xp(120, "rare"), premium: item("mana_potion", 5, "epic") },
    { free: gold(150, "rare"), premium: item("fire_bomb", 6, "legendary") },
    { free: item("fortune_potion", 2, "epic"), premium: gold(1000, "legendary") }
];

export const TIER_COUNT = TIERS.length;

export class BattlePass {
    /**
     * @param {Storage} storage - Browser storage or test substitute.
     */
    constructor(storage = globalThis.localStorage) {
        this.storage = storage;
        this.storageKey = "mageQuestBattlePass_v1";
        this.reset();
        this.load();
    }

    /** Back to tier 0 with nothing claimed and no premium pass. */
    reset() {
        this.xp = 0;
        this.premium = false;
        this.claimedFree = [];
        this.claimedPremium = [];
    }

    /** Highest tier reached (0 to TIER_COUNT). */
    get tier() {
        return Math.min(TIER_COUNT, Math.floor(this.xp / XP_PER_TIER));
    }

    /** XP earned toward the next tier, and whether the season is complete. */
    progress() {
        if (this.tier >= TIER_COUNT) return { current: XP_PER_TIER, needed: XP_PER_TIER, maxed: true };
        return { current: this.xp % XP_PER_TIER, needed: XP_PER_TIER, maxed: false };
    }

    /**
     * Adds Battle Pass XP.
     * @param {number} amount - XP to add; zero or less does nothing.
     * @returns {number[]} The tiers newly reached, in order (1-based).
     */
    addXp(amount) {
        if (!(amount > 0) || this.tier >= TIER_COUNT) return [];
        const before = this.tier;
        this.xp = Math.min(TIER_COUNT * XP_PER_TIER, this.xp + Math.round(amount));
        this.save();
        const reached = [];
        for (let t = before + 1; t <= this.tier; t++) reached.push(t);
        return reached;
    }

    /** @param {number} tier - 1-based tier. */
    isUnlocked(tier) {
        return tier >= 1 && tier <= this.tier;
    }

    /**
     * @param {number} tier - 1-based tier.
     * @param {"free"|"premium"} track
     */
    isClaimed(tier, track) {
        return (track === "premium" ? this.claimedPremium : this.claimedFree).includes(tier);
    }

    /** Whether a reward can be claimed right now. */
    canClaim(tier, track) {
        if (!this.isUnlocked(tier) || this.isClaimed(tier, track)) return false;
        return track === "free" || this.premium;
    }

    /**
     * Claims one reward.
     * @param {function(Object): boolean} canTake - Whether the player has room for the
     *     reward; when it says no, the reward stays unclaimed so it isn't lost.
     * @returns {Object|null} The reward, or null if it can't be claimed.
     */
    claim(tier, track, canTake = () => true) {
        if (!this.canClaim(tier, track) || !canTake(TIERS[tier - 1][track])) return null;
        (track === "premium" ? this.claimedPremium : this.claimedFree).push(tier);
        this.save();
        return TIERS[tier - 1][track];
    }

    /**
     * Claims every reward that is ready and that the player has room for.
     * @param {function(Object): boolean} canTake - As for claim(); it is asked again
     *     for each reward, so it can see what earlier rewards in this call added.
     * @returns {Object[]} The rewards.
     */
    claimAll(canTake = () => true) {
        const rewards = [];
        for (let t = 1; t <= this.tier; t++) {
            for (const track of ["free", "premium"]) {
                const reward = this.claim(t, track, canTake);
                if (reward) rewards.push(reward);
            }
        }
        return rewards;
    }

    /** Number of rewards waiting to be claimed. */
    unclaimedCount() {
        let count = 0;
        for (let t = 1; t <= this.tier; t++) {
            if (this.canClaim(t, "free")) count++;
            if (this.canClaim(t, "premium")) count++;
        }
        return count;
    }

    /**
     * Buys the premium pass with gold.
     * @param {{spendGold: function(number): boolean}} wallet - The inventory.
     * @returns {"owned"|"poor"|"bought"}
     */
    buyPremium(wallet) {
        if (this.premium) return "owned";
        if (!wallet.spendGold(PREMIUM_PRICE)) return "poor";
        this.premium = true;
        this.save();
        return "bought";
    }

    save() {
        try {
            this.storage?.setItem(this.storageKey, JSON.stringify({
                xp: this.xp, premium: this.premium,
                claimedFree: this.claimedFree, claimedPremium: this.claimedPremium
            }));
        } catch (error) {
            console.warn("Could not save battle pass:", error);
        }
    }

    load() {
        try {
            const data = JSON.parse(this.storage?.getItem(this.storageKey) ?? "null");
            if (!data) return;
            const tiers = list => Array.isArray(list)
                ? [...new Set(list.filter(t => Number.isInteger(t) && t >= 1 && t <= TIER_COUNT))] : [];
            if (Number.isFinite(data.xp)) this.xp = Math.max(0, Math.min(TIER_COUNT * XP_PER_TIER, Math.round(data.xp)));
            this.premium = data.premium === true;
            this.claimedFree = tiers(data.claimedFree);
            this.claimedPremium = tiers(data.claimedPremium);
        } catch (error) {
            console.warn("Could not load battle pass:", error);
        }
    }
}

/**
 * A short label for a reward, such as "250 Gold" or "2x Healing Potion".
 * @param {Object} reward
 * @param {function(string): Object|null} [lookup] - Finds a catalog item by ID.
 */
export function rewardLabel(reward, lookup = () => null) {
    if (reward.kind === "gold") return reward.amount + " Gold";
    if (reward.kind === "xp") return reward.amount + " XP";
    const name = lookup(reward.id)?.name ?? reward.id;
    return (reward.amount > 1 ? reward.amount + "x " : "") + name;
}
