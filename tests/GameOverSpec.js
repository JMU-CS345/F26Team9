import { GameOver, applyDeathPenalty } from "../src/ui/gameOver.js";
import { Inventory } from "../src/ui/inventory.js";
import { PlayerStats } from "../src/entities/player.js";

function setup() {
    const saved = {};
    const inventory = new Inventory({ getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    const stats = new PlayerStats();
    stats.applyClass("Fire");
    inventory.startNewGame("fire_bolt");
    return { inventory, stats };
}

describe("Dying", function () {
    it("resets experience toward the next level but keeps the character level", function () {
        const { inventory, stats } = setup();
        stats.gainExperience(150);
        const level = stats.level;
        const penalty = applyDeathPenalty(stats, inventory, 3);
        expect(penalty.xpLost).toBe(50);
        expect(stats.experience).toBe(0);
        expect(stats.level).toBe(level);
    });

    it("throws away every potion and clears its hotkey", function () {
        const { inventory, stats } = setup();
        inventory.setQuantity("mana_potion", 3);
        const penalty = applyDeathPenalty(stats, inventory, 2);
        expect(penalty.potionsLost).toBe(6);
        expect(inventory.getQuantity("healing_potion")).toBe(0);
        expect(inventory.getQuantity("mana_potion")).toBe(0);
        expect(inventory.getAssigned("j")).toBeNull();
    });

    it("keeps spells, gear, bombs, and gold", function () {
        const { inventory, stats } = setup();
        inventory.add("flame_jar");
        inventory.add("swift_boots");
        inventory.add("fire_bomb", 2);
        inventory.addGold(120);
        applyDeathPenalty(stats, inventory, 2);
        expect(inventory.getQuantity("fire_bolt")).toBe(1);
        expect(inventory.getQuantity("flame_jar")).toBe(1);
        expect(inventory.getQuantity("swift_boots")).toBe(1);
        expect(inventory.getQuantity("fire_bomb")).toBe(2);
        expect(inventory.gold).toBe(120);
        expect(inventory.getAssigned("h").id).toBe("fire_bolt");
    });

    it("refills health and mana", function () {
        const { inventory, stats } = setup();
        stats.takeDamage(stats.maxHealth);
        stats.spendMana(20);
        applyDeathPenalty(stats, inventory, 2);
        expect(stats.health).toBe(stats.maxHealth);
        expect(stats.mana).toBe(stats.maxMana);
    });

    it("sends the player back one floor, never above level 1", function () {
        const { inventory, stats } = setup();
        expect(applyDeathPenalty(stats, inventory, 4).respawnLevel).toBe(3);
        expect(applyDeathPenalty(stats, inventory, 1).respawnLevel).toBe(1);
    });
});

describe("Game Over screen", function () {
    const penalty = { xpLost: 40, potionsLost: 1, respawnLevel: 2 };

    it("ignores input until its short delay has passed", function () {
        const screen = new GameOver(3, penalty);
        expect(screen.handleKey(" ")).toBe(false);
        expect(screen.handleClick()).toBe(false);
        screen.update(GameOver.INPUT_DELAY);
        expect(screen.handleKey(" ")).toBe(true);
        expect(screen.handleKey("enter")).toBe(true);
        expect(screen.handleKey("w")).toBe(false);
        expect(screen.handleClick()).toBe(true);
    });

    it("describes the checkpoint rollback and first-floor entrance retry", function () {
        const first = new GameOver(1, { checkpoint: true, respawnLevel: 1 });
        const later = new GameOver(6, { checkpoint: true, respawnLevel: 4 });
        expect(first.summaryLines()[3]).toContain("entrance of dungeon level 1");
        expect(later.summaryLines()[3]).toContain("level 4");
        expect(later.summaryLines()[0]).toContain("last checkpoint");
    });

    it("lists what was lost and where the player respawns", function () {
        const lines = new GameOver(3, penalty).summaryLines();
        expect(lines[0]).toBe("Lost 40 XP");
        expect(lines[1]).toBe("Lost 1 potion");
        expect(lines[3]).toContain("level 2");
    });
});
