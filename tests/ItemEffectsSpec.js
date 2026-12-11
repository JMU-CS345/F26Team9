import { gameSettings } from "../src/config/gameSettings.js";
import { useItem, applyGear, HEAL_POTION_AMOUNT, BOMB_DAMAGE } from "../src/combat/itemEffects.js";
import { Inventory } from "../src/ui/inventory.js";
import { Player } from "../src/entities/player.js";
import { Enemy } from "../src/entities/enemy.js";

function setup() {
    const saved = {};
    const inventory = new Inventory({ getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    const player = new Player(100, 100);
    return { inventory, player };
}

describe("Using items", function () {
    it("a healing potion heals and is used up", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("healing_potion", 2);
        player.takeDamage(60);
        const result = useItem("healing_potion", { player, inventory });
        expect(result.used).toBe(true);
        expect(player.stats.health).toBe(40 + HEAL_POTION_AMOUNT);
        expect(inventory.getQuantity("healing_potion")).toBe(1);
    });

    it("keeps a healing potion when health is already full", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("healing_potion", 1);
        expect(useItem("healing_potion", { player, inventory }).used).toBe(false);
        expect(inventory.getQuantity("healing_potion")).toBe(1);
    });

    it("a mana potion restores mana", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("mana_potion", 2);
        player.stats.spendMana(40);
        useItem("mana_potion", { player, inventory });
        expect(player.stats.mana).toBe(player.stats.maxMana);
        expect(inventory.getQuantity("mana_potion")).toBe(1);
    });

    it("a shield potion blocks damage until it wears off", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("shield_potion", 1);
        useItem("shield_potion", { player, inventory });
        player.takeDamage(30);
        expect(player.stats.health).toBe(100);
        player.updateBuffs(10000);
        player.takeDamage(30);
        expect(player.stats.health).toBe(70);
    });

    it("a speed potion raises the speed multiplier for a while", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("speed_potion", 1);
        expect(player.speedMultiplier()).toBe(1);
        useItem("speed_potion", { player, inventory });
        expect(player.speedMultiplier()).toBeGreaterThan(1);
        player.updateBuffs(10000);
        expect(player.speedMultiplier()).toBe(1);
    });

    it("a fire bomb damages only nearby enemies and reports kills", function () {
        const { inventory, player } = setup();
        inventory.setQuantity("fire_bomb", 1);
        const near = new Enemy(100, 100, {}, { health: BOMB_DAMAGE });
        const far = new Enemy(400, 400, {}, { health: 5 });
        const effects = [];
        const defeated = [];
        const result = useItem("fire_bomb", { player, inventory, enemies: [near, far], effects,
            onDefeat: e => defeated.push(e) });
        expect(result.used).toBe(true);
        expect(near.isAlive()).toBe(false);
        expect(far.health).toBe(5);
        expect(defeated).toEqual([near]);
        expect(effects.length).toBe(1);
        expect(inventory.getQuantity("fire_bomb")).toBe(0);
    });

    it("gear is passive: its bonus follows equipment, not mere ownership", function () {
        const { inventory, player } = setup();
        applyGear(player, inventory);
        expect(player.spellPower).toBe(0);
        inventory.setQuantity("arcane_ring", 1);
        inventory.setQuantity("swift_boots", 1);
        applyGear(player, inventory);
        expect(player.spellPower).toBe(0);
        expect(player.speedMultiplier()).toBe(1);
        inventory.swapSlots(inventory.findSlot("arcane_ring"), "gear:0");
        inventory.swapSlots(inventory.findSlot("swift_boots"), "gear:1");
        applyGear(player, inventory);
        expect(player.gearManaCost).toBe(.15);
        expect(player.speedMultiplier()).toBeCloseTo(1.2);
        expect(useItem("arcane_ring", { player, inventory }).used).toBe(false);
        expect(inventory.getQuantity("arcane_ring")).toBe(1);
        inventory.swapSlots("gear:0", "bag:0");
        applyGear(player, inventory);
        expect(player.spellPower).toBe(0);
    });

    it("applies live passive-effect settings only while equipped", function () {
        const { inventory, player } = setup();
        const staff = "Inventory.Items.arcane_ring.value";
        const boots = "Inventory.Passive equipment.bootsSpeed";
        const before = gameSettings.snapshot();
        try {
            inventory.add("arcane_ring");
            inventory.add("swift_boots");
            inventory.swapSlots(inventory.findSlot("arcane_ring"), "gear:0");
            inventory.swapSlots(inventory.findSlot("swift_boots"), "gear:1");
            expect(gameSettings.import({ [staff]: .25, [boots]: 0.35 })).toBe(true);
            applyGear(player, inventory);
            expect(player.gearManaCost).toBe(.25);
            expect(player.speedMultiplier()).toBeCloseTo(1.35);
            gameSettings.reset("Inventory.Passive equipment");gameSettings.reset(staff);
            applyGear(player, inventory);
            expect(player.gearManaCost).toBe(.15);
            expect(player.speedMultiplier()).toBeCloseTo(1.2);
        } finally { gameSettings.import(before); }
    });

    it("does nothing for items the player does not own", function () {
        const { inventory, player } = setup();
        expect(useItem("fire_bomb", { player, inventory }).used).toBe(false);
    });
});
