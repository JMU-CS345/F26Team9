import { UI, pixelBox, pixelPanel, selectionArrow, fitMenu, instructionBox, menuPoint, inRect } from "./pixelUI.js";
import { drawItemIcon } from "./itemIcons.js";
import { itemDetails, itemFacts, itemTypeLabel } from "./itemInfo.js";

/** TAB menu: hotbar above the backpack, passive equipment on the right. */
export class InventoryMenu {
    constructor(inventory, menu) {
        this.inventory = inventory;
        this.menu = menu;
        this.isOpen = false;
        this.row = 1; // 0: hotbar, 1+: backpack rows
        this.hotkeyIndex = 0;
        this.inventoryIndex = 0;
        this.equipmentIndex = 0;
        this.inEquipment = false;
        this.selectedItemId = null;
        this.selectedSlot = null;
        this.message = "";
        this.deleteSlot = null;
    }

    toggle() {
        this.isOpen = !this.isOpen;
        if (this.isOpen) {
            this.row = 1;
            this.inventoryIndex = 0;
            this.hotkeyIndex = 0;
            this.equipmentIndex = 0;
            this.inEquipment = false;
        }
        this.clearSelection();
    }

    clearSelection() {
        this.selectedItemId = null;
        this.selectedSlot = null;
        this.message = "";
        this.deleteSlot = null;
    }

    focusedSlot() {
        if (this.inEquipment) return "gear:" + this.equipmentIndex;
        if (this.row === 0) return this.inventory.keys[this.hotkeyIndex];
        return "bag:" + this.inventoryIndex;
    }

    handleInput(key, guide = null) {
        if (!this.isOpen || guide?.complete) return;
        if (key === "y" && !guide) {
            const slot = this.focusedSlot();
            const id = this.inventory.readSlot(slot);
            if (!id) return;
            if (this.deleteSlot === slot && this.deleteId === id) {
                this.inventory.setQuantity(id, 0);
                this.clearSelection();
                this.row = Math.min(this.row, this.inventory.bagRows());
                this.inventoryIndex = Math.min(this.inventoryIndex, this.inventory.bagRows() * 4 - 1);
            } else {
                this.clearSelection();
                this.deleteSlot = slot;
                this.deleteId = id;
                this.message = `Press Y again to delete ${this.inventory.getQuantity(id)} × ${this.inventory.getItem(id).name}`;
            }
            return;
        }
        if (this.deleteSlot) this.clearSelection();
        if (this.inEquipment) {
            if (key === "w") this.equipmentIndex = Math.max(0, this.equipmentIndex - 1);
            if (key === "s") this.equipmentIndex = Math.min(2, this.equipmentIndex + 1);
            if (key === "a") {
                this.inEquipment = false;
                this.row = Math.min(this.row, this.inventory.bagRows());
                this.inventoryIndex = Math.min(this.inventoryIndex, this.inventory.bagRows() * 4 - 1);
            }
            return;
        }
        const rows = this.inventory.bagRows();
        const column = this.row === 0 ? this.hotkeyIndex : this.inventoryIndex % 4;
        if (key === "w" || key === "s") {
            this.row = Math.max(0, Math.min(rows, this.row + (key === "w" ? -1 : 1)));
            if (this.row === 0) this.hotkeyIndex = column;
            else this.inventoryIndex = (this.row - 1) * 4 + Math.min(3, column);
        } else if (key === "d" && column === (this.row === 0 ? this.inventory.keys.length - 1 : 3)) {
            this.inEquipment = true;
            this.equipmentIndex = Math.min(2, this.row);
        } else if (key === "a" || key === "d") {
            const next = Math.max(0, Math.min(this.row === 0 ? this.inventory.keys.length - 1 : 3, column + (key === "d" ? 1 : -1)));
            if (this.row === 0) this.hotkeyIndex = next;
            else this.inventoryIndex = (this.row - 1) * 4 + next;
        }
    }

    /** Only the required source or destination is highlighted and actionable. */
    guidedSlot(guide) {
        if (!guide || guide.complete) return null;
        return this.selectedSlot ? guide.destination : guide.source;
    }

    guideMessage(guide) {
        if (guide.complete) return "Done! Press TAB to close inventory.";
        const action = this.selectedSlot
            ? `WASD to green ${guide.label}. SPACE to place.`
            : `WASD to green ${guide.item}. SPACE to pick up.`;
        return `Step ${guide.step}/2: ${action} TAB locked.`;
    }

