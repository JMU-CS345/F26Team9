/**
 * A zoomed view that follows a target around the world.
 * Positions are in world pixels; the camera's x and y are the world point shown
 * at the center of the screen. It eases toward its target and never shows past
 * the edges of the world.
 */
export class Camera {
    // Fraction of the remaining distance closed each 60 FPS frame; lower lags further.
    static FOLLOW = 0.12;

    // The camera the game is drawing through, so anything can call shakeScreen().
    static active = null;

    // Overall screen shake multiplier: 0 turns shaking off, 1 is normal.
    static SHAKE_SCALE = 1;
    // Strongest shake allowed, in world pixels, however many shakes overlap.
    static MAX_SHAKE = 10;

    /**
     * @param {number} zoom - Screen pixels per world pixel. Whole numbers keep pixel art crisp.
     */
    constructor(zoom = 2) {
        this.zoom = zoom;
        this.x = 0;
        this.y = 0;
        this.viewWidth = 0;
        this.viewHeight = 0;
        this.worldWidth = Infinity;
        this.worldHeight = Infinity;
        this.focusOffset = [0, 0];
        // Screen shake: strength in world pixels, frames left, and this frame's offset.
        this.shakeStrength = 0;
        this.shakeFrames = 0;
        this.shakeDuration = 1;
        this.shakeOffset = [0, 0];
        this.shakeTime = 0;
        Camera.active = this;
    }

    /**
     * Starts a screen shake. A stronger shake replaces a weaker one; a weaker
     * one never cuts a stronger one short.
     * @param {number} strength - Largest offset in world pixels.
     * @param {number} frames - How long it lasts, in 60 FPS frames.
     */
    shake(strength, frames = 15) {
        strength = Math.min(Camera.MAX_SHAKE, strength * Camera.SHAKE_SCALE);
        if (!(strength > 0) || !(frames > 0)) return;
        const current = this.shakeFrames > 0 ? this.shakeStrength * this.shakeFrames / this.shakeDuration : 0;
        if (strength < current) return;
        this.shakeStrength = strength;
        this.shakeFrames = this.shakeDuration = frames;
    }

    /**
     * Moves the shake on by one step. Called from follow(), so it runs once a
     * frame while the game is playing and stops while it is paused.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    updateShake(frameScale = 1) {
        if (this.shakeFrames <= 0) { this.shakeOffset = [0, 0]; return; }
        this.shakeFrames = Math.max(0, this.shakeFrames - frameScale);
        this.shakeTime += frameScale;
        // Fades out smoothly; squared so the end of the shake settles gently.
        const fade = this.shakeFrames / this.shakeDuration;
        const amount = this.shakeStrength * fade * fade;
        // Two sine waves at odd speeds look like a rumble rather than a wobble.
        const t = this.shakeTime;
        this.shakeOffset = [
            amount * (Math.sin(t * 2.3) * 0.7 + Math.sin(t * 5.1) * 0.3),
            amount * (Math.cos(t * 2.9) * 0.7 + Math.sin(t * 4.3) * 0.3)
        ];
    }

    /** Changes zoom without replacing the current camera or losing world bounds. */
    setZoom(zoom) {
        if (!Number.isFinite(zoom) || zoom <= 0) return;
        this.zoom = zoom;
        this.clamp();
    }

    /**
     * Sets the size of the screen area the camera draws into.
     * @param {number} w - View width in screen pixels.
     * @param {number} h - View height in screen pixels.
     */
    setView(w, h) {
        this.viewWidth = w;
        this.viewHeight = h;
        this.clamp();
    }

    /**
     * Sets the size of the world the camera must stay inside.
     * @param {number} w - World width in world pixels.
     * @param {number} h - World height in world pixels.
     */
    setBounds(w, h) {
        this.worldWidth = w;
        this.worldHeight = h;
        this.clamp();
    }

    /**
     * Centers the camera on a point immediately, without easing.
     * @param {number} x - World x-coordinate.
     * @param {number} y - World y-coordinate.
     */
    snapTo(x, y) {
        this.x = x;
        this.y = y;
        this.focusOffset = [0, 0];
        this.clamp();
    }

    /**
     * Eases the camera toward a point.
     * @param {number} x - World x-coordinate to follow.
     * @param {number} y - World y-coordinate to follow.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    follow(x, y, frameScale = 1) {
        // Same easing at any frame rate: close FOLLOW of the gap per 60 FPS frame.
        const blend = 1 - Math.pow(1 - Camera.FOLLOW, frameScale);
        this.x += (x - this.x) * blend;
        this.y += (y - this.y) * blend;
        this.clamp();
        this.updateShake(frameScale);
    }

    /** Blend toward a stable room focus without moving the player near the view edge. */
    followRoom(x,y,focus,weight=0.3,frameScale=1,easing=0.08) {
        const clamp=(value,limit)=>Math.max(-limit,Math.min(limit,value));
        const influence=Math.max(0,Math.min(0.6,weight));
        const dx=focus ? clamp((focus[0]-x)*influence,this.viewWidth/(4*this.zoom)) : 0;
        const dy=focus ? clamp((focus[1]-y)*influence,this.viewHeight/(4*this.zoom)) : 0;
        const blend = 1 - Math.pow(1 - easing, frameScale);
        this.focusOffset[0] += (dx - this.focusOffset[0]) * blend;
        this.focusOffset[1] += (dy - this.focusOffset[1]) * blend;
        this.follow(x+this.focusOffset[0],y+this.focusOffset[1],frameScale);
    }

