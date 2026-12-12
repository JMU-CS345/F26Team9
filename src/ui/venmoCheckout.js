import { UI, pixelPanel } from "./pixelUI.js";
import { fitText } from "./textScale.js";

/** Where every joke "real money" button sends the player. */
export const VENMO_URL = "https://account.venmo.com/u/mcrouton";

/** How long each step of the fake checkout lasts, in milliseconds. */
export const CHECKOUT_TIMING = {
    validate: 4200,
    fail: 2800
};

/** Shown, in turn, when the "payment" can't be verified. */
export const VALIDATION_FAILURES = [
    "Purchase could not be verified. Venmo says you're broke.",
    "Validation failed. Your payment got lost in the dungeon.",
    "Verification error 402: Gold not found.",
    "Payment pending forever. Please try again never.",
    "Could not verify purchase. A goblin ate the receipt."
];

/** Steps of the progress text while "validating". */
const VALIDATING_STEPS = [
    "Contacting Venmo...",
    "Verifying payment...",
    "Counting coins...",
    "Asking the bank nicely...",
    "Almost there..."
];

/**
 * Opens Venmo in a small browser popup window, centered over the game.
 * Venmo won't load inside a frame on another site, so a popup window is the
 * closest thing to embedding it. "noopener" isn't passed, because the game
 * needs the window back to notice when it's closed; the popup's link back to
 * the game is cut by hand instead.
 * @param {string} url - Page to open.
 * @returns {Window|null} The popup, or null if the browser blocked it.
 */
function openPopup(url) {
    if (typeof window === "undefined") return null;
    const w = 460, h = 720;
    const left = Math.max(0, (window.screenX ?? 0) + ((window.outerWidth ?? w) - w) / 2);
    const top = Math.max(0, (window.screenY ?? 0) + ((window.outerHeight ?? h) - h) / 2);
    const popup = window.open(url, "venmo-checkout",
        `popup=yes,width=${w},height=${h},left=${Math.round(left)},top=${Math.round(top)}`);
    if (popup) {
        try { popup.opener = null; } catch { /* already cut off */ }
    }
    return popup;
}

/** Current time in milliseconds. */
function clock() {
    return typeof millis === "function" ? millis() : Date.now();
}

/**
 * A fake checkout: opens Venmo in a popup, waits for the player to close it,
 * spins a "validating purchase" loader, and then always fails and hands
 * control back to the screen underneath.
 *
 * Steps: "idle" -> "paying" (popup open) -> "validating" (spinner) -> "failed" -> "idle".
 */
export class VenmoCheckout {
    /**
     * @param {Object} options - Replaceable parts, for tests.
     * @param {Function} options.open - Opens a URL, returning a window-like {closed, close()} or null.
     * @param {Function} options.now - Current time in milliseconds.
     * @param {Function} options.onFail - Called with the failure message when validation fails.
     */
    constructor({ open = openPopup, now = clock, onFail = null } = {}) {
        this.open = open;
        this.now = now;
        this.onFail = onFail;
        this.phase = "idle";
        this.popup = null;
        this.blocked = false;
        this.phaseAt = 0;
        this.failures = 0;
        this.message = "";
    }

    /** @returns {boolean} True while the checkout covers the screen and takes input. */
    get isActive() {
        return this.phase !== "idle";
    }

    /** Opens Venmo and waits for the popup to close. */
    start(url = VENMO_URL) {
        if (this.isActive) return;
        this.popup = this.open(url);
        this.blocked = !this.popup;
        this.setPhase("paying");
    }

    setPhase(phase) {
        this.phase = phase;
        this.phaseAt = this.now();
    }

    /** Closes the popup if it is still open, then starts "validating". */
    validate() {
        this.closePopup();
        this.setPhase("validating");
    }

    /** Gives up without validating, closing the popup. */
    cancel() {
        this.closePopup();
        this.phase = "idle";
    }

    closePopup() {
        try { if (this.popup && !this.popup.closed) this.popup.close(); } catch { /* ignore */ }
        this.popup = null;
    }

    /** Moves to the next step when the popup closes or a step's time runs out. */
    update() {
        const elapsed = this.now() - this.phaseAt;
        if (this.phase === "paying") {
            let closed = false;
            try { closed = !this.popup || this.popup.closed; } catch { closed = true; }
            // A blocked popup has nothing to wait for, so the player says when they're done.
            if (closed && !this.blocked) this.validate();
        } else if (this.phase === "validating" && elapsed >= CHECKOUT_TIMING.validate) {
            this.message = VALIDATION_FAILURES[this.failures % VALIDATION_FAILURES.length];
            this.failures++;
            this.setPhase("failed");
            this.onFail?.(this.message);
        } else if (this.phase === "failed" && elapsed >= CHECKOUT_TIMING.fail) {
            this.phase = "idle";
        }
    }

