import { UI, pixelPanel, pixelBox, fitMenu, menuPoint, inRect, keycap } from "./pixelUI.js";
import { fitText } from "./textScale.js";
import { ACTIONS, keyBindings } from "../config/accessibility.js";

/**
 * The key bindings screen, opened from the pause menu's Settings tab.
 * W/S or the arrows pick an action, A/D switch columns, SPACE or ENTER
 * waits for a new key, R puts every key back, and ESC or TAB backs out.
 * The mouse works too: click a row to rebind it.
 */
export class KeyBindingsScreen {
    static W = 900;
    static H = 580;
    // The first column holds this many actions; the rest go in the second.
    static COLUMN = 8;

    constructor(bindings = keyBindings, save = () => {}) {
        this.bindings = bindings;
        this.save = save;
        this.isOpen = false;
        this.selected = 0;
        // True while the screen waits for the key to bind.
        this.capturing = false;
        this.message = "";
    }

    open() {
        this.isOpen = true;
        this.selected = 0;
        this.capturing = false;
        this.message = "";
    }

    close() {
        this.isOpen = false;
        this.capturing = false;
    }

    /**
     * Handles a key press while the screen is open.
     * @param {string} key - Lowercase p5 key name (" " for Space).
     * @param {number} code - The key's keyCode.
     * @returns {boolean} True while the screen used the key.
     */
    handleKey(key, code) {
        if (!this.isOpen) return false;
        if (this.capturing) {
            this.capturing = false;
            if (key === "escape") { this.message = "Cancelled"; return true; }
            const action = ACTIONS[this.selected];
            const refused = this.bindings.set(action.id, key, code);
            this.message = refused ?? action.label + ": " + this.bindings.label(action.id);
            if (!refused) this.save();
            return true;
        }
        const count = ACTIONS.length, column = KeyBindingsScreen.COLUMN;
        if (key === "escape" || key === "tab") this.close();
        else if (key === "w" || key === "arrowup") this.selected = (this.selected - 1 + count) % count;
        else if (key === "s" || key === "arrowdown") this.selected = (this.selected + 1) % count;
        else if (["a", "d", "arrowleft", "arrowright"].includes(key)) {
            this.selected = this.selected < column
                ? Math.min(count - 1, this.selected + column)
                : this.selected - column;
        }
        else if (key === " " || key === "enter") this.startCapture();
        else if (key === "r") this.resetAll();
        return true;
    }

    startCapture() {
        this.capturing = true;
        this.message = "Press a key for " + ACTIONS[this.selected].label + "  (ESC to cancel)";
    }

    resetAll() {
        this.bindings.reset();
        this.capturing = false;
        this.message = "All keys reset to defaults";
        this.save();
    }

    /** Where everything is, in unscaled menu coordinates. */
    layout() {
        const W = KeyBindingsScreen.W, H = KeyBindingsScreen.H;
        const x = (width - W) / 2, y = (height - H) / 2;
        const rows = ACTIONS.map((action, i) => {
            const col = i < KeyBindingsScreen.COLUMN ? 0 : 1;
            const row = col ? i - KeyBindingsScreen.COLUMN : i;
            return { action, x: x + 40 + col * 420, y: y + 96 + row * 50, w: 400, h: 42 };
        });
        return {
            x, y, w: W, h: H, rows,
            reset: { x: x + W - 230, y: y + H - 58, w: 200, h: 36 },
            back: { x: x + 30, y: y + H - 58, w: 120, h: 36 }
        };
    }

    /** Clicking a row rebinds it; the buttons reset or go back. */
    handleClick(mx, my) {
        if (!this.isOpen) return false;
        const l = this.layout();
        const p = menuPoint(mx, my, l.w, l.h);
        if (this.capturing) { this.capturing = false; this.message = "Cancelled"; return true; }
        if (inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) { this.close(); return true; }
        if (inRect(p, l.reset.x, l.reset.y, l.reset.w, l.reset.h)) { this.resetAll(); return true; }
        const index = l.rows.findIndex(r => inRect(p, r.x, r.y, r.w, r.h));
        if (index >= 0) { this.selected = index; this.startCapture(); }
        return true;
    }

    display() {
        if (!this.isOpen) return;
        push();
        const l = this.layout();
        // Mouse position in panel coordinates, for hover outlines like the other menus.
        const hover = typeof mouseX === "number" ? menuPoint(mouseX, mouseY, l.w, l.h) : null;
        const over = box => hover && inRect(hover, box.x, box.y, box.w, box.h);
        noStroke();
        fill(0, 0, 0, 120);
        rect(0, 0, width, height);
        fitMenu(l.w, l.h);
        pixelPanel(l.x, l.y, l.w, l.h);

        fill(255);
        textAlign(CENTER, CENTER);
        textSize(26);
        text("Key Bindings", width / 2, l.y + 40);
        fill(UI.muted);
        textSize(13);
        text("A key already in use swaps with the action you are changing.", width / 2, l.y + 66);

        l.rows.forEach((r, i) => {
            const selected = i === this.selected;
            pixelBox(r.x, r.y, r.w, r.h, selected, 4);
            if (!selected && over(r)) {
                noFill(); stroke(UI.edge); strokeWeight(2);
                rect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
            }
            noStroke();
            if (selected) {
                fill(UI.edge);
                triangle(r.x + 9, r.y + r.h / 2 - 6, r.x + 9, r.y + r.h / 2 + 6, r.x + 16, r.y + r.h / 2);
            }
            fill(255);
            textAlign(LEFT, CENTER);
            fitText(r.action.label, 250, 15);
            text(r.action.label, r.x + 26, r.y + r.h / 2);
            const waiting = selected && this.capturing;
            const label = waiting ? "..." : this.bindings.label(r.action.id);
            const changed = this.bindings.get(r.action.id).key !== r.action.key;
            const kw = Math.max(36, 16 + label.length * 10);
            keycap(label, r.x + r.w - 20 - kw / 2, r.y + r.h / 2, kw);
            if (changed && !waiting) {
                // A small diamond marks keys that differ from the defaults.
                fill(235, 200, 110);
                const dx = r.x + r.w - 30 - kw, dy = r.y + r.h / 2;
                quad(dx, dy - 4, dx + 4, dy, dx, dy + 4, dx - 4, dy);
            }
        });

        for (const [box, label] of [[l.back, "ESC  Back"], [l.reset, "R  Reset defaults"]]) {
            pixelBox(box.x, box.y, box.w, box.h, over(box), 4);
            noStroke();
            fill(255);
            textAlign(CENTER, CENTER);
            fitText(label, box.w - 16, 14);
            text(label, box.x + box.w / 2, box.y + box.h / 2);
        }

        fill(this.capturing ? [235, 200, 110] : UI.muted);
        textAlign(CENTER, CENTER);
        const hint = this.message || "W/S: Choose   A/D: Column   SPACE or click a row: Change key";
        fitText(hint, l.w - 400, 14);
        text(hint, width / 2, l.y + l.h - 40);
        pop();
    }
}
