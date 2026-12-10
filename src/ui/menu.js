import { UI, pixelPanel, pixelSlider, pixelBox, selectionArrow, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { PremiumStore } from "./premiumStore.js";

/**
 * Represents the settings menu in MageQuest.
 * Handles navigation, text size, sound, brightness, and saving settings.
 */
export class Menu {
    /**
     * Creates a new settings menu and loads saved settings.
     */
    constructor() {
        this.isOpen = false;

        // Settings displayed from top to bottom.
        this.settings = ["Sound", "Brightness", "Text Size", "Gameplay Controls", "Premium Store", "Teleport to Town"];

        // Why Teleport to Town can't be used right now, or null when it can.
        // The game sets this before drawing, since only it knows where the player is.
        this.teleportBlocked = null;

        // Joke real-money store opened from the last row.
        this.store = new PremiumStore();

        // First setting is highlighted when the menu opens.
        this.selectedSetting = 0;

        // Available text sizes.
        this.textSizes = ["Small", "Medium", "Large"];

        // Default settings.
        this.textSizeIndex = 1;
        this.sound = 50;
        this.brightness = 100;

        // Restore previously saved settings.
        this.loadSettings();

        // Apply the current settings.
        this.applySettings();
    }

    /**
     * Opens or closes the settings menu.
     * Saves current settings when closing.
     */
    toggle() {
        this.isOpen = !this.isOpen;

        if (this.isOpen) {
            // Highlight Sound when opening the menu.
            this.selectedSetting = 0;
        } else {
            // Save settings when closing the menu.
            this.store.isOpen = false;
            this.saveSettings();
        }
    }

    /**
     * Handles keyboard navigation within the menu.
     *
     * @param {string} pressedKey - Key pressed by the user.
     */
    handleInput(pressedKey) {
        if (!this.isOpen) {
            return;
        }

        // W moves up one setting.
        if (pressedKey === "w") {
            this.selectedSetting = Math.max(
                0, this.selectedSetting - 1
            );
        }

        // S moves down one setting.
        if (pressedKey === "s") {
            this.selectedSetting = Math.min(
                this.settings.length - 1,
                this.selectedSetting + 1
            );
        }

        // A decreases the selected setting.
        if (pressedKey === "a") {
            this.changeSetting(-1);
        }

        // D increases the selected setting.
        if (pressedKey === "d") {
            this.changeSetting(1);
        }
    }

    /**
     * Changes the currently selected setting.
     * Updates and saves the value immediately.
     *
     * @param {number} direction - -1 to decrease, 1 to increase.
     */
    changeSetting(direction) {
        // Sound: Adjust by 5%.
        if (this.selectedSetting === 0) {
            this.sound = Math.max(
                0, Math.min(100, this.sound + direction * 5)
            );
        }

        // Brightness: Adjust by 5%.
        if (this.selectedSetting === 1) {
            this.brightness = Math.max(
                50, Math.min(150, this.brightness + direction * 5)
            );
        }

        // Text Size: Small, Medium, or Large.
        if (this.selectedSetting === 2) {
            this.textSizeIndex = Math.max(
                0, Math.min(2, this.textSizeIndex + direction)
            );
        }

        // Apply changes immediately.
        this.applySettings();

        // Save the new values.
        this.saveSettings();
    }

    /**
     * Returns the selected font size in pixels.
     *
     * @returns {number} Font size.
     */
    getTextSize() {
        const sizes = [14, 18, 24];
        return sizes[this.textSizeIndex];
    }

    /**
     * Applies settings to the game.
     * Updates the volume of existing HTML audio elements.
     */
    applySettings() {
        // Convert sound percentage to a value from 0 to 1.
        const volume = this.sound / 100;

        // Update the volume of each HTML audio element.
        document.querySelectorAll("audio").forEach(audio => {
            audio.volume = volume;
        });
    }

    /**
     * Darkens the game screen based on the brightness setting.
     */
    displayBrightness() {
        // CSS brightness affects the composed canvas, not the world light settings.
        const canvas = document.querySelector("canvas.p5Canvas");
        const filter = `brightness(${this.brightness}%)`;
        if (canvas && canvas.style.filter !== filter) canvas.style.filter = filter;
    }

    /**
     * Saves the current settings to browser localStorage.
     */
    saveSettings() {
        const data = {
            textSizeIndex: this.textSizeIndex,
            sound: this.sound,
            brightness: this.brightness
        };

        try {
            localStorage.setItem(
                "mageQuestSettings",
                JSON.stringify(data)
            );
        } catch (error) {
            console.warn("Could not save settings:", error);
        }
    }

    /**
     * Loads previously saved settings from browser localStorage.
     */
    loadSettings() {
        try {
            const saved = localStorage.getItem("mageQuestSettings");

            // Keep defaults if no settings have been saved.
            if (!saved) {
                return;
            }

            const data = JSON.parse(saved);

            // Restore text size if valid.
            if (Number.isInteger(data.textSizeIndex)) {
                this.textSizeIndex = Math.max(
                    0, Math.min(2, data.textSizeIndex)
                );
            }

            // Restore sound if valid.
            if (typeof data.sound === "number" &&
                Number.isFinite(data.sound)) {
                this.sound = Math.max(0, Math.min(100, data.sound));
            }

            // Restore brightness if valid.
            if (typeof data.brightness === "number" &&
                Number.isFinite(data.brightness)) {
                this.brightness = Math.max(
                    50, Math.min(150, data.brightness)
                );
            }
        } catch (error) {
            console.warn("Could not load settings:", error);
        }
    }

    /**
     * Draws a slider with its current percentage.
     * Percentage text changes with the text size setting.
     *
     * @param {number} x - Starting x-coordinate.
     * @param {number} y - Vertical center of the slider.
     * @param {number} value - Current percentage from 0 to 100.
     */
    drawSlider(x, y, value, min = 0, max = 100) {
        const sliderWidth = 220;
        pixelSlider(x, y, sliderWidth, (value-min)/(max-min));

        // Display the current percentage.
        fill(255);
        noStroke();
        textAlign(LEFT, CENTER);
        textSize(this.getTextSize());
        text(value + "%", x + sliderWidth + 20, y);
    }

    /**
     * Handles a mouse click on the pause menu. Clicking a row selects it, a
     * slider jumps to the clicked spot, a text size button picks that size.
     *
     * @returns {string|null} "controls", "store" or "teleport" when a row's
     * button was clicked and the game should act on it, otherwise null.
     */
    handleClick(mx, my) {
        if (!this.isOpen || this.store.isOpen) return null;
        const p = menuPoint(mx, my, 580, 580);
        this.draggingSlider = null;
        for (let i = 0; i < this.settings.length; i++) {
            const rowY = height / 2 - 180 + i * 70;
            if (!inRect(p, width / 2 - 265, rowY - 30, 530, 60)) continue;
            this.selectedSetting = i;
            if (i <= 1 && inRect(p, width / 2 - 75, rowY - 20, 240, 40)) {
                this.draggingSlider = i;
                this.dragSlider(mx);
            }
            if (i === 2) {
                for (let j = 0; j < this.textSizes.length; j++) {
                    if (inRect(p, width / 2 - 65 + j * 100, rowY - 20, 90, 40)) {
                        this.textSizeIndex = j;
                        this.applySettings();
                        this.saveSettings();
                    }
                }
            }
            if (i >= 3 && inRect(p, width / 2 + 45, rowY - 20, 185, 40)) {
                return ["controls", "store", "teleport"][i - 3];
            }
            return null;
        }
        return null;
    }

    /** Moves the slider grabbed by handleClick to the mouse's x position. */
    dragSlider(mx) {
        if (!this.isOpen || this.draggingSlider == null) return;
        const p = menuPoint(mx, 0, 580, 580);
        const t = Math.max(0, Math.min(1, (p.x - (width / 2 - 65)) / 220));
        const [min, max] = this.draggingSlider === 0 ? [0, 100] : [50, 150];
        const value = Math.round((min + t * (max - min)) / 5) * 5;
        if (this.draggingSlider === 0) this.sound = value;
        else this.brightness = value;
        this.applySettings();
    }

    /** Lets go of a dragged slider and saves its value. */
    releaseSlider() {
        if (this.draggingSlider == null) return;
        this.draggingSlider = null;
        this.saveSettings();
    }

    /**
     * Draws the settings menu.
     * All menu text uses the currently selected font size.
     */
    display() {
        // Do not draw the menu when it is closed.
        if (!this.isOpen) {
            return;
        }

        push();

        // Get the current font size.
        const fontSize = this.getTextSize();

        // Draw a dark transparent overlay.
        noStroke();
        fill(0, 0, 0, 150);
        rect(0, 0, width, height);

        fitMenu(580, 580);
        pixelPanel(width / 2 - 290, height / 2 - 290, 580, 580, false);

        // Draw the title.
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(fontSize + 8);
        text("Game Paused", width / 2, height / 2 - 249);

        // Draw each setting.
        for (let i = 0; i < this.settings.length; i++) {
            const rowY = height / 2 - 180 + i * 70;

            // Every row has an outline; the focused row uses gold.
            fill(i === this.selectedSetting ? UI.selected : UI.inner);
            stroke(i === this.selectedSetting ? UI.edge : UI.rowEdge);
            strokeWeight(i === this.selectedSetting ? 2 : 1);
            rect(width / 2 - 265, rowY - 30, 530, 60);

            // Draw the setting label.
            noStroke();
            fill(255);
            textAlign(LEFT, CENTER);
            textSize(fontSize);
            text(i >= 3 ? this.settings[i] : this.settings[i] + ":",
                 width / 2 - 240, rowY);

            // Draw the Sound slider.
            if (i === 0) {
                this.drawSlider(
                    width / 2 - 65, rowY, this.sound
                );
            }

            // Draw the Brightness slider.
            if (i === 1) {
                this.drawSlider(
                    width / 2 - 65, rowY, this.brightness, 50, 150
                );
            }

            if (i === 3) {
                pixelBox(width/2+45,rowY-20,185,40,i===this.selectedSetting,4);
                noStroke(); fill(255); textAlign(CENTER,CENTER); textSize(17);
                text("SPACE: Open",width/2+137,rowY);
            }

            if (i === 4) {
                pixelBox(width/2+45,rowY-20,185,40,i===this.selectedSetting,4);
                noStroke(); fill(235, 200, 110); textAlign(CENTER,CENTER); textSize(17);
                text("SPACE: Shop $$$",width/2+137,rowY);
            }

            if (i === 5) {
                const ready = !this.teleportBlocked;
                pixelBox(width/2+45,rowY-20,185,40,ready && i===this.selectedSetting,4, ready ? UI.button : UI.inner);
                noStroke(); fill(ready ? 255 : UI.muted); textAlign(CENTER,CENTER); textSize(ready ? 17 : 13);
                text(ready ? "SPACE: Go" : this.teleportBlocked,width/2+137,rowY);
            }

            // Draw the Text Size buttons.
            if (i === 2) {
                for (let j = 0; j < this.textSizes.length; j++) {
                    const buttonX = width / 2 - 65 + j * 100;
                    const buttonY = rowY - 20;

                    const active = j === this.textSizeIndex;
                    pixelBox(buttonX, buttonY, 90, 40, active, 4);
                    if (active && this.selectedSetting === 2) selectionArrow(buttonX + 45, buttonY - 3);

                    // Draw the button label using the selected font size.
                    noStroke();
                    fill(255);
                    textAlign(CENTER, CENTER);
                    textSize(Math.min(fontSize, 16));
                    text(this.textSizes[j],
                         buttonX + 45, buttonY + 20);
                }
            }
        }

        // Draw menu instructions.
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        fill(UI.muted);
        textSize(Math.min(fontSize, 15));
        text(
            "W/S or click: Navigate    A/D or drag: Adjust    SPACE: Select    TAB: Close",
            width / 2, height / 2 + 255
        );

        pop();

        // The store sits on top of the settings panel.
        this.store.display(fontSize);
    }
}
