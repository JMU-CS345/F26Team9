import { GameplayControls } from "../src/ui/gameplayControls.js";
import { GameOver } from "../src/ui/gameOver.js";
import { Player, PlayerStats, StatBars } from "../src/entities/player.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { gameSettings, GameSettings } from "../src/config/gameSettings.js";

describe("Next stage menus and HUD", () => {
    it("consumes the controls confirmation and reports the first-floor restart", () => {
        const controls = new GameplayControls();
        controls.show();
        expect(controls.handleKey(" ",true)).toBe(true);
        expect(controls.isOpen).toBe(true);
        expect(controls.handleKey(" ")).toBe(true);
        expect(controls.isOpen).toBe(false);
        const screen = new GameOver(1,{xpLost:0,potionsLost:0,respawnLevel:1});
        expect(screen.summaryLines()[3]).toBe("Restart dungeon level 1");
    });
    it("eases gains but keeps the original damage feedback", () => {
        gameSettings.reset("HUD");
        const stats = new PlayerStats();
        stats.takeDamage(50);
        const bars = new StatBars(stats);
        const before = bars.fills.health;
        stats.heal(30);
        bars.update(1);
        expect(bars.fills.health).toBeGreaterThan(before);
        expect(bars.fills.health).toBeLessThan(bars.fraction("health"));
        expect(bars.hurt).toBe(0);
        for(let i=0;i<60;i++) bars.update(1);
        expect(bars.fills.health).toBe(bars.fraction("health"));
        stats.takeDamage(10);
        bars.update(1);
        expect(bars.hurt).toBe(1);
        expect(bars.trails.health).toBeGreaterThan(bars.fills.health);
    });
    it("records the cooldown duration at cast time and drains the remaining time", () => {
        const player = new Player(0,0), caster = new SpellCaster({});
        expect(caster.cast("fire_bolt",player)).toBe(true);
        const total = caster.cooldownTotals.fire_bolt;
        expect(total).toBeGreaterThan(0);
        expect(caster.cooldownRemaining("fire_bolt")).toBe(total);
        caster.update(1,1000,1000,[]);
        expect(caster.cooldownRemaining("fire_bolt")).toBe(total-1);
        expect(caster.cooldownTotals.fire_bolt).toBe(total);
    });
});