    /**
     * Keeps the view inside the world. A world smaller than the view is centered.
     */
    clamp() {
        const halfWidth = this.viewWidth / (2 * this.zoom);
        const halfHeight = this.viewHeight / (2 * this.zoom);
        this.x = Camera.clampAxis(this.x, halfWidth, this.worldWidth);
        this.y = Camera.clampAxis(this.y, halfHeight, this.worldHeight);
    }

    /**
     * @param {number} value - Camera position on one axis.
     * @param {number} half - Half the view's size on that axis, in world pixels.
     * @param {number} size - World size on that axis.
     * @returns {number} Position that keeps the view inside the world.
     */
    static clampAxis(value, half, size) {
        if (!Number.isFinite(size)) return value;
        if (size <= half * 2) return size / 2;
        return Math.max(half, Math.min(value, size - half));
    }

    /**
     * Camera position snapped to whole screen pixels. Drawing from a fractional
     * position makes pixel art shimmer as the camera moves.
     * @returns {number[]} [x, y] in world pixels.
     */
    get snapped() {
        const zoom = this.zoom;
        // The shake is added after clamping so it can nudge past the world's edge.
        const x = this.x + this.shakeOffset[0];
        const y = this.y + this.shakeOffset[1];
        return [Math.round(x * zoom) / zoom, Math.round(y * zoom) / zoom];
    }

    /**
     * Converts a world position to a screen position.
     * @param {number} x - World x-coordinate.
     * @param {number} y - World y-coordinate.
     * @returns {number[]} [x, y] in screen pixels.
     */
    toScreen(x, y) {
        const [cx, cy] = this.snapped;
        return [
            (x - cx) * this.zoom + this.viewWidth / 2,
            (y - cy) * this.zoom + this.viewHeight / 2
        ];
    }

    /**
     * Screen position of the world's origin, used to make screen effects move with the world.
     * @returns {number[]} [x, y] in screen pixels.
     */
    get scroll() {
        const [cx, cy] = this.snapped;
        return [cx * this.zoom - this.viewWidth / 2, cy * this.zoom - this.viewHeight / 2];
    }

    /** World-space view bounds from the same snapped origin used to draw. */
    get viewBounds() {
        const [cx, cy] = this.snapped;
        const halfW = this.viewWidth / (2 * this.zoom);
        const halfH = this.viewHeight / (2 * this.zoom);
        return { left: cx - halfW, right: cx + halfW, top: cy - halfH, bottom: cy + halfH };
    }

    /** Includes objects touching the view edge and a small rounding margin. */
    static visible(view, x, y, w, h) {
        return x + w >= view.left - 1 && x <= view.right + 1
            && y + h >= view.top - 1 && y <= view.bottom + 1;
    }

    /** Applies the camera to p5's drawing transform. Wrap in push() and pop(). */
    apply() {
        const [cx, cy] = this.snapped;
        translate(this.viewWidth / 2, this.viewHeight / 2);
        scale(this.zoom);
        translate(-cx, -cy);
    }
}

/**
 * Shakes the game camera. Safe to call from anywhere, even before the camera exists.
 * @param {number} strength - Largest offset in world pixels.
 * @param {number} frames - How long it lasts, in 60 FPS frames.
 */
export function shakeScreen(strength, frames = 15) {
    Camera.active?.shake(strength, frames);
}

/**
 * Shakes the camera for something that happened at a world position. The shake
 * is weaker the further it is from the middle of the screen, and nothing
 * happens when it is well off screen.
 * @param {number} x - World x-coordinate of the event.
 * @param {number} y - World y-coordinate of the event.
 * @param {number} strength - Shake strength when it happens at the screen's center.
 * @param {number} frames - How long it lasts, in 60 FPS frames.
 */
export function shakeScreenAt(x, y, strength, frames = 15) {
    const camera = Camera.active;
    if (!camera) return;
    const reach = Math.max(camera.viewWidth, camera.viewHeight) / camera.zoom * 0.75;
    const distance = Math.hypot(x - camera.x, y - camera.y);
    if (!(reach > 0) || distance >= reach) return;
    camera.shake(strength * (1 - distance / reach), frames);
}
