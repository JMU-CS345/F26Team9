import { Upgrades, UPGRADES } from "../src/progression/upgrades.js";
import { Inventory } from "../src/ui/inventory.js";
import { PlayerStats } from "../src/entities/player.js";
import { applyDeathPenalty } from "../src/ui/gameOver.js";

function memoryStorage() {
    const saved = {};
    return { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } };
}

/** Fire-class stats holding some XP toward the next level. */
function statsWithXp(xp) {
    const stats = new PlayerStats();
    stats.applyClass("Fire");
    stats.experience = xp;
    return stats;
}

/** Starts a run the way chooseClass() does. */
function startRun(storage, upgrades) {
    const stats = statsWithXp(0);
    const inventory = new Inventory(storage);
    inventory.startNewGame("fire_bolt");
    upgrades.applyToRun(stats, inventory);
    return { stats, inventory };
}

describe("Permanent upgrades", function () {
    it("has at least one upgrade, priced in XP and rising with rank", function () {
        const upgrades = new Upgrades(memoryStorage());
        expect(UPGRADES.length).toBeGreaterThan(0);
        const first = upgrades.cost("vitality");
        upgrades.buy("vitality", statsWithXp(99));
        expect(upgrades.cost("vitality")).toBeGreaterThan(first);
    });

    it("spends XP toward the next level, not the level itself", function () {
        const upgrades = new Upgrades(memoryStorage());
        const stats = statsWithXp(50);
        stats.level = 3;
        expect(upgrades.buy("vitality", stats).ok).toBe(true);
        expect(stats.experience).toBe(50 - upgrades.getUpgrade("vitality").baseCost);
        expect(stats.level).toBe(3);
    });

    it("blocks a purchase without enough XP", function () {
        const upgrades = new Upgrades(memoryStorage());
        const stats = statsWithXp(5);
        const result = upgrades.buy("vitality", stats);
        expect(result.ok).toBe(false);
        expect(result.message).toContain("Not enough XP");
        expect(upgrades.rank("vitality")).toBe(0);
        expect(stats.experience).toBe(5);
    });

    it("stops at the max rank", function () {
        const upgrades = new Upgrades(memoryStorage());
        const stats = statsWithXp(10000);
        const max = upgrades.getUpgrade("wisdom").maxRank;
        for (let i = 0; i < max + 2; i++) upgrades.buy("wisdom", stats);
        expect(upgrades.rank("wisdom")).toBe(max);
        expect(upgrades.cost("wisdom")).toBeNull();
    });

    it("raises the current run's max health right away", function () {
        const upgrades = new Upgrades(memoryStorage());
        const stats = statsWithXp(50);
        upgrades.buy("vitality", stats);
        expect(stats.maxHealth).toBe(110);
        expect(stats.health).toBe(110);
    });

    it("keeps bought ranks through death", function () {
        const storage = memoryStorage();
        const upgrades = new Upgrades(storage);
        const { stats, inventory } = startRun(storage, upgrades);
        stats.experience = 50;
        upgrades.buy("vitality", stats);
        applyDeathPenalty(stats, inventory, 3);
        expect(new Upgrades(storage).rank("vitality")).toBe(1);
        expect(stats.maxHealth).toBe(110);
    });

    it("applies saved upgrades at the start of a new run", function () {
        const storage = memoryStorage();
        const before = new Upgrades(storage);
        const stats = statsWithXp(1000);
        before.buy("vitality", stats);
        before.buy("wisdom", stats);
        before.buy("inheritance", stats);

        // A new page load: everything is read back from storage.
        const run = startRun(storage, new Upgrades(storage));
        expect(run.stats.maxHealth).toBe(110);
        expect(run.stats.health).toBe(110);
        expect(run.stats.maxMana).toBe(35);
        expect(run.inventory.gold).toBe(25);
    });

    it("ignores bad saved data", function () {
        const storage = memoryStorage();
        storage.setItem("mageQuestUpgrades_v1", JSON.stringify({ ranks: { vitality: 99, wisdom: "x", bogus: 3 } }));
        const upgrades = new Upgrades(storage);
        expect(upgrades.rank("vitality")).toBe(upgrades.getUpgrade("vitality").maxRank);
        expect(upgrades.rank("wisdom")).toBe(0);
        expect(upgrades.rank("bogus")).toBe(0);
    });
});


describe("Permanent upgrades with developer balancing", function () {
    it("retains purchased bonuses after tuning, level changes, resets and new runs", function () {
        const storage = memoryStorage();
        const upgrades = new Upgrades(storage);
        const stats = statsWithXp(500);
        const values = { "Player.maxHealth": 200, "Player.maxMana": 80, "Player.startingMana": 10 };
        stats.balance = { get: key => values[key] };
        stats.syncBalance();
        upgrades.buy("vitality", stats);
        upgrades.buy("wisdom", stats);
        stats.syncBalance();
        expect(stats.maxHealth).toBe(210);
        expect(stats.maxMana).toBe(85);
        values["Player.maxMana"] = 40;
        stats.syncBalance();
        stats.changeLevel(2);
        expect(stats.maxMana).toBe(65);
        stats.changeLevel(-2);
        expect(stats.maxMana).toBe(45);
        values["Player.maxHealth"] = 0;
        values["Player.maxMana"] = 0;
        stats.syncBalance();
        expect(stats.maxHealth).toBe(110);
        expect(stats.maxMana).toBe(35);
        stats.applyClass("Fire");
        const inventory = new Inventory(storage);
        inventory.startNewGame("fire_bolt");
        upgrades.applyToRun(stats, inventory);
        stats.syncBalance();
        expect(stats.maxHealth).toBe(110);
        expect(stats.maxMana).toBe(35);
    });
});
