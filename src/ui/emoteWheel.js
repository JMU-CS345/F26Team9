import { UI, pixelBox } from "./pixelUI.js";

// How long an emote bubble stays over the player's head, in 60 FPS frames.
export const EMOTE_FRAMES = 150;

// Frames the bubble spends popping in and fading out.
export const EMOTE_FADE_FRAMES = 12;

/**
 * The eight emotes, clockwise from straight up. Each sits in the wheel slot
 * reached by holding that WASD direction (W = up, W+D = up-right, and so on).
 */
export const EMOTES = [
    { id: "hello", label: "Hi!", color: "#ffe08a" },
    { id: "gg", label: "GG", color: "#9fe6a0" },
    { id: "laugh", label: "LOL", color: "#ffb86b" },
    { id: "alert", label: "!", color: "#ff6b6b" },
    { id: "confused", label: "?", color: "#8ecbff" },
    { id: "thinking", label: "...", color: "#c8bedc" },
    { id: "sad", label: ":(", color: "#a3a8ff" },
    { id: "love", label: "<3", color: "#ff8fc7" }
];

/**
 * Turns held WASD keys into a wheel slot, clockwise from up (0) to up-left (7).
 * Opposite keys cancel out.
 * @param {{w: boolean, a: boolean, s: boolean, d: boolean}} held - Which keys are down.
 * @returns {number} Slot index, or -1 when no direction is held.
 */
export function slotForKeys({ w, a, s, d }) {
    const dx = (d ? 1 : 0) - (a ? 1 : 0);
    const dy = (s ? 1 : 0) - (w ? 1 : 0);
    if (dx === 0 && dy === 0) return -1;
    // Angle measured clockwise from straight up, snapped to the nearest eighth.
    const angle = Math.atan2(dx, -dy);
    return (Math.round(angle / (Math.PI / 4)) + 8) % 8;
}

/**
 * Hold Q to open a radial emote wheel, steer with WASD, and release Q to show
 * the chosen emote in a speech bubble over the player's head. Releasing Q with
 * nothing selected closes the wheel without emoting.
 */
export class EmoteWheel {
    constructor() {
        this.isOpen = false;
        this.selected = -1;
        this.current = null;
        this.age = 0;
        this.heldCount = 0;
    }

    /** Shows the wheel with nothing selected yet. */
    open() {
        this.isOpen = true;
        this.selected = -1;
        this.heldCount = 0;
    }

    /** Closes the wheel without emoting. */
    cancel() {
        this.isOpen = false;
        this.selected = -1;
    }

    /**
     * Updates the highlighted slot from the held keys. Letting go of WASD keeps
     * the choice, so the player can release the direction before Q.
     * @param {{w: boolean, a: boolean, s: boolean, d: boolean}} held - Which keys are down.
     */
    steer(held) {
        if (!this.isOpen) return;
        const count = ["w", "a", "s", "d"].filter(k => held[k]).length;
        // Letting go of keys never changes the choice: releasing W+D one key at a
        // time would otherwise slide off the diagonal onto its neighbor.
        const slot = slotForKeys(held);
        if (slot >= 0 && count >= this.heldCount) this.selected = slot;
        this.heldCount = count;
    }

    /**
     * Highlights the slot in the direction of the mouse, measured from the
     * wheel's center. Near the center nothing changes.
     * @param {number} dx - Mouse x minus the wheel's center x.
     * @param {number} dy - Mouse y minus the wheel's center y.
     */
    pointAt(dx, dy) {
        if (!this.isOpen || Math.hypot(dx, dy) < 40) return;
        const angle = Math.atan2(dx, -dy);
        this.selected = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    }

    /**
     * Closes the wheel and plays the selected emote, if any.
     * @returns {Object|null} The emote that was played.
     */
    release() {
        if (!this.isOpen) return null;
        const emote = this.selected >= 0 ? EMOTES[this.selected] : null;
        this.cancel();
        if (emote) this.play(emote);
        return emote;
    }

    /** Starts showing an emote bubble, replacing any current one. */
    play(emote) {
        this.current = emote;
        this.age = 0;
    }

