import "../config/dungeonSettings.js";
import { UI, pixelSlider } from "./pixelUI.js";
import { ITEM_CATALOG } from "./inventory.js";
import { drawItemIcon } from "./itemIcons.js";
import { downloadDefaults, saveGlobalDefaults } from "../config/gameSettings.js";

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
                    setting.value, setting.min, setting.max, setting.step);
            }
            config.load(storage);
            if (inventory) this.addPage("Inventory", ITEM_CATALOG.map(item => ({
                label: item.name, value: () => inventory.getQuantity(item.id),
                change: dir => inventory.setQuantity(item.id, inventory.getQuantity(item.id) + dir)
            })));
            this.addConfigurationPage();
        } else this.loadSettings();
        this.applySettings();
    }

    /** @returns {number} Inventory rows shown after the movement settings. */
    get itemRowCount() {
        return this.inventory ? ITEM_CATALOG.length : 0;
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
            "Drops & objects", "Inventory", "Debugging", "Shortcuts", "Save Settings"];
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
        this.addPage("Shortcuts", [...(this.pages.get("Shortcuts") || []),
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
                change: dir => { this.config.set(definition.key, this.config.get(definition.key) + dir * definition.step); this.applySettings(); this.saveSettings(); } });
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
            { label: "Download settings", action: () => { downloadDefaults(this.config.snapshot()); this.status = "Settings downloaded"; } },
            { label: "Save as global defaults", confirm: true, action: async () => {
                try { this.status = await saveGlobalDefaults(this.config.snapshot()); }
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

    handlePageInput(key) {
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
            row.change(key === "arrowleft" ? -1 : 1);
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

    handleInput(pressedKey) {
        if (!this.isOpen) return;
        if (this.path.length) { this.handlePageInput(pressedKey); return; }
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
            if (pressedKey === "arrowleft") this.changeSetting(-1);
            if (pressedKey === "arrowright") this.changeSetting(1);
        }
    }

    // Only arrows repeat; actions and menu toggles are discrete.
    beginRepeat(key, now) {
        this.heldKey = key.startsWith("arrow") ? key : null;
        this.nextRepeat = now + 250;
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
            if (row?.action || row?.noRepeat) return;
        }
        this.handleInput(this.heldKey);
        this.nextRepeat = now + (this.heldKey === "arrowup" || this.heldKey === "arrowdown" ? 125 : 75);
    }

    /**
     * Changes the selected property by one step and applies it immediately.
     * @param {number} direction - Negative to decrease, positive to increase.
     */
    changeSetting(direction) {
        if (this.selectedSetting >= this.settings.length) {
            const item = ITEM_CATALOG[this.selectedSetting - this.settings.length];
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
        const availableHeader = Math.min(header?.height ?? 0, Math.max(0, height - 207));
        const headerHeight = availableHeader >= 45 ? availableHeader : 0;
        if (header?.draw && headerHeight >= 45) {
            push();
            header.draw({ left, x, y: 72, width: w - 30, height: headerHeight, fontSize });
            pop();
        }
        const contentTop = 72 + headerHeight + (headerHeight ? 8 : 0);
        const count = pageRows ? pageRows.length : this.category ? this.category.count : this.categories.length;
        const selected = pageRows ? this.selectedSetting : this.category ? this.selectedSetting - this.category.start : this.categoryIndex;
        const compact = pageRows ? pageRows.every(row => !row.value) : !this.category;
        const rowHeight = compact ? 30 : 49;
        const visible = Math.max(1, Math.floor((height - contentTop - 78) / rowHeight));
        const start = Math.max(0, selected - visible + 1);
        for (let i = start; i < Math.min(count, start + visible); i++) {
            const y = contentTop + (i - start) * rowHeight;
            fill(i === selected ? UI.selected : UI.inner);
            stroke(i === selected ? UI.edge : UI.rowEdge);
            strokeWeight(i === selected ? 2 : 1);
            rect(x - 5, y, w - 30, rowHeight - 3);
            noStroke();
            fill(255);
            textAlign(LEFT, CENTER);
            textSize(fontSize);
            if (pageRows) {
                const row = pageRows[i];
                const label = row.label + (row.child ? "  >" : "");
                textSize(Math.max(8, Math.min(fontSize, fontSize * (w - 45) / Math.max(1, textWidth(label)))));
                text(label, x, y + (compact ? 13 : 12));
                textSize(fontSize);
                if (row.value) {
                    const value = row.value();
                    if (row.min !== undefined && row.max > row.min) {
                        pixelSlider(x + 5, y + 32, Math.max(10, w - 115), (value - row.min) / (row.max - row.min));
                    }
                    fill(255);
                    textAlign(RIGHT, CENTER);
                    text(row.format ? row.format(value) : String(value), left + w - 20, y + 32);
                }
                continue;
            }
            if (!this.category) {
                text(this.categories[i].label + "  >", x, y + 13);
                continue;
            }
            const index = this.category.start + i;
            if (index < this.settings.length) {
                const setting = this.settings[index];
                text(setting.label, x, y + 12);
                pixelSlider(x + 5, y + 32, Math.max(10, w - 115), (setting.value - setting.min) / (setting.max - setting.min));
                fill(255);
                textAlign(RIGHT, CENTER);
                text(String(setting.value), left + w - 20, y + 32);
            } else if (index < this.settings.length + this.itemRowCount) {
                const item = ITEM_CATALOG[index - this.settings.length];
                text(item.name, x, y + 12);
                drawItemIcon(item, x, y + 23, 20);
                text(String(this.inventory.getQuantity(item.id)), x + 32, y + 33);
            }
        }
        fill(UI.muted);
        textAlign(LEFT, CENTER);
        textSize(Math.min(fontSize, 13));
        if (this.status) text(this.status, x, height - 72, w - 40, 30);
        text(`${selected + 1}/${count}  ↑↓ Select  ←→ Adjust`, x, height - 49);
        textSize(Math.max(8, Math.min(fontSize, 13, (w - 40) / 24)));
        text("Enter Open   R Shift Back   P Close", x, height - 29);
        pop();
    }
}
