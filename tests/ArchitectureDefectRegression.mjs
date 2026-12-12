import assert from "node:assert/strict";
import test from "node:test";
import { Inventory, MAX_ITEMS, MAX_GOLD } from "../src/progression/inventory.js";
import { Player, StatBars } from "../src/entities/player.js";
import { awardCatch } from "../src/world/fishing.js";
import { hotbarContext, pressHotbar, memoryStorage, withSound } from "./support/runtimeHarness.mjs";
import { createSession, createActiveArea } from "../src/runtime/session.js";
import { captureTestState, exitSpellTest } from "../src/runtime/playtestState.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { Upgrades } from "../src/progression/upgrades.js";
import { BattlePass } from "../src/progression/battlePass.js";
import { CheckpointStorage } from "../src/progression/checkpointStorage.js";
import { Camera } from "../src/rendering/camera.js";
import { LightOrb } from "../src/lighting/lightOrb.js";
import { startSpellTest, startBossTest } from "../src/runtime/playtesting.js";
import { createWorld } from "../src/runtime/worldLifecycle.js";
import { worldPaused } from "../src/runtime/common.js";

function inventory() { return new Inventory(memoryStorage()); }

test("capped potion catch does not report a granted item", () => {
    const bag = inventory();
    bag.setQuantity("healing_potion", MAX_ITEMS);
    const result = awardCatch("potion", bag, () => 0);
    assert.equal(bag.getQuantity("healing_potion"), MAX_ITEMS);
    assert.equal(result.item, null);
});
for (const [label, initial, multiplier] of [["cap", MAX_GOLD - 1, 1], ["multiplier", 0, 2], ["full", MAX_GOLD, 1]]) {
    test(`fishing gold receipt reflects actual credited amount (${label})`, () => {
        const bag = inventory();
        bag.setGold(initial);
        bag.goldMultiplier = multiplier;
        const result = awardCatch("gold", bag, () => 0);
        assert.equal(result.gold, bag.gold - initial);
        assert.equal(result.name, `${result.gold} Gold`);
    });
}
function spellGame(selectedClass = "Fire") {
    const bag = inventory();
    bag.startNewGame("fire_bolt");
    bag.assign("fire_bolt", "j");
    const player = new Player(0, 0);
    player.stats.applyClass(selectedClass);
    return hotbarContext({ inventory: bag, player, selectedClass, spellCaster: new SpellCaster({}) });
}
for (const reason of ["wrong class", "cooldown", "mana"]) {
    test(`denied spell does not trigger cast sound (${reason})`, () => {
        const game = spellGame(reason === "wrong class" ? "Mind" : "Fire");
        if (reason === "cooldown") game.combat.spellCaster.cooldowns.fire_bolt = 10;
        if (reason === "mana") game.player.stats.mana = 0;
        const mana = game.player.stats.mana;
        let played = 0;
        withSound("fireball", () => played++, () => pressHotbar(game));
        assert.equal(played, 0);
        assert.equal(game.combat.spellCaster.effects.length, 0);
        assert.equal(game.player.stats.mana, mana);
    });
}
test("accepted spell plays exactly one sound after acceptance", () => {
    const game = spellGame();
    const trace = [];
    const caster = game.combat.spellCaster;
    const cast = caster.cast.bind(caster);
    caster.cast = (...args) => { const result = cast(...args); if (result) trace.push("accepted"); return result; };
    withSound("fireball", () => trace.push("sound"), () => pressHotbar(game));
    assert.deepEqual(trace, ["accepted", "sound"]);
    assert.equal(caster.effects.length, 1);
});

function testSession() {
    const game = createSession();
    game.player = new Player(5, 7);
    game.player.stats.applyClass("Fire");
    game.progress.checkpointStorage = new CheckpointStorage(memoryStorage());
    game.progress.inventory = new Inventory(game.progress.checkpointStorage);
    game.progress.inventory.startNewGame("fire_bolt");
    game.progress.upgrades = new Upgrades(game.progress.checkpointStorage);
    game.progress.battlePass = new BattlePass(game.progress.checkpointStorage);
    game.progress.selectedClass = "Fire";
    game.combat.spellCaster = new SpellCaster({});
    game.combat.bossCaster = new SpellCaster({});
    game.render.camera = new Camera(3);
    game.render.camera.setView(300, 200);
    game.render.camera.setBounds(1000, 1000);
    game.render.camera.snapTo(200, 200);
    game.render.lightOrb = new LightOrb(4, 5);
    game.render.lighting = { setResolution() {}, setWorld() {}, updateGateTiles() {} };
    game.assets.enemySprites = {};
    game.ui.developerMenu = { isOpen: false };
    game.ui.menu = { isOpen: false };
    game.ui.inventoryMenu = { isOpen: false };
    game.render.worldRenderer = { build() {} };
    game.ui.statBars = new StatBars(game.player.stats);
    game.area.world = { cols: 40, rows: 40 };
    game.area.walls = { gates: [] };
    return game;
}

