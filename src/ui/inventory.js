import { EXPANDED_SPELLS, EXPANDED_ITEMS, STARTING_SCHOOLS, RETIRED_ITEMS } from "../combat/expandedCatalog.js";
/**
 * Items that can be placed on G/H/J/K/L.
 * - potion: used up when pressed (see itemEffects.js).
 * - spell: cast with mana; never used up (see spellCaster.js).
 * - tool: used up when pressed, like the Fire Bomb.
 * - gear: works passively while equipped; cannot occupy a hotkey.
 * New items go at the end so developer-menu rows keep their order.
 */
const BASE_ITEMS = [
    { id: "healing_potion", name: "Healing Potion", shortName: "Heal", type: "potion", symbol: "+", color: [205, 72, 89] },
    { id: "mana_potion", name: "Mana Potion", shortName: "Mana", type: "potion", symbol: "M", color: [70, 115, 230] },
    { id: "speed_potion", name: "Speed Potion", shortName: "Speed", type: "potion", symbol: ">", color: [230, 167, 58] },
    { id: "shield_potion", name: "Shield Potion", shortName: "Shield", type: "potion", symbol: "O", color: [88, 184, 204] },
    { id: "fire_bolt", name: "Fire Bolt", shortName: "Fire", type: "spell", symbol: "F", color: [227, 112, 60] },
    { id: "ice_shard", name: "Ice Shard", shortName: "Ice", type: "spell", symbol: "I", color: [98, 182, 241] },
    { id: "lightning", name: "Lightning Zap", shortName: "Bolt", type: "spell", symbol: "L", color: [233, 215, 83] },
    { id: "heal_spell", name: "Heal Spell", shortName: "Cure", type: "spell", symbol: "H", color: [98, 202, 132] },
    { id: "fire_bomb", name: "Fire Bomb", shortName: "Bomb", type: "tool", symbol: "*", color: [196, 66, 44] },
    { id: "arcane_staff", name: "Arcane Staff", shortName: "Staff", type: "gear", symbol: "/", color: [150, 98, 214] },
    { id: "swift_boots", name: "Swift Boots", shortName: "Boots", type: "gear", symbol: "B", color: [139, 104, 70] },
    { id: "mind_spike", name: "Mind Spike", shortName: "Mind", type: "spell", symbol: "S", color: [165, 105, 230] },
    { id: "stone_shot", name: "Stone Shot", shortName: "Stone", type: "spell", symbol: "R", color: [150, 115, 80] },
    { id: "mana_charm", name: "Mana Crystal", shortName: "Charm", type: "gear", symbol: "M", color: [75, 165, 240] }
];

const schoolColor = { Fire: [227,112,60], Mind: [165,105,230], Earth: [150,115,80] };
export const ITEM_CATALOG = [...BASE_ITEMS.map(item => ({ ...item,
    school: STARTING_SCHOOLS[item.id], rarity: item.id === "mana_charm" ? 1 : 0,
    retired: RETIRED_ITEMS.includes(item.id) })),
    ...Object.entries(EXPANDED_SPELLS).map(([id, spell]) => ({ id, name: spell.name,
        shortName: spell.name.split(" ")[0], type: "spell", symbol: "*", color: schoolColor[spell.school] ?? [110,165,230],
        school: spell.school, rarity: spell.rarity, description: spell.description })),
    ...EXPANDED_ITEMS.map(item => ({ ...item, shortName: item.name.split(" ")[0],
        symbol: "*", color: item.type === "gear" ? [170,150,210] : [110,190,150] }))];

/** Most gold the player can carry. */
export const MAX_GOLD = 9999;
export const MAX_ITEMS = 99;

/** Stores owned items and assignments independently of p5 drawing code. */
export class Inventory {
    /**
     * @param {Storage} storage - Browser storage or test substitute.
     */
    constructor(storage = localStorage) {
        this.storage = storage;
        // v3: the starting kit now depends on the chosen class, so older saves are ignored.
        this.storageKey = "mageQuestInventory_v3";
        this.keys = ["g", "h", "j", "k", "l"];
        this.quantities = {};
        this.bindings = { g: null, h: null, j: null, k: null, l: null };
        this.bag = Array(Math.ceil((ITEM_CATALOG.length + 1) / 4) * 4).fill(null);
        this.equipment = Array(3).fill(null);
        this.gold = 0;
        this.school = null;

        // Empty until a class is chosen; see startNewGame().
        for (const item of ITEM_CATALOG) this.quantities[item.id] = 0;
        this.load();
    }

