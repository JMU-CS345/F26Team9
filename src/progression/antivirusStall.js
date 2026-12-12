/**
 * The Nortin Antivirus booth: the market stall nearest the town spawn, where
 * a pushy salesman sells antivirus plans. A parody, like the Peppsi machine.
 *
 * The plans do nothing. Each can be bought once, and is kept with the
 * checkpoint so it stays bought after death and in new runs. The last offer,
 * cancelling, never works.
 *
 * Icons reuse existing item PNGs (the protective wards and the cursed
 * hourglass), looked up by item ID; no new art is drawn.
 */
export const ANTIVIRUS_BRAND = "Nortin Antivirus";
export const ANTIVIRUS_STORAGE_KEY = "mageQuestAntivirus_v1";

export const ANTIVIRUS_PLANS = [
    { id: "basic", name: "Nortin Basic", price: 199, icon: "protective_ward_1",
        description: "Scans one barrel for viruses. Always finds three." },
    { id: "deluxe", name: "Nortin Deluxe", price: 499, icon: "protective_ward_2",
        description: "Protects up to five villagers. Does not protect you." },
    { id: "ultimate", name: "Nortin 360 Ultimate", price: 999, icon: "protective_ward_3",
        description: "Everything in Deluxe, plus a warning every time you breathe." }
];

/** The cancel button, which never works. */
export const ANTIVIRUS_CANCEL = { name: "Cancel Subscription", icon: "cursed_hourglass", tag: "CALL US",
    description: "Cancel any plan at any time, by phone, during business hours.",
    refusal: "Our cancellation line is closed. Please call during business hours." };

export const ANTIVIRUS_BOOTH = {
    title: ANTIVIRUS_BRAND,
    keeper: { name: "Agent Kip, Nortin Sales", type: "guard" },
    tagline: "Protecting this town since this morning",
    lines: {
        welcome: "WARNING: Your town has 3 viruses! Upgrade now!",
        bought: ["You're protected! From what? Exactly.", "Great choice! I'll put you on the mailing list.",
            "Your plan renews automatically. Forever.", "Thank you for choosing Nortin!"],
        poor: "No gold? Your wallet may be infected.",
        other: "We'd hate to see you go. So we won't let you."
    },
    // Shouted over his head when the player comes near the booth.
    popups: [
        "WARNING: 3 viruses detected near you!",
        "Your protection has EXPIRED!",
        "Click here to scan your mage!",
        "Is your spellbook secure? Probably not!",
        "Limited time offer! Act now!",
        "Your barrel is out of date!"
    ]
};

/** Which antivirus plans the player has bought. */
export class AntivirusStall {
    /**
     * @param {Storage} storage - Checkpoint storage, browser storage or a test substitute.
     */
    constructor(storage = localStorage) {
        this.storage = storage;
        this.owned = new Set();
        this.load();
    }

    load() {
        this.owned = new Set();
        try {
            const saved = JSON.parse(this.storage.getItem(ANTIVIRUS_STORAGE_KEY) ?? "[]");
            if (Array.isArray(saved)) {
                for (const id of saved) if (ANTIVIRUS_PLANS.some(plan => plan.id === id)) this.owned.add(id);
            }
        } catch (error) {
            console.warn("Could not load antivirus plans:", error);
        }
    }

    save() {
        try {
            if (this.owned.size) this.storage.setItem(ANTIVIRUS_STORAGE_KEY, JSON.stringify([...this.owned]));
            else this.storage.removeItem(ANTIVIRUS_STORAGE_KEY);
        } catch (error) {
            console.warn("Could not save antivirus plans:", error);
        }
    }

    /**
     * Buys a plan with gold.
     * @param {Inventory} inventory - The player's gold.
     * @param {string} id - Plan ID.
     * @returns {{ok: boolean, message: string}}
     */
    buy(inventory, id) {
        const plan = ANTIVIRUS_PLANS.find(entry => entry.id === id);
        if (!plan) return { ok: false, message: "That plan does not exist" };
        if (this.owned.has(id)) return { ok: false, message: "You already have " + plan.name };
        if (inventory.gold < plan.price) {
            return { ok: false, message: "Not enough gold for " + plan.name + " (need " + plan.price + ")" };
        }
        inventory.spendGold(plan.price);
        this.owned.add(id);
        this.save();
        return { ok: true, message: "Subscribed to " + plan.name + " for " + plan.price + " gold" };
    }

    /**
     * The booth's offers in the form Shop expects: each plan, then the cancel
     * button. A plan's price() is null once bought, which shows it as active.
     * @param {Inventory} inventory - The player's gold.
     * @returns {Object[]}
     */
    offers(inventory) {
        const icon = id => ({ id, symbol: "+", color: [200, 60, 50] });
        return [
            ...ANTIVIRUS_PLANS.map(plan => ({
                name: plan.name,
                icon: icon(plan.icon),
                soldOut: "ACTIVE",
                detail: () => plan.description + (this.owned.has(plan.id) ? "    Renews automatically." : ""),
                price: () => (this.owned.has(plan.id) ? null : plan.price),
                buy: () => this.buy(inventory, plan.id)
            })),
            {
                name: ANTIVIRUS_CANCEL.name,
                icon: icon(ANTIVIRUS_CANCEL.icon),
                tag: ANTIVIRUS_CANCEL.tag,
                detail: () => ANTIVIRUS_CANCEL.description,
                price: () => 0,
                buy: () => ({ ok: false, message: ANTIVIRUS_CANCEL.refusal })
            }
        ];
    }
}

/** @returns {string} A pop-up warning for the salesman to shout. */
export function antivirusPopup(random = Math.random) {
    const lines = ANTIVIRUS_BOOTH.popups;
    return lines[Math.floor(random() * lines.length) % lines.length];
}
