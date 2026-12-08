/**
 * Draws the town: the ground art under everything, lantern posts in depth order
 * with the player, and the light strands and tree tops over the player so they
 * can walk beneath them.
 */
export class TownRenderer {
    // Opacity of the tree tops while the player is underneath them, so they stay visible.
    static UNDER_CANOPY_ALPHA = 110;

    /**
     * @param {p5.Image} ground - town.png: streets, buildings, and props.
     * @param {p5.Image} canopy - town_canopy.png: tree tops on a transparent background.
     * @param {p5.Image} [posts] - town_lanterns.png: lantern posts cut out of the ground art.
     * @param {p5.Image} [strands] - town_strands.png: hanging light strands cut out of the ground art.
     */
    constructor(ground, canopy, posts = null, strands = null) {
        this.ground = ground;
        this.canopy = canopy;
        this.posts = posts;
        this.strands = strands;
        // Read the canopy's pixels once, to tell whether the player is under a tree.
        this.canopy.loadPixels();
    }

    /**
     * The part of the town the camera can see, in world pixels, clamped to the image.
     * @param {Camera} camera - Camera in use.
     * @returns {number[]} [x, y, w, h].
     */
    visibleArea(camera) {
        const [cx, cy] = camera.snapped;
        const halfW = camera.viewWidth / (2 * camera.zoom) + 2;
        const halfH = camera.viewHeight / (2 * camera.zoom) + 2;
        const x = Math.max(0, Math.floor(cx - halfW));
        const y = Math.max(0, Math.floor(cy - halfH));
        const w = Math.min(this.ground.width, Math.ceil(cx + halfW)) - x;
        const h = Math.min(this.ground.height, Math.ceil(cy + halfH)) - y;
        return [x, y, w, h];
    }

    /**
     * Copies one region of an image to the same place in the world.
     * Drawing only what is on screen keeps the large town image cheap.
     */
    static drawRegion(img, [x, y, w, h]) {
        if (w > 0 && h > 0) image(img, x, y, w, h, x, y, w, h);
    }

    /**
     * Draws the ground. Call inside camera.apply(), before the player.
     * @param {Camera} camera - Camera in use.
     */
    display(camera) {
        TownRenderer.drawRegion(this.ground, this.visibleArea(camera));
    }

    /**
     * Redraws one lantern post on top of whatever is already drawn, so a player
     * or villager standing behind it is hidden by it.
     * @param {Lantern} lantern - Lantern post to draw.
     */
    displayLanternPost(lantern) {
        if (!this.posts) return;
        // A little wider and taller than the post, since its art can sit a few pixels off the flame point.
        const x = Math.max(0, lantern.x - 10);
        const y = Math.max(0, lantern.y - 11);
        TownRenderer.drawRegion(this.posts, [x, y,
            Math.min(this.posts.width, lantern.x + 11) - x,
            Math.min(this.posts.height, lantern.footY + 2) - y]);
    }

    /**
     * Draws the strands of lights hung over the streets. Call inside camera.apply(),
     * after the player, so the player walks under them.
     * @param {Camera} camera - Camera in use.
     */
    displayStrands(camera) {
        if (this.strands) TownRenderer.drawRegion(this.strands, this.visibleArea(camera));
    }

    /**
     * Draws the tree tops. Call inside camera.apply(), after the player.
     * @param {Camera} camera - Camera in use.
     * @param {Entity} player - Faded tree tops are used while this entity stands under one.
     */
    displayCanopy(camera, player) {
        const under = this.isUnderCanopy(player.x + player.size / 2, player.y + player.size / 2);
        push();
        if (under) tint(255, TownRenderer.UNDER_CANOPY_ALPHA);
        TownRenderer.drawRegion(this.canopy, this.visibleArea(camera));
        pop();
    }

    /**
     * @param {number} x - World x-coordinate.
     * @param {number} y - World y-coordinate.
     * @returns {boolean} True if a tree top covers the point.
     */
    isUnderCanopy(x, y) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (px < 0 || py < 0 || px >= this.canopy.width || py >= this.canopy.height) return false;
        // p5 may store the image at a higher pixel density; sample the matching pixel.
        const density = this.canopy.pixelDensity ? this.canopy.pixelDensity() : 1;
        const index = 4 * ((py * density) * this.canopy.width * density + px * density);
        return this.canopy.pixels[index + 3] > 127;
    }
}
