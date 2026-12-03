import { UI, pixelPanel, pixelSlider, fitMenu } from "./pixelUI.js";
import { ITEM_CATALOG } from "./inventory.js";
import { drawItemIcon } from "./itemIcons.js";

/**
 * Developer-only menu for tuning how the player feels during gameplay.
 * W/S selects a property, A/D changes it, and P opens/closes the menu.
 */
export class DeveloperMenu {
    /**
     * @param {Player} player - Player whose movement settings are adjusted.
     * @param {Menu} menu - Normal menu, used to match its text size.
     * @param {Storage} storage - Optional storage substitute for unit tests.
     */
    constructor(player, menu, storage = localStorage, inventory = null, camera = null) {
        this.camera = camera;
        this.player = player;
        this.menu = menu;
        this.storage = storage;
        this.inventory = inventory;
        this.storageKey = "mageQuestDeveloperSettings";
        this.isOpen = false;
        this.selectedSetting = 0;

        // The values use the same 60 FPS frame units as Entity.moveSmooth().
        this.settings = [
            { key: "friction", label: "Ground Friction", min: 0.05, max: 0.90, step: 0.05, value: 0.25 },
            { key: "speed", label: "Base Speed", min: 0.5, max: 8, step: 0.25, value: 2 },
            { key: "acceleration", label: "Acceleration", min: 0.10, max: 2, step: 0.05, value: 0.75 },
            { key: "animationDelay", label: "Walk Frame Delay", min: 3, max: 16, step: 1, value: 8 },
            { key: "zoom", label: "Camera Zoom", min: 1, max: 4, step: 0.25, value: 3 }
        ];

        // Test controls for the stat bars, until enemies can deal damage.
        // A/D calls change(-1) or change(1).
        const stats = player.stats;
        this.statRows = stats ? [
            { label: "Health (A: hit 15)", color: [205, 55, 65],
                value: () => Math.ceil(stats.health) + "/" + stats.maxHealth,
                change: dir => dir < 0 ? player.takeDamage(15) : stats.heal(15) },
            { label: "Mana (A: use 10)", color: [65, 110, 230],
                value: () => Math.floor(stats.mana) + "/" + stats.maxMana,
                change: dir => dir < 0 ? stats.spendMana(Math.min(10, stats.mana)) : stats.restoreMana(10) },
            { label: "Level (A/D: -5/+5)", color: [225, 185, 60],
                value: () => "Lv " + stats.level,
                change: dir => stats.changeLevel(dir * 5) }
        ] : [];

        this.loadSettings();
        this.applySettings();
    }

    /**
     * Adds a row at the bottom that runs a developer shortcut when A or D is pressed.
     * @param {string} label - Row label, such as "Teleport to town".
     * @param {Function} run - Called when the row is used.
     */
    addAction(label, run) {
        this.statRows.push({ label: label + " (A/D)", color: [150, 98, 214],
            value: () => "Go", change: () => run() });
    }

    /** @returns {number} Inventory rows shown after the movement settings. */
    get itemRowCount() {
        return this.inventory ? ITEM_CATALOG.length : 0;
    }

    /** @returns {number} Total rows: movement settings, then items, then stats. */
    get rowCount() {
        return this.settings.length + this.itemRowCount + this.statRows.length;
    }

    /** Opens or closes the developer menu. Saves values when closing. */
    toggle() {
        this.isOpen = !this.isOpen;
        if (this.isOpen) {
            this.selectedSetting = 0;
        } else {
            this.saveSettings();
        }
    }

    /**
     * Handles the same W/S/A/D navigation as the normal settings menu.
     * @param {string} pressedKey - Lowercase keyboard character.
     */
    handleInput(pressedKey) {
        if (!this.isOpen) return;
        if (pressedKey === "w") {
            this.selectedSetting = Math.max(0, this.selectedSetting - 1);
        } else if (pressedKey === "s") {
            this.selectedSetting = Math.min(this.rowCount - 1, this.selectedSetting + 1);
        } else if (pressedKey === "a") {
            this.changeSetting(-1);
        } else if (pressedKey === "d") {
            this.changeSetting(1);
        }
    }