    /**
     * Clears everything and gives the starting kit for a new game: the chosen
     * class's spell on H, Cure on G and three healing potions on J. Everything else comes
     * from chests.
     * @param {string} spellId - The class's starting spell.
     * @returns {boolean} False if the spell ID is unknown.
     */
    startNewGame(spellId) {
        if (this.getItem(spellId)?.type !== "spell") return false;
        for (const item of ITEM_CATALOG) this.quantities[item.id] = 0;
        for (const key of this.keys) this.bindings[key] = null;
        this.bag.fill(null);
        this.equipment.fill(null);
        this.gold = 0;
        this.school = STARTING_SCHOOLS[spellId] ?? null;
        this.quantities[spellId] = 1;
        this.quantities.heal_spell = 1;
        if (spellId !== "heal_spell") this.bindings.g = "heal_spell";
        this.quantities.healing_potion = 3;
        this.bindings.h = spellId;
        this.bindings.j = "healing_potion";
        this.save();
        return true;
    }

    /** Restore exactly three potions on a first-floor retry, without replacing gear. */
    restoreFirstFloorPotions() {
        this.setQuantity("healing_potion", 3);
        if (!this.keys.includes(this.findSlot("healing_potion")) && !this.bindings.j) this.assign("healing_potion", "j");
    }

    /** @returns {Object|undefined} Catalog entry for a known item ID. */
    getItem(id) {
        return ITEM_CATALOG.find(item => item.id === id);
    }

    /** @returns {number} Number of owned copies of an item. */
    getQuantity(id) {
        return this.getItem(id) ? this.quantities[id] : 0;
    }

    /** @returns {Object[]} Catalog entries for items owned by the player. */
    ownedItems() {
        return ITEM_CATALOG.filter(item => this.quantities[item.id] > 0);
    }

    /**
     * Adds or removes copies through the developer menu.
     * Removing the last copy also removes its G/H/J/K/L assignment.
     * @param {string} id - Catalog item ID.
     * @param {number} quantity - New whole-number quantity (0 through 99).
     * @returns {boolean} True when the item ID is recognized.
     */
    setQuantity(id, quantity) {
        if (!this.getItem(id) || !Number.isFinite(quantity) || (this.getItem(id).retired && quantity>0)) return false;
        this.quantities[id] = Math.max(0, Math.min(MAX_ITEMS, Math.round(quantity)));
        const slot = this.findSlot(id);
        if (this.quantities[id] === 0 && slot) this.writeSlot(slot, null);
        if (this.quantities[id] > 0 && !slot) this.putInBag(id);
        this.save();
        return true;
    }

    /**
     * Adds copies of an item, up to the limit of 99.
     * @param {string} id - Catalog item ID.
     * @param {number} amount - Copies to add.
     * @returns {boolean} False if the item is unknown or already at the limit.
     */
    add(id, amount = 1) {
        if (!this.getItem(id) || this.quantities[id] >= MAX_ITEMS) return false;
        return this.setQuantity(id, this.quantities[id] + amount);
    }

    /**
     * Removes one copy of an item, such as a potion that was just drunk.
     * @param {string} id - Catalog item ID.
     * @returns {boolean} False if none are owned.
     */
    consume(id) {
        if (this.getQuantity(id) <= 0) return false;
        return this.setQuantity(id, this.quantities[id] - 1);
    }

    /** @returns {boolean} True if at least one copy of the item is owned. */
    has(id) {
        return this.getQuantity(id) > 0;
    }

    setGold(amount) {
        if (!Number.isFinite(amount)) return;
        this.gold = Math.max(0, Math.min(MAX_GOLD, Math.round(amount)));
        this.save();
    }

    /**
     * Adds gold, never above MAX_GOLD.
     * @param {number} amount - Gold to add; zero or negative does nothing.
     */
    addGold(amount) {
        if (!(amount > 0)) return;
        this.gold = Math.min(MAX_GOLD, this.gold + Math.round(amount*(this.goldMultiplier??1)));
        this.save();
    }

    /**
     * Takes gold away, such as when buying from the town shop.
     * @param {number} amount - Gold to spend.
     * @returns {boolean} False, and nothing is spent, if there is not enough gold.
     */
    spendGold(amount) {
        if (!(amount >= 0) || amount > this.gold) return false;
        this.gold -= Math.round(amount);
        this.save();
        return true;
    }

    /** @returns {Object|null} The item assigned to the given hotkey. */
    getAssigned(key) {
        const id = this.bindings[String(key).toLowerCase()];
        return id && this.getQuantity(id) > 0 ? this.getItem(id) : null;
    }

    /** A stack has exactly one location; quantities still track total ownership. */
    allSlots() {
        return [...this.keys, ...this.bag.map((_, i) => "bag:" + i),
            ...this.equipment.map((_, i) => "gear:" + i)];
    }

    readSlot(slot) {
        if (this.keys.includes(slot)) return this.bindings[slot];
        const [kind, index] = String(slot).split(":");
        if (kind === "bag") return this.bag[Number(index)] ?? null;
        if (kind === "gear") return this.equipment[Number(index)] ?? null;
        return null;
    }

