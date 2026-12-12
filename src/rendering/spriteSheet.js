import { brightSprite } from "./spriteArt.js";

/** A grid of equally sized animation frames in one image, read left to right. */
export class SpriteSheet {
    /**
     * @param {p5.Image} image - Loaded sprite sheet.
     * @param {number} cols - Number of frame columns.
     * @param {number} rows - Number of frame rows.
     */
    constructor(image, cols, rows) {
        this.image = image;
        this.cols = cols;
        this.rows = rows;
    }

    /** @returns {number} Total number of frames. */
    get frameCount() {
        return this.cols * this.rows;
    }

    /**
     * Draws one frame centered at the current origin.
     * @param {number} index - Frame number, wrapped to the sheet's size.
     * @param {number} w - Drawn width.
     * @param {number} h - Drawn height.
     */
    drawFrame(index, w, h, brightness = 1) {
        const frame = ((Math.floor(index) % this.frameCount) + this.frameCount) % this.frameCount;
        const frameWidth = this.image.width / this.cols;
        const frameHeight = this.image.height / this.rows;
        const sx = (frame % this.cols) * frameWidth;
        const sy = Math.floor(frame / this.cols) * frameHeight;
        imageMode(CORNER);
        image(brightSprite(this.image, brightness), -w / 2, -h / 2, w, h, sx, sy, frameWidth, frameHeight);
    }
}
