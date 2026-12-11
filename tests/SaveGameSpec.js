import { PlayerStats } from "../src/entities/player.js";
import { SaveGame } from "../src/progression/saveGame.js";
import { ClassChoice } from "../src/ui/classChoice.js";

/** Jasmine unit tests for saving and loading the run's progress. */
describe("Saving and loading the game", function () {
    function storage() {
        const saved = {};
        return {
            getItem: key => Object.prototype.hasOwnProperty.call(saved, key) ? saved[key] : null,
            setItem: (key, value) => { saved[key] = value; },
            removeItem: key => { delete saved[key]; }
        };
    }

    function progressedStats() {
        const stats = new PlayerStats();
        stats.applyClass("Mind");
        stats.gainExperience(150);
        stats.takeDamage(30);
        return stats;
    }

    it("has nothing to load before the first save", function () {
        expect(new SaveGame(storage()).load()).toBe(null);
    });

    it("loads the class, stats, dungeon level, and boss order that were saved", function () {
        const disk = storage();
        const stats = progressedStats();
        new SaveGame(disk).save({ stats, dungeonLevel: 4, bossesDefeated: 3, bossOrder: [2, 0, 3, 1] });

        const saved = new SaveGame(disk).load();
        expect(saved.wizardClass).toBe("Mind");
        expect(saved.dungeonLevel).toBe(4);
        expect(saved.bossesDefeated).toBe(3);
        expect(saved.bossOrder).toEqual([2, 0, 3, 1]);

        const restored = new PlayerStats();
        SaveGame.restoreStats(restored, saved);
        expect(restored.wizardClass).toBe("Mind");
        expect(restored.level).toBe(stats.level);
        expect(restored.experience).toBe(stats.experience);
        expect(restored.maxHealth).toBe(stats.maxHealth);
        expect(restored.maxMana).toBe(stats.maxMana);
    });

    it("refills health and mana when a save is loaded", function () {
        const disk = storage();
        const stats = progressedStats();
        stats.spendMana(20);
        new SaveGame(disk).save({ stats, dungeonLevel: 2, bossesDefeated: 1, bossOrder: [0, 1, 2, 3] });

        const restored = new PlayerStats();
        SaveGame.restoreStats(restored, new SaveGame(disk).load());
        expect(restored.health).toBe(restored.maxHealth);
        expect(restored.mana).toBe(restored.maxMana);
    });

    it("ignores corrupt or invalid saves", function () {
        const disk = storage();
        const game = new SaveGame(disk);
        disk.setItem(game.storageKey, "not json");
        expect(game.load()).toBe(null);
        disk.setItem(game.storageKey, JSON.stringify({ wizardClass: "Water", dungeonLevel: 1, bossesDefeated: 0 }));
        expect(game.load()).toBe(null);
        game.save({ stats: progressedStats(), dungeonLevel: 0, bossesDefeated: 0, bossOrder: [0, 1, 2, 3] });
        expect(game.load()).toBe(null);
    });

    it("drops an invalid boss order but keeps the rest of the save", function () {
        const game = new SaveGame(storage());
        game.save({ stats: progressedStats(), dungeonLevel: 3, bossesDefeated: 2, bossOrder: [9, 9] });
        const saved = game.load();
        expect(saved.dungeonLevel).toBe(3);
        expect(saved.bossOrder).toBe(null);
    });

    it("deletes the save when cleared", function () {
        const game = new SaveGame(storage());
        game.save({ stats: progressedStats(), dungeonLevel: 2, bossesDefeated: 1, bossOrder: [0, 1, 2, 3] });
        game.clear();
        expect(game.load()).toBe(null);
    });

    it("offers Continue on C only when a save exists", function () {
        const choice = new ClassChoice();
        expect(choice.handleKey("c")).toBe(null);
        const game = new SaveGame(storage());
        game.save({ stats: progressedStats(), dungeonLevel: 2, bossesDefeated: 1, bossOrder: [0, 1, 2, 3] });
        choice.saved = game.load();
        expect(choice.handleKey("c")).toBe(ClassChoice.CONTINUE);
        expect(choice.handleKey(" ")).toBe("Earth");
    });
});
