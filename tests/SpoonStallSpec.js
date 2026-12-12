import { SpoonStall, SPOON, SPOON_LINES, SPOON_STORAGE_KEY } from "../src/progression/spoonStall.js";
import { Inventory, MAX_GOLD } from "../src/progression/inventory.js";
import { ITEM_CATALOG } from "../src/progression/itemCatalog.js";
import { CheckpointStorage } from "../src/progression/checkpointStorage.js";
import { Shop } from "../src/ui/shop.js";

function memoryStorage() {
    const saved = {};
    return { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); },
        removeItem: k => { delete saved[k]; } };
}

function richInventory(gold) {
    const inventory = new Inventory(memoryStorage());
    inventory.gold = gold;
    return inventory;
}

describe("Spoon stall", function () {
    it("costs every coin the player can carry", function () {
        expect(SPOON.price).toBe(MAX_GOLD);
    });

    it("is only sold here: the spoon is not a catalog item, so chests and rewards never give it", function () {
        expect(ITEM_CATALOG.some(item => item.id === SPOON.id)).toBeFalse();
        expect(new Inventory(memoryStorage()).getItem(SPOON.id)).toBeUndefined();
    });

    it("refuses a player who cannot afford it and keeps their gold", function () {
        const stall = new SpoonStall(memoryStorage());
        const inventory = richInventory(SPOON.price - 1);
        expect(stall.buy(inventory).ok).toBeFalse();
        expect(inventory.gold).toBe(SPOON.price - 1);
        expect(stall.owned).toBeFalse();
    });

    it("sells exactly one spoon", function () {
        const stall = new SpoonStall(memoryStorage());
        const inventory = richInventory(MAX_GOLD);
        expect(stall.buy(inventory).ok).toBeTrue();
        expect(inventory.gold).toBe(MAX_GOLD - SPOON.price);
        inventory.gold = MAX_GOLD;
        expect(stall.buy(inventory).ok).toBeFalse();
        expect(inventory.gold).toBe(MAX_GOLD);
    });

    it("remembers the spoon through the checkpoint", function () {
        const browser = memoryStorage();
        const checkpoint = new CheckpointStorage(browser);
        const stall = new SpoonStall(checkpoint);
        stall.buy(richInventory(MAX_GOLD));
        checkpoint.commit();
        expect(new SpoonStall(new CheckpointStorage(browser)).owned).toBeTrue();
    });

    it("forgets an unsaved purchase when the checkpoint is restored", function () {
        const checkpoint = new CheckpointStorage(memoryStorage());
        const stall = new SpoonStall(checkpoint);
        stall.buy(richInventory(MAX_GOLD));
        checkpoint.restore();
        stall.load();
        expect(stall.owned).toBeFalse();
        expect(checkpoint.getItem(SPOON_STORAGE_KEY)).toBeNull();
    });

    it("shows as sold in the shop once owned, with Sterling's own lines", function () {
        const stall = new SpoonStall(memoryStorage());
        const inventory = richInventory(MAX_GOLD);
        const shop = new Shop("Spoon Stall", { name: "Gold", balance: () => inventory.gold },
            stall.offers(inventory), null, { kind: "market", lines: SPOON_LINES });
        expect(shop.speech).toBe(SPOON_LINES.welcome);
        expect(shop.purchase(0).ok).toBeTrue();
        expect(shop.speech).toBe(SPOON_LINES.bought);
        expect(shop.offers[0].price()).toBeNull();
        const again = shop.purchase(0);
        expect(again.ok).toBeFalse();
        expect(again.message).toContain("sold out");
        expect(shop.speech).toBe(SPOON_LINES.other);
    });
});
