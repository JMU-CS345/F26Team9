import { UI, pixelBox, pixelPanel, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { fitText } from "./textScale.js";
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
        // First backpack row in view; the wheel scrolls it, moving keeps the highlight in view.
        this.firstRow = 0;
        this.hoverPoint = null;
        // Mouse drag in progress: {slot, id, x, y, active}, or null.
        this.drag = null;
    }

    toggle() {
        this.isOpen = !this.isOpen;
        if (this.isOpen) {
            this.row = 1;
            this.inventoryIndex = 0;
            this.hotkeyIndex = 0;
            this.equipmentIndex = 0;
            this.inEquipment = false;
            this.firstRow = 0;
        }
        this.drag = null;
        this.clearSelection();
    }

    /** Scrolls the backpack so the highlighted row is visible. */
    keepVisible() {
        const total = this.inventory.bagRows();
        const visible = Math.min(InventoryMenu.VISIBLE_ROWS, total);
        if (!this.inEquipment && this.row > 0) {
            const bagRow = this.row - 1;
            if (bagRow < this.firstRow) this.firstRow = bagRow;
            if (bagRow >= this.firstRow + visible) this.firstRow = bagRow - visible + 1;
        }
        this.firstRow = Math.max(0, Math.min(total - visible, this.firstRow));
    }

    /** Mouse wheel: scrolls the backpack one row per notch. */
    scroll(deltaY) {
        if (!this.isOpen || !deltaY) return;
        const total = this.inventory.bagRows();
        const visible = Math.min(InventoryMenu.VISIBLE_ROWS, total);
        this.firstRow = Math.max(0, Math.min(total - visible, this.firstRow + Math.sign(deltaY)));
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
        this.moveFocus(key, guide);
        if (this.isOpen) this.keepVisible();
    }

    moveFocus(key, guide = null) {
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

    // ------------------------------------------------------------ layout

    static W = 900;
    static H = 580;
    static SLOT_W = 88;
    static SLOT_H = 84;
    static PITCH_X = 100;
    static PITCH_Y = 96;
    static VISIBLE_ROWS = 3;
    static RARITIES = [["Common", [200, 190, 215]], ["Uncommon", [130, 205, 125]],
        ["Rare", [110, 165, 245]], ["Legendary", [235, 200, 110]]];

    /**
     * The panel, the visible backpack rows and every slot's top-left corner.
     * Slots are SLOT_W x SLOT_H; the gear column lines up under the L key.
     */
    layout(guide = null) {
        const C = InventoryMenu;
        const totalRows = this.inventory.bagRows();
        const rows = Math.min(C.VISIBLE_ROWS, totalRows);
        const firstRow = Math.max(0, Math.min(totalRows - rows, this.firstRow));
        const panelWidth = C.W, panelHeight = C.H;
        const left = width / 2 - panelWidth / 2;
        const top = height / 2 - panelHeight / 2;
        const startX = left + 28;
        const hotbarY = top + 106, inventoryY = top + 232;
        const gearX = startX + 4 * C.PITCH_X;
        const slots = [];
        this.inventory.keys.forEach((key, i) =>
            slots.push({ slot: key, x: startX + i * C.PITCH_X, y: hotbarY, row: 0, index: i }));
        for (let i = 0; i < rows * 4; i++) {
            const index = firstRow * 4 + i;
            slots.push({ slot: "bag:" + index, x: startX + (i % 4) * C.PITCH_X,
                y: inventoryY + Math.floor(i / 4) * C.PITCH_Y, row: Math.floor(index / 4) + 1, index });
        }
        for (let i = 0; i < 3; i++) slots.push({ slot: "gear:" + i, x: gearX, y: inventoryY + i * C.PITCH_Y, gear: true, index: i });
        const details = { x: left + 548, y: top + 84, w: panelWidth - 548 - 28, h: 426 };
        const back = { x: left + 24, y: top + panelHeight - 54, w: 124, h: 34 };
        return { rows, totalRows, firstRow, panelWidth, panelHeight, left, top, startX, hotbarY,
            inventoryY, gearX, slots, details, back };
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
     * @returns {string|undefined} "close" when the Close button was clicked.
     */
    handleClick(mx, my, guide = null) {
        if (!this.isOpen || guide?.complete) return;
        const l = this.layout(guide);
        const p = menuPoint(mx, my, l.panelWidth, l.panelHeight);
        if (inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) return "close";
        const hit = l.slots.find(s => inRect(p, s.x, s.y, InventoryMenu.SLOT_W, InventoryMenu.SLOT_H));
        if (!hit) return;
        this.focus(hit);
        this.handleSpace(guide);
        this.keepVisible();
    }

    /** @returns {Object|undefined} The layout slot under a menu-space point. */
    slotAt(l, p) {
        return l.slots.find(s => inRect(p, s.x, s.y, InventoryMenu.SLOT_W, InventoryMenu.SLOT_H));
    }

    /** Whether the tutorial (if any) lets an item go from one slot to another. */
    guideAllows(guide, from, to) {
        return !guide || (from === guide.source && to === guide.destination);
    }

    /**
     * Mouse button down: starts a possible drag from the slot under the
     * cursor. Nothing changes until the mouse moves or is released.
     * @returns {string|undefined} "close" when the Close button was pressed.
     */
    press(mx, my, guide = null) {
        this.drag = null;
        if (!this.isOpen || guide?.complete) return;
        const l = this.layout(guide);
        const p = menuPoint(mx, my, l.panelWidth, l.panelHeight);
        if (inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) return "close";
        const hit = this.slotAt(l, p);
        if (hit) this.drag = { hit, slot: hit.slot, id: this.inventory.readSlot(hit.slot), x: p.x, y: p.y, active: false };
    }

    /** Mouse moved with the button held: lifts the item once it has moved a few pixels. */
    dragTo(mx, my, guide = null) {
        const d = this.drag;
        if (!this.isOpen || !d || !d.id || d.active) return;
        const l = this.layout(guide);
        const p = menuPoint(mx, my, l.panelWidth, l.panelHeight);
        if (Math.hypot(p.x - d.x, p.y - d.y) < 6) return;
        d.active = true;
        this.clearSelection();
        this.focus(d.hit);
    }

    /**
     * Mouse button up. After a drag, drops the item on the slot under the
     * cursor, swapping with whatever is there. Without a drag it acts as a
     * click: pick up, or place what is already held.
     */
    release(mx, my, guide = null) {
        const d = this.drag;
        this.drag = null;
        if (!this.isOpen || !d || guide?.complete) return;
        const l = this.layout(guide);
        const p = menuPoint(mx, my, l.panelWidth, l.panelHeight);
        const hit = this.slotAt(l, p);
        if (!d.active) {
            if (hit && hit.slot === d.slot) {
                this.focus(hit);
                this.handleSpace(guide);
                this.keepVisible();
            }
            return;
        }
        if (!hit || hit.slot === d.slot) return;
        if (!this.guideAllows(guide, d.slot, hit.slot)) return;
        if (this.inventory.readSlot(d.slot) === d.id && this.inventory.swapSlots(d.slot, hit.slot)) {
            this.clearSelection();
            this.focus(hit);
            this.row = Math.min(this.row, this.inventory.bagRows());
            this.inventoryIndex = Math.min(this.inventoryIndex, this.inventory.bagRows() * 4 - 1);
            this.keepVisible();
        } else this.message = "That item cannot go in this slot";
    }

    /** @returns {string} Where a slot is, in words: "Hotbar G", "Backpack 3", "Gear 1". */
    slotName(slot) {
        if (!slot) return "";
        if (slot.startsWith("bag:")) return "Backpack " + (Number(slot.slice(4)) + 1);
        if (slot.startsWith("gear:")) return "Gear " + (Number(slot.slice(5)) + 1);
        return "Hotbar " + slot.toUpperCase();
    }

    // ------------------------------------------------------------ drawing

    /** Draws the menu centered on the canvas. */
    display(guide = null) {
        if (!this.isOpen) return;
        const C = InventoryMenu;
        push();
        noStroke();
        fill(0, 0, 0, 160);
        rect(0, 0, width, height);

        const l = this.layout(guide);
        fitMenu(l.panelWidth, l.panelHeight);
        this.hoverPoint = menuPoint(mouseX, mouseY, l.panelWidth, l.panelHeight);
        pixelPanel(l.left, l.top, l.panelWidth, l.panelHeight);
        this.drawHeader(l);

        this.drawSectionLabel("HOTBAR", "G H J K L to use", l.startX, l.hotbarY - 20, 5 * C.PITCH_X - 12);
        this.drawSectionLabel("BACKPACK", l.totalRows > l.rows ? "Scroll for more" : "", l.startX, l.inventoryY - 20, 4 * C.PITCH_X - 12);
        this.drawSectionLabel("GEAR", "", l.gearX, l.inventoryY - 20, C.SLOT_W);

        const dragging = this.drag?.active ? this.drag : null;
        for (const s of l.slots) {
            const item = this.inventory.getItem(this.inventory.readSlot(s.slot));
            const lifted = dragging && dragging.slot === s.slot;
            const label = s.gear ? "E" + (s.index + 1) : s.row === 0 ? s.slot : String(s.index + 1);
            const hover = this.hoverPoint && inRect(this.hoverPoint, s.x, s.y, C.SLOT_W, C.SLOT_H);
            this.drawSlot(s.x, s.y, item, label, this.focusedSlot() === s.slot, this.selectedSlot === s.slot,
                this.guidedSlot(guide) === s.slot, hover && !dragging, s.row === 0, s.gear, lifted);
        }
        if (dragging) this.drawDropTarget(l, dragging, guide);
        if (l.totalRows > l.rows) this.drawScrollbar(l);

        const focused = this.inventory.getItem(this.inventory.readSlot(this.focusedSlot()));
        this.drawDescription(focused || null, l.details.x, l.details.y, l.details.w, l.details.h, guide);
        this.drawFooter(l);
        if (dragging) this.drawDragged(dragging);
        pop();
    }

    /** Outlines the slot under the cursor: green if the item can go there, red if not. */
    drawDropTarget(l, d, guide) {
        const target = this.hoverPoint && this.slotAt(l, this.hoverPoint);
        if (!target || target.slot === d.slot) return;
        const ok = this.guideAllows(guide, d.slot, target.slot) && this.inventory.canSwap(d.slot, target.slot);
        const color = ok ? [120, 210, 120] : [230, 110, 100];
        noFill();
        stroke(color);
        strokeWeight(3);
        rect(target.x - 3, target.y - 3, InventoryMenu.SLOT_W + 6, InventoryMenu.SLOT_H + 6);
        noStroke();
        fill(color[0], color[1], color[2], 40);
        rect(target.x, target.y, InventoryMenu.SLOT_W, InventoryMenu.SLOT_H);
    }

    /** The dragged item, following the cursor. */
    drawDragged(d) {
        const item = this.inventory.getItem(d.id);
        if (!item || !this.hoverPoint) return;
        const { x, y } = this.hoverPoint;
        noStroke();
        fill(0, 0, 0, 90);
        ellipse(x + 2, y + 24, 40, 10);
        fill(UI.selected);
        stroke(235, 200, 110);
        strokeWeight(2);
        rect(x - 26, y - 26, 52, 52);
        noStroke();
        drawItemIcon(item, x - 20, y - 20, 40);
    }

    /** Header bar: a backpack and the title, a tagline, and the gold balance. */
    drawHeader(l) {
        const x = l.left, y = l.top, w = l.panelWidth;
        noStroke();
        fill(UI.inner);
        rect(x + 12, y + 12, w - 24, 54);
        stroke(UI.edge);
        strokeWeight(1);
        line(x + 12, y + 66, x + w - 12, y + 66);
        this.drawBackpack(x + 44, y + 40);
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        textSize(24);
        text("Inventory", x + 68, y + 39);

        fill(UI.muted);
        textAlign(CENTER, CENTER);
        const owned = this.inventory.ownedItems ? this.inventory.ownedItems().length : 0;
        const tagline = owned + (owned === 1 ? " item" : " items") + " carried";
        fitText(tagline, 260, 13);
        text(tagline, x + w / 2 + 40, y + 39);

        const gold = "Gold: " + this.inventory.gold;
        fill(235, 200, 110);
        textAlign(RIGHT, CENTER);
        fitText(gold, 150, 16);
        text(gold, x + w - 28, y + 39);
        const gx = x + w - 28 - textWidth(gold) - 14;
        fill(235, 200, 110); stroke(150, 110, 40); strokeWeight(1.5);
        circle(gx, y + 39, 14);
        noStroke(); fill(255, 235, 160); circle(gx - 2, y + 37, 4);
    }

    /** A section heading in gold with a thin rule running to its right. */
    drawSectionLabel(label, note, x, y, w) {
        noStroke();
        fill(235, 200, 110);
        textAlign(LEFT, CENTER);
        textSize(14);
        text(label, x, y);
        const after = x + textWidth(label) + 10;
        let end = x + w;
        if (note) {
            fill(UI.muted);
            textAlign(RIGHT, CENTER);
            textSize(11);
            text(note, x + w, y);
            end = x + w - textWidth(note) - 10;
        }
        if (end > after) {
            stroke(UI.rowEdge);
            strokeWeight(1);
            line(after, y + 1, end, y + 1);
        }
    }

    /**
     * Draws one slot: focus gets the gold border and corners used across the
     * menus, a held item glows, and the tutorial's target slot is green.
     */
    drawSlot(x, y, item, label, active, picked, guided = false, hover = false, hotkey = false, gear = false, lifted = false) {
        const C = InventoryMenu, w = C.SLOT_W, h = C.SLOT_H;
        const bg = guided ? "#bce5b5" : active ? UI.selected : item ? UI.button : "#3a3346";
        pixelBox(x, y, w, h, false, 4, bg);
        const gold = [235, 200, 110];
        if (active || picked) {
            noStroke();
            fill(guided ? [71, 120, 73] : gold);
            triangle(x + 2, y + 2, x + 16, y + 2, x + 2, y + 16);
            triangle(x + w - 2, y + h - 2, x + w - 16, y + h - 2, x + w - 2, y + h - 16);
            noFill();
            stroke(guided ? [71, 120, 73] : gold);
            strokeWeight(picked ? 3 : 2);
            rect(x - 2, y - 2, w + 4, h + 4);
        } else if (hover) {
            noFill();
            stroke(UI.edge);
            strokeWeight(1.5);
            rect(x - 1, y - 1, w + 2, h + 2);
        }
        if (picked) {
            // Held: a small tag above the slot.
            noStroke();
            fill(gold);
            rect(x + w / 2 - 22, y - 11, 44, 14);
            fill(UI.inner);
            textAlign(CENTER, CENTER);
            textSize(10);
            text("HELD", x + w / 2, y - 4);
        }

        // Slot label: a key tab on the hotbar, a quiet number elsewhere.
        noStroke();
        textAlign(CENTER, CENTER);
        if (hotkey) {
            fill(guided ? [60, 90, 60] : UI.inner);
            rect(x + 6, y + 6, 20, 18);
            fill(guided ? 255 : [235, 200, 110]);
            textSize(12);
            text(label.toUpperCase(), x + 16, y + 14);
        } else {
            fill(guided ? 40 : UI.muted);
            textSize(11);
            textAlign(LEFT, CENTER);
            text(label, x + 8, y + 13);
            textAlign(CENTER, CENTER);
        }

        if (item) {
            drawItemIcon(item, x + w / 2 - 16, y + 18, 32, lifted ? 70 : 255);
            fill(guided ? 30 : 255, lifted ? 90 : 255);
            fitText(item.shortName, w - 12, 12);
            text(item.shortName, x + w / 2, y + h - 17);
            // Only items consumed on use display a stack count.
            if (item.type === "potion" || item.type === "tool") {
                fill(guided ? 30 : 235);
                textAlign(RIGHT, CENTER);
                textSize(11);
                text("x" + this.inventory.getQuantity(item.id), x + w - 7, y + 13);
                textAlign(CENTER, CENTER);
            }
            const rarity = InventoryMenu.RARITIES[item.rarity ?? 0];
            if (item.rarity > 0 && rarity) {
                fill(rarity[1]);
                rect(x + 14, y + h - 5, w - 28, 2);
            }
        } else {
            fill(guided ? 60 : [120, 110, 140]);
            textSize(gear ? 11 : 20);
            text(gear ? "gear" : "-", x + w / 2, y + h / 2 + 2);
        }
    }

    /** Thin scrollbar beside the backpack when it holds more rows than fit. */
    drawScrollbar(l) {
        const C = InventoryMenu;
        const x = l.startX + 4 * C.PITCH_X - 8, y = l.inventoryY, h = l.rows * C.PITCH_Y - 12;
        noStroke();
        fill(UI.track);
        rect(x, y, 4, h);
        const thumb = Math.max(18, h * l.rows / l.totalRows);
        const t = l.totalRows === l.rows ? 0 : l.firstRow / (l.totalRows - l.rows);
        fill(UI.edge);
        rect(x, y + (h - thumb) * t, 4, thumb);
    }

    /**
     * The details card: the focused item's icon, name, type and rarity, what it
     * does, how it is used, and at the bottom what is happening right now.
     */
    drawDescription(item, x, y, w, h, guide = null) {
        push();
        fill(UI.inner);
        stroke(UI.rowEdge);
        strokeWeight(1);
        rect(x, y, w, h);
        const statusH = 74, statusY = y + h - statusH - 12;
        noStroke();
        if (!item) {
            this.drawBackpack(x + w / 2, y + 120, 2, 90);
            fill(UI.muted);
            textAlign(CENTER, CENTER);
            textSize(16);
            text("Empty slot", x + w / 2, y + 190);
            textSize(13);
            text("Move to an item to see what it does", x + w / 2, y + 214);
        } else {
            // Icon in a well tinted with the item's color.
            const [r, g, b] = item.color;
            fill(r, g, b, 45);
            stroke(r, g, b, 160);
            strokeWeight(1);
            rect(x + 16, y + 16, 76, 76);
            noStroke();
            drawItemIcon(item, x + 22, y + 22, 64);

            fill(255);
            textAlign(LEFT, CENTER);
            fitText(item.name, w - 124, 20);
            text(item.name, x + 106, y + 32);
            // Type chip and rarity.
            const type = itemTypeLabel(item).toUpperCase();
            textSize(11);
            const chipW = textWidth(type) + 14;
            fill(r, g, b, 200);
            rect(x + 106, y + 50, chipW, 18);
            fill(20);
            textAlign(CENTER, CENTER);
            text(type, x + 106 + chipW / 2, y + 59);
            const rarity = InventoryMenu.RARITIES[item.rarity ?? 0] ?? InventoryMenu.RARITIES[0];
            fill(rarity[1]);
            textAlign(LEFT, CENTER);
            text(rarity[0] + (item.school ? "  ·  " + (item.school === "Earth" ? "Rock" : item.school) : ""), x + 106 + chipW + 8, y + 59);
            fill(UI.muted);
            textSize(12);
            const where = this.slotName(this.inventory.findSlot(item.id));
            text("Owned " + this.inventory.getQuantity(item.id) + (where ? "   ·   " + where : ""), x + 106, y + 82);

            stroke(UI.rowEdge);
            line(x + 16, y + 106, x + w - 16, y + 106);
            noStroke();
            fill(230);
            textAlign(LEFT, TOP);
            textSize(14);
            const details = itemDetails(item);
            text(details, x + 16, y + 118, w - 32, 120);

            // Facts, one per line with a gold diamond, just under the description.
            let fy = y + 118 + Math.min(6, this.lineCount(details, w - 32)) * textLeading() + 14;
            for (const fact of itemFacts(item)) {
                if (fy > statusY - 20) break;
                fill(235, 200, 110);
                quad(x + 22, fy + 2, x + 27, fy + 7, x + 22, fy + 12, x + 17, fy + 7);
                fill(225);
                textAlign(LEFT, CENTER);
                textSize(13);
                text(fact, x + 34, fy + 7);
                fy += 24;
            }
        }
        this.drawStatus(x + 12, statusY, w - 24, statusH, guide);
        pop();
    }

    /** How many lines text() wraps a string into at the current text size. */
    lineCount(str, maxWidth) {
        let lines = 1, line = "";
        for (const word of String(str).split(" ")) {
            const next = line ? line + " " + word : word;
            if (line && textWidth(next) > maxWidth) { lines++; line = word; }
            else line = next;
        }
        return lines;
    }

    /** What is happening: the tutorial step, a held item, a warning, or the controls. */
    drawStatus(x, y, w, h, guide) {
        const selected = this.inventory.getItem(this.selectedItemId);
        let title, body, tone = UI.edge;
        const dragged = this.drag?.active ? this.inventory.getItem(this.drag.id) : null;
        if (dragged && !guide) {
            title = "Moving " + dragged.name;
            body = "Drop it on a slot to move or swap it. Green means it fits there.";
        } else if (guide) {
            title = "Tutorial";
            body = this.guideMessage(guide);
            tone = [120, 200, 120];
        } else if (this.deleteSlot) {
            title = "Delete?";
            body = this.message;
            tone = [230, 110, 100];
        } else if (this.message) {
            title = "Can't go there";
            body = this.message;
            tone = [230, 110, 100];
        } else if (selected) {
            title = "Holding " + selected.name;
            body = "Move to a slot and press SPACE or click to place or swap it.";
        } else {
            title = "Tip";
            body = "Spells and potions go on the hotbar; gear only works in the gear slots.";
        }
        fill(38, 34, 48);
        stroke(tone);
        strokeWeight(1);
        rect(x, y, w, h);
        noStroke();
        fill(tone);
        rect(x, y, 4, h);
        textAlign(LEFT, TOP);
        fitText(title, w - 28, 14);
        text(title, x + 14, y + 9);
        fill(225);
        textSize(12);
        text(body, x + 14, y + 29, w - 26, h - 32);
    }

    /** Close button bottom-left and key hints, like the other menus. */
    drawFooter(l) {
        const b = l.back;
        const hover = this.hoverPoint && inRect(this.hoverPoint, b.x, b.y, b.w, b.h);
        pixelBox(b.x, b.y, b.w, b.h, hover, 4);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("TAB  Close", b.w - 16, 14);
        text("TAB  Close", b.x + b.w / 2, b.y + b.h / 2);
        const hints = "WASD: Move    SPACE or click: Pick up / Place    Drag: Move item    Y: Delete";
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        fitText(hints, l.panelWidth - b.w - 80, 14);
        text(hints, l.left + l.panelWidth - 28, b.y + b.h / 2);
    }

    /** A small leather backpack, centered on cx, cy. */
    drawBackpack(cx, cy, s = 1, alpha = 255) {
        push();
        translate(cx, cy);
        scale(s);
        noStroke();
        fill(110, 74, 44, alpha);
        rect(-11, -9, 22, 20, 4);
        fill(140, 96, 58, alpha);
        rect(-9, -13, 18, 8, 4);
        fill(90, 60, 36, alpha);
        rect(-8, 0, 16, 8, 2);
        fill(235, 200, 110, alpha);
        rect(-2, -2, 4, 4);
        pop();
    }
}
