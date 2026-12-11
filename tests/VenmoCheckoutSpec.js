import { VenmoCheckout, VENMO_URL, CHECKOUT_TIMING, VALIDATION_FAILURES } from "../src/ui/venmoCheckout.js";
import { PremiumStore } from "../src/ui/premiumStore.js";

/** A checkout with a fake popup and a clock the test controls. */
function fakeCheckout(blocked = false) {
    const state = { time: 0, opened: [], popup: { closed: false, close() { this.closed = true; } } };
    const checkout = new VenmoCheckout({
        open: url => { state.opened.push(url); return blocked ? null : state.popup; },
        now: () => state.time
    });
    return { checkout, state };
}

describe("VenmoCheckout", () => {
    it("opens Venmo and waits while the popup is open", () => {
        const { checkout, state } = fakeCheckout();
        checkout.start();
        expect(state.opened).toEqual([VENMO_URL]);
        state.time = 60000;
        checkout.update();
        expect(checkout.phase).toBe("paying");
    });

    it("validates once the popup closes, then always fails and returns", () => {
        const { checkout, state } = fakeCheckout();
        checkout.start();
        state.popup.closed = true;
        checkout.update();
        expect(checkout.phase).toBe("validating");
        state.time += CHECKOUT_TIMING.validate;
        checkout.update();
        expect(checkout.phase).toBe("failed");
        expect(checkout.message).toBe(VALIDATION_FAILURES[0]);
        state.time += CHECKOUT_TIMING.fail;
        checkout.update();
        expect(checkout.isActive).toBe(false);
    });

    it("lets the player say they've paid when the popup was blocked", () => {
        const { checkout } = fakeCheckout(true);
        checkout.start();
        checkout.update();
        expect(checkout.phase).toBe("paying");
        checkout.handleKey(" ");
        expect(checkout.phase).toBe("validating");
    });

    it("cancels with ESC and closes the popup", () => {
        const { checkout, state } = fakeCheckout();
        checkout.start();
        checkout.handleKey("escape");
        expect(checkout.isActive).toBe(false);
        expect(state.popup.closed).toBe(true);
    });

    it("ignores keys while validating", () => {
        const { checkout } = fakeCheckout();
        checkout.start();
        checkout.validate();
        expect(checkout.handleKey("escape")).toBe(true);
        expect(checkout.phase).toBe("validating");
    });
});

describe("PremiumStore Venmo button", () => {
    it("starts the checkout with V and keeps the store open through ESC", () => {
        const store = new PremiumStore();
        const { checkout, state } = fakeCheckout();
        store.checkout = checkout;
        store.open();
        store.handleKey("v");
        expect(state.opened).toEqual([VENMO_URL]);
        store.handleKey("escape");
        expect(store.isOpen).toBe(true);
        expect(checkout.isActive).toBe(false);
    });
});
