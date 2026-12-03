import { PlayerStats } from "../entities/player.js";
import { drawItemIcon } from "./itemIcons.js";
import { UI, pixelPanel, pixelBox, selectionArrow, keycap, fitMenu } from "./pixelUI.js";

/** Keyboard-only starting class selection. */
export class ClassChoice {
    constructor() {
        this.classes = Object.keys(PlayerStats.CLASSES);
        this.selected = 0;
    }

    /** Moves the highlight with A/D; returns the class only when confirmed. */
    handleKey(key) {
        if (key === "a") this.selected = Math.max(0, this.selected - 1);
        if (key === "d") this.selected = Math.min(this.classes.length - 1, this.selected + 1);
        return key === " " ? this.classes[this.selected] : null;
    }

    /** Draws the class buttons and their original starting spell icons. */
    display(inventory) {
        push();
        noStroke();
        fill(0, 0, 0, 175);
        rect(0, 0, width, height);
        fitMenu(420, 258);
        const top = height / 2 - 129;
        pixelPanel(width / 2 - 210, top, 420, 258);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(26);
        text("Choose Your Class", width / 2, top + 36);
        fill(UI.muted);
        textSize(14);
        text("Select your starting spell", width / 2, top + 62);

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
            text(name, x + 57, y + 56);
            fill(UI.muted);
            textSize(13);
            text(spell.name, x + 57, y + 80);
        }
        const y = top + 221;
        keycap("A", width / 2 - 135, y);
        keycap("D", width / 2 - 98, y);
        fill(255);
        textSize(14);
        text("Choose", width / 2 - 47, y);
        keycap("SPACE", width / 2 + 27, y, 65);
        text("Confirm", width / 2 + 99, y);
        pop();
    }
}
