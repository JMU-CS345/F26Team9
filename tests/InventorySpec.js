import { Player, PlayerStats } from "../src/entities/player.js";
import { ITEM_CATALOG, Inventory } from "../src/ui/inventory.js";
import { InventoryMenu } from "../src/ui/inventoryMenu.js";
import { DeveloperMenu } from "../src/ui/developerMenu.js";

/** Jasmine unit tests for TAB-key inventory and developer item counts. */
describe("Inventory item counts and hotkeys", function () {
    function storage() {
        const saved = {};
        return {
            getItem: key => Object.prototype.hasOwnProperty.call(saved, key) ? saved[key] : null,
            setItem: (key, value) => { saved[key] = value; }
        };
    }

    // A few items to test hotkeys with; real games start from startNewGame().
    function stocked(disk = storage()) {
        const inv = new Inventory(disk);
        inv.setQuantity("mana_potion", 2);
        inv.setQuantity("fire_bolt", 1);
        inv.setQuantity("mind_split", 1);
        return inv;
    }

    it("starts empty until a class is chosen", function () {
        const inv = new Inventory(storage());
        expect(inv.ownedItems().length).toBe(0);
        expect(inv.gold).toBe(0);
    });

    it("starts a new game with Cure on G, the class spell on H and three healing potions on J", function () {
        const inv = stocked();
        inv.addGold(50);
        expect(inv.startNewGame("stone_shot")).toBe(true);
        expect(inv.ownedItems().map(item => item.id).sort()).toEqual(["heal_spell", "healing_potion", "stone_shot"]);
        expect(inv.getQuantity("healing_potion")).toBe(3);
        expect(inv.getAssigned("h").id).toBe("stone_shot");
        expect(inv.getAssigned("g").id).toBe("heal_spell");
        expect(inv.getAssigned("j").id).toBe("healing_potion");
        expect(inv.getAssigned("k")).toBe(null);
        expect(inv.gold).toBe(0);
    });

    it("gives every class a starting spell that exists", function () {
        for (const wizardClass of Object.keys(PlayerStats.CLASSES)) {
            const inv = new Inventory(storage());
            const spell = PlayerStats.CLASSES[wizardClass].spell;
            expect(inv.startNewGame(spell)).toBe(true);
            expect(inv.getAssigned("h").type).toBe("spell");
        }
        expect(new Inventory(storage()).startNewGame("not_a_spell")).toBe(false);
    });

    it("assigns an owned potion to H", function () {
        const inv = stocked();
        expect(inv.assign("mana_potion", "h")).toBe(true);
        expect(inv.getAssigned("h").id).toBe("mana_potion");
    });

    it("assigns a spell to a different hotkey", function () {
        const inv = stocked();
        inv.assign("fire_bolt", "l");
        expect(inv.getAssigned("l").name).toBe("Fire Bolt");
    });

    it("rejects hotkeys outside G/H/J/K/L", function () {
        const inv = stocked();
        expect(inv.assign("fire_bolt", "x")).toBe(false);
        expect(inv.getAssigned("x")).toBe(null);
    });

    it("rejects items not owned or not in catalog", function () {
        const inv = stocked();
        expect(inv.assign("shield_potion", "h")).toBe(false);
        expect(inv.assign("imaginary_spell", "h")).toBe(false);
    });

    it("moves an item when assigned to another key", function () {
        const inv = stocked();
        inv.assign("fire_bolt", "h");
        inv.assign("fire_bolt", "l");
        expect(inv.getAssigned("h")).toBe(null);
        expect(inv.getAssigned("l").id).toBe("fire_bolt");
    });

    it("replaces an existing binding but leaves both items owned", function () {
        const inv = stocked();
        inv.assign("fire_bolt", "h");
        inv.assign("mind_split", "h");
        expect(inv.getAssigned("h").id).toBe("mind_split");
        expect(inv.getQuantity("fire_bolt")).toBe(1);
    });

    it("unassigns a hotkey without removing the owned item", function () {
        const inv = stocked();
        inv.assign("fire_bolt", "h");
        inv.unassign("h");
        expect(inv.getAssigned("h")).toBe(null);
        expect(inv.getQuantity("fire_bolt")).toBe(1);
    });

    it("removes hotkey binding when the last owned copy is removed", function () {
        const inv = stocked();
        inv.assign("fire_bolt", "l");
        inv.setQuantity("fire_bolt", 0);
        expect(inv.getAssigned("l")).toBe(null);
        expect(inv.ownedItems().length).toBe(2);
    });

    it("clamps developer item quantities to 0–99", function () {
        const inv = stocked();
        inv.setQuantity("lightning", 200);
        expect(inv.getQuantity("lightning")).toBe(99);
        inv.setQuantity("lightning", -3);
        expect(inv.getQuantity("lightning")).toBe(0);
    });

    it("rejects invalid quantity and item values", function () {
        const inv = stocked();
        expect(inv.setQuantity("unknown", 3)).toBe(false);
        expect(inv.setQuantity("mana_potion", NaN)).toBe(false);
        expect(inv.getQuantity("mana_potion")).toBe(2);
    });

    it("persists item quantities and bindings after a refresh", function () {
        const disk = storage();
        const first = new Inventory(disk);
        first.setQuantity("lightning", 4);
        first.assign("lightning", "j");
        const second = new Inventory(disk);
        expect(second.getQuantity("lightning")).toBe(4);
        expect(second.getAssigned("j").id).toBe("lightning");
    });

    it("preserves an empty inventory after a refresh", function () {
        const disk = storage();
        const first = new Inventory(disk);
        for (const item of ITEM_CATALOG) first.setQuantity(item.id, 0);
        const second = new Inventory(disk);
        expect(second.ownedItems().length).toBe(0);
    });

    it("ignores malformed and duplicate bindings loaded from storage", function () {
        const disk = storage();
        disk.setItem("mageQuestInventory_v3", JSON.stringify({
            quantities: {fire_bolt: 1, mana_potion: 5},
            bindings: {h: "fire_bolt", j: "fire_bolt", k: "nonexistent", l: "mana_potion"}
        }));
        const inv = new Inventory(disk);
        expect(inv.getAssigned("h").id).toBe("fire_bolt");
        expect(inv.getAssigned("j")).toBe(null);
        expect(inv.getAssigned("k")).toBe(null);
        expect(inv.getAssigned("l").id).toBe("mana_potion");
    });
});

