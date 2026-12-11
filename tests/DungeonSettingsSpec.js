import { GameSettings } from "../src/config/gameSettings.js";
import { registerDungeonSettings } from "../src/config/dungeonSettings.js";
import { DeveloperMenu } from "../src/ui/developerMenu.js";
import { Player } from "../src/entities/player.js";
import { generateTemplateWorld, createRandom } from "../src/world/worldGenerator.js";
import { spawnEnemies } from "../src/entities/enemy.js";
import { WallCollider } from "../src/world/wallCollider.js";
import { RoomEncounter, boxInRoom, allocateRoomXp } from "../src/world/roomEncounter.js";
import { safePlacement } from "../src/config/debugSettings.js";

describe("Dungeon settings integration", () => {
    it("opens the Dungeon tab and persists, imports and resets its values independently", () => {
        const settings = new GameSettings({});
        registerDungeonSettings(settings);
        settings.define("Enemies.skeleton.health", "Health", 2, 1, 100, 1);
        const data = {};
        const storage = { getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
        const menu = new DeveloperMenu(new Player(0, 0), {}, storage, null, null, settings);
        menu.toggle();
        menu.categoryIndex = menu.categories.findIndex(category => category.label === "Dungeon");
        expect(menu.categoryIndex).toBeGreaterThanOrEqual(0);
        menu.handleInput("enter");
        expect(menu.pageKey).toBe("Dungeon");
        expect(menu.pageRows.length).toBe([...settings.definitions.values()].filter(definition =>
            definition.key.startsWith("Dungeon.") && !definition.hidden).length + 1);
        menu.handleInput("arrowright");
        expect(settings.get("Dungeon.roomCount")).toBe(13);
        expect(JSON.parse(data[settings.storageKey])["Dungeon.roomCount"]).toBe(13);
        menu.handleInput("arrowdown");
        menu.handleInput("arrowright");
        expect(settings.get("Dungeon.roomGrowth")).toBe(1.105);
        const restored = new GameSettings({});
        registerDungeonSettings(restored);
        restored.load(storage);
        expect(restored.get("Dungeon.roomCount")).toBe(13);
        expect(restored.get("Dungeon.roomGrowth")).toBe(1.105);
        expect(settings.import({ "Dungeon.roomCount": 30, "Enemies.skeleton.health": 9 })).toBeTrue();
        expect(settings.get("Dungeon.roomCount")).toBe(20);
        menu.selectedSetting = menu.pageRows.length - 1;
        menu.handleInput("enter");
        menu.handleInput("enter");
        expect(settings.get("Dungeon.roomCount")).toBe(12);
        expect(settings.get("Dungeon.roomGrowth")).toBe(1.1);
        expect(settings.get("Enemies.skeleton.health")).toBe(9);
    });

    it("retains enemy balance configuration and caps the multiplier at approved spawns", () => {
        const world = generateTemplateWorld(42, { roomCount: 12 });
        const config = new GameSettings({});
        config.define("Enemies.skeleton.health", "Health", 2, 1, 100, 1);
        config.set("Enemies.skeleton.health", 8);
        const walls = new WallCollider(world, 25);
        const enemies = spawnEnemies(world, 25, {}, createRandom(42), config, 2);
        expect(enemies.every(e => e.balance === config)).toBeTrue();
        for (const enemy of enemies) enemy.syncBalance(world, 25, walls, enemies, null);
        const skeletons = enemies.filter(e => e.type === "skeleton");
        expect(skeletons.length).toBeGreaterThan(0);
        expect(skeletons.every(e => e.maxHealth === 8)).toBeTrue();
        for (const room of world.rooms) {
            const owned = enemies.filter(e => e.roomId === room.id);
            expect(owned.length).toBeLessThanOrEqual(room.markers.E.length);
            const pool = allocateRoomXp(room, enemies);
            expect(owned.reduce((sum, e) => sum + e.xpAmount, 0)).toBe(pool);
        }
    });

    it("uses owned floor for debug placement and releases old gates on teleport", () => {
        const world = generateTemplateWorld(42);
        const walls = new WallCollider(world, 25);
        const encounter = new RoomEncounter(world, 25, walls);
        const room = world.rooms[1];
        const [x, y] = room.markers.E[0];
        const position = safePlacement(world, walls, 25, room, 32, [], { x: (room.x+x)*25, y: (room.y+y)*25 });
        expect(boxInRoom(world, room.id, { ...position, w: 32, h: 32 }, 25)).toBeTrue();
        const player = new Player(position.x, position.y);
        expect(encounter.enter(player)).toBe(room);
        expect(room.gates.every(gate => gate.closed)).toBeTrue();
        encounter.leave();
        expect(room.gates.every(gate => !gate.closed)).toBeTrue();
        expect(room.state).toBe("active");
        expect(encounter.activeRoom).toBeNull();
        expect(encounter.enter(player)).toBe(room);
        expect(room.gates.every(gate => gate.closed)).toBeTrue();
    });
});
