import { ITEM_CATALOG } from "../src/ui/inventory.js";
import { ItemToasts, TOAST_FRAMES, TOAST_SLIDE_FRAMES } from "../src/ui/itemToast.js";
import { describeItem, itemDetails, itemFacts, itemTypeLabel } from "../src/ui/itemInfo.js";
import { HEAL_POTION_AMOUNT, BOOTS_SPEED_BONUS } from "../src/combat/itemEffects.js";
import { SPELLS } from "../src/combat/spellCaster.js";

/** Jasmine unit tests for item pop-up notifications and item descriptions. */
describe("Item pop-up notifications", function () {
    const potion = ITEM_CATALOG.find(item => item.id === "healing_potion");
    const bomb = ITEM_CATALOG.find(item => item.id === "fire_bomb");

    it("shows a new item right away", function () {
        const toasts = new ItemToasts();
        toasts.push(potion);
        expect(toasts.current).toBe(potion);
    });

    it("slides in, stays, then slides out", function () {
        const toasts = new ItemToasts();
        toasts.push(potion);
        expect(toasts.slideAmount()).toBe(0);
        toasts.update(TOAST_SLIDE_FRAMES / 2);
        expect(toasts.slideAmount()).toBeCloseTo(0.5);
        toasts.update(TOAST_FRAMES / 2);
        expect(toasts.slideAmount()).toBe(1);
        toasts.update(TOAST_FRAMES);
        expect(toasts.current).toBeNull();
        expect(toasts.slideAmount()).toBe(0);
    });

    it("shows items picked up together one after another", function () {
        const toasts = new ItemToasts();
        toasts.push(potion);
        toasts.push(bomb);
        expect(toasts.current).toBe(potion);
        toasts.update(TOAST_FRAMES);
        expect(toasts.current).toBe(bomb);
        toasts.update(TOAST_FRAMES);
        expect(toasts.current).toBeNull();
    });
});

describe("Item descriptions", function () {
    it("has a summary and details for every item", function () {
        for (const item of ITEM_CATALOG) {
            expect(describeItem(item)).not.toBe(item.type);
            expect(itemDetails(item).length).toBeGreaterThan(0);
            expect(itemFacts(item).length).toBeGreaterThan(0);
        }
    });

    it("uses the game's real numbers", function () {
        const byId = id => ITEM_CATALOG.find(item => item.id === id);
        expect(describeItem(byId("healing_potion"))).toContain(String(HEAL_POTION_AMOUNT));
        expect(describeItem(byId("swift_boots"))).toContain(Math.round(BOOTS_SPEED_BONUS * 100) + "%");
        expect(itemFacts(byId("lightning"))).toContain("Costs " + SPELLS.lightning.manaCost + " MP");
    });

    it("labels items by type", function () {
        expect(itemTypeLabel({ type: "potion" })).toBe("Potion");
        expect(itemFacts({ id: "arcane_staff", type: "gear" })).toEqual(["Works while equipped"]);
        expect(itemFacts({ id: "fire_bomb", type: "tool" })).toEqual(["Used up when used"]);
    });
});
