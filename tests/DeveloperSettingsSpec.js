import { GameSettings, gameSettings } from "../src/config/gameSettings.js";
import { DeveloperMenu, settingText, repeatInterval } from "../src/ui/developerMenu.js";
import { Player } from "../src/entities/player.js";
import "../src/entities/miniboss.js";
import "../src/config/lightingSettings.js";
import "../src/world/xpDrop.js";
import "../src/combat/itemEffects.js";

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

describe("Integrated developer controls", () => {
    it("preserves the new combat, HUD, dungeon and inventory settings", () => {
        const keys = ["Spells.fire_bolt.aimStrength", "Enemies.goblin.movement.directionTime",
            "Enemies.goblin.bomb.fireDuration", "Enemies.bat.swoop.distance", "HUD.gainSpeed",
            "Dungeon.doorDistance", "Dungeon.cameraEase", "Drops & objects.xpMinCount",
            "Inventory.Passive equipment.manaRegen", "Inventory.Items.precision_lens.value"];
        for (const key of keys) expect(gameSettings.definitions.has(key)).toBeTrue();
        expect(gameSettings.defaultValue(keys[0])).toBe(0.08);
        expect(gameSettings.definitions.get(keys[1]).integer).toBeTrue();
        expect(gameSettings.definitions.get(keys[2]).adjustmentStep).toBe(0.025);
        expect(gameSettings.definitions.get(keys[5]).adjustmentStep).toBe(0.5);
        expect(gameSettings.definitions.get(keys[7]).integer).toBeTrue();
        expect(settingText(gameSettings.definitions.get(keys[6]), 0.081)).toBe("0.081");
    });
});