describe("TAB menu WASD and Space assignment flow", function () {
    function fixture() {
        const data = {};
        const storage = { getItem: key => data[key] || null,
                          setItem: (key, value) => { data[key] = value; } };
        const inventory = new Inventory(storage);
        inventory.setQuantity("healing_potion", 2);
        inventory.setQuantity("mana_potion", 2);
        inventory.setQuantity("fire_bolt", 1);
        const menu = new InventoryMenu(inventory, { getTextSize: () => 18 });
        menu.toggle();
        return { inventory, menu, storage };
    }

    it("opens on the inventory row", function () {
        const { menu } = fixture();
        expect(menu.isOpen).toBe(true);
        expect(menu.row).toBe(1);
        expect(menu.inventoryIndex).toBe(0);
    });

    it("selects and deselects an item using Space", function () {
        const { menu } = fixture();
        menu.handleSpace();
        expect(menu.selectedItemId).toBe("healing_potion");
        menu.handleSpace();
        expect(menu.selectedItemId).toBe(null);
    });

    it("assigns an item by selecting, moving up, then pressing Space", function () {
        const { menu, inventory } = fixture();
        menu.handleSpace();
        menu.handleInput("w");
        menu.handleInput("d");
        menu.handleInput("d");
        menu.handleSpace();
        expect(inventory.getAssigned("j").id).toBe("healing_potion");
        expect(menu.selectedItemId).toBe(null);
    });

    it("picks up a hotkey item without removing it until placed", function () {
        const { menu, inventory } = fixture();
        inventory.assign("healing_potion", "g");
        menu.handleInput("w");
        menu.handleSpace();
        expect(inventory.getAssigned("g").id).toBe("healing_potion");
        expect(menu.selectedItemId).toBe("healing_potion");
        menu.handleInput("s");
        menu.handleSpace();
        expect(inventory.getAssigned("g")).toBe(null);
        expect(inventory.readSlot("bag:0")).toBe("healing_potion");
        expect(inventory.getQuantity("healing_potion")).toBe(2);
    });

    it("pressing Space twice on the same hotkey cancels without clearing it", function () {
        const { menu, inventory } = fixture();
        inventory.assign("healing_potion", "g");
        menu.handleInput("w");
        menu.handleSpace();
        menu.handleSpace();
        expect(inventory.getAssigned("g").id).toBe("healing_potion");
        expect(menu.selectedItemId).toBe(null);
    });

    it("moves through four inventory slots using A/D", function () {
        const { menu } = fixture();
        menu.handleInput("d");
        menu.handleInput("d");
        expect(menu.inventoryIndex).toBe(2);
        menu.handleInput("a");
        expect(menu.inventoryIndex).toBe(1);
    });

    it("adds rows and preserves the column when moving vertically", function () {
        const { menu, inventory } = fixture();
        inventory.setQuantity("speed_potion", 1);
        inventory.setQuantity("shield_potion", 1);
        inventory.setQuantity("lightning", 1);
        menu.handleInput("d");
        menu.handleInput("s");
        expect(menu.inventoryIndex).toBe(5);
        expect(inventory.bagRows()).toBe(2);
        menu.handleInput("w");
        expect(menu.inventoryIndex).toBe(1);
        menu.handleInput("w");
        expect(menu.hotkeyIndex).toBe(1);
        menu.handleInput("s");
        expect(menu.inventoryIndex).toBe(1);
    });

    it("swaps occupied backpack slots and preserves the layout after reload", function () {
        const { menu, inventory, storage } = fixture();
        menu.handleSpace();
        menu.handleInput("d");
        menu.handleSpace();
        expect(inventory.readSlot("bag:0")).toBe("mana_potion");
        expect(inventory.readSlot("bag:1")).toBe("healing_potion");
        expect(new Inventory(storage).readSlot("bag:1")).toBe("healing_potion");
    });

    it("moves stacks to hotkeys and swaps the previous item back into the backpack", function () {
        const { inventory } = fixture();
        inventory.assign("healing_potion", "h");
        expect(inventory.readSlot("bag:0")).toBe(null);
        inventory.assign("mana_potion", "h");
        expect(inventory.readSlot("bag:1")).toBe("healing_potion");
        expect(inventory.getAssigned("h").id).toBe("mana_potion");
        expect(inventory.getQuantity("mana_potion")).toBe(2);
    });

    it("enforces equipment restrictions and preserves equipped items across reloads", function () {
        const { inventory, storage } = fixture();
        inventory.add("arcane_ring");
        const slot = inventory.findSlot("arcane_ring");
        expect(inventory.assign("arcane_ring", "h")).toBe(false);
        expect(inventory.swapSlots("bag:2", "gear:0")).toBe(false);
        expect(inventory.swapSlots(slot, "gear:0")).toBe(true);
        expect(inventory.isEquipped("arcane_ring")).toBe(true);
        expect(inventory.readSlot(slot)).toBe(null);
        const restored = new Inventory(storage);
        expect(restored.isEquipped("arcane_ring")).toBe(true);
        restored.setQuantity("arcane_ring", 0);
        expect(restored.readSlot("gear:0")).toBe(null);
    });

    it("navigates to the equipment column and equips a selected gear item", function () {
        const { menu, inventory } = fixture();
        inventory.add("swift_boots");
        for (let i = 0; i < 3; i++) menu.handleInput("d");
        menu.handleSpace();
        menu.handleInput("d");
        expect(menu.inEquipment).toBe(true);
        menu.handleSpace();
        expect(inventory.isEquipped("swift_boots")).toBe(true);
        expect(inventory.readSlot("bag:3")).toBe(null);
    });

    it("migrates old saves without losing gear or creating duplicate slots", function () {
        const { storage } = fixture();
        storage.setItem("mageQuestInventory_v3", JSON.stringify({ quantities: { arcane_ring: 1, fire_bolt: 1 },
            bindings: { h: "arcane_ring", j: "fire_bolt" } }));
        const restored = new Inventory(storage);
        expect(restored.getAssigned("h")).toBe(null);
        expect(restored.isEquipped("arcane_ring")).toBe(true);
        expect(restored.getAssigned("j").id).toBe("fire_bolt");
        expect(restored.bag.every(id => id === null)).toBe(true);
    });

    it("does not select an empty inventory slot", function () {
        const { menu, inventory } = fixture();
        for (const item of ITEM_CATALOG) inventory.setQuantity(item.id, 0);
        menu.handleSpace();
        expect(menu.selectedItemId).toBe(null);
    });

    it("discards the pending choice when TAB closes", function () {
        const { menu } = fixture();
        menu.handleSpace();
        menu.toggle();
        expect(menu.isOpen).toBe(false);
        expect(menu.selectedItemId).toBe(null);
    });

    it("ignores navigation when the TAB menu is closed", function () {
        const { menu } = fixture();
        menu.toggle();
        menu.handleInput("d");
        menu.handleSpace();
        expect(menu.inventoryIndex).toBe(0);
        expect(menu.selectedItemId).toBe(null);
    });
});

