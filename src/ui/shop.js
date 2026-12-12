import { drawArt } from "../rendering/spriteArt.js";
import { UI, pixelPanel, pixelBox, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { fitText } from "./textScale.js";
import { drawItemIcon } from "./itemIcons.js";
import { describeItem } from "./itemInfo.js";
import { VenmoCheckout } from "./venmoCheckout.js";

import { MERCHANT_STOCK, buyItem, dealPrice } from "../progression/merchant.js";
import { MAX_ITEMS } from "../progression/inventory.js";
export { MERCHANT_STOCK, buyItem, pickDeal, dealPrice } from "../progression/merchant.js";

/**
 * Builds the merchant's offers for a Shop. The deal, if any, is listed first
 * at half price.
 * @param {Inventory} inventory - The player's items and gold.
 * @param {string|null} dealId - The item on sale today.
 * @returns {Object[]} Offers, one per item in MERCHANT_STOCK.
 */
export function merchantOffers(inventory, dealId = null) {
    const stock = [...MERCHANT_STOCK].sort((a, b) => (b.id === dealId) - (a.id === dealId));
    return stock.map(({ id, price }) => {
        const item = inventory.getItem(id);
        const onSale = id === dealId;
        const cost = onSale ? dealPrice(price) : price;
        return {
            name: item.name,
            icon: item,
            deal: onSale ? { was: price } : null,
            detail: () => describeItem(item)
                + "    Owned " + inventory.getQuantity(id) + " / " + MAX_ITEMS,
            price: () => cost,
            buy: () => buyItem(inventory, id, cost)
        };
    });
}

// Brighter gold for highlights, and red for prices the player can't afford.
const GOLD = [235, 200, 110];
const RED = [230, 110, 100];

/** What the market's shopkeeper says, picked from how a purchase went. */
export const KEEPER_LINES = {
    welcome: "Welcome, traveler! Potions and bombs, fresh today.",
    bought: ["A fine choice!", "Pleasure doing business!", "That'll keep you alive down there.", "Come again soon!"],
    poor: "Come back with more coin, friend.",
    full: "Your bag's already bursting!",
    other: "Hmm, can't help you with that one."
};

/** What the wishing fountain "says". */
export const FOUNTAIN_LINES = {
    welcome: "Toss in your XP and make a wish...",
    bought: "The water shimmers. Your wish is granted.",
    poor: "The water stays still. It wants more XP.",
    other: "The fountain has nothing more to give."
};

/**
 * A shop in town: a scene on the left (the market stall with its shopkeeper,
 * or the wishing fountain) and the offers on the right, with prices, bought
 * with Space or a click. Works for any currency, so the same screen sells
 * items for gold and permanent upgrades for XP. Styled like the pause menu,
 * Battle Pass and Premium Store.
 *
 * Each offer is {name, detail(), price(), buy()}, plus an optional catalog
 * item as icon: price() returns null once the offer is sold out, and buy()
 * returns {ok, message}. An optional soldOut label replaces "MAXED" on its tag,
 * and an optional tag replaces the price tag's text altogether. Offers with
 * sell() can be sold back with E, and offers with history() get a price chart.
 */
export class Shop {
    static W = 900;
    static H = 580;
    static SCENE_W = 280;
    static ROW_GAP = 8;

    /**
     * @param {string} title - Heading, such as "Market Stall".
     * @param {{name: string, balance: Function, unit: string}} currency - Currency name, a function
     *   returning how much the player has, and an optional unit for prices (defaults to the lowercase name).
     * @param {Object[]} offers - Offers as described above.
     * @param {{label: string, url: string}} link - Optional small link in the header.
     * @param {Object} theme - Optional look: {kind: "market"|"fountain", keeper: {name, sprite}, lines,
     *   tagline, note}. Market is the default; the keeper's sprite is a p5 image, drawn if given.
     *   lines replaces what the keeper says (shaped like KEEPER_LINES), tagline the header's subtitle,
     *   and note the [title, text] box under the offers.
     */
    constructor(title, currency, offers, link = null, theme = {}) {
        this.title = title;
        this.currency = currency;
        this.offers = offers;
        this.link = link;
        // The header link "pays" through a fake Venmo checkout that always fails.
        this.checkout = new VenmoCheckout({ onFail: message => { this.message = message; } });
        this.theme = { kind: "market", ...theme };
        this.selected = 0;
        this.message = "";
        this.boughtCount = 0;
        this.soldCount = 0;
        this.speech = this.lines().welcome;
        this.hoverPoint = null;
    }

    /** The lines for this shop's theme. */
    lines() {
        return this.theme.lines ?? (this.theme.kind === "fountain" ? FOUNTAIN_LINES : KEEPER_LINES);
    }

    /**
     * Moves the highlight, wrapping around at either end.
     * @param {number} step - -1 for up, 1 for down.
     */
    move(step) {
        const count = this.offers.length;
        this.selected = (this.selected + step + count) % count;
    }

    /**
     * Tries to buy one offer. Sold-out offers are refused.
     * @param {number} index - Offer index.
     * @returns {{ok: boolean, message: string}} The result, also kept in this.message.
     */
    purchase(index) {
        const offer = this.offers[index];
        const result = !offer ? { ok: false, message: "" }
            : offer.price() === null ? { ok: false, message: offer.name + (offer.soldOut ? " is sold out" : " is maxed out") }
            : offer.buy();
        this.message = result.message;
        this.speech = this.reaction(result);
        return result;
    }

    /**
     * Sells one of an offer back, for offers that can be sold (stock shares).
     * @param {number} index - Offer index.
     * @returns {{ok: boolean, message: string}} The result, also kept in this.message.
     */
    sell(index) {
        const offer = this.offers[index];
        if (!offer?.sell) return { ok: false, message: "" };
        const result = offer.sell();
        this.message = result.message;
        const sold = this.lines().sold;
        this.speech = result.ok && sold
            ? (Array.isArray(sold) ? sold[this.soldCount++ % sold.length] : sold)
            : this.reaction(result);
        return result;
    }

    /** What the shopkeeper (or fountain) says about a purchase. */
    reaction(result) {
        const lines = this.lines();
        if (result.ok) {
            const bought = lines.bought;
            return Array.isArray(bought) ? bought[this.boughtCount++ % bought.length] : bought;
        }
        const message = result.message ?? "";
        if (/not enough/i.test(message)) return lines.poor;
        if (/carry/i.test(message) && lines.full) return lines.full;
        return lines.other;
    }

    /**
     * Handles one key press.
     * @param {string} key - Lowercase key name, as in p5's key.toLowerCase().
     * @returns {boolean} True if the key closes the shop.
     */
    handleKey(key) {
        if (this.checkout.isActive) {
            this.checkout.handleKey(key);
            return false;
        }
        if (key === "v" && this.link) this.checkout.start(this.link.url);
        else if (["w", "arrowup"].includes(key)) this.move(-1);
        else if (["s", "arrowdown"].includes(key)) this.move(1);
        else if (key === " " || key === "enter") this.purchase(this.selected);
        else if (key === "e") this.sell(this.selected);
        else if (key === "tab" || key === "escape" || key === "x") return true;
        return false;
    }

    /**
     * Where everything sits on a screen of the given size, before fitMenu()'s scaling.
     * @returns {{panel, rows, link, scene, back}} Rectangles as {x, y, w, h}.
     */
    layout(screenWidth, screenHeight) {
        const panel = { x: (screenWidth - Shop.W) / 2, y: (screenHeight - Shop.H) / 2, w: Shop.W, h: Shop.H };
        const scene = { x: panel.x + 24, y: panel.y + 84, w: Shop.SCENE_W, h: panel.h - 84 - 70 };
        const listX = scene.x + scene.w + 18, listW = panel.x + panel.w - 24 - listX;
        const count = Math.max(1, this.offers.length);
        const rowH = Math.min(88, (scene.h - Shop.ROW_GAP * (count - 1)) / count);
        const rows = this.offers.map((offer, i) => ({ x: listX, y: scene.y + i * (rowH + Shop.ROW_GAP), w: listW, h: rowH }));
        const link = this.link ? { x: panel.x + panel.w / 2 - 20, y: panel.y + 25, w: 170, h: 28 } : null;
        const back = { x: panel.x + 24, y: panel.y + panel.h - 50, w: 110, h: 32 };
        return { panel, rows, link, scene, back };
    }

    /**
     * How much fitMenu() shrinks the panel on a small screen.
     * @returns {number} Scale from 0 to 1.
     */
    fitScale(screenWidth, screenHeight) {
        const { panel } = this.layout(screenWidth, screenHeight);
        return Math.min(1, screenWidth / (panel.w + 24), screenHeight / (panel.h + 24));
    }

    /**
     * Converts a screen point to panel coordinates, undoing fitMenu()'s scaling
     * about the screen center.
     * @returns {number[]} [x, y].
     */
    unscale(x, y, screenWidth, screenHeight) {
        const fit = this.fitScale(screenWidth, screenHeight);
        return [screenWidth / 2 + (x - screenWidth / 2) / fit, screenHeight / 2 + (y - screenHeight / 2) / fit];
    }

    /** @returns {number} Index of the offer under a screen point, or -1. */
    offerAt(x, y, screenWidth, screenHeight) {
        [x, y] = this.unscale(x, y, screenWidth, screenHeight);
        return this.layout(screenWidth, screenHeight).rows.findIndex(r =>
            x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    }

    /** @returns {boolean} True if a screen point is on the header link. */
    linkAt(x, y, screenWidth, screenHeight) {
        const r = this.layout(screenWidth, screenHeight).link;
        if (!r) return false;
        [x, y] = this.unscale(x, y, screenWidth, screenHeight);
        return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    /** @returns {boolean} True if a screen point is on the Back button. */
    backAt(x, y, screenWidth, screenHeight) {
        const r = this.layout(screenWidth, screenHeight).back;
        [x, y] = this.unscale(x, y, screenWidth, screenHeight);
        return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    /** @returns {boolean} True if a screen point is on the panel. */
    insidePanel(x, y, screenWidth, screenHeight) {
        const p = this.layout(screenWidth, screenHeight).panel;
        [x, y] = this.unscale(x, y, screenWidth, screenHeight);
        return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
    }

    /**
     * Selects and buys the offer under a click.
     * @returns {boolean|string} True if the click hit an offer, "close" if it
     * was on Back or outside the panel (which leaves the shop), otherwise false.
     */
    handleClick(x, y, screenWidth, screenHeight) {
        if (this.checkout.isActive) return this.checkout.handleClick();
        if (this.linkAt(x, y, screenWidth, screenHeight)) {
            this.checkout.start(this.link.url);
            return true;
        }
        if (this.backAt(x, y, screenWidth, screenHeight)) return "close";
        const index = this.offerAt(x, y, screenWidth, screenHeight);
        if (index < 0) return this.insidePanel(x, y, screenWidth, screenHeight) ? false : "close";
        this.selected = index;
        this.purchase(index);
        return true;
    }

    /** Draws the shop over the game, in screen pixels. */
    display() {
        const l = this.layout(width, height);
        const now = millis();
        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);

        fitMenu(l.panel.w, l.panel.h);
        this.hoverPoint = menuPoint(mouseX, mouseY, l.panel.w, l.panel.h);
        pixelPanel(l.panel.x, l.panel.y, l.panel.w, l.panel.h);
        this.drawHeader(l);
        if (this.theme.kind === "fountain") this.drawFountainScene(l.scene, now);
        else this.drawMarketScene(l.scene, now);
        this.offers.forEach((offer, i) => this.drawRow(offer, l.rows[i], i));
        this.drawNote(l);
        this.drawFooter(l);
        pop();
        this.checkout.display();
    }

    /** Header bar: an icon and the title, the link or a tagline, and the balance. */
    drawHeader(l) {
        const p = l.panel;
        noStroke();
        fill(UI.inner);
        rect(p.x + 12, p.y + 12, p.w - 24, 54);
        stroke(UI.edge);
        strokeWeight(1);
        line(p.x + 12, p.y + 66, p.x + p.w - 12, p.y + 66);

        const fountain = this.theme.kind === "fountain";
        if (fountain) this.drawDroplet(p.x + 44, p.y + 39, 1);
        else this.drawCoinBag(p.x + 44, p.y + 41);
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        fitText(this.title, 250, 24);
        text(this.title, p.x + 68, p.y + 39);

        if (l.link) {
            const r = l.link;
            const hover = this.hoverPoint && inRect(this.hoverPoint, r.x, r.y, r.w, r.h);
            pixelBox(r.x, r.y, r.w, r.h, hover, 3, UI.inner);
            noStroke();
            fill(GOLD);
            textAlign(CENTER, CENTER);
            fitText(this.link.label, r.w - 14, 13);
            text(this.link.label, r.x + r.w / 2, r.y + r.h / 2);
        } else {
            fill(UI.muted);
            textAlign(CENTER, CENTER);
            const tagline = this.theme.tagline
                ?? (fountain ? "Permanent blessings that last every run" : "Fresh stock every day");
            fitText(tagline, 280, 13);
            text(tagline, p.x + p.w / 2 + 60, p.y + 39);
        }

        // Balance, top right.
        const balance = this.currency.name + ": " + this.currency.balance();
        textAlign(RIGHT, CENTER);
        fill(GOLD);
        fitText(balance, 150, 16);
        text(balance, p.x + p.w - 28, p.y + 39);
        const bw = textWidth(balance);
        if (fountain) this.drawCrystal(p.x + p.w - 28 - bw - 14, p.y + 39, 0.8);
        else this.drawCoin(p.x + p.w - 28 - bw - 14, p.y + 39, 7);
    }

    /**
     * The market stall: a striped awning on wooden posts, the shopkeeper
     * behind a counter of goods, and what they last said in a speech bubble.
     */
    drawMarketScene(sc, now) {
        noStroke();
        // Dusky town sky behind the stall.
        for (let i = 0; i < 10; i++) {
            const t = i / 9;
            fill(lerp(52, 33, t), lerp(42, 30, t), lerp(70, 43, t));
            rect(sc.x, sc.y + sc.h * i / 10, sc.w, sc.h / 10 + 1);
        }
        drawArt("standard/market-posts.png", 0, 0, 1, 1, sc.x, sc.y, sc.w, sc.h);

        // Shopkeeper, gently bobbing, behind the counter.
        const keeper = this.theme.keeper;
        const bob = Math.sin(now / 400) * 2;
        const ky = sc.y + 150 + bob;
        if (keeper?.sprite) {
            push();
            drawingContext.imageSmoothingEnabled = false;
            image(keeper.sprite, sc.x + sc.w / 2 - 80, ky, 160, 160);
            pop();
        } else this.drawKeeperFallback(sc.x + sc.w / 2, ky + 80);

        // Counter with goods on it.
        const cy = sc.y + 280;
        drawArt("standard/market-counter.png", 0, 0, 1, 1, sc.x + 8, cy, sc.w - 16, sc.y + sc.h - cy);
        noStroke();
        const goods = this.offers.filter(o => o.icon).slice(0, 5);
        goods.forEach((offer, i) => {
            const gx = sc.x + 30 + i * ((sc.w - 60 - 24) / Math.max(1, goods.length - 1));
            drawItemIcon(offer.icon, gx, cy - 22, 24);
        });

        drawArt("standard/market-awning.png", 0, 0, 1, 1, sc.x - 8, sc.y - 4, sc.w + 16, 49);

        // Name plate on the counter.
        const name = keeper?.name ?? "Shopkeeper";
        fill(UI.inner);
        stroke(UI.edge);
        strokeWeight(1);
        rect(sc.x + sc.w / 2 - 80, cy + 40, 160, 26);
        noStroke();
        fill(GOLD);
        textAlign(CENTER, CENTER);
        fitText(name, 148, 14);
        text(name, sc.x + sc.w / 2, cy + 53);

        this.drawBubble(sc.x + 14, sc.y + 54, sc.w - 28, this.speech, sc.x + sc.w / 2 + 6, ky + 8);
    }

    /**
     * The wishing fountain: a two-tier stone fountain with an arcing spout,
     * ripples and sunken coins, a carved plaque, and what the water "said".
     */
    drawFountainScene(sc, now) {
        noStroke();
        // Night sky with a few twinkling stars.
        for (let i = 0; i < 10; i++) {
            const t = i / 9;
            fill(lerp(28, 40, t), lerp(34, 32, t), lerp(66, 52, t));
            rect(sc.x, sc.y + sc.h * i / 10, sc.w, sc.h / 10 + 1);
        }
        for (let i = 0; i < 14; i++) {
            const tw = (Math.sin(now / 300 + i * 1.7) + 1) / 2;
            drawArt("standard/spark.png", 0, 0, 1, 1, sc.x + 12 + (i * 53) % (sc.w - 24),
                sc.y + 12 + (i * 37) % 110, 3, 3, 60 + tw * 150);
        }

        const cx = sc.x + sc.w / 2, baseY = sc.y + 300;
        drawArt("standard/fountain.png", 0, 0, 1, 1, cx - 128, baseY - 212, 256, 256);
        for (const [dx, dy] of [[-60, 4], [-24, 10], [30, 6], [70, -2], [5, -6]]) this.drawCoin(cx + dx, baseY + dy, 4);
        for (let i = 0; i < 10; i++) {
            const t = ((now / 900) + i / 10) % 1, dir = i % 2 ? 1 : -1;
            drawArt("standard/droplet.png", 0, 0, 1, 1, cx + dir * (50 + t * 38), baseY - 118 + t * 112, 4, 5, 220 * (1 - t));
        }
        for (let i = 0; i < 6; i++) {
            const t = ((now / 1200) + i / 6) % 1;
            const sx = cx - 80 + (i * 37) % 160, sy = baseY - 20 - t * 60;
            drawArt("standard/spark.png", 0, 0, 1, 1, sx - 4, sy - 4, 8, 8, 255 * Math.sin(t * PI), GOLD);
        }

        // Carved plaque.
        const py = baseY + 50;
        fill(UI.inner);
        stroke(UI.edge);
        strokeWeight(1);
        rect(sc.x + 30, py, sc.w - 60, 40);
        noStroke();
        fill(GOLD);
        textAlign(CENTER, CENTER);
        fitText("Toss in XP, make a wish", sc.w - 80, 14);
        text("Toss in XP, make a wish", cx, py + 20);

        this.drawBubble(sc.x + 14, sc.y + 14, sc.w - 28, this.speech, null, null, true);
    }

    /**
     * A speech bubble with wrapped text. With a tail point it points at the
     * speaker; a "whisper" bubble is see-through and italic, for the fountain.
     */
    drawBubble(x, y, w, message, tailX, tailY, whisper = false) {
        textSize(14);
        const words = String(message).split(" ");
        const lines = [];
        let lineText = "";
        for (const word of words) {
            const next = lineText ? lineText + " " + word : word;
            if (textWidth(next) > w - 24 && lineText) { lines.push(lineText); lineText = word; }
            else lineText = next;
        }
        if (lineText) lines.push(lineText);
        const lineH = textAscent() + textDescent() + 4;
        const h = lines.length * lineH + 18;
        noStroke();
        if (whisper) {
            fill(0, 0, 0, 120);
            stroke(UI.edge);
        } else {
            fill(246, 238, 220);
            stroke(120, 90, 60);
        }
        strokeWeight(1.5);
        rect(x, y, w, h, 6);
        if (tailX != null) {
            noStroke();
            triangle(tailX - 10, y + h - 1, tailX + 10, y + h - 1, tailX, Math.min(tailY, y + h + 18));
            stroke(120, 90, 60);
            line(tailX - 10, y + h, tailX, Math.min(tailY, y + h + 18));
            line(tailX + 10, y + h, tailX, Math.min(tailY, y + h + 18));
        }
        noStroke();
        fill(whisper ? [210, 225, 255] : [60, 40, 30]);
        textStyle(whisper ? ITALIC : NORMAL);
        textAlign(CENTER, CENTER);
        lines.forEach((value, i) => text(value, x + w / 2, y + 9 + lineH / 2 + i * lineH));
        textStyle(NORMAL);
    }

    /**
     * One offer: icon, name, details, and a price tag. The selected row is
     * lighter and trimmed in gold, like the other menus' cards.
     */
    drawRow(offer, r, i) {
        const active = i === this.selected;
        const price = offer.price();
        pixelBox(r.x, r.y, r.w, r.h, false, 4, active ? UI.selected : UI.button);
        if (active) {
            noStroke();
            fill(GOLD);
            triangle(r.x + 2, r.y + 2, r.x + 18, r.y + 2, r.x + 2, r.y + 18);
            triangle(r.x + r.w - 2, r.y + r.h - 2, r.x + r.w - 18, r.y + r.h - 2, r.x + r.w - 2, r.y + r.h - 18);
            noFill();
            stroke(GOLD);
            strokeWeight(2);
            rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
        } else if (this.hoverPoint && inRect(this.hoverPoint, r.x, r.y, r.w, r.h)) {
            noFill();
            stroke(UI.edge);
            strokeWeight(1.5);
            rect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
        }

        // Icon in a small dark well.
        const box = Math.min(40, r.h - 8);
        noStroke();
        fill(UI.inner);
        rect(r.x + 10, r.y + (r.h - box) / 2, box, box);
        if (offer.icon) drawItemIcon(offer.icon, r.x + 10 + (box - 32) / 2, r.y + (r.h - 32) / 2, 32);
        else this.drawUpgradeGlyph(offer.name, r.x + 10 + box / 2, r.y + r.h / 2);

        // Price tag on the right: a paper tag for the market, a crystal for the fountain.
        const tagW = 110, tagX = r.x + r.w - tagW - 12;
        const affordable = price !== null && this.currency.balance() >= price;
        const label = offer.tag ?? (price === null ? offer.soldOut ?? "MAXED" : price + " " + (this.currency.unit ?? this.currency.name.toLowerCase()));
        const tagH = Math.min(30, r.h - 12), tagY = r.y + (r.h - tagH) / 2;
        fill(price === null ? UI.inner : this.theme.kind === "fountain" ? [40, 52, 86] : [236, 222, 194]);
        stroke(price === null ? UI.rowEdge : this.theme.kind === "fountain" ? [120, 170, 230] : [140, 100, 60]);
        strokeWeight(1);
        quad(tagX + 10, tagY, tagX + tagW, tagY, tagX + tagW, tagY + tagH, tagX + 10, tagY + tagH);
        triangle(tagX + 10, tagY, tagX, tagY + tagH / 2, tagX + 10, tagY + tagH);
        noStroke();
        fill(price === null ? UI.rowEdge : UI.inner);
        circle(tagX + 9, tagY + tagH / 2, 5);
        const priceColor = price === null ? [170, 170, 180]
            : this.theme.kind === "fountain" ? (affordable ? [200, 230, 255] : RED)
            : (affordable ? [90, 62, 30] : [190, 60, 55]);
        fill(priceColor);
        textAlign(CENTER, CENTER);
        fitText(label, tagW - 24, 15);
        text(label, tagX + tagW / 2 + 5, tagY + tagH / 2);
        if (offer.deal) this.drawDeal(offer.deal, r, tagX);

        // A small price chart beside the tag, for offers with a price history.
        const chartW = offer.history ? 70 : 0;
        if (chartW) this.drawChart(offer.history(), tagX - chartW - 14, r.y + r.h * 0.25, chartW, r.h * 0.5);

        // Name and details.
        const textX = r.x + 10 + box + 12, textW = tagX - textX - 10 - (chartW ? chartW + 14 : 0);
        const twoLines = r.h >= 40;
        fill(255);
        textAlign(LEFT, CENTER);
        fitText(offer.name, textW, 16);
        text(offer.name, textX, twoLines ? r.y + r.h / 2 - 9 : r.y + r.h / 2);
        if (twoLines) {
            fill(UI.muted);
            fitText(offer.detail(), textW, 12);
            text(offer.detail(), textX, r.y + r.h / 2 + 10);
        }
    }

    /**
     * A line chart of past prices: green if the price ended higher than it
     * started, red if lower.
     * @param {number[]} values - Prices, oldest first.
     */
    drawChart(values, x, y, w, h) {
        if (!values || values.length < 2) return;
        const low = Math.min(...values), high = Math.max(...values), span = Math.max(1, high - low);
        const up = values[values.length - 1] >= values[0];
        // Keep the line's stroke from leaking into the row's text.
        push();
        noFill();
        stroke(up ? [110, 210, 120] : [230, 100, 95]);
        strokeWeight(2);
        beginShape();
        values.forEach((value, i) => vertex(x + i / (values.length - 1) * w, y + h - (value - low) / span * h));
        endShape();
        pop();
    }

    /**
     * Today's deal: a red "50% OFF" ribbon on the row's corner, and the old
     * price struck through beside the tag.
     */
    drawDeal(deal, r, tagX) {
        const was = deal.was + " gold";
        noStroke();
        textAlign(RIGHT, CENTER);
        fitText(was, 70, 12);
        fill(200, 170, 150);
        text(was, tagX - 8, r.y + r.h / 2);
        const ww = textWidth(was);
        stroke(230, 110, 100);
        strokeWeight(1.5);
        line(tagX - 8 - ww, r.y + r.h / 2, tagX - 8, r.y + r.h / 2);
        // Ribbon across the top-right corner, pulsing gently.
        const pulse = typeof millis === "function" ? (Math.sin(millis() / 200) + 1) / 2 : 0;
        noStroke();
        fill(200 + pulse * 40, 60, 55);
        const bw = 74, bh = 18, bx = r.x + r.w - bw - 4, by = r.y - 8;
        rect(bx, by, bw, bh, 3);
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("50% OFF", bw - 8, 12);
        text("50% OFF", bx + bw / 2, by + bh / 2);
    }

    /**
     * When the offers leave room below them (the fountain has only a few), a
     * note explains what the shop is for.
     */
    drawNote(l) {
        const last = l.rows[l.rows.length - 1];
        const top = last ? last.y + last.h + 18 : l.scene.y;
        const bottom = l.scene.y + l.scene.h;
        if (bottom - top < 80) return;
        const x = last?.x ?? l.scene.x + l.scene.w + 18, w = last?.w ?? 500;
        const note = this.theme.note ?? (this.theme.kind === "fountain"
            ? ["Blessings are forever", "Upgrades bought here are never lost: they carry over to every new run, even after you fall in the dungeon. Each rank costs more XP than the last."]
            : ["Fresh stock", "Everything here is restocked daily. Potions are lost when you fall, so stock up before heading down."]);
        noStroke();
        fill(UI.inner);
        stroke(UI.rowEdge);
        strokeWeight(1);
        rect(x, top, w, Math.min(120, bottom - top));
        noStroke();
        fill(GOLD);
        textAlign(LEFT, TOP);
        fitText(note[0], w - 32, 16);
        text(note[0], x + 16, top + 14);
        fill(UI.muted);
        textSize(13);
        text(note[1], x + 16, top + 40, w - 32, Math.min(120, bottom - top) - 48);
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
        const hints = "W/S or arrows: Choose    SPACE or click: Buy" + (this.offers.some(o => o.sell) ? "    E: Sell" : "")
            + (this.link ? "    V: Venmo" : "")
            + "    ESC, TAB or click outside: Leave";
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        fitText(hints, l.panel.w - b.w - 80, 14);
        text(hints, l.panel.x + l.panel.w - 28, b.y + b.h / 2);
    }

    // ------------------------------------------------------------ small art

    /** Use the existing villager sprite when no specific merchant was provided. */
    drawKeeperFallback(cx, cy) {
        drawArt("standard/keeper.png", 0, 0, 1, 1, cx - 80, cy - 80, 160, 160);
    }

    drawUpgradeGlyph(name, cx, cy) {
        if (/vital/i.test(name)) drawArt("standard/heart.png", 0, 0, 1, 1, cx - 14, cy - 14, 28, 28);
        else if (/wisdom/i.test(name)) drawArt("standard/star.png", 0, 0, 1, 1, cx - 14, cy - 14, 28, 28, 255, [100, 170, 255]);
        else if (/inherit/i.test(name)) {
            for (let i = 0; i < 3; i++) this.drawCoin(cx - 6 + i * 6, cy + 6 - i * 6, 7);
        } else this.drawCrystal(cx, cy, 1);
    }

    drawCoin(cx, cy, r) {
        drawArt("pickups/gold-coin.png", 0, 0, 1, 1, cx - r, cy - r, r * 2, r * 2);
    }

    drawCoinBag(cx, cy) {
        drawArt("standard/coin-bag.png", 0, 0, 1, 1, cx - 15, cy - 15, 30, 30);
    }

    drawDroplet(cx, cy, s) {
        const size = 30 * s;
        drawArt("standard/droplet.png", 0, 0, 1, 1, cx - size / 2, cy - size / 2, size, size);
    }

    drawCrystal(cx, cy, s) {
        const size = 26 * s;
        drawArt("pickups/xp-crystal.png", 0, 0, 1, 1, cx - size / 2, cy - size / 2, size, size);
    }
}
