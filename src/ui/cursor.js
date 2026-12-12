import { drawArt } from "../rendering/spriteArt.js";

/** Pixel-art pointer; x/y remain the actual mouse hit point. */
export function drawCursor(x, y, scale = 1.35) {
    drawArt("standard/cursor.png", 0, 0, 1, 1, x, y, 20 * scale, 28 * scale);
}