describe("Numeric developer controls", () => {
    function makeMenu(defaults = {}) {
        const settings = new GameSettings(defaults);
        settings.define("Example.speed", "Speed", 2, 0, 10, 0.25);
        settings.define("Example.damage", "Damage", 5, 0, 100, 1, { integer: false });
        settings.define("Example.count", "Count", 2, 0, 6, 1);
        settings.define("Example.enabled", "Enabled", 0, 0, 1, 1);
        const data = {};
        const storage = { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
        const menu = new DeveloperMenu(new Player(0, 0), {}, storage, null, null, settings);
        menu.toggle();
        menu.path = ["Example"];
        return { settings, menu, storage };
    }
    it("widens balance ranges while preserving probability, count and render limits", () => {
        const keys = ["Enemies.skeleton.health", "Enemies.slime.slime.count", "Spells.fire_bolt.damage",
            "Minibosses.skeleton.enrage", "Lighting.maxLights", "Lighting.resolution"];
        try {
            gameSettings.set(keys[0], 250.1);
            gameSettings.set(keys[1], 100);
            gameSettings.set(keys[2], 120.5);
            gameSettings.set(keys[3], 2);
            gameSettings.set(keys[4], 100);
            gameSettings.set(keys[5], 0.5125);
            expect(gameSettings.get(keys[0])).toBe(250.1);
            expect(gameSettings.get(keys[1])).toBe(6);
            expect(gameSettings.get(keys[2])).toBe(120.5);
            expect(gameSettings.get(keys[3])).toBe(1);
            expect(gameSettings.get(keys[4])).toBe(32);
            expect(gameSettings.get(keys[5])).toBe(0.5125);
        } finally { keys.forEach(key => gameSettings.reset(key)); }
    });
    it("formats small decimal changes, toggles and counts visibly", () => {
        expect(settingText({ adjustmentStep: 0.005 }, 1)).toBe("1.000");
        expect(settingText({ adjustmentStep: 0.005 }, 1.005)).toBe("1.005");
        expect(settingText({ integer: true }, 3)).toBe("3");
        expect(settingText({ toggle: true }, 1)).toBe("On");
    });
    it("adds one decimal place to continuous settings and retains whole counts", () => {
        const { settings, menu } = makeMenu();
        menu.handleInput("arrowright");
        expect(settings.get("Example.speed")).toBe(2.025);
        menu.handleInput("arrowdown");
        menu.handleInput("arrowright");
        expect(settings.get("Example.damage")).toBe(5.1);
        menu.handleInput("arrowdown");
        menu.handleInput("arrowright");
        expect(settings.get("Example.count")).toBe(3);
        settings.set("Example.count", 4.9);
        expect(settings.get("Example.count")).toBe(5);
        settings.set("Example.count", 100);
        expect(settings.get("Example.count")).toBe(6);
    });
    it("starts after the hold delay and uses the gentler early ramp", () => {
        const { menu, settings } = makeMenu();
        menu.handleInput("arrowright");
        menu.beginRepeat("arrowright", 0);
        menu.updateRepeat(149, () => true);
        expect(settings.get("Example.speed")).toBe(2.025);
        menu.updateRepeat(150, () => true);
        expect(settings.get("Example.speed")).toBe(2.05);
        expect(menu.nextRepeat).toBe(250);
        for (const [ms, rate] of [[1000, 10], [1500, 15], [1750, 21], [2000, 27],
            [2500, 57.75], [3000, 88.5], [3500, 119.25], [4000, 150], [5000, 150]]) {
            expect(1000 / repeatInterval(ms, 1000, 150)).toBeCloseTo(rate, 6);
        }
        menu.updateRepeat(2050, () => false);
        expect(menu.heldKey).toBeNull();
    });
    it("respects custom maximum rates and acceleration timing", () => {
        expect(repeatInterval(0, 1000, 5)).toBe(200);
        expect(repeatInterval(2000, 1000, 5)).toBe(200);
        expect(repeatInterval(0, 1000, 30)).toBe(100);
        expect(repeatInterval(4000, 1000, 30)).toBeCloseTo(1000 / 30, 5);
        expect(repeatInterval(8000, 2000, 150)).toBeCloseTo(1000 / 150, 5);
    });
    it("batches multiple steps per frame and keeps the speed independent of FPS", () => {
        const results = [];
        for (const fps of [30, 60, 144]) {
            const { menu, settings } = makeMenu();
            settings.define("Example.largeCount", "Large count", 0, 0, 10000, 1);
            menu.selectedSetting = menu.pageRows.findIndex(row => row.key === "Example.largeCount");
            expect(settings.get("Developer controls.maxRepeatRate")).toBe(150);
            menu.beginRepeat("arrowright", 0);
            let saves = 0;
            menu.saveSettings = () => { saves++; };
            for (let frame = 1; frame <= 5 * fps; frame++) {
                const before = saves;
                menu.updateRepeat(frame * 1000 / fps, () => true);
                expect(saves - before <= 1).toBeTrue();
                if (frame === 4 * fps) results.push(settings.get("Example.largeCount"));
            }
            expect(settings.get("Example.largeCount") - results.at(-1)).toBe(150);
        }
        expect(results[0]).toBe(results[1]);
        expect(results[1]).toBe(results[2]);
    });
    it("limits catch-up after a stalled frame and preserves navigation speed", () => {
        const { menu, settings } = makeMenu();
        settings.define("Example.largeCount", "Large count", 0, 0, 10000, 1);
        menu.selectedSetting = menu.pageRows.findIndex(row => row.key === "Example.largeCount");
        menu.beginRepeat("arrowright", 0);
        menu.updateRepeat(10000, () => true);
        expect(settings.get("Example.largeCount") <= 38).toBeTrue();
        menu.selectedSetting = 0;
        menu.beginRepeat("arrowdown", 0);
        menu.updateRepeat(150, () => true);
        expect(menu.selectedSetting).toBe(1);
        expect(menu.nextRepeat).toBe(275);
    });
    it("does not repeat toggles and uses configurable hold timing", () => {
        const { settings, menu } = makeMenu();
        settings.set("Developer controls.holdDelay", 500);
        settings.set("Developer controls.accelerationTime", 1000);
        settings.set("Developer controls.maxRepeatRate", 10);
        menu.selectedSetting = 3;
        menu.handleInput("arrowright");
        expect(settings.get("Example.enabled")).toBe(1);
        menu.beginRepeat("arrowright", 0);
        expect(menu.nextRepeat).toBe(500);
        menu.updateRepeat(3000, () => true);
        expect(settings.get("Example.enabled")).toBe(1);
        menu.handleInput("arrowleft");
        expect(settings.get("Example.enabled")).toBe(0);
        menu.selectedSetting = 0;
        menu.beginRepeat("arrowright", 0);
        menu.updateRepeat(2000, () => true);
        expect(menu.nextRepeat > 2000 && menu.nextRepeat <= 2100).toBeTrue();
    });
    it("preserves fine adjustments and repeat settings on save, import and reset", () => {
        const { settings, menu, storage } = makeMenu({ "Developer controls.holdDelay": 300 });
        menu.handleInput("arrowright");
        settings.set("Developer controls.maxRepeatRate", 25);
        settings.save(storage);
        const restored = makeMenu().settings;
        expect(restored.load(storage)).toBeTrue();
        expect(restored.get("Example.speed")).toBe(2.025);
        expect(restored.get("Developer controls.maxRepeatRate")).toBe(25);
        expect(settings.import({ "Example.damage": 5.12345, "Developer controls.holdDelay": 500 })).toBeTrue();
        expect(settings.snapshot()["Example.damage"]).toBe(5.12345);
        expect(settings.get("Developer controls.holdDelay")).toBe(500);
        expect(settings.import({ "Example.damage": 6, "Developer controls.holdDelay": "bad" })).toBeFalse();
        expect(settings.get("Example.damage")).toBe(5.12345);
        settings.reset("Developer controls");
        expect(settings.get("Developer controls.holdDelay")).toBe(300);
        expect(settings.get("Example.damage")).toBe(5.12345);
        settings.reset();
        expect(settings.get("Example.damage")).toBe(5);
    });
});