describe("Developer menu inventory testing controls", function () {
    function setupDev() {
        const data = {};
        const storage = { getItem: k => data[k] || null, setItem: (k,v) => { data[k] = v; } };
        const inventory = new Inventory(storage);
        inventory.setQuantity("healing_potion", 2);
        const player = new Player(100,100);
        const menu = new DeveloperMenu(player, { getTextSize: () => 18 }, storage, inventory);
        menu.toggle();
        menu.handleInput("arrowdown");
        menu.handleInput("arrowdown");
        menu.handleInput("enter");
        return { menu, inventory, storage, player };
    }

    it("shows inventory counts after the developer settings", function () {
        const { menu } = setupDev();
        expect(menu.selectedSetting).toBe(menu.settings.length);
    });

    it("increases and decreases potion counts with right/left arrows", function () {
        const { menu, inventory } = setupDev();
        menu.handleInput("arrowright");
        expect(inventory.getQuantity("healing_potion")).toBe(3);
        menu.handleInput("arrowleft");
        expect(inventory.getQuantity("healing_potion")).toBe(2);
    });

    it("adds a previously unowned spell", function () {
        const { menu, inventory } = setupDev();
        for (let i = 0; i < 6; i++) menu.handleInput("arrowdown");
        menu.handleInput("arrowright");
        expect(inventory.getQuantity("lightning")).toBe(1);
    });

    it("removing a spell in dev menu clears its existing hotkey", function () {
        const { menu, inventory } = setupDev();
        inventory.assign("healing_potion", "h");
        menu.handleInput("arrowleft");
        menu.handleInput("arrowleft");
        expect(inventory.getAssigned("h")).toBe(null);
    });

    it("keeps developer movement settings unchanged when modifying inventory", function () {
        const { menu, player } = setupDev();
        menu.handleInput("arrowright");
        expect(player.speed).toBe(2);
        expect(player.acceleration).toBe(0.75);
    });
});

