import { safePlacement, removeOrdinaryEnemies, killAllEnemies } from "../src/config/debugSettings.js";
import { RoomEncounter } from "../src/world/roomEncounter.js";
import { generateTemplateWorld } from "../src/world/worldGenerator.js";
import { WallCollider } from "../src/world/wallCollider.js";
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


describe("Kill All Enemies", () => {
    it("unseals the current room and defeats a boss outside it exactly once", () => {
        const world = generateTemplateWorld(17);
        const room = world.rooms[1];
        const walls = new WallCollider(world, 25);
        const encounter = new RoomEncounter(world, 25, walls);
        room.state = "active";
        encounter.activeRoom = room;
        for (const gate of room.gates) gate.closed = true;
        const ordinary = { roomId: room.id, health: 3, isAlive() { return this.health > 0; } };
        const boss = { roomId: world.rooms.at(-1).id, isBoss: true, health: 30,
            isAlive() { return this.health > 0; }, takeDamage(amount) { this.health -= amount; } };
        let defeated = 0;
        const reward = enemy => { expect(enemy).toBe(boss); enemy.rewarded = true; defeated++; };
        expect(killAllEnemies([ordinary, boss], encounter, reward)).toBe(2);
        expect(ordinary.health).toBe(0);
        expect(boss.health).toBe(0);
        expect(defeated).toBe(1);
        expect(room.state).toBe("cleared");
        expect(room.gates.every(gate => !gate.closed)).toBeTrue();
        expect(encounter.activeRoom).toBeNull();
        expect(killAllEnemies([ordinary, boss], encounter, reward)).toBe(0);
        expect(defeated).toBe(1);
    });
    it("handles a legacy floor without encounters or a boss", () => {
        const enemy = { health: 2, isAlive() { return this.health > 0; } };
        expect(killAllEnemies([enemy], null, () => { throw new Error("Unexpected reward"); })).toBe(1);
        expect(enemy.health).toBe(0);
    });
});
