import { gameSettings } from "../src/config/gameSettings.js";
import { spawnEnemies } from "../src/entities/enemy.js";
import { World, FLOOR, createRandom } from "../src/world/worldGenerator.js";
import { Chest, rollChestLoot } from "../src/world/chest.js";
import { XpDrop } from "../src/world/xpDrop.js";
import { Inventory } from "../src/ui/inventory.js";

describe("World balance", () => {
    it("retains one enemy per non-starting room without world settings", () => {
        const world = new World(16, 9);
        world.rooms = [{ x: 1, y: 1, w: 5, h: 5 }, { x: 9, y: 1, w: 5, h: 5 }];
        for (const room of world.rooms) for (let x = room.x; x < room.x + room.w; x++)
            for (let y = room.y; y < room.y + room.h; y++) world.floor.set(x, y, FLOOR.BRICK);
        expect(spawnEnemies(world, 25, {}, createRandom(42), gameSettings).length).toBe(1);
        expect([...gameSettings.definitions.keys()].some(key => key.startsWith("World."))).toBeFalse();
    });
    it("applies loot weights and handles reversed gold bounds", () => {
        const prefix = "Drops & objects.";
        const rewardPrefix = prefix + "Chest rarity.brown.Reward.";
        for (const type of ["gold", "potion", "tool", "spell", "gear"])
            expect(gameSettings.set(rewardPrefix + type, type === "gold" ? 100 : 0)).toBeTrue();
        gameSettings.set(prefix + "goldMin", 40);
        gameSettings.set(prefix + "goldMax", 20);
        try { expect(rollChestLoot(() => 0.5, new Inventory({ getItem: () => null, setItem: () => {} })).amount).toBe(30); }
        finally { gameSettings.reset(prefix.slice(0, -1)); }
    });
    it("changes visual sizes without changing interaction by default", () => {
        const brown = new Chest(40, 40, false, () => 0);
        const blue = new Chest(40, 40, false, () => 0.8);
        const gold = new Chest(40, 40, false, () => 0.99);
        const drop = new XpDrop(40, 40);
        const player = { x: 24, y: 14.4, size: 32 };
        gameSettings.set("Drops & objects.chestSize", 40);
        gameSettings.set("Drops & objects.xpSize", 30);
        try {
            expect(brown.rarity).toBe("brown");
            expect(blue.rarity).toBe("blue");
            expect(gold.rarity).toBe("gold");
            expect(brown.size).toBe(40);
            expect(blue.size).toBe(48);
            expect(gold.size).toBe(56);
            for (const chest of [brown, blue, gold]) expect(chest.isNear(player)).toBeTrue();
            expect(drop.size).toBe(30);
        }
        finally { gameSettings.reset("Drops & objects"); }
    });
});
