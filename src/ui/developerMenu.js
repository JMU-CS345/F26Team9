import "../config/dungeonSettings.js";
import { UI, pixelBox } from "./pixelUI.js";
import { ITEM_CATALOG } from "./inventory.js";
import { drawItemIcon } from "./itemIcons.js";
import { downloadDefaults, saveGlobalDefaults } from "../config/gameSettings.js";

const REPEAT_SETTINGS = [
    ["holdDelay", "Initial hold delay (ms)", 150, 100, 1000, 25],
    ["accelerationTime", "Repeat acceleration time (ms)", 1000, 500, 5000, 100],
    ["maxRepeatRate", "Maximum repeats / second", 150, 5, 150, 1]
];

export function repeatInterval(elapsed, accelerationTime, maxRate) {
    // At the default timing, ramp gently from 1 to 2 seconds, then linearly to 4 seconds.
    const t = elapsed / accelerationTime;
    let rate = 10;
    if (t > 2) rate = 27 + (maxRate - 27) * Math.min(1, (t - 2) / 2);
    else if (t > 1.5) rate = 15 + 24 * (t - 1.5);
    else if (t > 1) rate = 10 + 10 * (t - 1);
    return 1000 / Math.min(maxRate, rate);
}

export function settingText(row, value) {
    if (row.toggle) return value ? "On" : "Off";
    if (row.format) return row.format(value);
    if (row.adjustmentStep && !row.integer) {
        const places = String(row.adjustmentStep).split(".")[1]?.length ?? 0;
        return value.toFixed(Math.max(places, String(value).split(".")[1]?.length ?? 0));
    }
    return String(value);
}

/**
 * Developer-only menu for tuning how the player feels during gameplay.
 * Arrow keys navigate and adjust settings, and P opens/closes the menu.
 */
export class DeveloperMenu {
    /**
     * @param {Player} player - Player whose movement settings are adjusted.
     * @param {Menu} menu - Normal menu, used to match its text size.
     * @param {Storage} storage - Optional storage substitute for unit tests.
     */
    constructor(player, menu, storage = localStorage, inventory = null, camera = null, config = null) {
        this.camera = camera;
        this.config = config;
        this.pages = new Map();
        this.pageHeaders = new Map();
        this.path = [];
        this.status = "";
        this.pendingAction = null;
        this.player = player;
        this.menu = menu;
        this.storage = storage;
        this.inventory = inventory;
        this.storageKey = "mageQuestDeveloperSettings";
        this.isOpen = false;
        this.selectedSetting = 0;
        this.category = null;
        this.categoryIndex = 0;
        this.heldKey = null;
        this.nextRepeat = 0;

        // The values use the same 60 FPS frame units as Entity.moveSmooth().
        this.settings = [
            { key: "friction", label: "Ground Friction", min: 0.05, max: 0.90, step: 0.05, value: 0.25 },
            { key: "speed", label: "Base Speed", min: 0.5, max: 8, step: 0.25, value: 2 },
            { key: "acceleration", label: "Acceleration", min: 0.10, max: 2, step: 0.05, value: 0.75 },
            { key: "animationDelay", label: "Walk Frame Delay", min: 3, max: 16, step: 1, value: 8 },
            { key: "zoom", label: "Camera Zoom", min: 1, max: 4, step: 0.25, value: 3 }
        ];

        if (config) {
            for (const setting of this.settings) {
                config.define("Movement & camera." + setting.key, setting.label,
                    setting.value, setting.min,
                    setting.key === "acceleration" ? 5 : setting.max, setting.step);
            }
            for (const [key, label, initial, min, max, step] of REPEAT_SETTINGS) {
                config.define("Developer controls." + key, label, initial, min, max, step, { integer: true });
            }
            config.load(storage);
            if (inventory) this.addPage("Inventory", ITEM_CATALOG.filter(item=>!item.retired).map(item => ({
                label: item.name, value: () => inventory.getQuantity(item.id),
                change: dir => { if (this.onInventoryChange?.() === false) return; inventory.setQuantity(item.id, inventory.getQuantity(item.id) + dir); }
            })));
            this.addConfigurationPage();
        } else this.loadSettings();
        this.applySettings();
    }

