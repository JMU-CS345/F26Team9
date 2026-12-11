import { drawItemIcon } from "./itemIcons.js";
import { UI, pixelPanel, pixelBox, keycap, fitMenu } from "./pixelUI.js";

/** One-time controls screen shown before the player chooses a class. */
export class GameplayControls {
    constructor() {
        this.isOpen = false;
    }

    /** Opens the controls screen. */
    show(fromSettings = false) {
        this.fromSettings = fromSettings;
        this.isOpen = true;
    }

    /** Consumes input while open. Only a fresh Space press closes the screen. */
    handleKey(key, repeat = false) {
        if (!this.isOpen) return false;
        if (!repeat && (key === " " || (this.fromSettings && key === "tab"))) this.isOpen = false;
        return true;
    }

    /** Draws movement and hotbar examples using the original game artwork. */
    display(player, inventory) {
        if (!this.isOpen) return;
        push();
        noStroke();
        fill(0, 0, 0, 175);
        rect(0, 0, width, height);
        fitMenu(680, 460);
        const cx = width / 2;
        const top = height / 2 - 230;
        pixelPanel(cx - 340, top, 680, 460);
        textAlign(CENTER, CENTER);
        fill(255);
        textSize(26);
        text("Gameplay Controls", cx, top + 28);
        textSize(14);
        fill(UI.edge);
        text("* You will NEVER need your mouse.", cx, top + 53);
        fill(255);

        // Movement diagram: one of the same animation frames used in the dungeon.
        const mx = cx - 208;
        textSize(17);
        text("Movement", mx, top + 75);
        keycap("W", mx - 20, top + 105);
        keycap("A", mx - 54, top + 140);
        keycap("D", mx + 14, top + 140);
        keycap("S", mx - 20, top + 140);
        image(player.sprites.south[0], mx + 35, top + 107, 38, 38);
        keycap("SPACE", mx - 20, top + 175, 96);
        fill(255);
        textSize(14);
        text("Stand still", mx - 20, top + 204);
        fill(UI.muted);
        textSize(12);
        text("WASD to aim in place", mx, top + 244);
        stroke(UI.edge);
        strokeWeight(1);
        line(cx - 99, top + 65, cx - 99, top + 240);
        noStroke();

        // Show an example starting hotbar without changing the inventory.
        const hx = cx + 115;
        fill(255);
        textSize(17);
        text("Hotbar", hx, top + 75);
        for (let i = 0; i < inventory.keys.length; i++) {
            const key = inventory.keys[i];
            const item = inventory.getItem(["heal_spell", "fire_bolt", "healing_potion"][i]);
            const x = hx - 144 + i * 72;
            keycap(key.toUpperCase(), x, top + 108);
            pixelBox(x - 32, top + 129, 64, 64, false, 4);
            if (item) {
                drawItemIcon(item, x - 16, top + 136, 32);
                fill(255);
                textSize(11);
                const quantity = item.type === "potion" || item.type === "tool"
                    ? " x" + 3 : "";
                text(item.shortName + quantity, x, top + 181);
            } else {
                fill(UI.muted);
                textSize(17);
                text("-", x, top + 161);
            }
        }
        fill(UI.muted);
        textSize(12);
        text("Press G / H / J / K / L to use your hotbar.", hx, top + 213);
        text("Assign items in your inventory.", hx, top + 230);

        stroke(UI.edge);
        line(cx - 254, top + 251, cx + 254, top + 251);
        noStroke();
        keycap("ESC", cx - 85, top + 276, 48);
        keycap("TAB", cx + 85, top + 276, 48);
        fill(255);
        textSize(13);
        text("Settings", cx - 85, top + 301);
        text("Inventory", cx + 85, top + 301);
        keycap("SPACE", cx - 159, top + 333, 65);
        textSize(13);
        fill(255);
        text("Hold: stand still (normal ground friction)", cx + 35, top + 325);
        fill(UI.muted);
        text("Press: interact / select in menus", cx + 35, top + 342);
        fill(255); textSize(15);
        text("Menus:", cx - 153, top + 360);
        fill(UI.muted); textSize(13);
        text("W/S to navigate · A/D to adjust · TAB to close", cx + 42, top + 360);
        text("Inventory: WASD to move     M: Expand map", cx, top + 381);
        stroke(UI.edge);
        line(cx, top + 390, cx, top + 399);
        noStroke();
        fill(255);
        textSize(16);
        keycap("SPACE", cx - 91, top + 418, 65);
        text(this.fromSettings ? "SPACE / TAB: Settings" : "Press SPACE to continue", cx + 50, top + 418);
        pop();
    }
}