    /**
     * Changes the selected property by one step and applies it immediately.
     * @param {number} direction - Negative to decrease, positive to increase.
     */
    changeSetting(direction) {
        const statIndex = this.selectedSetting - this.settings.length - this.itemRowCount;
        if (statIndex >= 0) {
            this.statRows[statIndex].change(direction);
            return;
        }
        if (this.selectedSetting >= this.settings.length) {
            const item = ITEM_CATALOG[this.selectedSetting - this.settings.length];
            this.inventory.setQuantity(item.id, this.inventory.getQuantity(item.id) + direction);
            return;
        }
        const setting = this.settings[this.selectedSetting];
        const changed = setting.value + direction * setting.step;
        // Rounding avoids accumulated floating-point artifacts (e.g., 0.30000004).
        setting.value = Number(Math.max(setting.min, Math.min(setting.max, changed)).toFixed(2));
        this.applySettings();
        this.saveSettings();
    }

    /** Applies the four tuning values directly to the current player. */
    applySettings() {
        for (const setting of this.settings) {
            if (setting.key === "zoom") {
                if (this.camera) this.camera.setZoom(setting.value);
            } else {
                this.player[setting.key] = setting.value;
            }
        }
    }

    /** Saves developer settings without modifying the ordinary menu settings. */
    saveSettings() {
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

    /**
     * Draws a percentage bar and value for the selected property.
     * @param {Object} setting - Developer setting definition.
     * @param {number} x - Bar's left edge.
     * @param {number} y - Bar's vertical center.
     */
    drawSlider(setting, x, y) {
        const sliderWidth = 150;
        const fraction = (setting.value - setting.min) / (setting.max - setting.min);

        pixelSlider(x, y, sliderWidth, fraction);

        let valueText = setting.value.toFixed(2);
        if (setting.key === "friction") valueText = Math.round(setting.value * 100) + "%";
        if (setting.key === "animationDelay") valueText = String(setting.value);
        if (setting.key === "zoom") valueText = setting.value.toFixed(2) + "x";

        fill(255);
        textAlign(LEFT, CENTER);
        textSize(this.menu.getTextSize());
        text(valueText, x + sliderWidth + 15, y);
    }

    /**
     * Displays movement controls followed by editable counts for each spell
     * and potion. A scrolling list keeps the menu readable at 800 x 600.
     */
    display() {
        if (!this.isOpen) return;
        push();
        const fontSize = this.menu.getTextSize();
        const rows = this.rowCount;
        const visibleRows = 6;
        const start = Math.min(Math.max(0, this.selectedSetting - visibleRows + 1),
                               Math.max(0, rows - visibleRows));

        noStroke();
        fill(0, 0, 0, 150);
        rect(0, 0, width, height);
        fitMenu(580, 510);
        pixelPanel(width / 2 - 290, height / 2 - 255, 580, 510);

        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(Math.min(fontSize + 8, 28));
        text("Developer Settings", width / 2, height / 2 - 220);
        textSize(14);
        text("Movement + Inventory Test Items + Player Stats + Shortcuts", width / 2, height / 2 - 190);

        for (let visible = 0; visible < visibleRows; visible++) {
            const index = start + visible;
            if (index >= rows) break;
            const y = height / 2 - 145 + visible * 57;
            if (index === this.selectedSetting) {
                fill(UI.selected);
                stroke(UI.edge);
                strokeWeight(2);
                rect(width / 2 - 265, y - 25, 530, 50);
            }
            noStroke();
            fill(255);
            textAlign(LEFT, CENTER);
            textSize(Math.min(fontSize, 18));
            if (index < this.settings.length) {
                const setting = this.settings[index];
                text(setting.label + ":", width / 2 - 240, y);
                this.drawSlider(setting, width / 2 - 30, y);
            } else if (index >= this.settings.length + this.itemRowCount) {
                const row = this.statRows[index - this.settings.length - this.itemRowCount];
                text(row.label + ":", width / 2 - 240, y);
                fill(...row.color);
                rect(width / 2 + 90, y - 11, 22, 22, 4);
                fill(255);
                textAlign(CENTER, CENTER);
                textSize(16);
                text(row.value(), width / 2 + 180, y);
            } else {
                const item = ITEM_CATALOG[index - this.settings.length];
                text(item.name + " (" + item.type + "):", width / 2 - 240, y);
                drawItemIcon(item, width / 2 + 89, y - 12, 24);
                fill(255);
                textAlign(CENTER, CENTER);
                textSize(18);
                text("" + this.inventory.getQuantity(item.id), width / 2 + 162, y);
                textSize(13);
                text("0–9", width / 2 + 224, y);
            }
        }

        noStroke();
        fill(UI.muted);
        textAlign(CENTER, CENTER);
        textSize(13);
        text("Row " + (this.selectedSetting + 1) + "/" + rows +
             "    W/S: Navigate    A/D: Adjust", width / 2, height / 2 + 215);
        text("P: Close    TAB: Inventory", width / 2, height / 2 + 238);
        pop();
    }
}