    /** Pick up a stack, then swap or move it with a second Space press. */
    handleSpace(guide = null) {
        if (!this.isOpen || guide?.complete) return;
        if (this.deleteSlot) this.clearSelection();
        const slot = this.focusedSlot();
        // Navigation is allowed, but only the green slot accepts Space.
        if (guide && slot !== this.guidedSlot(guide)) return;
        const id = this.inventory.readSlot(slot);
        if (!this.selectedSlot) {
            if (id) {
                this.selectedSlot = slot;
                this.selectedItemId = id;
            }
            return;
        }
        if (this.inventory.readSlot(this.selectedSlot) !== this.selectedItemId) {
            this.clearSelection();
            return;
        }
        if (slot === this.selectedSlot || this.inventory.swapSlots(this.selectedSlot, slot)) {
            this.clearSelection();
            this.row = Math.min(this.row, this.inventory.bagRows());
            this.inventoryIndex = Math.min(this.inventoryIndex, this.inventory.bagRows() * 4 - 1);
        } else this.message = "That item cannot go in this slot";
    }

    /**
     * Draws a single 94 x 90 slot and its keyboard highlight.
     * @param {number} x - Left edge.
     * @param {number} y - Top edge.
     * @param {Object|null} item - Item shown in the slot.
     * @param {string} label - G/H/J/K/L or numbered inventory slot.
     * @param {boolean} active - Whether keyboard focus is here.
     * @param {boolean} picked - Whether item is currently held for assignment.
     */
    drawSlot(x, y, item, label, active, picked, guided = false) {
        pixelBox(x, y, 94, 90, !guided && (active || picked), 6, guided ? "#bce5b5" : UI.button);
        if (active || picked) {
            push(); noFill(); stroke(guided ? "#477849" : "#ffe079"); strokeWeight(3);
            rect(x + 5, y + 5, 84, 80); pop();
        }
        if (active) selectionArrow(x + 47, y - 5);

        noStroke();
        fill(guided ? 30 : 230);
        textAlign(CENTER, CENTER);
        textSize(14);
        text(label.toUpperCase(), x + 47, y + 12);

        if (item) {
            drawItemIcon(item, x + 31, y + 24, 32);
            fill(guided ? 30 : 255);
            textSize(12);
            text(item.shortName, x + 47, y + 67);
            // Only items consumed on use display a stack count.
            if (item.type === "potion" || item.type === "tool") {
                fill(guided ? 30 : 230);
                textSize(10);
                text("x" + this.inventory.getQuantity(item.id), x + 83, y + 48);
            }
        } else {
            fill(guided ? 60 : 160);
            textSize(25);
            text("-", x + 47, y + 50);
        }
    }

    /**
     * Draws the description section: the focused item's icon, name, type, what
     * it does, and how it is used.
     * @param {Object|null} item - Item under the keyboard highlight.
     * @param {number} x - Left edge.
     * @param {number} y - Top edge.
     * @param {number} w - Width.
     * @param {number} h - Height.
     */
    drawDescription(item, x, y, w, h) {
        push();
        pixelBox(x, y, w, h, false, 4, UI.inner);
        noStroke();
        if (!item) {
            fill(160);
            textAlign(CENTER, CENTER);
            textSize(14);
            text("Move to an item to see what it does", x + w / 2, y + h / 2);
            pop();
            return;
        }
        drawItemIcon(item, x + 14, y + (h - 48) / 2, 48);

        const textX = x + 78;
        fill(255);
        textAlign(LEFT, TOP);
        textSize(16);
        text(item.name, textX, y + 10);
        fill(...item.color);
        textAlign(RIGHT, TOP);
        textSize(12);
        text(itemTypeLabel(item).toUpperCase(), x + w - 12, y + 12);

        fill(225);
        textAlign(LEFT, TOP);
        textSize(13);
        text(itemDetails(item), textX, y + 32, w - 78 - 12, 36);

        fill(235, 200, 110);
        textSize(12);
        text(itemFacts(item).join("   \u00b7   "), textX, y + h - 20);
        pop();
    }

