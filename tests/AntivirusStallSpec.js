import { AntivirusStall, ANTIVIRUS_PLANS, ANTIVIRUS_CANCEL, ANTIVIRUS_BOOTH, antivirusPopup }
    from "../src/progression/antivirusStall.js";
import { Inventory } from "../src/progression/inventory.js";
import { CheckpointStorage } from "../src/progression/checkpointStorage.js";
import { Shop } from "../src/ui/shop.js";

function memoryStorage() {
    const saved = {};
    return { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); },
        removeItem: k => { delete saved[k]; } };
}

function wallet(gold) {
    const inventory = new Inventory(memoryStorage());
    inventory.gold = gold;
    return inventory;
}

function booth(stall, inventory) {
    return new Shop(ANTIVIRUS_BOOTH.title, { name: "Gold", balance: () => inventory.gold },
        stall.offers(inventory), null, { kind: "market", lines: ANTIVIRUS_BOOTH.lines });
}

describe("Antivirus booth", function () {
    it("offers every plan, then a cancel button", function () {
        const offers = new AntivirusStall(memoryStorage()).offers(wallet(0));
        expect(offers.map(offer => offer.name)).toEqual([...ANTIVIRUS_PLANS.map(plan => plan.name), ANTIVIRUS_CANCEL.name]);
        expect(offers[offers.length - 1].tag).toBe("CALL US");
    });

    it("sells each plan once and shows it as active", function () {
        const stall = new AntivirusStall(memoryStorage());
        const inventory = wallet(5000);
        const shop = booth(stall, inventory);
        expect(shop.purchase(0).ok).toBeTrue();
        expect(inventory.gold).toBe(5000 - ANTIVIRUS_PLANS[0].price);
        expect(shop.offers[0].price()).toBeNull();
        expect(shop.purchase(0).ok).toBeFalse();
        expect(inventory.gold).toBe(5000 - ANTIVIRUS_PLANS[0].price);
    });

    it("refuses a plan the player can't afford", function () {
        const inventory = wallet(ANTIVIRUS_PLANS[0].price - 1);
        const shop = booth(new AntivirusStall(memoryStorage()), inventory);
        expect(shop.purchase(0).ok).toBeFalse();
        expect(shop.speech).toBe(ANTIVIRUS_BOOTH.lines.poor);
        expect(inventory.gold).toBe(ANTIVIRUS_PLANS[0].price - 1);
    });

    it("never lets the player cancel, and charges nothing for trying", function () {
        const inventory = wallet(100);
        const shop = booth(new AntivirusStall(memoryStorage()), inventory);
        const result = shop.purchase(ANTIVIRUS_PLANS.length);
        expect(result.ok).toBeFalse();
        expect(result.message).toBe(ANTIVIRUS_CANCEL.refusal);
        expect(shop.speech).toBe(ANTIVIRUS_BOOTH.lines.other);
        expect(inventory.gold).toBe(100);
    });

    it("keeps plans through the checkpoint, and forgets unsaved ones", function () {
        const browser = memoryStorage();
        const checkpoint = new CheckpointStorage(browser);
        const stall = new AntivirusStall(checkpoint);
        stall.buy(wallet(5000), "deluxe");
        checkpoint.commit();
        stall.buy(wallet(5000), "ultimate");
        checkpoint.restore();
        stall.load();
        expect([...stall.owned]).toEqual(["deluxe"]);
        expect([...new AntivirusStall(new CheckpointStorage(browser)).owned]).toEqual(["deluxe"]);
    });

    it("has a pop-up warning to shout", function () {
        expect(ANTIVIRUS_BOOTH.popups).toContain(antivirusPopup(() => 0));
    });
});
