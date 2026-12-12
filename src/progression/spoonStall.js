import { MAX_GOLD } from "./inventory.js";

/**
 * Sterling's spoon stall, on the west side of the fountain. He sells exactly
 * one thing: a single, very expensive golden spoon. It does nothing.
 *
 * The spoon is deliberately not in ITEM_CATALOG, so chests, the Battle Pass,
 * riddle rewards and the developer menu can never hand it out: buying it here
 * is the only way to get it. Owning it is saved with the checkpoint, apart
 * from the inventory, so it survives death and new runs, like upgrades.
 */
export const SPOON = {
    id: "golden_spoon",
    name: "The Spoon",
    // Every coin the player can possibly carry.
    price: MAX_GOLD,
    // Used only if the icon PNG fails to load.
    symbol: "U",
    color: [236, 190, 70],
    description: "A single golden spoon. It does absolutely nothing. It is perfect."
};

/** The spoon stall's header subtitle and the note under its one offer. */
export const SPOON_TAGLINE = "One spoon. Never restocked.";
export const SPOON_NOTE = ["Only one spoon", "Sterling has exactly one spoon and will never sell another. "
    + "Nobody else in the realm sells it, and it can't be found in the dungeon. Once it's yours, it stays yours, even after you fall."];

export const SPOON_STORAGE_KEY = "mageQuestSpoon_v1";

/** What Sterling says, picked from how a purchase went. */
export const SPOON_LINES = {
    welcome: "One spoon. The finest in the realm. No haggling.",
    bought: "It's yours. Treat her well. ...Please leave.",
    poor: "That's not nearly enough. It's a VERY good spoon.",
    other: "You already own the spoon. There is only one spoon."
};

export class SpoonStall {
    /**
     * @param {Storage} storage - Checkpoint storage, browser storage or a test substitute.
     */
    constructor(storage = localStorage) {
        this.storage = storage;
        this.owned = false;
        this.load();
    }

    load() {
        try {
            this.owned = this.storage.getItem(SPOON_STORAGE_KEY) === "owned";
        } catch (error) {
            console.warn("Could not load the spoon:", error);
        }
    }

    save() {
        try {
            if (this.owned) this.storage.setItem(SPOON_STORAGE_KEY, "owned");
            else this.storage.removeItem(SPOON_STORAGE_KEY);
        } catch (error) {
            console.warn("Could not save the spoon:", error);
        }
    }

    /**
     * Buys the spoon with gold.
     * @param {Inventory} inventory - The player's gold.
     * @returns {{ok: boolean, message: string}} Whether it was bought, and a line to show.
     */
    buy(inventory) {
        if (this.owned) return { ok: false, message: "You already own " + SPOON.name };
        if (inventory.gold < SPOON.price) {
            return { ok: false, message: "Not enough gold for " + SPOON.name + " (need " + SPOON.price + ")" };
        }
        inventory.spendGold(SPOON.price);
        this.owned = true;
        this.save();
        return { ok: true, message: "Bought " + SPOON.name + " for " + SPOON.price + " gold" };
    }

    /**
     * The stall's one offer, in the form Shop expects. price() is null once
     * the spoon is owned, which shows the tag as sold out.
     * @param {Inventory} inventory - The player's gold.
     * @returns {Object[]} One offer.
     */
    offers(inventory) {
        return [{
            name: SPOON.name,
            icon: SPOON,
            soldOut: "SOLD",
            detail: () => SPOON.description + (this.owned ? "    You own it." : ""),
            price: () => (this.owned ? null : SPOON.price),
            buy: () => this.buy(inventory)
        }];
    }
}
