import { UI, pixelPanel, pixelBox, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { fitText } from "./textScale.js";
import { VenmoCheckout, VENMO_URL } from "./venmoCheckout.js";

/**
 * A joke real-money store, opened from the pause menu. Nothing can ever be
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

// Brighter gold for highlights, and the store's "overpriced" red.
const GOLD = [235, 200, 110];
const PRICE_RED = [230, 110, 100];
const GEM_COLORS = [[110, 200, 235], [200, 120, 235], [235, 200, 110], [120, 220, 150], [235, 120, 140]];

/**
 * The store screen: a header bar with the sale timer and wallet, then the
 * offers as cards in a grid, in the same style as the pause menu and the
 * Battle Pass. Works with keys (WASD or arrows, SPACE to buy, ESC/TAB back)
 * or the mouse (click a card to buy, the Back button or outside to leave).
 */
export class PremiumStore {
    static W = 900;
    static H = 580;
    static COLS = 4;
    static CARD_W = 196;
    static CARD_H = 196;
    static GAP = 14;

    constructor() {
        this.isOpen = false;
        this.selected = 0;
        this.message = "";
        this.messageAt = -Infinity;
        this.declines = 0;
        this.hoverPoint = null;
        // "Add funds" goes through a fake Venmo checkout, which always fails
        // and counts as one more declined purchase.
        this.checkout = new VenmoCheckout({ onFail: () => { this.declines++; } });
    }

    /** Starts the Venmo checkout. */
    payWithVenmo() {
        this.checkout.start(VENMO_URL);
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
        this.messageAt = typeof millis === "function" ? millis() : 0;
        this.declines++;
        return { ok: false, message: this.message };
    }

    /**
     * Moves the highlight around the grid. A/D step through the offers in
     * order; W/S move a row, wrapping from the top to the last offer and from
     * the bottom row back to the first.
     */
    move(key) {
        const count = PREMIUM_OFFERS.length, cols = PremiumStore.COLS;
        const i = this.selected;
        if (["a", "arrowleft"].includes(key)) this.selected = (i - 1 + count) % count;
        else if (["d", "arrowright"].includes(key)) this.selected = (i + 1) % count;
        else if (["w", "arrowup"].includes(key)) this.selected = i - cols >= 0 ? i - cols : count - 1;
        else if (["s", "arrowdown"].includes(key)) {
            const lastRow = Math.floor((count - 1) / cols);
            if (i + cols < count) this.selected = i + cols;
            else this.selected = Math.floor(i / cols) === lastRow ? 0 : count - 1;
        }
    }

    /**
     * Handles one key press while open.
     * @param {string} key - Lowercase key, with Space as " ".
     * @returns {boolean} True if the key was used by the store.
     */
    handleKey(key) {
        if (!this.isOpen) return false;
        if (this.checkout.isActive) return this.checkout.handleKey(key);
        if (key === "v") this.payWithVenmo();
        else if (key === " " || key === "enter") this.purchase(this.selected);
        else if (["tab", "escape", "x"].includes(key)) this.isOpen = false;
        else this.move(key);
        return true;
    }

    /** Panel, header, each offer's card, and the Back button, in unscaled menu coordinates. */
    layout() {
        const W = PremiumStore.W, H = PremiumStore.H;
        const x = (width - W) / 2, y = (height - H) / 2;
        const { COLS, CARD_W, CARD_H, GAP } = PremiumStore;
        const rows = Math.ceil(PREMIUM_OFFERS.length / COLS);
        const cards = PREMIUM_OFFERS.map((offer, i) => {
            const row = Math.floor(i / COLS);
            // The last row is centered when it isn't full.
            const inRow = row === rows - 1 ? PREMIUM_OFFERS.length - row * COLS : COLS;
            const rowWidth = inRow * CARD_W + (inRow - 1) * GAP;
            const col = i % COLS;
            return { x: width / 2 - rowWidth / 2 + col * (CARD_W + GAP), y: y + 92 + row * (CARD_H + GAP + 6), w: CARD_W, h: CARD_H };
        });
        return { x, y, w: W, h: H, cards, back: { x: x + 24, y: y + H - 50, w: 110, h: 32 },
            venmo: { x: x + 150, y: y + H - 50, w: 220, h: 32 } };
    }

    /** Clicking an offer tries to buy it; Back or clicking outside the panel goes back. */
    handleClick(mx, my) {
        if (!this.isOpen) return;
        if (this.checkout.isActive) {
            this.checkout.handleClick();
            return;
        }
        const l = this.layout();
        const p = menuPoint(mx, my, l.w, l.h);
        if (inRect(p, l.venmo.x, l.venmo.y, l.venmo.w, l.venmo.h)) {
            this.payWithVenmo();
            return;
        }
        if (!inRect(p, l.x, l.y, l.w, l.h) || inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) {
            this.isOpen = false;
            return;
        }
        const index = l.cards.findIndex(c => inRect(p, c.x, c.y - 8, c.w, c.h + 8));
        if (index >= 0) { this.selected = index; this.purchase(index); }
    }

    /** Seconds left on the fake sale, which loops forever. */
    saleSecondsLeft(ms) {
        return 59 - Math.floor(ms / 1000) % 60;
    }

    /** Draws the store over the pause menu. */
    display() {
        if (!this.isOpen) return;
        const l = this.layout();
        const now = millis();
        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);
        fitMenu(l.w, l.h);
        this.hoverPoint = menuPoint(mouseX, mouseY, l.w, l.h);
        pixelPanel(l.x, l.y, l.w, l.h);

        this.drawHeader(l, now);
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 78, l.w - 24, l.h - 150);
        l.cards.forEach((card, i) => this.drawCard(card, i));
        this.drawFooter(l);
        if (this.message && now - this.messageAt < 2600) this.drawBanner(l, now);
        pop();
        this.checkout.display();
    }

    /** Header bar: title with a gem, the sale that's always ending, and the wallet. */
    drawHeader(l, now) {
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 12, l.w - 24, 54);
        stroke(UI.edge);
        strokeWeight(1);
        line(l.x + 12, l.y + 66, l.x + l.w - 12, l.y + 66);

        this.drawGem(l.x + 44, l.y + 39, 0, 1.2);
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        fitText("Premium Store", 220, 24);
        text("Premium Store", l.x + 66, l.y + 39);

        // A sale that is always about to end, in a pulsing tag.
        const pulse = (Math.sin(now / 150) + 1) / 2;
        const sale = "LIMITED TIME!  Prices UP 4,900%  Ends in 00:" + String(this.saleSecondsLeft(now)).padStart(2, "0");
        const tagW = 360, tagX = width / 2 - tagW / 2 + 40;
        fill(PRICE_RED[0], PRICE_RED[1], PRICE_RED[2], 40 + pulse * 40);
        stroke(PRICE_RED[0], PRICE_RED[1], PRICE_RED[2], 160);
        strokeWeight(1);
        rect(tagX, l.y + 25, tagW, 28);
        noStroke();
        fill(240, 140 + pulse * 40, 120);
        textAlign(CENTER, CENTER);
        fitText(sale, tagW - 16, 13);
        text(sale, tagX + tagW / 2, l.y + 39);

        // Wallet, top right, where the pause menu shows the player.
        textAlign(RIGHT, CENTER);
        fill(255);
        fitText("Wallet: $0.00", 150, 15);
        text("Wallet: $0.00", l.x + l.w - 28, l.y + 29);
        fill(PRICE_RED);
        const declined = this.declines + " declined";
        fitText(declined, 150, 13);
        text(declined, l.x + l.w - 28, l.y + 49);
    }

    /**
     * One offer: a gem emblem, name, joke detail, the old price struck out and
     * the new (worse) price. The selected card is raised and trimmed in gold.
     */
    drawCard(card, i) {
        const offer = PREMIUM_OFFERS[i];
        const selected = i === this.selected;
        const { x, w, h } = card;
        const y = card.y - (selected ? 6 : 0);
        const cx = x + w / 2;

        pixelBox(x, y, w, h, false, 6, selected ? UI.selected : UI.button);
        if (selected) {
            noStroke();
            fill(GOLD);
            triangle(x + 3, y + 3, x + 30, y + 3, x + 3, y + 30);
            triangle(x + w - 3, y + h - 3, x + w - 30, y + h - 3, x + w - 3, y + h - 30);
            noFill();
            stroke(GOLD);
            strokeWeight(3);
            rect(x - 3, y - 3, w + 6, h + 6);
        } else if (this.hoverPoint && inRect(this.hoverPoint, x, y, w, h)) {
            noFill();
            stroke(UI.edge);
            strokeWeight(2);
            rect(x - 2, y - 2, w + 4, h + 4);
        }

        // Emblem: gem in a gold ring.
        noStroke();
        fill(UI.inner);
        circle(cx, y + 54, 70);
        noFill();
        stroke(selected ? GOLD : UI.edge);
        strokeWeight(2);
        circle(cx, y + 54, 64);
        this.drawGem(cx, y + 54, i, 1.7);

        noStroke();
        textAlign(CENTER, CENTER);
        fill(255);
        fitText(offer.name, w - 20, 16);
        text(offer.name, cx, y + 104);
        fill(UI.muted);
        fitText(offer.detail, w - 16, 11);
        text(offer.detail, cx, y + 124);

        // Price strip: old price struck through, new price below.
        fill(selected ? UI.inner : UI.panel);
        rect(x + 12, y + 142, w - 24, 42);
        const was = formatPrice(offer.was);
        fill(160);
        fitText(was, w - 40, 11);
        text(was, cx, y + 152);
        const ww = textWidth(was);
        stroke(160);
        strokeWeight(1);
        line(cx - ww / 2, y + 152, cx + ww / 2, y + 152);
        noStroke();
        fill(PRICE_RED);
        const price = formatPrice(offer.price);
        fitText(price, w - 40, 18);
        text(price, cx, y + 171);
    }

    /** Back button bottom-left, and key hints, like the pause menu. */
    drawFooter(l) {
        const b = l.back;
        const hover = this.hoverPoint && inRect(this.hoverPoint, b.x, b.y, b.w, b.h);
        pixelBox(b.x, b.y, b.w, b.h, hover, 4);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("ESC  Back", b.w - 16, 14);
        text("ESC  Back", b.x + b.w / 2, b.y + b.h / 2);
        // Venmo button, in Venmo blue.
        const v = l.venmo;
        const venmoHover = this.hoverPoint && inRect(this.hoverPoint, v.x, v.y, v.w, v.h);
        pixelBox(v.x, v.y, v.w, v.h, false, 4, venmoHover ? [30, 160, 255] : [0, 120, 220]);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("V  Add Funds with Venmo", v.w - 16, 14);
        text("V  Add Funds with Venmo", v.x + v.w / 2, v.y + v.h / 2);

        const hints = "WASD or arrows: Choose    SPACE or click: Buy    TAB: Back";
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        fitText(hints, l.x + l.w - 28 - (v.x + v.w + 20), 14);
        text(hints, l.x + l.w - 28, b.y + b.h / 2);
    }

    /** The latest excuse, in a banner across the cards that fades away. */
    drawBanner(l, now) {
        const left = 2600 - (now - this.messageAt);
        const alpha = Math.min(1, left / 300);
        const w = 600, h = 60, x = width / 2 - w / 2, y = l.y + l.h / 2 - 30;
        fill(38, 34, 48, 240 * alpha);
        stroke(UI.edge);
        strokeWeight(2);
        rect(x, y, w, h);
        noStroke();
        fill(PRICE_RED[0], PRICE_RED[1], PRICE_RED[2], 255 * alpha);
        rect(x + 12, y + h - 7, w - 24, 3);
        fill(255, 255, 255, 255 * alpha);
        textAlign(CENTER, CENTER);
        fitText(this.message, w - 32, 18);
        text(this.message, x + w / 2, y + h / 2 - 2);
    }

    /** Draws a pixel gem, tinted per offer. */
    drawGem(cx, cy, index, s = 1) {
        const [r, g, b] = GEM_COLORS[index % GEM_COLORS.length];
        push();
        translate(cx, cy);
        scale(s);
        stroke(UI.edge);
        strokeWeight(1 / s);
        fill(r, g, b);
        beginShape();
        vertex(-10, -4);
        vertex(-5, -10);
        vertex(5, -10);
        vertex(10, -4);
        vertex(0, 11);
        endShape(CLOSE);
        noStroke();
        fill(255, 255, 255, 170);
        rect(-5, -7, 4, 3);
        fill(0, 0, 0, 40);
        triangle(10, -4, 0, 11, 0, -4);
        pop();
    }
}