    /** @returns {number} Inventory rows shown after the movement settings. */
    get itemRowCount() {
        return this.inventory ? ITEM_CATALOG.filter(item=>!item.retired).length : 0;
    }

    /** @returns {number} Total rows: movement settings, then items. */
    get rowCount() {
        return this.settings.length + this.itemRowCount;
    }

    get categories() {
        const base = [
            { label: "Movement & camera", start: 0, count: this.settings.length },
            { label: "Inventory", start: this.settings.length, count: this.itemRowCount }
        ].filter(category => category.count > 0);
        if (!this.config) return base;
        const names = new Set([...this.config.definitions.keys(), ...this.pages.keys()].map(key => key.split(".")[0]));
        const order = ["Player", "HUD", "Movement & camera", "Dungeon", "Enemies", "Minibosses", "Spells", "Lighting",
            "Drops & objects", "Inventory", "Debugging", "Playtesting", "Developer controls", "Save Settings"];
        return [...order.filter(name => names.has(name)), ...[...names].filter(name => !order.includes(name))]
            .map(label => ({ label, page: label }));
    }

    addPage(path, rows) {
        this.pages.set(path, rows);
        this.cachedRows = null;
    }

    setPageHeader(path, draw, height = 0) {
        this.pageHeaders.set(path, { draw, height });
    }

    /** Register a discrete developer shortcut, activated with Enter. */
    addAction(label, run, confirm = false) {
        this.addPage("Playtesting", [...(this.pages.get("Playtesting") || []),
            { label, action: run, confirm }]);
    }

    get pageKey() { return this.path.join("."); }

