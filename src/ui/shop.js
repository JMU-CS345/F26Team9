import { UI, pixelPanel, pixelBox, selectionArrow, fitMenu } from "./pixelUI.js";
import { drawItemIcon } from "./itemIcons.js";
import { describeItem } from "./itemInfo.js";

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
 * Builds the merchant's offers for a Shop.
 * @param {Inventory} inventory - The player's items and gold.
 * @returns {Object[]} Offers, one per item in MERCHANT_STOCK.
 */
export function merchantOffers(inventory) {
    return MERCHANT_STOCK.map(({ id, price }) => {
        const item = inventory.getItem(id);
        return {
            name: item.name,
            icon: item,
            detail: () => describeItem(item) + "    Owned " + inventory.getQuantity(id) + " / " + ITEM_LIMIT,
            price: () => price,
            buy: () => buyItem(inventory, id, price)
        };
    });
}

/**
 * A shop panel in town: a list of offers with prices, bought with Space or a
 * click. Works for any currency, so the same panel sells items for gold and
 * permanent upgrades for XP.
 *
 * Each offer is {name, detail(), price(), buy()}, plus an optional catalog
 * item as icon: price() returns null once the offer is sold out, and buy()
 * returns {ok, message}. Styled like the Settings and Inventory menus.
 */
export class Shop {
    static PANEL_WIDTH = 520;
    static ROW_HEIGHT = 52;
    static ROW_GAP = 10;
    static TOP = 84;
    static BOTTOM = 76;

    /**
     * @param {string} title - Heading, such as "Market Stall".
     * @param {{name: string, balance: Function, unit: string}} currency - Currency name, a function
     *   returning how much the player has, and an optional unit for prices (defaults to the lowercase name).
     * @param {Object[]} offers - Offers as described above.
     * @param {{label: string, url: string}} link - Optional small link in the panel's top-left corner.
     */
    constructor(title, currency, offers, link = null) {
        this.title = title;
        this.currency = currency;
        this.offers = offers;
        this.link = link;
        this.selected = 0;
        this.message = "";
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
        return result;
    }

    /**
     * Handles one key press.
     * @param {string} key - Lowercase key name, as in p5's key.toLowerCase().
     * @returns {boolean} True if the key closes the shop.
     */
    handleKey(key) {
        if (["w", "arrowup"].includes(key)) this.move(-1);
        else if (["s", "arrowdown"].includes(key)) this.move(1);
        else if (key === " " || key === "enter") this.purchase(this.selected);
        else if (key === "tab" || key === "escape" || key === "x") return true;
        return false;
    }

    /**
     * Where the panel and its rows sit on a screen of the given size.
     * @returns {{panel: Object, rows: Object[], link: Object|null}} Rectangles as {x, y, w, h}.
     */
    layout(screenWidth, screenHeight) {
        const h = Shop.TOP + this.offers.length * (Shop.ROW_HEIGHT + Shop.ROW_GAP) + Shop.BOTTOM;
        const panel = { x: (screenWidth - Shop.PANEL_WIDTH) / 2, y: (screenHeight - h) / 2, w: Shop.PANEL_WIDTH, h };
        const rows = this.offers.map((offer, i) => ({
            x: panel.x + 24,
            y: panel.y + Shop.TOP + i * (Shop.ROW_HEIGHT + Shop.ROW_GAP),
            w: panel.w - 48,
            h: Shop.ROW_HEIGHT
        }));
        const link = this.link ? { x: panel.x + 24, y: panel.y + 26, w: 118, h: 26 } : null;
        return { panel, rows, link };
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

    /** @returns {boolean} True if a screen point is on the corner link. */
    linkAt(x, y, screenWidth, screenHeight) {
        const r = this.layout(screenWidth, screenHeight).link;
        if (!r) return false;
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
     * was outside the panel (which leaves the shop), otherwise false.
     */
    handleClick(x, y, screenWidth, screenHeight) {
        if (this.linkAt(x, y, screenWidth, screenHeight)) {
            if (typeof window !== "undefined") window.open(this.link.url, "_blank", "noopener");
            return true;
        }
        const index = this.offerAt(x, y, screenWidth, screenHeight);
        if (index < 0) return this.insidePanel(x, y, screenWidth, screenHeight) ? false : "close";
        this.selected = index;
        this.purchase(index);
        return true;
    }

    /**
     * Draws the panel over the game, in screen pixels.
     * @param {number} fontSize - The Settings menu's text size, for the title.
     */
    display(fontSize = 18) {
        const { panel, rows, link } = this.layout(width, height);
        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);

        fitMenu(panel.w, panel.h);
        pixelPanel(panel.x, panel.y, panel.w, panel.h);

        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(Math.min(fontSize + 7, 30));
        text(this.title, width / 2, panel.y + 40);
        fill(UI.edge);
        textAlign(RIGHT, CENTER);
        textSize(14);
        text(this.currency.name + ": " + this.currency.balance(), panel.x + panel.w - 28, panel.y + 40);
        if (link) {
            pixelBox(link.x, link.y, link.w, link.h, false, 3, UI.inner);
            noStroke();
            fill(235, 200, 110);
            textAlign(CENTER, CENTER);
            textSize(11);
            text(this.link.label, link.x + link.w / 2, link.y + link.h / 2);
        }

        this.offers.forEach((offer, i) => {
            const r = rows[i];
            const active = i === this.selected;
            const price = offer.price();
            pixelBox(r.x, r.y, r.w, r.h, active, 4);
            if (active) selectionArrow(r.x + r.w / 2, r.y - 2);
            let textX = r.x + 14;
            if (offer.icon) {
                drawItemIcon(offer.icon, r.x + 10, r.y + (r.h - 32) / 2, 32);
                textX = r.x + 54;
            }
            noStroke();
            textAlign(LEFT, CENTER);
            fill(255);
            textSize(15);
            text(offer.name, textX, r.y + 17);
            fill(UI.muted);
            textSize(12);
            text(offer.detail(), textX, r.y + 36);
            textAlign(RIGHT, CENTER);
            textSize(14);
            const affordable = price !== null && this.currency.balance() >= price;
            fill(price === null ? color(160) : affordable ? color(235, 200, 110) : color(230, 110, 100));
            text(price === null ? "MAX" : price + " " + (this.currency.unit ?? this.currency.name.toLowerCase()), r.x + r.w - 14, r.y + r.h / 2);
        });

        textAlign(CENTER, CENTER);
        if (this.message) {
            fill(255);
            textSize(14);
            text(this.message, width / 2, panel.y + panel.h - 48);
        }
        fill(UI.muted);
        textSize(13);
        text("W/S: Navigate    SPACE or click: Buy    TAB or click outside: Close", width / 2, panel.y + panel.h - 24);
        pop();
    }
}
