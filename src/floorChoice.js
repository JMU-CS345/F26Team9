/**
 * The choice shown when a dungeon floor is cleared: keep going down, or head
 * back to town. W/S or the arrow keys pick an option, Space or Enter confirms.
 */
export class FloorChoice {
    static CONTINUE = "continue";
    static TOWN = "town";

    // Panel and button sizes in screen pixels.
    static PANEL_WIDTH = 420;
    static PANEL_HEIGHT = 210;
    static BUTTON_WIDTH = 300;
    static BUTTON_HEIGHT = 40;
    static BUTTON_GAP = 12;

    /**
     * @param {number} level - The dungeon level that was just cleared.
     * @param {string} summary - One line under the title, such as the boss and its reward.
     */
    constructor(level, summary = "") {
        this.level = level;
        this.summary = summary;
        this.options = [
            { id: FloorChoice.CONTINUE, label: "Continue to dungeon level " + (level + 1) },
            { id: FloorChoice.TOWN, label: "Return to town" }
        ];
        // Continuing is highlighted first, so Space keeps the old behavior.
        this.selected = 0;
    }

    /** @returns {string} Id of the highlighted option. */
    get choice() {
        return this.options[this.selected].id;
    }

    /**
     * Moves the highlight, wrapping around at either end.
     * @param {number} step - -1 for up, 1 for down.
     */
    move(step) {
        const count = this.options.length;
        this.selected = (this.selected + step + count) % count;
    }

    /**
     * Handles one key press.
     * @param {string} key - Lowercase key name, as in p5's key.toLowerCase().
     * @returns {string|null} The chosen option's id when the key confirms, otherwise null.
     */
    handleKey(key) {
        if (["w", "a", "arrowup", "arrowleft"].includes(key)) this.move(-1);
        else if (["s", "d", "arrowdown", "arrowright"].includes(key)) this.move(1);
        else if (key === " " || key === "enter") return this.choice;
        return null;
    }

    /**
     * Where the panel and its buttons sit on a screen of the given size.
     * @param {number} screenWidth - Canvas width in pixels.
     * @param {number} screenHeight - Canvas height in pixels.
     * @returns {{panel: Object, buttons: Object[]}} Rectangles as {x, y, w, h}.
     */
    layout(screenWidth, screenHeight) {
        const panel = {
            x: (screenWidth - FloorChoice.PANEL_WIDTH) / 2,
            y: (screenHeight - FloorChoice.PANEL_HEIGHT) / 2,
            w: FloorChoice.PANEL_WIDTH,
            h: FloorChoice.PANEL_HEIGHT
        };
        const buttons = this.options.map((option, i) => ({
            x: (screenWidth - FloorChoice.BUTTON_WIDTH) / 2,
            y: panel.y + 92 + i * (FloorChoice.BUTTON_HEIGHT + FloorChoice.BUTTON_GAP),
            w: FloorChoice.BUTTON_WIDTH,
            h: FloorChoice.BUTTON_HEIGHT
        }));
        return { panel, buttons };
    }

    /**
     * @param {number} x - Screen x-coordinate, such as mouseX.
     * @param {number} y - Screen y-coordinate, such as mouseY.
     * @param {number} screenWidth - Canvas width in pixels.
     * @param {number} screenHeight - Canvas height in pixels.
     * @returns {number} Index of the option under the point, or -1.
     */
    optionAt(x, y, screenWidth, screenHeight) {
        return this.layout(screenWidth, screenHeight).buttons.findIndex(b =>
            x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    }

    /** Draws the panel over the game, in screen pixels. */
    display() {
        const { panel, buttons } = this.layout(width, height);
        push();
        noStroke();
        fill(0, 0, 0, 150);
        rect(0, 0, width, height);

        fill(38, 34, 48);
        stroke(190, 160, 110);
        strokeWeight(2);
        rect(panel.x, panel.y, panel.w, panel.h, 10);

        noStroke();
        textAlign(CENTER, CENTER);
        fill(255, 215, 120);
        textSize(22);
        text("Floor " + this.level + " cleared!", width / 2, panel.y + 32);
        fill(225);
        textSize(13);
        text(this.summary, width / 2, panel.y + 60);

        this.options.forEach((option, i) => {
            const b = buttons[i];
            const active = i === this.selected;
            fill(active ? 96 : 66, active ? 84 : 60, active ? 116 : 80);
            stroke(active ? color(255, 215, 120) : color(150));
            strokeWeight(active ? 2 : 1);
            rect(b.x, b.y, b.w, b.h, 6);
            noStroke();
            fill(active ? 255 : 210);
            textSize(15);
            text(option.label, width / 2, b.y + b.h / 2);
        });

        fill(170);
        textSize(11);
        text("W / S to choose    SPACE to confirm", width / 2, panel.y + panel.h - 14);
        pop();
    }
}
