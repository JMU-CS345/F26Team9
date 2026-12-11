// Desired behavior tests that currently fail. Run separately before fixing each defect.
// Do not register as passing CI gates until the production corrections are implemented.
import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { Inventory, MAX_ITEMS, MAX_GOLD } from "../../src/ui/inventory.js";
import { awardCatch } from "../../src/world/fishing.js";
import { hotbarContext, pressHotbar, declaration } from "../support/runtimeHarness.mjs";

function inventory() {
    return new Inventory({ getItem: () => null, setItem() {} });
}

test("capped potion catch does not report a granted item", () => {
    const bag = inventory();
    bag.setQuantity("healing_potion", MAX_ITEMS);
    const result = awardCatch("potion", bag, () => 0);
    assert.equal(bag.getQuantity("healing_potion"), MAX_ITEMS);
    assert.equal(result.item, null);
});

for (const [label, initial, multiplier] of [["cap", MAX_GOLD - 1, 1], ["multiplier", 0, 2]]) {
    test(`fishing gold receipt reflects actual credited amount (${label})`, () => {
        const bag = inventory();
        bag.setGold(initial);
        bag.goldMultiplier = multiplier;
        const result = awardCatch("gold", bag, () => 0);
        assert.equal(result.gold, bag.gold - initial);
    });
}

for (const reason of ["wrong class", "cooldown", "mana"]) {
    test(`denied spell does not trigger cast sound (${reason})`, () => {
        const sounds = [];
        const context = hotbarContext({
            inventory: { keys: ["j"], getAssigned: () => ({ id: "fire_bolt", name: "Fire Bolt" }) },
            player: {}, soundMap: { fire_bolt: "fire" }, playSound: id => sounds.push(id),
            spellSchool: () => reason === "wrong class" ? "Mind" : "Fire",
            spellCaster: { knows: () => true, cast: () => false,
                cooldownRemaining: () => reason === "cooldown" ? 10 : 0 },
            hotkeyMessage: "", hotkeyMessageFrames: 0
        });
        pressHotbar(context);
        assert.deepEqual(sounds, []);
    });
}

test("accepted spell plays exactly one sound after acceptance", () => {
    const trace = [];
    const context = hotbarContext({
        inventory: { keys: ["j"], getAssigned: () => ({ id: "fire_bolt", name: "Fire Bolt" }) },
        player: {}, soundMap: { fire_bolt: "fire" }, playSound: () => trace.push("sound"),
        spellCaster: { knows: () => true, cast: () => { trace.push("accepted"); return true; } }
    });
    pressHotbar(context);
    assert.deepEqual(trace, ["accepted", "sound"]);
});

test("playtest roundtrip restores normal boss cooldown totals", () => {
    const oldTotals = { fire_bolt: 15 };
    const context = {
        spellTest: null, inventory: {}, beginTestInventory: () => ({}), restoreTestInventory() {},
        player: { stats: {}, x: 5, y: 7, stop() {}, clearKnockback() {} },
        spellCaster: { effects: [], cooldowns: {}, cooldownTotals: {} },
        bossCaster: { effects: [], cooldowns: {}, cooldownTotals: oldTotals },
        upgrades: { ranks: {} }, battlePass: { xp: 0, premium: false, claimedFree: [], claimedPremium: [] },
        checkpointStorage: { values: {} }, world: {}, walls: {}, inTown: true,
        floorChoice: null, gateTimer: 0, emoteWheel: { cancel() {} },
        clearEnemyBombs() {}, lighting: {}, gateLightState: "", applyGear() {},
        applyLightingSettings() {}, lightOrb: { snapTo() {} },
        camera: { setBounds() {}, snapTo() {} }, worldWidth: () => 100, worldHeight: () => 100,
        center: () => [5, 7], StatBars: class {}, statBars: null, showMessage() {}
    };
    for (const key of ["encounter", "dungeonEntrance", "hallwayDoors", "dungeonMap", "boss",
        "floorBosses", "bossRoom", "specialRooms", "earthquake", "lavaRoom", "riddleStatue",
        "enemies", "enemyProjectiles", "enemyBombs", "xpDrops", "torches", "chests", "vaults",
        "lastSafePosition", "lastClearedRoom", "dungeonLevel", "bossesDefeated", "bossOrder",
        "debugProgress"]) context[key] = null;
    runInNewContext(`${declaration("captureTestState")}\n${declaration("exitSpellTest")}
        captureTestState(false);
        bossCaster.cooldownTotals = { test_spell: 100 };
        exitSpellTest();`, context);
    assert.equal(context.bossCaster.cooldownTotals, oldTotals);
});