    get pageRows() {
        const key = this.pageKey;
        if (this.cachedRows && this.cachedKey === key && this.cachedDefinitionCount === this.config.definitions.size) return this.cachedRows;
        const prefix = key + ".";
        const rows = [...(this.pages.get(key) || [])];
        const children = new Set();
        for (const definition of this.config.definitions.values()) {
            if (definition.hidden || !definition.key.startsWith(prefix)) continue;
            const rest = definition.key.slice(prefix.length);
            if (rest.includes(".")) children.add(rest.split(".")[0]);
            else rows.push({ ...definition, value: () => this.config.get(definition.key),
                noRepeat: definition.toggle,
                change: dir => {
                    const before = this.config.get(definition.key);
                    this.config.set(definition.key, before + dir * definition.adjustmentStep);
                    if (this.config.get(definition.key) !== before) {
                        if (!definition.key.startsWith("Developer controls.")) this.applySettings();
                        this.saveSettings();
                    }
                } });
        }
        for (const path of this.pages.keys()) {
            if (path.startsWith(prefix)) children.add(path.slice(prefix.length).split(".")[0]);
        }
        rows.sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));
        for (const child of children) {
            const label = child === "sword" && key.endsWith(".skeleton") ? "Bone projectiles" :
                child.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
            rows.push({ label, child });
        }
        if (key !== "Save Settings") {
            rows.push({ label: "Reset category to global defaults", confirm: true, action: () => {
                this.config.reset(key); this.applySettings(); this.saveSettings();
            } });
        }
        this.cachedKey = key;
        this.cachedDefinitionCount = this.config.definitions.size;
        this.cachedRows = rows;
        return rows;
    }

    addConfigurationPage() {
        this.addPage("Save Settings", [
            { label: "Download settings", action: () => { downloadDefaults(this.config.repositoryDefaults()); this.status = "Settings downloaded"; } },
            { label: "Save as global defaults", confirm: true, action: async () => {
                try { this.status = await saveGlobalDefaults(this.config.repositoryDefaults()); }
                catch { this.status = "Could not save defaults"; }
            } },
            { label: "Import settings", action: () => this.importFile() },
            { label: "Reset to global defaults", confirm: true, action: () => { this.config.reset(); this.applySettings(); this.config.save(this.storage); } }
        ]);
    }

    importFile() {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.onchange = async () => {
            try {
                const file = input.files[0];
                if (!file) return;
                if (file.size > 1000000 || !this.config.import(JSON.parse(await file.text()))) throw new Error("Invalid configuration");
                this.applySettings();
                this.saveSettings();
                this.status = "Imported and saved locally";
            } catch { this.status = "Invalid configuration file"; }
        };
        input.click();
    }

    handlePageInput(key, steps = 1) {
        const rows = this.pageRows;
        if (key === "shiftright") {
            this.pendingAction = null;
            this.status = "";
            this.heldKey = null;
            const child = this.path.pop();
            this.selectedSetting = this.path.length ? Math.max(0, this.pageRows.findIndex(row => row.child === child)) : 0;
            return;
        }
        if (key === "arrowup" || key === "arrowdown") {
            this.pendingAction = null;
            this.selectedSetting = Math.max(0, Math.min(rows.length - 1,
                this.selectedSetting + (key === "arrowup" ? -1 : 1)));
        }
        const row = rows[this.selectedSetting];
        if (!row) return;
        if (row.change && (key === "arrowleft" || key === "arrowright")) {
            row.change(key === "arrowleft" ? -steps : steps);
        }
        if (key !== "enter") return;
        if (row.child) { this.path.push(row.child); this.selectedSetting = 0; }
        else if (row.action) {
            if (row.confirm && this.pendingAction !== row.label) {
                this.pendingAction = row.label;
                this.status = "Press Enter again to confirm";
            } else { this.pendingAction = null; this.status = ""; row.action(); }
        }
    }

    toggle() {
        this.isOpen = !this.isOpen;
        this.heldKey = null;
        this.pendingAction = null;
        if (!this.isOpen) this.saveSettings();
    }

    handleInput(pressedKey, steps = 1) {
        if (!this.isOpen) return;
        if (this.path.length) { this.handlePageInput(pressedKey, steps); return; }
        if (pressedKey === "shiftright") {
            this.category = null;
        } else if (this.category === null) {
            if (pressedKey === "arrowup") this.categoryIndex = Math.max(0, this.categoryIndex - 1);
            if (pressedKey === "arrowdown") this.categoryIndex = Math.min(this.categories.length - 1, this.categoryIndex + 1);
            if (pressedKey === "enter") {
                const category = this.categories[this.categoryIndex];
                if (category.page) { this.path = [category.page]; this.selectedSetting = 0; }
                else { this.category = category; this.selectedSetting = category.start; }
            }
        } else {
            const { start, count } = this.category;
            if (pressedKey === "arrowup") this.selectedSetting = Math.max(start, this.selectedSetting - 1);
            if (pressedKey === "arrowdown") this.selectedSetting = Math.min(start + count - 1, this.selectedSetting + 1);
            if (pressedKey === "arrowleft") this.changeSetting(-steps);
            if (pressedKey === "arrowright") this.changeSetting(steps);
        }
    }

    // Only arrows repeat; actions and menu toggles are discrete.
    beginRepeat(key, now) {
        this.heldKey = key.startsWith("arrow") ? key : null;
        this.repeatStarted = now;
        this.nextRepeat = now + (this.config?.get("Developer controls.holdDelay") ?? 150);
    }

    updateRepeat(now, isDown) {
        const codes = { arrowleft: 37, arrowup: 38, arrowright: 39, arrowdown: 40 };
        if (!this.heldKey || !isDown(codes[this.heldKey])) {
            this.heldKey = null;
            return;
        }
        if (now < this.nextRepeat) return;
        // Discrete actions never repeat.
        if (this.path.length && ["arrowleft", "arrowright"].includes(this.heldKey)) {
            const row = this.pageRows[this.selectedSetting];
            if (!row?.change || row.noRepeat) return;
        }
        const navigation = this.heldKey === "arrowup" || this.heldKey === "arrowdown";
        if (navigation) {
            this.handleInput(this.heldKey);
            this.nextRepeat = now + 125;
            return;
        }
        const accelerationTime = this.config?.get("Developer controls.accelerationTime") ?? 1000;
        const maxRate = this.config?.get("Developer controls.maxRepeatRate") ?? 150;
        // Catch up on scheduled steps, but limit jumps after a stalled frame or hidden tab.
        this.nextRepeat = Math.max(this.nextRepeat, now - 250);
        let steps = 0;
        while (this.nextRepeat <= now) {
            steps++;
            this.nextRepeat += repeatInterval(this.nextRepeat - this.repeatStarted, accelerationTime, maxRate);
        }
        // Apply and save once per frame even when the repeat rate exceeds FPS.
        this.handleInput(this.heldKey, steps);
    }

    /**
     * Changes the selected property by one step and applies it immediately.
     * @param {number} direction - Negative to decrease, positive to increase.
     */
    changeSetting(direction) {
        if (this.selectedSetting >= this.settings.length) {
            const item = ITEM_CATALOG[this.selectedSetting - this.settings.length];
            if (this.onInventoryChange?.() === false) return;
            this.inventory.setQuantity(item.id, this.inventory.getQuantity(item.id) + direction);
            return;
        }
        const setting = this.settings[this.selectedSetting];
        const changed = setting.value + direction * setting.step;
        // Rounding avoids accumulated floating-point artifacts (e.g., 0.30000004).
        setting.value = Number(Math.max(setting.min, Math.min(setting.max, changed)).toFixed(2));
        if (this.config) this.config.set("Movement & camera." + setting.key, setting.value);
        this.applySettings();
        if (!this.config) this.saveSettings();
    }

    /** Applies the four tuning values directly to the current player. */
    applySettings() {
        for (const setting of this.settings) {
            if (this.config) setting.value = this.config.get("Movement & camera." + setting.key);
            if (setting.key === "zoom") {
                if (this.camera) this.camera.setZoom(setting.value);
            } else {
                this.player[setting.key] = setting.value;
            }
        }
        if (this.onApply) this.onApply();
    }

    /** Saves developer settings without modifying the ordinary menu settings. */
    saveSettings() {
        if (this.config) { this.config.save(this.storage); return; }
        const values = {};
        for (const setting of this.settings) values[setting.key] = setting.value;
        try {
            this.storage.setItem(this.storageKey, JSON.stringify(values));
        } catch (error) {
            console.warn("Could not save developer settings:", error);
        }
    }

    /** Loads and validates previously saved developer settings. */
    loadSettings() {
        try {
            const raw = this.storage.getItem(this.storageKey);
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== "object") return;

            for (const setting of this.settings) {
                const value = saved[setting.key];
                if (typeof value !== "number" || !Number.isFinite(value)) continue;
                // Snap persisted values to the valid step grid for this control.
                const bounded = Math.max(setting.min, Math.min(setting.max, value));
                const steps = Math.round((bounded - setting.min) / setting.step);
                setting.value = Number((setting.min + steps * setting.step).toFixed(2));
            }
        } catch (error) {
            console.warn("Could not load developer settings:", error);
        }
    }

    drawFittedText(value, x, y, w, fontSize, alignment = LEFT) {
        noStroke();
        fill(255);
        textAlign(alignment, CENTER);
        textSize(fontSize);
        textSize(Math.min(fontSize, fontSize * w / Math.max(1, textWidth(value))));
        text(value, x, y);
        textSize(fontSize);
    }

    // Match the normal Settings text-size buttons: purple fill and gold outline.
    drawValue(label, value, x, y, w, fontSize, selected, adjustable = true) {
        const boxWidth = Math.min(120, w * 0.38);
        const boxHeight = 28;
        const arrowWidth = 8;
        const gap = 3;
        const boxX = x + w - boxWidth - arrowWidth - gap;
        const labelWidth = boxX - arrowWidth - gap - x - 8;
        this.drawFittedText(label, x, y, Math.max(1, labelWidth), fontSize);

        fill(selected ? UI.selected : UI.button);
        stroke(UI.edge);
        strokeWeight(1);
        rect(boxX, y - boxHeight / 2, boxWidth, boxHeight);
        this.drawFittedText(value, boxX + boxWidth / 2, y, Math.max(1, boxWidth - 8), fontSize, CENTER);

        if (adjustable) {
            // Same 8-by-12 solid triangle as the inventory selection arrow, rotated sideways.
            noStroke();
            fill(UI.edge);
            const arrowHeight = 6;
            const left = boxX - gap;
            const right = boxX + boxWidth + gap;
            triangle(left - arrowWidth, y, left, y - arrowHeight, left, y + arrowHeight);
            triangle(right + arrowWidth, y, right, y - arrowHeight, right, y + arrowHeight);
        }
    }

    /** Height of the current page's custom header, or 0 when it doesn't fit. */
    headerHeight() {
        const header = this.path.length ? this.pageHeaders.get(this.pageKey) : null;
        const available = Math.min(header?.height ?? 0, Math.max(0, height - 207));
        return available >= 45 ? available : 0;
    }

    /** Where the rows are drawn, and which of them are scrolled into view. */
    rowLayout(headerHeight = this.headerHeight()) {
        const pageRows = this.path.length ? this.pageRows : null;
        const contentTop = 72 + headerHeight + (headerHeight ? 8 : 0);
        const count = pageRows ? pageRows.length : this.category ? this.category.count : this.categories.length;
        const selected = pageRows ? this.selectedSetting : this.category ? this.selectedSetting - this.category.start : this.categoryIndex;
        const compact = pageRows ? pageRows.every(row => !row.value) : !this.category;
        const rowHeight = compact ? 30 : 40;
        const visible = Math.max(1, Math.floor((height - contentTop - 78) / rowHeight));
        const start = Math.max(0, selected - visible + 1);
        return { contentTop, count, selected, rowHeight, visible, start };
    }

    /** The clickable Back and Close buttons in the title row. */
    titleButtons(left) {
        const close = { x: width - 34, y: 16, w: 24, h: 24, label: "X" };
        const back = this.path.length || this.category
            ? { x: width - 96, y: 16, w: 56, h: 24, label: "< Back" } : null;
        return { close, back };
    }

    /**
     * Handles a mouse click inside the sidebar. Clicking a row opens it or runs
     * it (actions that need confirming take a second click). Clicking the left or right half of a value box lowers
     * or raises it.
     * @param {number} left - The sidebar's left edge, as passed to display().
     * @returns {boolean} True if the click was inside the sidebar.
     */
    handleClick(mx, my, left) {
        if (!this.isOpen || mx < left) return false;
        const inside = (b) => b && mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h;
        const buttons = this.titleButtons(left);
        if (inside(buttons.close)) { this.toggle(); return true; }
        if (inside(buttons.back)) { this.handleInput("shiftright"); return true; }
        const { contentTop, count, selected, rowHeight, visible, start } = this.rowLayout();
        const i = start + Math.floor((my - contentTop) / rowHeight);
        if (my < contentTop || i >= Math.min(count, start + visible)) return true;
        const w = width - left, x = left + 20;
        const row = this.path.length ? this.pageRows[i] : null;
        const valueRow = row ? Boolean(row.value && row.change) : Boolean(this.category);
        const wasSelected = i === selected;
        // Select the row the same way the arrow keys would.
        if (this.path.length) { this.selectedSetting = i; if (!wasSelected) this.pendingAction = null; }
        else if (this.category) this.selectedSetting = this.category.start + i;
        else this.categoryIndex = i;
        if (valueRow) {
            const isItem = this.category && this.category.start + i >= this.settings.length;
            const rowX = isItem ? x + 24 : x, rowW = isItem ? w - 69 : w - 45;
            const boxWidth = Math.min(120, rowW * 0.38);
            const boxX = rowX + rowW - boxWidth - 11;
            if (mx >= boxX - 20 && mx <= boxX + boxWidth + 20) {
                this.handleInput(mx < boxX + boxWidth / 2 ? "arrowleft" : "arrowright");
            }
            return true;
        }
        // A click opens a category or page, or runs an action.
        this.handleInput("enter");
        if (row?.confirm && this.pendingAction === row.label) this.status = "Click again to confirm";
        return true;
    }

    /** The mouse wheel scrolls the selection up or down. */
    handleWheel(deltaY) {
        if (!this.isOpen || !deltaY) return;
        this.handleInput(deltaY < 0 ? "arrowup" : "arrowdown");
    }

    /** Draw only inside the reserved right-hand sidebar. */
    display(left = Math.floor(width * 2 / 3)) {
        if (!this.isOpen) return;
        push();
        const w = width - left;
        const x = left + 20;
        const fontSize = Math.max(9, Math.min(17, (w - 40) / 18));
        fill(UI.panel);
        stroke(UI.edge);
        strokeWeight(1);
        rect(left + 0.5, 0.5, w - 1, height - 1);
        fill(255);
        noStroke();
        textAlign(LEFT, CENTER);
        textSize(fontSize + 2);
        text("Developer Settings", x, 29);
        textSize(fontSize);
        text(this.path.length ? this.path.at(-1) : this.category ? this.category.label : "Categories", x, 55);
        const pageRows = this.path.length ? this.pageRows : null;
        const header = pageRows ? this.pageHeaders.get(this.pageKey) : null;
        const headerHeight = this.headerHeight();
        // Mouse buttons in the title row: Back (when inside a page) and Close.
        const buttons = this.titleButtons(left);
        for (const b of [buttons.back, buttons.close]) {
            if (!b) continue;
            pixelBox(b.x, b.y, b.w, b.h, false, 3);
            noStroke(); fill(255); textAlign(CENTER, CENTER); textSize(Math.min(fontSize, 13));
            text(b.label, b.x + b.w / 2, b.y + b.h / 2);
        }
        textAlign(LEFT, CENTER); textSize(fontSize);
        if (header?.draw && headerHeight >= 45) {
            push();
            header.draw({ left, x, y: 72, width: w - 30, height: headerHeight, fontSize });
            pop();
        }
        const { contentTop, count, selected, rowHeight, visible, start } = this.rowLayout(headerHeight);
        for (let i = start; i < Math.min(count, start + visible); i++) {
            const y = contentTop + (i - start) * rowHeight;
            const active = i === selected;
            const centerY = y + (rowHeight - 3) / 2;
            const row = pageRows?.[i];
            const hasValue = pageRows ? Boolean(row.value) : Boolean(this.category);
            fill(active ? UI.selected : hasValue ? UI.inner : UI.button);
            stroke(UI.edge);
            strokeWeight(active ? 2 : 1);
            rect(x - 5, y, w - 30, rowHeight - 3);
            if (row) {
                const label = row.label + (row.child ? "  >" : "");
                if (row.value) {
                    this.drawValue(label, settingText(row, row.value()), x, centerY,
                        w - 45, fontSize, active, Boolean(row.change));
                } else {
                    this.drawFittedText(label, x, centerY, w - 45, fontSize);
                }
                continue;
            }
            if (!this.category) {
                this.drawFittedText(this.categories[i].label + "  >", x, centerY, w - 45, fontSize);
                continue;
            }
            const index = this.category.start + i;
            if (index < this.settings.length) {
                const setting = this.settings[index];
                this.drawValue(setting.label, String(setting.value), x, centerY, w - 45, fontSize, active);
            } else if (index < this.settings.length + this.itemRowCount) {
                const item = ITEM_CATALOG[index - this.settings.length];
                drawItemIcon(item, x, centerY - 10, 20);
                this.drawValue(item.name, String(this.inventory.getQuantity(item.id)),
                    x + 24, centerY, w - 69, fontSize, active);
            }
        }
        fill(UI.muted);
        textAlign(LEFT, CENTER);
        textSize(Math.min(fontSize, 13));
        if (this.status) text(this.status, x, height - 72, w - 40, 30);
        text(`${selected + 1}/${count}  ↑↓ Select  ←→ Adjust`, x, height - 49);
        textSize(Math.max(8, Math.min(fontSize, 13, (w - 40) / 24)));
        text("Enter/click Open   R Shift Back   P Close", x, height - 29);
        pop();
    }
}
