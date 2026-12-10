import { UI, pixelPanel, pixelBox, selectionArrow, fitMenu, menuPoint, inRect } from "./pixelUI.js";

/**
 * A joke real-money store, opened from the Settings menu. Nothing can ever be
 * bought: every purchase is "declined" with a different excuse.
 */
export const PREMIUM_OFFERS = [
    { name: "Handful of Gems", detail: "5 gems. Gems do nothing.", was: 0.99, price: 49.99 },
    { name: "Loot Crate", detail: "99.9% chance of a duplicate rock", was: 1.99, price: 34.99 },
    { name: "Invisible Hat", detail: "Cosmetic only. You can't see it.", was: 2.99, price: 129.99 },
    { name: "Battle Pass: Season 0", detail: "Season 0 has already ended", was: 4.99, price: 249.99 },
    { name: "Ability to Jump", detail: "There is no jump button", was: 9.99, price: 999.99 },
    { name: "Remove Ads", detail: "Removes one (1) ad, one (1) time", was: 2.99, price: 1499.99 },
    { name: "Whale Bundle", detail: "Includes nothing. You'll feel important.", was: 19.99, price: 9999.99 }
];

/** Excuses shown, in turn, whenever the player tries to buy something. */
export const DECLINE_MESSAGES = [
    "Payment declined. Your wallet laughed at you.",
    "Payment declined. Your card filed a restraining order.",
    "Payment declined. Have you tried being rich?",
    "Payment declined. The bank called your mom.",
    "Payment declined. Please insert soul to continue.",
    "Payment declined. Try selling a kidney (not in stock)."
];

