import { MAX_GOLD } from "./inventory.js";

/**
 * The utensil stalls, side by side on the west side of the fountain.
 * Sterling the Spooner sells exactly one golden spoon. Next door, his rival
 * Forsythe the Forkmonger sells exactly one golden fork, one coin cheaper,
 * and insists it is better. Neither does anything.
 *
 * Neither utensil is in ITEM_CATALOG, so chests, the Battle Pass, riddle
 * rewards and the developer menu can never hand them out: buying them at
 * these stalls is the only way to get them. Owning one is saved with the
 * checkpoint, apart from the inventory, so it survives death and new runs,
 * like upgrades.
 */
export const SPOON = {
    id: "golden_spoon",
    name: "The Spoon",
    // Every coin the player can possibly carry.
    price: MAX_GOLD,
    storageKey: "mageQuestSpoon_v1",
    // Used only if the icon PNG fails to load.
    symbol: "U",
    color: [236, 190, 70],
    description: "A single golden spoon. It does absolutely nothing. It is perfect."
};

export const FORK = {
    id: "golden_fork",
    name: "The Fork",
    // One coin cheaper than the spoon, out of spite.
    price: MAX_GOLD - 1,
    storageKey: "mageQuestFork_v1",
    symbol: "Y",
    color: [236, 190, 70],
    description: "A single golden fork. Four prongs. Does nothing, but pointier."
};

/**
 * Everything about each stall: who keeps it, what they sell, what they say,
 * and the rival next door. The keeper's look is an existing villager sprite
 * sheet, named by type.
 *
 * lines follow KEEPER_LINES in shop.js. greetings are picked at random when
 * the shop opens; rivalOwned replaces them once the player owns the rival's
 * utensil. heckles are said over the keeper's head, in town, when the player
 * walks up to the rival's stall.
 */
export const UTENSIL_STALLS = {
    spoon: {
        item: SPOON,
        rival: "fork",
        title: "Spoon Stall",
        keeper: { name: "Sterling the Spooner", type: "elder" },
        tagline: "One spoon. Never restocked.",
        note: ["Only one spoon", "Sterling has exactly one spoon and will never sell another. "
            + "Nobody else in the realm sells it, and it can't be found in the dungeon. Once it's yours, it stays yours, even after you fall."],
        lines: {
            welcome: "One spoon. The finest in the realm. No haggling.",
            bought: "It's yours. Treat her well. ...Please leave.",
            poor: "That's not nearly enough. It's a VERY good spoon.",
            other: "You already own the spoon. There is only one spoon."
        },
        greetings: [
            "One spoon. The finest in the realm. No haggling.",
            "Don't look at his stall. Look at MY stall.",
            "Forks are for people who can't commit to soup.",
            "A spoon is a bowl you can hold. A fork is just a rake."
        ],
        rivalOwned: [
            "I see you bought... the FORK. I'm not upset. I'm not.",
            "You smell like prongs.",
            "He told you it was better, didn't he. It's not. It's pointier.",
            "Come back to the spoon side. We have soup."
        ],
        heckles: [
            "Don't trust a man with four points!",
            "You can't eat soup with that!",
            "He's one coin cheaper because it's WORSE!",
            "Psst! Spoon's over here!"
        ]
    },
    fork: {
        item: FORK,
        rival: "spoon",
        title: "Fork Stall",
        keeper: { name: "Forsythe the Forkmonger", type: "farmer" },
        tagline: "Strictly better than a spoon.",
        note: ["Only one fork", "Forsythe has exactly one fork, one coin cheaper than the spoon next door, and four times as pointy. "
            + "It can't be found anywhere else, and once it's yours, it stays yours, even after you fall."],
        lines: {
            welcome: "Ah, a person of taste! One fork. Better than a spoon.",
            bought: "A fine choice. Go wave it at Sterling.",
            poor: "Even one coin cheaper than the spoon, it's still a lot.",
            other: "You already own the fork. There is only one fork."
        },
        greetings: [
            "Ah, a person of taste! One fork. Better than a spoon.",
            "One coin cheaper than the spoon. And four times the points.",
            "Ever try to eat spaghetti with a spoon? Exactly.",
            "Sterling's still sore that I set up next door."
        ],
        rivalOwned: [
            "A spoon? Oh, you poor thing. Let me fix that.",
            "I can smell the soup on you. It's fine. Everyone makes mistakes.",
            "You bought from HIM? ...The fork is still here when you're ready.",
            "Spoons are just forks that gave up."
        ],
        heckles: [
            "Ask him how many prongs it has! Zero!",
            "Fork's one coin cheaper, friend!",
            "Spoons are for babies and soup!",
            "Over here! The pointy one!"
        ]
    }
};