for (const inTown of [false, true]) {
    test(`playtest restores parked ${inTown ? "town" : "dungeon"}, progression and caster state`, () => {
        const game = testSession();
        game.area.inTown = inTown;
        const area = game.area;
        const totals = { fire_bolt: 15 };
        game.combat.bossCaster.cooldownTotals = totals;
        const oldInventory = game.progress.inventory;
        const stats = game.player.stats;
        const oldGold = oldInventory.gold;
        const toasts = game.ui.itemToasts;
        toasts.push({ id: "normal" });
        const checkpoint = { ...game.progress.checkpointStorage.values };
        let normalDisposals = 0, testDisposals = 0;
        area.enemyBombs.push({ dispose() { normalDisposals++; } });
        game.transition.arriveTimer = 11;
        game.player.trinity = { age: 17 };
        game.player.magicBuffs = { energy: { remaining: 50 } };
        game.player.knockbackX = 2;
        captureTestState(game, true);
        assert.notEqual(game.area, area);
        assert.notEqual(game.ui.itemToasts, toasts);
        game.ui.itemToasts.push({ id: "test" });
        game.area.enemyBombs.push({ dispose() { testDisposals++; } });
        game.combat.bossCaster.cooldownTotals = { test_spell: 100 };
        game.player.magicBuffs = { focus: { remaining: 10 } };
        game.player.knockbackX = 99;
        game.player.x = 300;
        game.progress.inventory.gold = 9000;
        game.progress.dungeonLevel = 5;
        game.progress.checkpointStorage.values = {};
        game.transition.arriveTimer = 0;
        exitSpellTest(game);
        assert.equal(game.area, area);
        assert.equal(game.ui.itemToasts, toasts);
        assert.equal(toasts.current.id, "normal");
        assert.equal(game.combat.bossCaster.cooldownTotals, totals);
        assert.equal(game.combat.bossCaster.walls, area.walls);
        assert.equal(game.progress.inventory, oldInventory);
        assert.equal(game.player.stats, stats);
        assert.equal(oldInventory.gold, oldGold);
        assert.deepEqual(game.progress.checkpointStorage.values, checkpoint);
        assert.deepEqual(game.player.trinity, { age: 17 });
        assert.deepEqual(game.player.magicBuffs, { energy: { remaining: 50 } });
        assert.equal(game.player.knockbackX, 2);
        assert.equal(game.player.x, 5);
        assert.equal(game.progress.dungeonLevel, 1);
        assert.equal(game.transition.arriveTimer, 11);
        assert.equal(normalDisposals, 0);
        assert.equal(testDisposals, 1);
    });
}

test("sessions and active areas own separate mutable state", () => {
    const first = createSession(), second = createSession();
    first.area.enemies.push({});
    first.hub.fishingCasts.left--;
    first.assets.hatSheets.newHat = {};
    first.progress.bossOrder.push(99);
    assert.equal(second.area.enemies.length, 0);
    assert.notEqual(first.hub.fishingCasts.left, second.hub.fishingCasts.left);
    assert.equal(second.assets.hatSheets.newHat, undefined);
    assert.ok(!second.progress.bossOrder.includes(99));
    assert.notEqual(createActiveArea().enemyBombs, createActiveArea().enemyBombs);
});


