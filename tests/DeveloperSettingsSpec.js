import { GameSettings } from "../src/config/gameSettings.js";
import { DeveloperMenu } from "../src/ui/developerMenu.js";
import { Player } from "../src/entities/player.js";

describe("Shared developer settings", () => {
    function config() {
        const settings = new GameSettings({ "Enemies.skeleton.health": 3 });
        settings.define("Enemies.skeleton.health", "Health", 2, 1, 100, 1);
        settings.define("Enemies.goblin.health", "Health", 2, 1, 100, 1);
        settings.define("Debugging.freeze", "Freeze", 0, 0, 1, 1, { sessionOnly: true });
        return settings;
    }
    it("keeps official defaults and individual overrides separate", () => {
        const settings = config();
        expect(settings.get("Enemies.skeleton.health")).toBe(3);
        settings.set("Enemies.skeleton.health", 200);
        expect(settings.get("Enemies.skeleton.health")).toBe(100);
        expect(settings.get("Enemies.goblin.health")).toBe(2);
        settings.reset("Enemies.skeleton");
        expect(settings.get("Enemies.skeleton.health")).toBe(3);
    });
    it("rejects malformed imports atomically and excludes temporary tools", () => {
        const settings = config();
        settings.set("Enemies.skeleton.health", 12);
        settings.set("Debugging.freeze", 1);
        expect(settings.import({ "Enemies.skeleton.health": 5, "Enemies.goblin.health": "bad" })).toBe(false);
        expect(settings.get("Enemies.skeleton.health")).toBe(12);
        expect(settings.snapshot()["Debugging.freeze"]).toBeUndefined();
        expect(settings.import({ "Enemies.goblin.health": 8 })).toBe(true);
        expect(settings.get("Enemies.skeleton.health")).toBe(3);
        expect(settings.get("Debugging.freeze")).toBe(1);
    });
    it("generates nested categories for a newly registered enemy", () => {
        const settings = config();
        settings.define("Enemies.dragon.health", "Health", 5, 1, 100, 1);
        const data = {};
        const storage = { getItem: k => data[k] || null, setItem: (k,v) => { data[k] = v; } };
        const dev = new DeveloperMenu(new Player(0,0), {}, storage, null, null, settings);
        dev.toggle();
        dev.categoryIndex = dev.categories.findIndex(c => c.label === "Enemies");
        dev.handleInput("enter");
        expect(dev.pageRows.map(r => r.label)).toContain("Dragon");
        dev.selectedSetting = dev.pageRows.findIndex(r => r.child === "dragon");
        dev.handleInput("enter");
        dev.handleInput("arrowright");
        expect(settings.get("Enemies.dragon.health")).toBe(6);
        expect(JSON.parse(data[settings.storageKey])["Enemies.dragon.health"]).toBe(6);
        expect(dev.pageRows.at(-1).label).toBe("Reset category to global defaults");
        expect(dev.pageRows.filter(row => row.action).length).toBe(1);
        dev.selectedSetting = dev.pageRows.length - 1;
        dev.handleInput("enter");
        expect(settings.get("Enemies.dragon.health")).toBe(6);
        dev.handleInput("enter");
        expect(settings.get("Enemies.dragon.health")).toBe(5);
        expect(JSON.parse(data[settings.storageKey])["Enemies.dragon.health"]).toBeUndefined();
        dev.handleInput("shiftright");
        expect(dev.pageKey).toBe("Enemies");
        dev.handleInput("shiftright");
        expect(dev.path.length).toBe(0);
        dev.categoryIndex = dev.categories.findIndex(c => c.label === "Save Settings");
        dev.handleInput("enter");
        expect(dev.pageRows.map(row => row.label)).toEqual(["Download settings", "Save as global defaults", "Import settings", "Reset to global defaults"]);
    });
});

describe("Player balance controls", () => {
    it("separates starting mana, maximum mana, regeneration and runtime mana", () => {
        const p = new Player(0, 0);
        const values = { "Player.maxMana": 80, "Player.startingMana": 10, "Player.regen": 6 };
        p.stats.balance = { get: key => values[key] };
        p.stats.applyClass("Fire");
        expect(p.stats.maxMana).toBe(80);
        expect(p.stats.mana).toBe(10);
        values["Player.startingMana"] = 30;
        p.stats.syncBalance();
        expect(p.stats.mana).toBe(10);
        p.stats.update(60);
        expect(p.stats.mana).toBe(16);
        p.stats.changeLevel(2);
        expect(p.stats.maxMana).toBe(100);
        values["Player.maxMana"] = 20;
        p.stats.syncBalance();
        expect(p.stats.maxMana).toBe(40);
        p.stats.changeLevel(-2);
        expect(p.stats.maxMana).toBe(20);
        expect(p.stats.mana).toBe(20);
    });
    it("keeps temporary invincibility and infinite mana independent", () => {
        const player = new Player(0,0);
        player.stats.balance = { get: key => key === "Player.invincible" || key === "Player.infiniteMana" ? 1 : 0 };
        player.takeDamage(10);
        expect(player.stats.health).toBe(100);
        expect(player.stats.spendMana(100)).toBe(true);
        expect(player.stats.mana).toBe(50);
    });
});
