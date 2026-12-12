import { UtensilStall, SPOON, FORK, UTENSIL_STALLS, createUtensilStalls, stallGreeting, stallHeckle }
    from "../src/progression/utensilStalls.js";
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

describe("Utensil stalls", function () {
    it("prices the spoon at every coin the player can carry, and the fork one coin less", function () {
        expect(SPOON.price).toBe(MAX_GOLD);
        expect(FORK.price).toBe(MAX_GOLD - 1);
    });

    it("are the only place to get either: neither is a catalog item, so chests and rewards never give them", function () {
        for (const item of [SPOON, FORK]) {
            expect(ITEM_CATALOG.some(entry => entry.id === item.id)).toBeFalse();
            expect(new Inventory(memoryStorage()).getItem(item.id)).toBeUndefined();
        }
    });

    it("are rivals of each other", function () {
        expect(UTENSIL_STALLS.spoon.rival).toBe("fork");
        expect(UTENSIL_STALLS.fork.rival).toBe("spoon");
    });

    for (const item of [SPOON, FORK]) {
        describe(item.name, function () {
            it("refuses a player who cannot afford it and keeps their gold", function () {
                const stall = new UtensilStall(item, memoryStorage());
                const inventory = richInventory(item.price - 1);
                expect(stall.buy(inventory).ok).toBeFalse();
                expect(inventory.gold).toBe(item.price - 1);
                expect(stall.owned).toBeFalse();
            });

            it("is sold exactly once", function () {
                const stall = new UtensilStall(item, memoryStorage());
                const inventory = richInventory(MAX_GOLD);
                expect(stall.buy(inventory).ok).toBeTrue();
                expect(inventory.gold).toBe(MAX_GOLD - item.price);
                inventory.gold = MAX_GOLD;
                expect(stall.buy(inventory).ok).toBeFalse();
                expect(inventory.gold).toBe(MAX_GOLD);
            });

            it("is remembered through the checkpoint", function () {
                const browser = memoryStorage();
                const checkpoint = new CheckpointStorage(browser);
                new UtensilStall(item, checkpoint).buy(richInventory(MAX_GOLD));
                checkpoint.commit();
                expect(new UtensilStall(item, new CheckpointStorage(browser)).owned).toBeTrue();
            });

            it("is forgotten when an unsaved purchase is rolled back", function () {
                const checkpoint = new CheckpointStorage(memoryStorage());
                const stall = new UtensilStall(item, checkpoint);
                stall.buy(richInventory(MAX_GOLD));
                checkpoint.restore();
                stall.load();
                expect(stall.owned).toBeFalse();
                expect(checkpoint.getItem(item.storageKey)).toBeNull();
            });
        });
    }

    it("saves the spoon and fork separately", function () {
        const browser = memoryStorage();
        const checkpoint = new CheckpointStorage(browser);
        const stalls = createUtensilStalls(checkpoint);
        stalls.fork.buy(richInventory(MAX_GOLD));
        checkpoint.commit();
        const reloaded = createUtensilStalls(new CheckpointStorage(browser));
        expect(reloaded.fork.owned).toBeTrue();
        expect(reloaded.spoon.owned).toBeFalse();
    });

    it("makes each keeper jealous once the player owns the rival's utensil", function () {
        const stalls = createUtensilStalls(memoryStorage());
        expect(UTENSIL_STALLS.spoon.greetings).toContain(stallGreeting("spoon", stalls, () => 0.5));
        stalls.fork.buy(richInventory(MAX_GOLD));
        expect(UTENSIL_STALLS.spoon.rivalOwned).toContain(stallGreeting("spoon", stalls, () => 0.5));
        // Forsythe only gloats about the spoon, which the player does not own.
        expect(UTENSIL_STALLS.fork.greetings).toContain(stallGreeting("fork", stalls, () => 0.99));
    });

    it("gives each keeper something to shout at the rival's customers", function () {
        expect(UTENSIL_STALLS.spoon.heckles).toContain(stallHeckle("spoon", () => 0));
        expect(UTENSIL_STALLS.fork.heckles).toContain(stallHeckle("fork", () => 0.99));
    });

    it("shows as sold in the shop once owned, with the keeper's own lines", function () {
        const stall = new UtensilStall(FORK, memoryStorage());
        const inventory = richInventory(MAX_GOLD);
        const lines = UTENSIL_STALLS.fork.lines;
        const shop = new Shop("Fork Stall", { name: "Gold", balance: () => inventory.gold },
            stall.offers(inventory), null, { kind: "market", lines });
        expect(shop.speech).toBe(lines.welcome);
        expect(shop.purchase(0).ok).toBeTrue();
        expect(shop.speech).toBe(lines.bought);
        expect(shop.offers[0].price()).toBeNull();
        const again = shop.purchase(0);
        expect(again.ok).toBeFalse();
        expect(again.message).toContain("sold out");
        expect(shop.speech).toBe(lines.other);
    });
});
