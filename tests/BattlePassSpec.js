import { BattlePass, TIERS, TIER_COUNT, XP_PER_TIER, PREMIUM_PRICE, rewardLabel } from "../src/progression/battlePass.js";
import { BattlePassScreen } from "../src/ui/battlePassScreen.js";
import { ITEM_CATALOG } from "../src/ui/inventory.js";

/** In-memory stand-in for localStorage. */
function memoryStorage() {
    const data = {};
    return { getItem: k => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } };
}

function wallet(gold) {
    return { gold, spendGold(amount) { if (amount > this.gold) return false; this.gold -= amount; return true; } };
}

describe("BattlePass", () => {
    it("only rewards items that exist in the catalog", () => {
        const ids = new Set(ITEM_CATALOG.filter(i => !i.retired).map(i => i.id));
        for (const tier of TIERS) {
            for (const reward of [tier.free, tier.premium]) {
                if (reward.kind === "item") expect(ids.has(reward.id)).toBe(true);
            }
        }
    });

    it("unlocks a tier for every full bar of XP and reports new tiers", () => {
        const pass = new BattlePass(memoryStorage());
        expect(pass.tier).toBe(0);
        expect(pass.addXp(XP_PER_TIER * 2 + 10)).toEqual([1, 2]);
        expect(pass.tier).toBe(2);
        expect(pass.progress().current).toBe(10);
        expect(pass.addXp(0)).toEqual([]);
    });

    it("stops at the last tier", () => {
        const pass = new BattlePass(memoryStorage());
        pass.addXp(XP_PER_TIER * (TIER_COUNT + 5));
        expect(pass.tier).toBe(TIER_COUNT);
        expect(pass.progress().maxed).toBe(true);
        expect(pass.addXp(100)).toEqual([]);
    });

    it("claims free rewards once, and premium ones only with the pass", () => {
        const pass = new BattlePass(memoryStorage());
        expect(pass.claim(1, "free")).toBeNull();
        pass.addXp(XP_PER_TIER);
        expect(pass.claim(1, "free")).toBe(TIERS[0].free);
        expect(pass.claim(1, "free")).toBeNull();
        expect(pass.claim(1, "premium")).toBeNull();
        pass.premium = true;
        expect(pass.claim(1, "premium")).toBe(TIERS[0].premium);
    });

    it("buys the premium pass with gold, only when affordable", () => {
        const pass = new BattlePass(memoryStorage());
        const poor = wallet(PREMIUM_PRICE - 1);
        expect(pass.buyPremium(poor)).toBe("poor");
        expect(poor.gold).toBe(PREMIUM_PRICE - 1);
        const rich = wallet(PREMIUM_PRICE + 5);
        expect(pass.buyPremium(rich)).toBe("bought");
        expect(rich.gold).toBe(5);
        expect(pass.buyPremium(rich)).toBe("owned");
    });

    it("claims everything that is ready with claimAll", () => {
        const pass = new BattlePass(memoryStorage());
        pass.premium = true;
        pass.addXp(XP_PER_TIER * 3);
        expect(pass.unclaimedCount()).toBe(6);
        expect(pass.claimAll().length).toBe(6);
        expect(pass.unclaimedCount()).toBe(0);
    });

    it("keeps progress between sessions", () => {
        const storage = memoryStorage();
        const pass = new BattlePass(storage);
        pass.addXp(XP_PER_TIER * 4 + 30);
        pass.buyPremium(wallet(PREMIUM_PRICE));
        pass.claim(2, "free");
        const again = new BattlePass(storage);
        expect(again.xp).toBe(XP_PER_TIER * 4 + 30);
        expect(again.premium).toBe(true);
        expect(again.isClaimed(2, "free")).toBe(true);
    });

    it("ignores a broken save", () => {
        const storage = memoryStorage();
        storage.setItem("mageQuestBattlePass_v1", "{nope");
        expect(new BattlePass(storage).tier).toBe(0);
    });

    it("labels rewards", () => {
        const lookup = id => ITEM_CATALOG.find(i => i.id === id);
        expect(rewardLabel({ kind: "gold", amount: 50 })).toBe("50 Gold");
        expect(rewardLabel({ kind: "item", id: "healing_potion", amount: 2 }, lookup)).toBe("2x Healing Potion");
    });
});

describe("BattlePassScreen", () => {
    it("claims the selected reward with Space and hands it to the game", () => {
        const pass = new BattlePass(memoryStorage());
        pass.addXp(XP_PER_TIER);
        const given = [];
        const screen = new BattlePassScreen(pass, { onClaim: r => given.push(...r) });
        screen.flash = () => {};
        screen.open();
        expect(screen.selectedTier).toBe(1);
        screen.handleKey(" ");
        expect(given).toEqual([TIERS[0].free]);
    });

    it("browses tiers with A/D and tracks with W/S, and closes on ESC", () => {
        const screen = new BattlePassScreen(new BattlePass(memoryStorage()));
        screen.flash = () => {};
        screen.open();
        screen.handleKey("a");
        expect(screen.selectedTier).toBe(1);
        for (let i = 0; i < TIER_COUNT + 3; i++) screen.handleKey("d");
        expect(screen.selectedTier).toBe(TIER_COUNT);
        expect(screen.firstVisible).toBe(TIER_COUNT - BattlePassScreen.VISIBLE + 1);
        screen.handleKey("s");
        expect(screen.selectedTrack).toBe("premium");
        screen.handleKey("escape");
        expect(screen.isOpen).toBe(false);
    });

    it("buys the pass with E", () => {
        const pass = new BattlePass(memoryStorage());
        const screen = new BattlePassScreen(pass, { wallet: wallet(PREMIUM_PRICE) });
        screen.flash = () => {};
        screen.open();
        screen.handleKey("e");
        expect(pass.premium).toBe(true);
    });
});

describe("Battle Pass rewards when there is no room", () => {
    // Tier 3's free reward is a Healing Potion; tier 1's and 2's are not items.
    const potionTier = TIERS.findIndex(t => t.free.kind === "item" && t.free.id === "healing_potion") + 1;
    const full = r => r.kind !== "item" || r.id !== "healing_potion";

    it("leaves a reward unclaimed when the player has no room for it", () => {
        const pass = new BattlePass(memoryStorage());
        pass.addXp(potionTier * XP_PER_TIER);
        expect(pass.claim(potionTier, "free", full)).toBe(null);
        expect(pass.isClaimed(potionTier, "free")).toBe(false);
        expect(pass.claim(potionTier, "free")).toEqual(TIERS[potionTier - 1].free);
    });

    it("Claim All skips only the rewards without room", () => {
        const pass = new BattlePass(memoryStorage());
        pass.addXp(potionTier * XP_PER_TIER);
        const given = [];
        const screen = new BattlePassScreen(pass, { canReceive: full, onClaim: r => given.push(...r) });
        screen.flash = () => {};
        screen.claimAll();
        expect(pass.isClaimed(potionTier, "free")).toBe(false);
        expect(given.length).toBe(potionTier - 1);
        expect(pass.unclaimedCount()).toBe(1);
    });

    it("does not give the selected reward when there is no room", () => {
        const pass = new BattlePass(memoryStorage());
        pass.addXp(potionTier * XP_PER_TIER);
        const given = [];
        const screen = new BattlePassScreen(pass, { canReceive: full, onClaim: r => given.push(...r) });
        let banner = "";
        screen.flash = text => { banner = text; };
        screen.selectedTier = potionTier;
        screen.selectedTrack = "free";
        expect(screen.claimSelected()).toBe(null);
        expect(given.length).toBe(0);
        expect(banner).toContain("NO ROOM");
    });
});
