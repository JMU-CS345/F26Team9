import { drawItemIcon } from "./itemIcons.js";
import { describeItem } from "./itemInfo.js";

// How long each notification stays on screen, in 60 FPS frames (3 seconds).
export const TOAST_FRAMES = 180;

// Frames spent sliding in from, and back out to, the right edge.
export const TOAST_SLIDE_FRAMES = 15;

/**
 * Pop-up notifications in the top-right corner when the player gets an item,
 * showing its icon, its name, and a short note on what it does. Several items
 * in a row are shown one after another.
 */
export class ItemToasts {
    constructor() {
        this.queue = [];
        this.current = null;
        this.age = 0;
    }

    /**
     * Queues a notification for an item.
     * @param {Object} item - Catalog entry for the item received.
     */
    push(item) {
        this.queue.push(item);
        if (!this.current) this.next();
    }

    /** Moves on to the next queued notification, if any. */
    next() {
        this.current = this.queue.shift() || null;
        this.age = 0;
    }

    /** @param {number} frameScale - Frames passed since the last update (1 at 60 FPS). */
    update(frameScale = 1) {
        if (!this.current) return;
        this.age += frameScale;
        if (this.age >= TOAST_FRAMES) this.next();
    }

    /**
     * @returns {number} How far the current notification has slid in, from 0
     * (off screen) to 1 (fully shown).
     */
    slideAmount() {
        if (!this.current) return 0;
        const shown = Math.min(this.age, TOAST_FRAMES - this.age) / TOAST_SLIDE_FRAMES;
        return Math.max(0, Math.min(1, shown));
    }

    /**
     * Draws the current notification in the top-right corner of the screen.
     * @param {number} top - Distance from the top of the canvas.
     */
    display(top = 16, viewWidth = width) {
        if (!this.current) return;
        const item = this.current;
        const w = 300;
        const h = 64;
        const margin = 16;
        // Ease out so it slows down as it settles into place.
        const t = 1 - Math.pow(1 - this.slideAmount(), 3);
        const x = viewWidth - margin - w + (1 - t) * (w + margin);

        push();
        fill(24, 20, 34, 235);
        stroke(200, 200, 215);
        strokeWeight(2);
        rect(x, top, w, h, 4);
        noStroke();

        drawItemIcon(item, x + 14, top + 16, 32);

        textAlign(LEFT, TOP);
        fill(255, 230, 90);
        textSize(12);
        text("New item!", x + 60, top + 9);
        fill(255);
        textSize(15);
        text(item.name, x + 60, top + 24);
        fill(190, 195, 215);
        textSize(12);
        text(describeItem(item), x + 60, top + 43);
        pop();
    }
}