/** Formats a price like $1,499.99. */
export function formatPrice(amount) {
    return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export class PremiumStore {
    static PANEL_WIDTH = 560;
    static ROW_HEIGHT = 48;
    static ROW_GAP = 8;
    static TOP = 96;
    static BOTTOM = 76;

    constructor() {
        this.isOpen = false;
        this.selected = 0;
        this.message = "";
        this.declines = 0;
    }

    /** Opens the store with the first offer highlighted. */
    open() {
        this.isOpen = true;
        this.selected = 0;
        this.message = "";
    }

    /** Tries to buy an offer. It never works. */
    purchase(index) {
        const offer = PREMIUM_OFFERS[index];
        if (!offer) return { ok: false, message: "" };
        this.message = DECLINE_MESSAGES[this.declines % DECLINE_MESSAGES.length];
        this.declines++;
        return { ok: false, message: this.message };
    }

    /**
     * Handles one key press while open.
     * @param {string} key - Lowercase key, with Space as " ".
     * @returns {boolean} True if the key was used by the store.
     */
    handleKey(key) {
        if (!this.isOpen) return false;
        const count = PREMIUM_OFFERS.length;
        if (["w", "arrowup"].includes(key)) this.selected = (this.selected - 1 + count) % count;
        else if (["s", "arrowdown"].includes(key)) this.selected = (this.selected + 1) % count;
        else if (key === " " || key === "enter") this.purchase(this.selected);
        else if (["tab", "escape", "x"].includes(key)) this.isOpen = false;
        return true;
    }

    /** Panel rectangle and each offer's row, in unscaled menu coordinates. */
    layout() {
        const rowsHeight = PREMIUM_OFFERS.length * (PremiumStore.ROW_HEIGHT + PremiumStore.ROW_GAP);
        const w = PremiumStore.PANEL_WIDTH;
        const h = PremiumStore.TOP + rowsHeight + PremiumStore.BOTTOM;
        const x = (width - w) / 2, y = (height - h) / 2;
        const rows = PREMIUM_OFFERS.map((offer, i) => ({ x: x + 24, w: w - 48, h: PremiumStore.ROW_HEIGHT,
            y: y + PremiumStore.TOP + i * (PremiumStore.ROW_HEIGHT + PremiumStore.ROW_GAP) }));
        return { x, y, w, h, rows };
    }

    /** Clicking an offer tries to buy it; clicking outside the panel goes back. */
    handleClick(mx, my) {
        if (!this.isOpen) return;
        const l = this.layout();
        const p = menuPoint(mx, my, l.w, l.h);
        if (!inRect(p, l.x, l.y, l.w, l.h)) { this.isOpen = false; return; }
        const index = l.rows.findIndex(r => inRect(p, r.x, r.y, r.w, r.h));
        if (index >= 0) { this.selected = index; this.purchase(index); }
    }

    /** Seconds left on the fake sale, which loops forever. */
    saleSecondsLeft(ms) {
        return 59 - Math.floor(ms / 1000) % 60;
    }

    /** Draws the store over the Settings menu. */
    display(fontSize = 18) {
        if (!this.isOpen) return;
        const rowsHeight = PREMIUM_OFFERS.length * (PremiumStore.ROW_HEIGHT + PremiumStore.ROW_GAP);
        const w = PremiumStore.PANEL_WIDTH;
        const h = PremiumStore.TOP + rowsHeight + PremiumStore.BOTTOM;
        const x = (width - w) / 2;
        const y = (height - h) / 2;

        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);
        fitMenu(w, h);
        pixelPanel(x, y, w, h);

        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(Math.min(fontSize + 7, 30));
        text("Premium Store", width / 2, y + 38);
        fill(UI.edge);
        textAlign(RIGHT, CENTER);
        textSize(14);
        

        // A sale that is always about to end.
        const pulse = (Math.sin(millis() / 150) + 1) / 2;
        fill(230, 110 + pulse * 40, 100);
        textAlign(CENTER, CENTER);
        textSize(13);
        text("LIMITED TIME! Prices UP 4,900%!  Ends in 00:" +
            String(this.saleSecondsLeft(millis())).padStart(2, "0"), width / 2, y + 66);

        PREMIUM_OFFERS.forEach((offer, i) => {
            const ry = y + PremiumStore.TOP + i * (PremiumStore.ROW_HEIGHT + PremiumStore.ROW_GAP);
            const rx = x + 24, rw = w - 48, rh = PremiumStore.ROW_HEIGHT;
            const active = i === this.selected;
            pixelBox(rx, ry, rw, rh, active, 4);
            if (active) selectionArrow(rx + rw / 2, ry - 2);
            this.drawGem(rx + 24, ry + rh / 2, i);

            noStroke();
            textAlign(LEFT, CENTER);
            fill(255);
            textSize(15);
            text(offer.name, rx + 48, ry + 16);
            fill(UI.muted);
            textSize(12);
            text(offer.detail, rx + 48, ry + 34);

            // Old price struck through, new (worse) price below it.
            textAlign(RIGHT, CENTER);
            textSize(11);
            fill(160);
            const was = formatPrice(offer.was);
            text(was, rx + rw - 14, ry + 14);
            stroke(160);
            strokeWeight(1);
            line(rx + rw - 14 - textWidth(was), ry + 14, rx + rw - 14, ry + 14);
            noStroke();
            fill(230, 110, 100);
            textSize(14);
            text(formatPrice(offer.price), rx + rw - 14, ry + 33);
        });

        textAlign(CENTER, CENTER);
        if (this.message) {
            fill(255);
            textSize(14);
            text(this.message, width / 2, y + h - 48);
        }
        fill(UI.muted);
        textSize(13);
        text("W/S: Navigate    SPACE or click: Buy    TAB or click outside: Back", width / 2, y + h - 24);
        pop();
    }

    /** Draws a small pixel gem, tinted per row. */
    drawGem(cx, cy, index) {
        const colors = [[110, 200, 235], [200, 120, 235], [235, 200, 110], [120, 220, 150], [235, 120, 140]];
        const [r, g, b] = colors[index % colors.length];
        push();
        stroke(UI.edge);
        strokeWeight(1);
        fill(r, g, b);
        beginShape();
        vertex(cx - 10, cy - 4);
        vertex(cx - 5, cy - 10);
        vertex(cx + 5, cy - 10);
        vertex(cx + 10, cy - 4);
        vertex(cx, cy + 11);
        endShape(CLOSE);
        noStroke();
        fill(255, 255, 255, 170);
        rect(cx - 5, cy - 7, 4, 3);
        pop();
    }
}
