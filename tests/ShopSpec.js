import { Shop, buyItem, merchantOffers, MERCHANT_STOCK } from "../src/ui/shop.js";
import { Inventory } from "../src/ui/inventory.js";

function newInventory(gold = 0) {
    const saved = {};
    const inventory = new Inventory({ getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    inventory.startNewGame("fire_bolt");
    inventory.addGold(gold);
    return inventory;
}

describe("Town shop", function () {
    it("lists every stocked item with a price", function () {
        const shop = new Shop("Market Stall", { name: "Gold", balance: () => 0 }, merchantOffers(newInventory()));
        expect(shop.offers.length).toBe(MERCHANT_STOCK.length);
        shop.offers.forEach((offer, i) => {
            expect(offer.name).toBe(newInventory().getItem(MERCHANT_STOCK[i].id).name);
            expect(offer.price()).toBeGreaterThan(0);
        });
    });

    it("subtracts gold and grants the item when bought", function () {
        const inventory = newInventory(100);
        const result = buyItem(inventory, "mana_potion", 20);
        expect(result.ok).toBe(true);
        expect(inventory.gold).toBe(80);
        expect(inventory.getQuantity("mana_potion")).toBe(1);
    });

    it("blocks the purchase when gold is too low", function () {
        const inventory = newInventory(10);
        const result = buyItem(inventory, "shield_potion", 40);
        expect(result.ok).toBe(false);
        expect(result.message).toContain("Not enough gold");
        expect(inventory.gold).toBe(10);
        expect(inventory.getQuantity("shield_potion")).toBe(0);
    });

    it("does not charge for an item the player can't carry", function () {
        const inventory = newInventory(100);
        inventory.setQuantity("healing_potion", 99);
        expect(buyItem(inventory, "healing_potion", 25).ok).toBe(false);
        expect(inventory.gold).toBe(100);
    });

    it("buys the highlighted offer with Space and closes on Escape", function () {
        const inventory = newInventory(100);
        const shop = new Shop("Market Stall", { name: "Gold", balance: () => inventory.gold }, merchantOffers(inventory));
        shop.handleKey("s");
        expect(shop.handleKey(" ")).toBe(false);
        expect(inventory.getQuantity("mana_potion")).toBe(1);
        expect(shop.message).toContain("Bought Mana Potion");
        expect(shop.handleKey("escape")).toBe(true);
    });

    it("refuses sold-out offers without calling buy", function () {
        const buy = jasmine.createSpy("buy");
        const shop = new Shop("Test", { name: "Gold", balance: () => 0 },
            [{ name: "Thing", detail: () => "", price: () => null, buy }]);
        expect(shop.purchase(0).ok).toBe(false);
        expect(buy).not.toHaveBeenCalled();
    });

    it("finds the clicked offer at any screen size", function () {
        const shop = new Shop("Market Stall", { name: "Gold", balance: () => 0 }, merchantOffers(newInventory()));
        for (const [w, h] of [[800, 600], [1920, 1080]]) {
            const fit = shop.fitScale(w, h);
            shop.layout(w, h).rows.forEach((row, i) => {
                const x = w / 2 + (row.x + 5 - w / 2) * fit;
                const y = h / 2 + (row.y + row.h / 2 - h / 2) * fit;
                expect(shop.offerAt(x, y, w, h)).toBe(i);
            });
            expect(shop.offerAt(0, 0, w, h)).toBe(-1);
        }
    });
});
