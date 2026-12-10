import { drawArt } from "../rendering/spriteArt.js";
import { PlayerStats } from "../entities/player.js";
import { drawItemIcon } from "./itemIcons.js";
import { UI, pixelPanel, pixelBox, selectionArrow, keycap, fitMenu, menuPoint, inRect } from "./pixelUI.js";

/** Starting class selection, by keyboard or mouse. */
export class ClassChoice {
    static CONTINUE = "continue";

    constructor() {
        this.classes = ["Earth", "Mind", "Fire"];
        this.selected = 0;
        // Saved progress from SaveGame.load(), offered on C. Null when there is none.
        this.saved = null;
    }

    /**
     * Moves the highlight with A/D; returns the class only when confirmed, or
     * ClassChoice.CONTINUE when C resumes a saved game.
     */
    handleKey(key) {
        if (key === "c" && this.saved) return ClassChoice.CONTINUE;
        if (key === "a") this.selected = Math.max(0, this.selected - 1);
        if (key === "d") this.selected = Math.min(this.classes.length - 1, this.selected + 1);
        return key === " " ? this.classes[this.selected] : null;
    }

    /**
     * Picks the clicked class, or continues the save when its line is clicked.
     * @returns {string|null} Same as handleKey: a class name, CONTINUE, or null.
     */
    handleClick(mx, my) {
        const panelHeight = this.saved ? 365 : 335;
        const top = height / 2 - Math.floor(panelHeight / 2);
        const p = menuPoint(mx, my, 420, panelHeight);
        for (let i = 0; i < this.classes.length; i++) {
            if (inRect(p, width / 2 - 180 + i * 123, top + 91, 114, 98)) {
                this.selected = i;
                return this.classes[i];
            }
        }
        if (this.saved && inRect(p, width / 2 - 200, top + 323, 400, 30)) return ClassChoice.CONTINUE;
        return null;
    }

    /** Draws the class buttons and their original starting spell icons. */
    display(inventory) {
        push();
        noStroke();
        fill(0, 0, 0, 175);
        rect(0, 0, width, height);
        const panelHeight = this.saved ? 365 : 335;
        fitMenu(420, panelHeight);
        const top = height / 2 - Math.floor(panelHeight / 2);
        pixelPanel(width / 2 - 210, top, 420, panelHeight);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(26);
        text("Choose Your Class", width / 2, top + 36);
        fill(UI.muted);
        textSize(14);
        text("Select your starting spell", width / 2, top + 62);

        // Hovering a class shows its description, once the mouse has moved.
        const moved = this.lastMouse && (this.lastMouse.x !== mouseX || this.lastMouse.y !== mouseY);
        this.lastMouse = { x: mouseX, y: mouseY };
        if (moved) {
            const p = menuPoint(mouseX, mouseY, 420, panelHeight);
            for (let i = 0; i < this.classes.length; i++) {
                if (inRect(p, width / 2 - 180 + i * 123, top + 91, 114, 98)) this.selected = i;
            }
        }
        for (let i = 0; i < this.classes.length; i++) {
            const name = this.classes[i];
            const x = width / 2 - 180 + i * 123;
            const y = top + 91;
            const active = i === this.selected;
            pixelBox(x, y, 114, 98, active, 4);
            if (active) selectionArrow(x + 57, y - 5);
            const spell = inventory.getItem(PlayerStats.CLASSES[name].spell);
            drawItemIcon(spell, x + 41, y + 9, 32);
            noStroke();
            fill(255);
            textSize(19);
            text(name === "Earth" ? "Rock" : name, x + 57, y + 56);
            fill(UI.muted);
            textSize(13);
            text(spell.name, x + 57, y + 80);
        }
        const descriptions = ["Any mage can learn to pick up rocks; however, rocks are particularly effective.",
            "Mind mages rely on a balance of power and precision to defeat their enemies.",
            "Only the bravest and most accurate mages become fire mages, as their spells are more precise and the mobs are fire-resistant."];
        pixelBox(width / 2 - 180, top + 202, 360, 80, false, 4, UI.inner);
        const count = this.selected + 1;
        for (let i = 0; i < count; i++) drawArt("v12/skull.png", 0, 0, 1, 1,
            width / 2 + (i - (count - 1) / 2) * 19 - 8, top + 209, 16, 16);
        fill(255); noStroke(); textSize(12); textAlign(CENTER, TOP);
        text(descriptions[this.selected], width / 2 - 168, top + 231, 336, 44);
        textAlign(CENTER, CENTER);
        const y = top + 307;
        keycap("A", width / 2 - 135, y);
        keycap("D", width / 2 - 98, y);
        fill(255);
        textSize(14);
        text("Choose", width / 2 - 47, y);
        keycap("SPACE", width / 2 + 27, y, 65);
        text("Confirm", width / 2 + 99, y);
        if (this.saved) {
            const name = this.saved.wizardClass === "Earth" ? "Rock" : this.saved.wizardClass;
            keycap("C", width / 2 - 150, y + 32);
            textAlign(LEFT, CENTER);
            text("Continue: " + name + " mage, Lv " + this.saved.stats.level
                + ", dungeon floor " + this.saved.dungeonLevel, width / 2 - 127, y + 32);
        }
        pop();
    }
}