    /** Panel size, the visible backpack rows and every slot's top-left corner. */
    layout(guide = null) {
        const totalRows = this.inventory.bagRows();
        const rows = Math.min(4, totalRows);
        const firstRow = Math.max(0, Math.min(totalRows - rows, this.row - rows));
        const panelWidth = 788;
        const panelHeight = Math.max(guide ? 670 : 560, 350 + rows * 108 + (guide ? 70 : 0));
        const left = width / 2 - panelWidth / 2;
        const top = height / 2 - panelHeight / 2;
        const startX = left + 22, gap = 18;
        const hotbarY = top + 78, inventoryY = top + 210;
        const gearX = left + 656;
        const slots = [];
        this.inventory.keys.forEach((key, i) =>
            slots.push({ slot: key, x: startX + i * (94 + gap), y: hotbarY, row: 0, index: i }));
        for (let i = 0; i < rows * 4; i++) {
            const index = firstRow * 4 + i;
            slots.push({ slot: "bag:" + index, x: startX + (i % 4) * (94 + gap),
                y: inventoryY + Math.floor(i / 4) * 108, row: Math.floor(index / 4) + 1, index });
        }
        for (let i = 0; i < 3; i++) slots.push({ slot: "gear:" + i, x: gearX, y: hotbarY + i * 108, gear: true, index: i });
        return { rows, firstRow, panelWidth, panelHeight, left, top, startX, hotbarY, inventoryY, gearX, slots };
    }

    /** Moves the highlight onto a slot from layout(). */
    focus(s) {
        if (this.deleteSlot) this.clearSelection();
        this.inEquipment = Boolean(s.gear);
        if (s.gear) this.equipmentIndex = s.index;
        else if (s.row === 0) { this.row = 0; this.hotkeyIndex = s.index; }
        else { this.row = s.row; this.inventoryIndex = s.index; }
    }

    /**
     * Clicking a slot moves the highlight there and acts like Space: the first
     * click picks an item up, a second click places or swaps it.
     */
    handleClick(mx, my, guide = null) {
        if (!this.isOpen || guide?.complete) return;
        const l = this.layout(guide);
        const p = menuPoint(mx, my, l.panelWidth, l.panelHeight);
        const hit = l.slots.find(s => inRect(p, s.x, s.y, 94, 90));
        if (!hit) return;
        this.focus(hit);
        this.handleSpace(guide);
    }

    /** Draws the layout from the provided sketch, centered on the canvas. */
    display(guide = null) {
        if (!this.isOpen) return;
        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);

        const { rows, firstRow, panelWidth, panelHeight, left, top, startX, hotbarY, inventoryY, gearX } = this.layout(guide);
        fitMenu(panelWidth, panelHeight);
        pixelPanel(left, top, panelWidth, panelHeight);

        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(Math.min(this.menu.getTextSize() + 7, 30));
        text("Inventory", width / 2, top + 27);
        textSize(14);
        fill(UI.edge);
        textAlign(RIGHT, CENTER);
        text("Gold: " + this.inventory.gold, left + panelWidth - 18, top + 27);

        const gap = 18;
        const draw = (slot, x, y, label) => {
            const item = this.inventory.getItem(this.inventory.readSlot(slot));
            this.drawSlot(x, y, item, label, this.focusedSlot() === slot,
                this.selectedSlot === slot, this.guidedSlot(guide) === slot);
        };
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(17);
        text("HOTBAR", startX + 271, hotbarY - 25);
        text("EQUIPMENT", gearX + 47, hotbarY - 25);
        for (let i = 0; i < this.inventory.keys.length; i++) {
            const key = this.inventory.keys[i];
            draw(key, startX + i * (94 + gap), hotbarY, key);
        }
        fill(255);
        textSize(17);
        text("INVENTORY", startX + 215, inventoryY - 25);
        for (let i = 0; i < rows * 4; i++) {
            const index = firstRow * 4 + i;
            draw("bag:" + index, startX + (i % 4) * (94 + gap),
                inventoryY + Math.floor(i / 4) * 108, String(index + 1));
        }
        for (let i = 0; i < 3; i++) draw("gear:" + i, gearX, hotbarY + i * 108, "E" + (i + 1));

        const focused = this.inventory.getItem(this.inventory.readSlot(this.focusedSlot()));
        const selected = this.inventory.getItem(this.selectedItemId);
        const descriptionY = top + panelHeight - (guide ? 245 : 145);
        this.drawDescription(focused || null, left + 18, descriptionY, panelWidth - 36, 92);
        if (guide) {
            instructionBox(this.guideMessage(guide), width / 2, top + panelHeight - 18,
                panelWidth - 36, Math.max(18, this.menu.getTextSize() + 2));
        } else {
            fill(255);
            textAlign(CENTER, CENTER);
            textSize(13);
            text(this.message || (selected ? "Selected: " + selected.shortName + " — Space to place or swap"
                : "Space/click: pick up an item    WASD: move    Y: delete"), width / 2, descriptionY + 108);
            fill(UI.muted);
            text("TAB: Close    Gear only in equipment; spells and consumables in hotbar", width / 2, descriptionY + 129);
        }
        pop();
    }
}