    /**
     * While paying, SPACE/Enter means "I've paid" and ESC/TAB cancels. While
     * failed, any of those dismisses the message. Every key is swallowed.
     * @param {string} key - Lowercase key, with Space as " ".
     * @returns {boolean} True if the checkout used the key (it always does while active).
     */
    handleKey(key) {
        if (!this.isActive) return false;
        if (this.phase === "paying") {
            if (key === " " || key === "enter") this.validate();
            else if (["escape", "tab", "x"].includes(key)) this.cancel();
        } else if (this.phase === "failed" && [" ", "enter", "escape", "tab", "x"].includes(key)) {
            this.phase = "idle";
        }
        return true;
    }

    /** A click while paying means "I've paid"; a click on the failure dismisses it. */
    handleClick() {
        if (!this.isActive) return false;
        if (this.phase === "paying") this.validate();
        else if (this.phase === "failed") this.phase = "idle";
        return true;
    }

    /** Draws the checkout over everything, in screen pixels. */
    display() {
        if (!this.isActive) return;
        this.update();
        if (!this.isActive) return;
        const now = this.now();
        const w = Math.min(520, width - 40), h = 230;
        const x = (width - w) / 2, y = (height - h) / 2;
        const cx = width / 2;
        push();
        noStroke();
        fill(0, 0, 0, 180);
        rect(0, 0, width, height);
        pixelPanel(x, y, w, h);

        // Venmo-blue title bar.
        fill(0, 140, 255);
        rect(x + 12, y + 12, w - 24, 40);
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("Venmo Checkout", w - 40, 20);
        text("Venmo Checkout", cx, y + 32);

        if (this.phase === "paying") this.drawPaying(x, y, w, h, cx, now);
        else if (this.phase === "validating") this.drawValidating(x, y, w, h, cx, now);
        else this.drawFailed(x, y, w, h, cx);
        pop();
    }

    drawPaying(x, y, w, h, cx, now) {
        const dots = ".".repeat(1 + Math.floor(now / 400) % 3);
        fill(255);
        textAlign(CENTER, CENTER);
        const title = this.blocked ? "Your browser blocked the Venmo popup" : "Waiting for payment" + dots;
        fitText(title, w - 40, 18);
        text(title, cx, y + 90);
        fill(UI.muted);
        const body = this.blocked
            ? "Allow popups for this site, or pay at venmo.com/u/mcrouton"
            : "Finish paying in the Venmo window, then close it.";
        fitText(body, w - 40, 14);
        text(body, cx, y + 124);
        const hint = "SPACE or click: I've paid    ESC: Cancel";
        fitText(hint, w - 40, 13);
        text(hint, cx, y + h - 34);
    }

    drawValidating(x, y, w, h, cx, now) {
        // Spinner: a ring of dots, the brightest one going round.
        const spinY = y + 108, count = 10, radius = 26;
        const lead = Math.floor(now / 90) % count;
        noStroke();
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * TWO_PI - HALF_PI;
            const age = (lead - i + count) % count;
            fill(0, 140, 255, 255 - age * 22);
            circle(cx + Math.cos(angle) * radius, spinY + Math.sin(angle) * radius, 9 - age * 0.5);
        }
        const elapsed = now - this.phaseAt;
        const step = VALIDATING_STEPS[Math.min(VALIDATING_STEPS.length - 1,
            Math.floor(elapsed / CHECKOUT_TIMING.validate * VALIDATING_STEPS.length))];
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("Validating purchase", w - 40, 18);
        text("Validating purchase", cx, y + 158);
        fill(UI.muted);
        fitText(step, w - 40, 14);
        text(step, cx, y + 184);
    }

    drawFailed(x, y, w, h, cx) {
        // A red X.
        stroke(230, 90, 90);
        strokeWeight(6);
        const s = 18, iy = y + 96;
        line(cx - s, iy - s, cx + s, iy + s);
        line(cx + s, iy - s, cx - s, iy + s);
        noStroke();
        fill(230, 110, 100);
        textAlign(CENTER, CENTER);
        fitText("Purchase failed", w - 40, 20);
        text("Purchase failed", cx, y + 142);
        fill(255);
        fitText(this.message, w - 40, 14);
        text(this.message, cx, y + 172);
        fill(UI.muted);
        fitText("SPACE or click: Back", w - 40, 12);
        text("SPACE or click: Back", cx, y + h - 26);
    }
}
