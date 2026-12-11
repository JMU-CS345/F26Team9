import { PremiumStore, PREMIUM_OFFERS, DECLINE_MESSAGES, formatPrice } from "../src/ui/premiumStore.js";

describe("PremiumStore", () => {
    it("is wildly overpriced", () => {
        for (const offer of PREMIUM_OFFERS) expect(offer.price).toBeGreaterThan(offer.was * 10);
    });

    it("never completes a purchase and cycles its excuses", () => {
        const store = new PremiumStore();
        store.open();
        for (let i = 0; i < DECLINE_MESSAGES.length + 1; i++) {
            expect(store.purchase(store.selected).ok).toBe(false);
        }
        expect(store.message).toBe(DECLINE_MESSAGES[0]);
    });

    it("wraps W/S navigation and closes on TAB or ESC", () => {
        const store = new PremiumStore();
        store.open();
        store.handleKey("w");
        expect(store.selected).toBe(PREMIUM_OFFERS.length - 1);
        store.handleKey("s");
        expect(store.selected).toBe(0);
        store.handleKey("tab");
        expect(store.isOpen).toBe(false);
        store.open();
        store.handleKey("escape");
        expect(store.isOpen).toBe(false);
    });

    it("formats prices with commas", () => {
        expect(formatPrice(9999.99)).toBe("$9,999.99");
    });
});

describe("PremiumStore grid", () => {
    it("steps through offers with A/D and moves a row with W/S", () => {
        const store = new PremiumStore();
        store.open();
        store.handleKey("d");
        expect(store.selected).toBe(1);
        store.handleKey("a");
        store.handleKey("a");
        expect(store.selected).toBe(PREMIUM_OFFERS.length - 1);
        store.selected = 1;
        store.handleKey("s");
        expect(store.selected).toBe(1 + PremiumStore.COLS);
        store.handleKey("w");
        expect(store.selected).toBe(1);
    });
});
