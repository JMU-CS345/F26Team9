import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { Inventory } from "../src/ui/inventory.js";
import { Player } from "../src/entities/player.js";
import { Upgrades } from "../src/progression/upgrades.js";
import { useItem } from "../src/combat/itemEffects.js";
import { hotbarContext, pressHotbar } from "./support/runtimeHarness.mjs";

function setup(wizardClass = "Fire") {
    const data = new Map();
    const storage = { getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value) };
    const inventory = new Inventory(storage);
    const player = new Player(0, 0);
    player.stats.applyClass(wizardClass);
    inventory.startNewGame("fire_bolt");
    return { inventory, player, storage, effects: [] };
}

for (const wizardClass of ["Fire", "Mind", "Earth"]) {
    test(`${wizardClass}: full health rejects repeated healing potion attempts`, () => {
        const context = setup(wizardClass);
        const { player, inventory, effects } = context;
        const before = inventory.getQuantity("healing_potion");
        for (let i = 0; i < 3; i++) {
            assert.equal(useItem("healing_potion", context).used, false);
        }
        assert.equal(inventory.getQuantity("healing_potion"), before);
        assert.equal(player.stats.health, player.stats.maxHealth);
        assert.equal(effects.length, 0);
        player.stats.takeDamage(1);
        assert.equal(useItem("healing_potion", context).used, true);
        assert.equal(player.stats.health, player.stats.maxHealth);
        assert.equal(inventory.getQuantity("healing_potion"), before - 1);
        assert.equal(effects.length, 1);
    });
}

test("upgraded maximum health is respected", () => {
    const context = setup();
    const { player, storage } = context;
    player.stats.experience = 9999;
    const before = player.stats.maxHealth;
    const upgrades = new Upgrades(storage);
    assert.equal(upgrades.buy("vitality", player.stats).ok, true);
    assert.ok(player.stats.maxHealth > before);
    assert.equal(useItem("healing_potion", context).used, false);
    player.stats.takeDamage(1);
    assert.equal(useItem("healing_potion", context).used, true);
});

test("full health does not disable non-healing potions", () => {
    const context = setup();
    for (const id of ["speed_potion", "shield_potion"]) {
        context.inventory.setQuantity(id, 1);
        assert.equal(useItem(id, context).used, true);
        assert.equal(context.inventory.getQuantity(id), 0);
    }
});

test("hotbar refusal does not play healing audio or advance tutorial", () => {
    const { inventory, player, effects } = setup();
    const sounds = [], messages = [];
    let tutorialUses = 0;
    const context = hotbarContext({ inventory, player, useItem,
        spellCaster: { knows: () => false, effects },
        tutorial: { canCast: () => true, potionUsed: () => tutorialUses++ },
        keyIsDown: () => false, playSound: sound => sounds.push(sound),
        showMessage: message => messages.push(message) });
    pressHotbar(context);
    assert.equal(inventory.getQuantity("healing_potion"), 3);
    assert.deepEqual(sounds, []);
    assert.equal(tutorialUses, 0);
    assert.equal(effects.length, 0);
    assert.match(messages.at(-1), /full health/i);
    player.stats.takeDamage(1);
    pressHotbar(context);
    assert.equal(inventory.getQuantity("healing_potion"), 2);
    assert.deepEqual(sounds, ["heal"]);
    assert.equal(tutorialUses, 1);
});

test("canonical browser runner includes every Jasmine spec exactly once", () => {
    const directory = new URL("./", import.meta.url);
    const specs = readdirSync(directory).filter(name => /(?:Spec|\.spec)\.js$/.test(name));
    const runner = readFileSync(new URL("SpecRunner.html", directory), "utf8");
    const entries = [...runner.matchAll(/<script type="module" src="([^"]+)"/g)]
        .map(match => match[1]);
    assert.deepEqual(entries.slice().sort(), specs.sort());
});
