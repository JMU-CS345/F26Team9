import { MAX_ITEMS } from "./inventory.js";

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
    if (inventory.getQuantity(id) >= MAX_ITEMS) {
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
