import assert from "node:assert/strict";
import test from "node:test";
import { KeyBindings, keyLabel, keyBindings, accessibility, SHAKE_LEVELS, AIM_MARKERS } from "../src/config/accessibility.js";
import { Camera } from "../src/rendering/camera.js";
import { Player } from "../src/entities/player.js";
import { Inventory } from "../src/ui/inventory.js";
import { hotbarContext, memoryStorage, pressHotbar, withSound } from "./support/runtimeHarness.mjs";

test("default bindings leave every key doing what it did before", () => {
    const b = new KeyBindings();
    for (const k of ["w", "a", "s", "d", " ", "g", "h", "j", "k", "l", "q", "tab", "m", "b", "f", "e", "1"]) {
        assert.equal(b.translate(k), k);
    }
    assert.equal(b.label("interact"), "SPACE");
    assert.equal(b.slotLabel("g"), "G");
    assert.equal(keyLabel("arrowup"), "UP");
});

test("rebinding moves an action, and its old key stops doing it", () => {
    const b = new KeyBindings();
    assert.equal(b.set("slot1", "1", 49), null);
    assert.equal(b.translate("1"), "g");
    assert.equal(b.translate("g"), null);
    assert.equal(b.slotLabel("g"), "1");
});

test("a key that is already used swaps with the action being changed", () => {
    const b = new KeyBindings();
    assert.equal(b.set("emote", "g", 71), null);
    assert.equal(b.get("emote").key, "g");
    assert.equal(b.get("slot1").key, "q");
    assert.equal(b.translate("g"), "q");
    assert.equal(b.translate("q"), "g");
});

test("reserved keys are refused and nothing changes", () => {
    const b = new KeyBindings();
    for (const k of ["escape", "p", "o", "x"]) assert.ok(b.set("map", k, 1));
    assert.equal(b.get("map").key, "m");
});

test("saved bindings round-trip, and broken saves fall back to the defaults", () => {
    const b = new KeyBindings();
    b.set("moveUp", "arrowup", 38);
    const copy = new KeyBindings();
    copy.load(JSON.parse(JSON.stringify(b.toJSON())));
    assert.equal(copy.get("moveUp").code, 38);
    const broken = JSON.parse(JSON.stringify(b.toJSON()));
    broken.moveDown = { key: "arrowup", code: 38 };
    copy.load(broken);
    assert.equal(copy.get("moveUp").key, "w");
});

test("held movement follows the bound key codes", () => {
    const previous = globalThis.keyIsDown;
    const held = new Set([38]);
    globalThis.keyIsDown = code => held.has(code);
    try {
        keyBindings.set("moveUp", "arrowup", 38);
        assert.equal(keyBindings.isDown("moveUp"), true);
        held.clear(); held.add(87);
        assert.equal(keyBindings.isDown("moveUp"), false);
    } finally {
        keyBindings.reset();
        globalThis.keyIsDown = previous;
    }
});

test("a remapped hotbar key uses that slot's item", () => {
    const inventory = new Inventory(memoryStorage());
    const player = new Player(0, 0);
    player.stats.applyClass("Fire");
    inventory.startNewGame("fire_bolt");
    player.stats.takeDamage(5);
    const game = hotbarContext({ inventory, player, spellCaster: { knows: () => false, effects: [] } });
    const potions = inventory.getQuantity("healing_potion");
    keyBindings.set("slot3", "3", 51);
    try {
        withSound("heal", () => {}, () => pressHotbar(game, "j"));
        assert.equal(inventory.getQuantity("healing_potion"), potions, "old key no longer uses the potion");
        withSound("heal", () => {}, () => pressHotbar(game, "3"));
        assert.equal(inventory.getQuantity("healing_potion"), potions - 1);
    } finally {
        keyBindings.reset();
    }
});

test("screen shake setting scales and can turn off camera shake", () => {
    const camera = new Camera(2);
    accessibility.setShake(SHAKE_LEVELS.findIndex(l => l.name === "Off"));
    camera.shake(8, 10);
    assert.equal(camera.shakeFrames, 0);
    accessibility.setShake(SHAKE_LEVELS.findIndex(l => l.name === "Reduced"));
    camera.shake(8, 10);
    assert.ok(camera.shakeStrength > 0 && camera.shakeStrength < 8);
    accessibility.setShake(0);
    assert.equal(Camera.SHAKE_SCALE, 1);
});

test("aim marker choices are off by default and use distinct colours", () => {
    assert.equal(AIM_MARKERS[0].name, "Off");
    assert.equal(AIM_MARKERS[0].color, null);
    const colors = AIM_MARKERS.slice(1).map(m => m.color.join(","));
    assert.equal(new Set(colors).size, colors.length);
    accessibility.setAimMarker(2);
    assert.equal(accessibility.aimMarker.name, "Cyan");
    accessibility.stepAimMarker(5);
    assert.equal(accessibility.aimMarker.name, "White");
    accessibility.setAimMarker(0);
});