    writeSlot(slot, id) {
        if (this.keys.includes(slot)) this.bindings[slot] = id;
        else if (slot.startsWith("bag:")) this.bag[Number(slot.slice(4))] = id;
        else if (slot.startsWith("gear:")) this.equipment[Number(slot.slice(5))] = id;
    }

    findSlot(id) {
        return id ? this.allSlots().find(slot => this.readSlot(slot) === id) : undefined;
    }

    putInBag(id) {
        const index = this.bag.indexOf(null);
        if (index >= 0) this.bag[index] = id;
    }

    bagRows() {
        // Keep empty positions stable, and reveal another row when needed.
        const last = this.bag.findLastIndex(id => id !== null);
        const usedRows = Math.max(2, Math.ceil((last + 1) / 4));
        const full = this.bag.slice(0, usedRows * 4).every(Boolean);
        return Math.min(this.bag.length / 4, usedRows + (full ? 1 : 0));
    }

    canPlace(slot, id) {
        if (!this.allSlots().includes(slot)) return false;
        if (id === null) return true;
        const item = this.getItem(id);
        if (!item || !this.has(id)) return false;
        if (this.keys.includes(slot)) return item.type !== "gear";
        if (slot.startsWith("gear:")) return item.type === "gear";
        return true;
    }

    /** Swap two slots atomically, rejecting incompatible destinations. */
    /** Whether swapSlots(from, to) would succeed, without changing anything. */
    canSwap(from, to) {
        if (!this.allSlots().includes(from) || !this.allSlots().includes(to)) return false;
        const first = this.readSlot(from), second = this.readSlot(to);
        if (!this.canPlace(to, first) || !this.canPlace(from, second)) return false;
        const nextGear = this.equipment.slice();
        if (from.startsWith("gear:")) nextGear[Number(from.slice(5))] = second;
        if (to.startsWith("gear:")) nextGear[Number(to.slice(5))] = first;
        const families = nextGear.map(id => this.getItem(id)?.family).filter(Boolean);
        return new Set(families).size === families.length;
    }

    swapSlots(from, to) {
        if (!this.canSwap(from, to)) return false;
        const first = this.readSlot(from), second = this.readSlot(to);
        this.writeSlot(from, second);
        this.writeSlot(to, first);
        this.save();
        return true;
    }

    isEquipped(id) { return this.equipment.includes(id) && this.has(id); }

    assign(id, key) {
        key = String(key).toLowerCase();
        const from = this.findSlot(id);
        return Boolean(from && this.keys.includes(key) && this.swapSlots(from, key));
    }

    /** Return an assigned stack to the first available backpack slot. */
    unassign(key) {
        key = String(key).toLowerCase();
        const index = this.bag.indexOf(null);
        return this.keys.includes(key) && index >= 0 && this.swapSlots(key, "bag:" + index);
    }

    /** Persists item counts and hotkeys without affecting either settings menu. */
    save() {
        try {
            this.storage.setItem(this.storageKey, JSON.stringify({
                quantities: this.quantities,
                bindings: this.bindings,
                bag: this.bag,
                equipment: this.equipment,
                gold: this.gold, school: this.school
            }));
        } catch (error) {
            console.warn("Could not save inventory:", error);
        }
    }

    /** Restores valid data only; old saves and unknown item IDs are ignored. */
    load() {
        try {
            const raw = this.storage.getItem(this.storageKey);
            if (!raw) return;
            const data = JSON.parse(raw);
            if (!data || typeof data !== "object") return;

            if (data.quantities && typeof data.quantities === "object") {
                for (const item of ITEM_CATALOG) {
                    const count = data.quantities[item.id];
                    this.quantities[item.id] = Number.isInteger(count) && !item.retired
                        ? Math.max(0, Math.min(MAX_ITEMS, count)) : 0;
                }
            }
            this.school = Object.values(STARTING_SCHOOLS).includes(data.school) ? data.school : null;
            if (Number.isInteger(data.gold)) {
                this.gold = Math.max(0, Math.min(MAX_GOLD, data.gold));
            }
            // Restore each valid stack once; migrate old saves without losing items.
            const alreadyPlaced = new Set();
            for (const slot of this.allSlots()) {
                const [kind, index] = slot.split(":");
                const id = this.keys.includes(slot) ? data.bindings?.[slot]
                    : kind === "bag" ? data.bag?.[index] : data.equipment?.[index];
                if (typeof id === "string" && !alreadyPlaced.has(id) && this.canPlace(slot, id)) {
                    this.writeSlot(slot, id);
                    alreadyPlaced.add(id);
                }
            }
            for (const item of this.ownedItems()) {
                if (alreadyPlaced.has(item.id)) continue;
                // Older saves granted passive bonuses simply for owning gear.
                const index = this.equipment.indexOf(null);
                if (!Array.isArray(data.equipment) && item.type === "gear" && index >= 0) {
                    this.equipment[index] = item.id;
                } else this.putInBag(item.id);
            }
        } catch (error) {
            console.warn("Could not load inventory:", error);
        }
    }
}
