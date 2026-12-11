import { UI, pixelPanel, pixelBox, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { fitText } from "./textScale.js";
import { drawItemIcon } from "./itemIcons.js";
import { describeItem } from "./itemInfo.js";
import { VenmoCheckout } from "./venmoCheckout.js";

/**
 * What the town merchant sells, and for how much gold.
 * Potions are lost on death, so the shop is where the player restocks.
 */
export const MERCHANT_STOCK = [
    { id: "healing_potion", price: 25 },
    { id: "mana_potion", price: 30 },
    { id: "speed_potion", price: 40 },
    { id: "shield_potion", price: 60 },
    { id: "fire_bomb", price: 35 },
    { id: "focus_potion", price: 35 },
    { id: "xp_potion", price: 45 },
    { id: "fortune_potion", price: 45 }
];

/** Most copies of one item the inventory holds. */
const ITEM_LIMIT = 99;

/**
 * Buys one copy of an item with gold.
 * @param {Inventory} inventory - The player's items and gold.
 * @param {string} id - Catalog item ID.
 * @param {number} price - Cost in gold.
 * @returns {{ok: boolean, message: string}} Whether it was bought, and a line to show.
 */
export function buyItem(inventory, id, price) {
    const item = inventory.getItem(id);
    if (!item) return { ok: false, message: "That item is not for sale" };
    if (inventory.getQuantity(id) >= ITEM_LIMIT) {
        return { ok: false, message: "You can't carry more " + item.name + "s" };
    }
    if (inventory.gold < price) {
        return { ok: false, message: "Not enough gold for " + item.name + " (need " + price + ")" };
    }
    inventory.spendGold(price);
    inventory.add(id);
    return { ok: true, message: "Bought " + item.name + " for " + price + " gold" };
}

/**
 * Pip's "today's deal": one item from MERCHANT_STOCK, sold at half price
 * until the player's next trip into the dungeon.
 * @param {Function} random - Returns a number from 0 to 1.
 * @param {string|null} previous - Yesterday's deal, which isn't picked twice in a row.
 * @returns {string} The item ID on sale.
 */
export function pickDeal(random = Math.random, previous = null) {
    const choices = MERCHANT_STOCK.filter(entry => entry.id !== previous);
    return choices[Math.floor(random() * choices.length) % choices.length].id;
}

/** @returns {number} An item's sale price: half, rounded up. */
export function dealPrice(price) {
    return Math.ceil(price / 2);
}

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
                + "    Owned " + inventory.getQuantity(id) + " / " + ITEM_LIMIT,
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
 * returns {ok, message}.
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
     * @param {Object} theme - Optional look: {kind: "market"|"fountain", keeper: {name, sprite}}.
     *   Market is the default; the keeper's sprite is a p5 image, drawn if given.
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
        this.speech = this.lines().welcome;
        this.hoverPoint = null;
    }

    /** The lines for this shop's theme. */
    lines() {
        return this.theme.kind === "fountain" ? FOUNTAIN_LINES : KEEPER_LINES;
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
            : offer.price() === null ? { ok: false, message: offer.name + " is maxed out" }
            : offer.buy();
        this.message = result.message;
        this.speech = this.reaction(result);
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
            const tagline = fountain ? "Permanent blessings that last every run" : "Fresh stock every day";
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
        // Wooden posts.
        fill(110, 72, 45);
        rect(sc.x + 14, sc.y + 40, 12, sc.h - 40);
        rect(sc.x + sc.w - 26, sc.y + 40, 12, sc.h - 40);
        fill(85, 54, 34);
        rect(sc.x + 22, sc.y + 40, 4, sc.h - 40);
        rect(sc.x + sc.w - 18, sc.y + 40, 4, sc.h - 40);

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
        fill(130, 86, 52);
        rect(sc.x + 8, cy, sc.w - 16, 22);
        fill(150, 102, 64);
        rect(sc.x + 8, cy, sc.w - 16, 6);
        fill(98, 62, 38);
        rect(sc.x + 16, cy + 22, sc.w - 32, sc.h - (cy - sc.y) - 22);
        stroke(80, 50, 30);
        strokeWeight(1);
        for (let x = sc.x + 16 + 36; x < sc.x + sc.w - 16; x += 36) line(x, cy + 22, x, sc.y + sc.h);
        noStroke();
        const goods = this.offers.filter(o => o.icon).slice(0, 5);
        goods.forEach((offer, i) => {
            const gx = sc.x + 30 + i * ((sc.w - 60 - 24) / Math.max(1, goods.length - 1));
            drawItemIcon(offer.icon, gx, cy - 22, 24);
        });

        // Striped, scalloped awning.
        const stripes = 8, sw = (sc.w + 16) / stripes;
        for (let i = 0; i < stripes; i++) {
            fill(i % 2 ? [236, 222, 194] : [178, 64, 62]);
            const x = sc.x - 8 + i * sw;
            rect(x, sc.y - 4, sw, 40);
            arc(x + sw / 2, sc.y + 36, sw, 18, 0, PI);
        }
        fill(0, 0, 0, 40);
        rect(sc.x - 8, sc.y + 30, sc.w + 16, 6);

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
            fill(255, 255, 255, 60 + tw * 150);
            rect(sc.x + 12 + (i * 53) % (sc.w - 24), sc.y + 12 + (i * 37) % 110, 2, 2);
        }

        const cx = sc.x + sc.w / 2, baseY = sc.y + 300;
        // Lower basin, water, ripples and coins.
        fill(120, 116, 132);
        ellipse(cx, baseY + 8, 236, 60);
        fill(70, 130, 190);
        ellipse(cx, baseY, 212, 44);
        for (let i = 0; i < 3; i++) {
            const t = ((now / 1600) + i / 3) % 1;
            noFill();
            stroke(200, 230, 255, 160 * (1 - t));
            strokeWeight(1.5);
            ellipse(cx, baseY, 40 + t * 160, 8 + t * 32);
        }
        noStroke();
        for (const [dx, dy] of [[-60, 4], [-24, 10], [30, 6], [70, -2], [5, -6]]) this.drawCoin(cx + dx, baseY + dy, 4);
        fill(140, 136, 152);
        rect(cx - 118, baseY + 8, 236, 24, 0, 0, 10, 10);
        fill(105, 101, 117);
        rect(cx - 118, baseY + 26, 236, 6, 0, 0, 10, 10);

        // Pillar and upper bowl.
        fill(130, 126, 142);
        rect(cx - 12, baseY - 120, 24, 120);
        fill(110, 106, 122);
        rect(cx + 4, baseY - 120, 8, 120);
        fill(140, 136, 152);
        ellipse(cx, baseY - 120, 110, 26);
        fill(80, 145, 205);
        ellipse(cx, baseY - 123, 92, 16);

        // Water arcing from the top spout down to the basin, both sides.
        noFill();
        for (const dir of [-1, 1]) {
            for (let k = 0; k < 3; k++) {
                stroke(160, 210, 250, 150 - k * 40);
                strokeWeight(3 - k * 0.7);
                const spread = 40 + k * 14;
                bezier(cx, baseY - 150, cx + dir * spread * 0.4, baseY - 200, cx + dir * spread, baseY - 160, cx + dir * (spread + 20), baseY - 118);
                bezier(cx + dir * 46, baseY - 118, cx + dir * 70, baseY - 120, cx + dir * 84, baseY - 60, cx + dir * (86 + k * 6), baseY - 4);
            }
        }
        // Falling droplets.
        noStroke();
        for (let i = 0; i < 10; i++) {
            const t = ((now / 900) + i / 10) % 1;
            const dir = i % 2 ? 1 : -1;
            fill(200, 235, 255, 220 * (1 - t));
            circle(cx + dir * (50 + t * 38), baseY - 118 + t * 112, 3);
        }
        // Spout cap.
        fill(150, 146, 162);
        rect(cx - 6, baseY - 158, 12, 14, 3);

        // Sparkles over the water, the fountain's "magic".
        for (let i = 0; i < 6; i++) {
            const t = ((now / 1200) + i / 6) % 1;
            fill(GOLD[0], GOLD[1], GOLD[2], 255 * Math.sin(t * PI));
            const sx = cx - 80 + (i * 37) % 160, sy = baseY - 20 - t * 60;
            quad(sx, sy - 4, sx + 3, sy, sx, sy + 4, sx - 3, sy);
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
        const label = price === null ? "MAXED" : price + " " + (this.currency.unit ?? this.currency.name.toLowerCase());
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

        // Name and details.
        const textX = r.x + 10 + box + 12, textW = tagX - textX - 10;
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
        const note = this.theme.kind === "fountain"
            ? ["Blessings are forever", "Upgrades bought here are never lost: they carry over to every new run, even after you fall in the dungeon. Each rank costs more XP than the last."]
            : ["Fresh stock", "Everything here is restocked daily. Potions are lost when you fall, so stock up before heading down."];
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
        const hints = "W/S or arrows: Choose    SPACE or click: Buy" + (this.link ? "    V: Venmo" : "")
            + "    ESC, TAB or click outside: Leave";
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        fitText(hints, l.panel.w - b.w - 80, 14);
        text(hints, l.panel.x + l.panel.w - 28, b.y + b.h / 2);
    }

    // ------------------------------------------------------------ small art

    /** A plain shopkeeper, drawn when no villager sprite was given. */
    drawKeeperFallback(cx, cy) {
        noStroke();
        fill(120, 80, 140);
        rect(cx - 28, cy - 10, 56, 70, 10);
        fill(236, 200, 170);
        circle(cx, cy - 34, 44);
        fill(90, 60, 40);
        arc(cx, cy - 40, 48, 40, PI, TWO_PI);
        fill(40);
        circle(cx - 8, cy - 32, 4);
        circle(cx + 8, cy - 32, 4);
    }

    /** Icons for the fountain's upgrades, matched by name. */
    drawUpgradeGlyph(name, cx, cy) {
        push();
        noStroke();
        if (/vital/i.test(name)) {
            // Heart.
            fill(220, 80, 95);
            circle(cx - 6, cy - 4, 14);
            circle(cx + 6, cy - 4, 14);
            triangle(cx - 13, cy - 1, cx + 13, cy - 1, cx, cy + 13);
        } else if (/wisdom/i.test(name)) {
            // Mana star.
            fill(90, 150, 240);
            beginShape();
            for (let i = 0; i < 10; i++) {
                const rr = i % 2 ? 6 : 14, a = -HALF_PI + i * PI / 5;
                vertex(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
            }
            endShape(CLOSE);
        } else if (/inherit/i.test(name)) {
            for (let i = 0; i < 3; i++) this.drawCoin(cx - 6 + i * 6, cy + 6 - i * 6, 7);
        } else this.drawCrystal(cx, cy, 1);
        pop();
    }

    drawCoin(cx, cy, r) {
        push();
        stroke(150, 100, 10);
        strokeWeight(1);
        fill(250, 200, 50);
        circle(cx, cy, r * 2);
        noStroke();
        fill(255, 235, 130);
        circle(cx - r * 0.25, cy - r * 0.25, r * 0.9);
        pop();
    }

    drawCoinBag(cx, cy) {
        push();
        noStroke();
        fill(150, 105, 60);
        ellipse(cx, cy + 3, 26, 22);
        rect(cx - 6, cy - 12, 12, 8, 2);
        fill(GOLD);
        rect(cx - 8, cy - 6, 16, 3);
        textAlign(CENTER, CENTER);
        fill(70, 45, 20);
        textSize(12);
        text("$", cx, cy + 4);
        pop();
    }

    drawDroplet(cx, cy, s) {
        push();
        translate(cx, cy);
        scale(s);
        noStroke();
        fill(110, 180, 240);
        triangle(-9, 2, 9, 2, 0, -15);
        circle(0, 4, 19);
        fill(255, 255, 255, 160);
        ellipse(-3, 3, 4, 7);
        pop();
    }

    drawCrystal(cx, cy, s) {
        push();
        translate(cx, cy);
        scale(s);
        noStroke();
        fill(130, 200, 240);
        quad(0, -12, 8, 0, 0, 12, -8, 0);
        fill(255, 255, 255, 140);
        triangle(0, -12, 0, 0, -8, 0);
        pop();
    }
}