    /** @param {number} frameScale - Frames passed since the last update (1 at 60 FPS). */
    update(frameScale = 1) {
        if (!this.current) return;
        this.age += frameScale;
        if (this.age >= EMOTE_FRAMES) this.current = null;
    }

    /** @returns {number} Bubble opacity from 0 to 1, fading at both ends. */
    visibility() {
        if (!this.current) return 0;
        const shown = Math.min(this.age, EMOTE_FRAMES - this.age) / EMOTE_FADE_FRAMES;
        return Math.max(0, Math.min(1, shown));
    }

    /**
     * Draws the emote bubble above the player, in screen pixels.
     * @param {number} x - Screen x of the top-center of the player's head.
     * @param {number} y - Screen y of the top of the player's head.
     */
    displayBubble(x, y) {
        if (!this.current) return;
        const alpha = this.visibility();
        // A small hop as the bubble appears.
        const hop = this.age < EMOTE_FADE_FRAMES ? (1 - this.age / EMOTE_FADE_FRAMES) * 6 : 0;
        const w = Math.max(40, this.current.label.length * 13 + 18);
        const h = 30;
        const bx = Math.round(x - w / 2);
        const by = Math.round(y - h - 14 - hop);
        push();
        drawingContext.globalAlpha = alpha;
        pixelBox(bx, by, w, h, false, 5, UI.panel);
        // Speech-bubble tail pointing down at the player.
        noStroke();
        fill(UI.edge);
        triangle(x - 6, by + h, x + 6, by + h, x, by + h + 8);
        fill(UI.panel);
        triangle(x - 4, by + h - 1, x + 4, by + h - 1, x, by + h + 5);
        this.drawEmote(this.current, x, by + h / 2, 18);
        pop();
    }

    /** Draws an emote's symbol centered on a point. */
    drawEmote(emote, x, y, size) {
        push();
        noStroke();
        fill(emote.color);
        if (emote.id === "love") {
            // A chunky pixel heart reads better than "<3".
            const p = Math.max(2, Math.round(size / 7));
            const rows = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
            const left = x - 3.5 * p;
            const top = y - 3 * p;
            rows.forEach((row, r) => [...row].forEach((cell, c) => {
                if (cell === "1") rect(left + c * p, top + r * p, p, p);
            }));
        } else {
            textAlign(CENTER, CENTER);
            textStyle(BOLD);
            textSize(size);
            text(emote.label, x, y - 1);
        }
        pop();
    }

    /**
     * Draws the wheel centered on the given screen point.
     * @param {number} cx - Wheel center x.
     * @param {number} cy - Wheel center y.
     */
    displayWheel(cx, cy) {
        if (!this.isOpen) return;
        const radius = 96;
        const slot = 50;
        push();
        // Dim ring behind the slots.
        noStroke();
        fill(20, 18, 28, 170);
        circle(cx, cy, (radius + slot * 0.75) * 2);
        stroke(UI.edge);
        strokeWeight(2);
        noFill();
        circle(cx, cy, (radius + slot * 0.75) * 2);

        // Pointer toward the selected slot.
        if (this.selected >= 0) {
            const angle = this.selected * Math.PI / 4;
            stroke(UI.edge);
            strokeWeight(3);
            line(cx, cy, cx + Math.sin(angle) * (radius - slot / 2 - 4),
                cy - Math.cos(angle) * (radius - slot / 2 - 4));
        }

        EMOTES.forEach((emote, i) => {
            const angle = i * Math.PI / 4;
            const sx = cx + Math.sin(angle) * radius;
            const sy = cy - Math.cos(angle) * radius;
            const active = i === this.selected;
            const size = active ? slot + 8 : slot;
            pixelBox(sx - size / 2, sy - size / 2, size, size, active, 6, UI.panel);
            this.drawEmote(emote, sx, sy, active ? 22 : 18);
        });

        // Hub with the controls hint.
        pixelBox(cx - 42, cy - 20, 84, 40, false, 6, UI.button);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        textSize(11);
        text("WASD/mouse", cx, cy - 7);
        fill(UI.muted);
        text("release Q", cx, cy + 8);
        pop();
    }
}
