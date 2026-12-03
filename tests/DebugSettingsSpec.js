import { safePlacement, removeOrdinaryEnemies } from "../src/config/debugSettings.js";
import { gameSettings } from "../src/config/gameSettings.js";

describe("Debug controls", () => {
    it("finds a safe unoccupied floor position", () => {
        const world = { isFloor: (c, r) => c >= 0 && c < 3 && r >= 0 && r < 3 };
        const walls = { overlaps: box => box.x === 25 && box.y === 25 };
        const room = { x: 0, y: 0, w: 3, h: 3 };
        const position = safePlacement(world, walls, 25, room, 25, [{ x: 0, y: 0, size: 25 }], { x: 0, y: 0 });
        expect(position.x + position.y).toBe(25);
        expect(safePlacement(world, { overlaps: () => true }, 25, room, 25, [], { x: 0, y: 0 })).toBeNull();
    });
    it("removes ordinary enemies without touching bosses or awarding XP", () => {
        const ordinary = { health: 2, isAlive() { return this.health > 0; } };
        const boss = { health: 10, isBoss: true, isAlive() { return true; } };
        expect(removeOrdinaryEnemies([ordinary, boss])).toBe(1);
        expect(ordinary.health).toBe(0);
        expect(boss.health).toBe(10);
        expect(removeOrdinaryEnemies([ordinary, boss])).toBe(0);
    });
    it("keeps debug toggles out of exported balance", () => {
        gameSettings.set("Debugging.freeze", 1);
        try { expect(gameSettings.snapshot()["Debugging.freeze"]).toBeUndefined(); }
        finally { gameSettings.reset("Debugging.freeze"); }
    });
});