/** One stall's single utensil: whether the player owns it, and buying it. */
export class UtensilStall {
    /**
     * @param {Object} item - SPOON or FORK.
     * @param {Storage} storage - Checkpoint storage, browser storage or a test substitute.
     */
    constructor(item, storage = localStorage) {
        this.item = item;
        this.storage = storage;
        this.owned = false;
        this.load();
    }

    load() {
        try {
            this.owned = this.storage.getItem(this.item.storageKey) === "owned";
        } catch (error) {
            console.warn("Could not load " + this.item.name + ":", error);
        }
    }

    save() {
        try {
            if (this.owned) this.storage.setItem(this.item.storageKey, "owned");
            else this.storage.removeItem(this.item.storageKey);
        } catch (error) {
            console.warn("Could not save " + this.item.name + ":", error);
        }
    }

    /**
     * Buys the utensil with gold.
     * @param {Inventory} inventory - The player's gold.
     * @returns {{ok: boolean, message: string}} Whether it was bought, and a line to show.
     */
    buy(inventory) {
        const { name, price } = this.item;
        if (this.owned) return { ok: false, message: "You already own " + name };
        if (inventory.gold < price) {
            return { ok: false, message: "Not enough gold for " + name + " (need " + price + ")" };
        }
        inventory.spendGold(price);
        this.owned = true;
        this.save();
        return { ok: true, message: "Bought " + name + " for " + price + " gold" };
    }

    /**
     * The stall's one offer, in the form Shop expects. price() is null once
     * the utensil is owned, which shows the tag as sold.
     * @param {Inventory} inventory - The player's gold.
     * @returns {Object[]} One offer.
     */
    offers(inventory) {
        const item = this.item;
        return [{
            name: item.name,
            icon: item,
            soldOut: "SOLD",
            detail: () => item.description + (this.owned ? "    You own it." : ""),
            price: () => (this.owned ? null : item.price),
            buy: () => this.buy(inventory)
        }];
    }
}

/**
 * Creates both stalls.
 * @param {Storage} storage - Checkpoint storage.
 * @returns {{spoon: UtensilStall, fork: UtensilStall}}
 */
export function createUtensilStalls(storage = localStorage) {
    return Object.fromEntries(Object.entries(UTENSIL_STALLS)
        .map(([id, stall]) => [id, new UtensilStall(stall.item, storage)]));
}

/**
 * What a keeper says when the shop opens: a jealous line if the player owns
 * the rival's utensil, otherwise one of their usual greetings.
 * @param {string} id - "spoon" or "fork".
 * @param {Object} stalls - From createUtensilStalls().
 * @param {Function} random - Returns a number from 0 to 1.
 * @returns {string}
 */
export function stallGreeting(id, stalls, random = Math.random) {
    const stall = UTENSIL_STALLS[id];
    const lines = stalls[stall.rival]?.owned ? stall.rivalOwned : stall.greetings;
    return lines[Math.floor(random() * lines.length) % lines.length];
}

/** @returns {string} A line the keeper of `id` shouts when the player walks up to the rival's stall. */
export function stallHeckle(id, random = Math.random) {
    const lines = UTENSIL_STALLS[id].heckles;
    return lines[Math.floor(random() * lines.length) % lines.length];
}