test("real dungeon creation and repeated spell/boss playtests restore the active area", () => {
    const game = testSession();
    createWorld(game, true);
    const original = game.area;
    const normalBars = game.ui.statBars;
    const normalPlayer = game.player;
    const normalGold = game.progress.inventory.gold;
    startSpellTest(game);
    assert.ok(game.spellTest);
    assert.equal(game.area.enemies.length, 8);
    assert.notEqual(game.area, original);
    startSpellTest(game);
    assert.equal(game.spellTest.area, original);
    assert.equal(game.area.enemies.length, 8);
    exitSpellTest(game);
    assert.equal(game.area, original);
    assert.equal(game.player, normalPlayer);
    assert.equal(game.ui.statBars, normalBars);
    assert.equal(game.progress.inventory.gold, normalGold);
    startBossTest(game, 1);
    assert.ok(game.area.boss);
    assert.notEqual(game.ui.statBars, normalBars);
    exitSpellTest(game);
    assert.equal(game.area, original);
    assert.equal(game.ui.statBars, normalBars);
    assert.equal(game.progress.inventory.gold, normalGold);
});

test("blocking screens pause simulation while developer menu alone does not", () => {
    const game = testSession();
    assert.equal(worldPaused(game), false);
    game.ui.developerMenu.isOpen = true;
    assert.equal(worldPaused(game), false);
    for (const key of ["loadingScreen", "floorChoice", "gameOver", "shop", "fishing", "sodaAd"]) {
        game.ui[key] = {};
        assert.equal(worldPaused(game), true, key);
        game.ui[key] = null;
    }
    for (const key of ["gameplayControls", "inventoryMenu", "menu"]) {
        game.ui[key].isOpen = true;
        assert.equal(worldPaused(game), true, key);
        game.ui[key].isOpen = false;
    }
    game.progress.selectedClass = null;
    assert.equal(worldPaused(game), true);
});


test("modal key dispatch consumes input before the spell hotbar", () => {
    for (const modal of ["loadingScreen", "gameOver", "shop", "fishing", "sodaAd", "floorChoice"]) {
        const game = spellGame();
        let handled = 0;
        game.ui[modal] = { skip() { handled++; }, handleKey() { handled++; return false; } };
        pressHotbar(game);
        assert.equal(handled, 1, modal);
        assert.equal(game.combat.spellCaster.effects.length, 0, modal);
    }
});

// The authoritative main includes teammate side quests. Exercise their actual
// runtime dispatch, not just the standalone quest model.
test("town quest dispatch preserves pickup priority, payment and accepted jobs across visits", async () => {
    const { SideQuests } = await import("../src/world/sideQuests.js");
    const { Villager } = await import("../src/entities/villager.js");
    const { interact, updateInteractPrompt } = await import("../src/runtime/interactions.js");
    const { enterTown } = await import("../src/runtime/worldLifecycle.js");
    const game = testSession();
    const villager = new Villager({ type: "baker", name: "Baker Mae", x: 100, y: 100 }, {}, () => 0);
    const spots = [{ id: "a", where: "by the windmill", x: 350, y: 350 }];
    const quests = new SideQuests(spots, () => 0);
    game.hub.villagers = [villager];
    game.hub.sideQuests = quests;
    game.hub.town = { cols: 40, rows: 40, spawn: [100, 100], collider: { gates: [] }, lanterns: [],
        shopAt: () => null, atEntrance: () => false };
    game.hub.townMap = {};
    game.hub.critters = { reset() {}, canFeed: () => false, canFish: () => false };
    game.render.lightOrb = null;
    enterTown(game, false);
    const moveFeet = (x, y) => {
        game.player.x = x - game.player.hitbox.x - game.player.hitbox.w / 2;
        game.player.y = y - game.player.hitbox.y - game.player.hitbox.h / 2;
    };
    moveFeet(...villager.feet);
    updateInteractPrompt(game);
    assert.match(game.ui.interactPrompt, /has a job/);
    assert.equal(interact(game), true);
    assert.equal(quests.active.giver, villager);
    const accepted = quests.active;
    enterTown(game, false);
    assert.equal(quests.active, accepted);
    moveFeet(spots[0].x, spots[0].y);
    game.hub.town.shopAt = () => "merchant";
    updateInteractPrompt(game);
    assert.match(game.ui.interactPrompt, /Pick up/);
    assert.equal(interact(game), true);
    assert.equal(game.ui.shop, null);
    assert.equal(quests.active.found, true);
    assert.equal(quests.mapMarker().icon, "pickups/gold-coin.png");
    game.hub.town.shopAt = () => null;
    moveFeet(...villager.feet);
    updateInteractPrompt(game);
    assert.match(game.ui.interactPrompt, /Give the/);
    const before = game.progress.inventory.gold;
    assert.equal(interact(game), true);
    assert.equal(quests.active, null);
    assert.equal(game.progress.inventory.gold, before + accepted.reward);
});