describe("TAB menu mouse drag and drop", function () {
    let saved;
    beforeEach(function () {
        saved = { width: window.width, height: window.height };
        window.width = 1280;
        window.height = 800;
    });
    afterEach(function () {
        window.width = saved.width;
        window.height = saved.height;
    });

    function fixture() {
        const data = {};
        const storage = { getItem: key => data[key] || null, setItem: (key, value) => { data[key] = value; } };
        const inventory = new Inventory(storage);
        inventory.setQuantity("healing_potion", 2);
        inventory.setQuantity("mana_charm", 1);
        const menu = new InventoryMenu(inventory, {});
        menu.toggle();
        return { inventory, menu };
    }
    const center = (menu, slot) => {
        const s = menu.layout().slots.find(s => s.slot === slot);
        return [s.x + InventoryMenu.SLOT_W / 2, s.y + InventoryMenu.SLOT_H / 2];
    };
    const drag = (menu, from, to) => {
        const [fx, fy] = center(menu, from), [tx, ty] = center(menu, to);
        menu.press(fx, fy);
        menu.dragTo(fx + 20, fy + 20);
        menu.release(tx, ty);
    };

    it("drags a potion from the backpack onto a hotkey", function () {
        const { inventory, menu } = fixture();
        const from = inventory.findSlot("healing_potion");
        drag(menu, from, "k");
        expect(inventory.readSlot("k")).toBe("healing_potion");
        expect(menu.focusedSlot()).toBe("k");
    });

    it("refuses to drop gear on the hotbar and keeps it where it was", function () {
        const { inventory, menu } = fixture();
        const from = inventory.findSlot("mana_charm");
        drag(menu, from, "k");
        expect(inventory.readSlot(from)).toBe("mana_charm");
        expect(inventory.readSlot("k")).toBe(null);
        expect(menu.message).toContain("cannot");
        expect(inventory.canSwap(from, "gear:0")).toBe(true);
        drag(menu, from, "gear:0");
        expect(inventory.readSlot("gear:0")).toBe("mana_charm");
    });

    it("treats a press and release without moving as a click", function () {
        const { inventory, menu } = fixture();
        const from = inventory.findSlot("healing_potion");
        const [x, y] = center(menu, from);
        menu.press(x, y);
        menu.release(x, y);
        expect(menu.selectedSlot).toBe(from);
        const [kx, ky] = center(menu, "k");
        menu.press(kx, ky);
        menu.release(kx, ky);
        expect(inventory.readSlot("k")).toBe("healing_potion");
    });

    it("closes from the Close button", function () {
        const { menu } = fixture();
        const b = menu.layout().back;
        expect(menu.press(b.x + 5, b.y + 5)).toBe("close");
    });
});
