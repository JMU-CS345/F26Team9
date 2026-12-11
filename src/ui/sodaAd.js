import { UI, pixelPanel } from "./pixelUI.js";

/**
 * The commercial that plays when the player gets a soda. It is a YouTube video
 * shown through YouTube's own embedded player, so the video is never stored
 * in this project.
 */
export const SODA_AD = {
    // "Pepsi - Vending Machine": https://www.youtube.com/watch?v=WmNe1wS9_rI
    videoId: "WmNe1wS9_rI",
    // Seconds before the player is allowed to skip, like a real ad.
    skipAfter: 5,
    // Seconds before the ad closes on its own, in case the video never ends.
    maxSeconds: 75
};

/**
 * @param {string} videoId - YouTube video ID.
 * @returns {string} Address of YouTube's embedded player for the video, playing at once.
 */
export function adUrl(videoId) {
    return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId)
        + "?autoplay=1&controls=0&modestbranding=1&rel=0&playsinline=1";
}

/**
 * Makes the page element that shows the video. It ignores the mouse, so
 * clicks and keys still reach the game.
 * @param {string} url - Embedded player address.
 * @returns {HTMLIFrameElement|null} The element, or null outside a browser.
 */
function makeVideoFrame(url) {
    if (typeof document === "undefined") return null;
    const frame = document.createElement("iframe");
    frame.src = url;
    frame.title = "Commercial break";
    frame.allow = "autoplay; encrypted-media";
    Object.assign(frame.style, {
        position: "fixed", border: "0", zIndex: "10", pointerEvents: "none", background: "#000"
    });
    document.body.appendChild(frame);
    return frame;
}

/**
 * A "commercial break" over the game: a TV with the ad playing in it and a
 * skip countdown. The game is paused while it is open.
 */
export class SodaAd {
    // Width and height of the video, as a fraction of the screen at most.
    static MAX_WIDTH = 640;
    static SCREEN_FRACTION = 0.8;
    // Frame around the video and room for the title and skip line, in screen pixels.
    static BORDER = 14;
    static HEADER = 34;
    static FOOTER = 30;

    /**
     * @param {Object} ad - Video ID and timings, as in SODA_AD.
     * @param {Function} makeFrame - Creates the video element from a URL; replaceable in tests.
     */
    constructor(ad = SODA_AD, makeFrame = makeVideoFrame) {
        this.ad = ad;
        this.frames = 0;
        this.closed = false;
        this.frame = makeFrame(adUrl(ad.videoId));
    }

    /** @returns {number} Whole seconds until the ad can be skipped, 0 once it can. */
    get skipIn() {
        return Math.max(0, Math.ceil(this.ad.skipAfter - this.frames / 60));
    }

    /** @returns {boolean} True once the countdown is over. */
    get canSkip() {
        return this.skipIn === 0;
    }

    /**
     * Counts time. The ad closes by itself after maxSeconds.
     * @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS.
     * @returns {boolean} True if the ad is now closed.
     */
    update(frameScale) {
        this.frames += frameScale;
        if (this.frames >= this.ad.maxSeconds * 60) this.close();
        return this.closed;
    }

    /** Takes the video off the page. Safe to call more than once. */
    close() {
        this.closed = true;
        if (this.frame) {
            this.frame.remove();
            this.frame = null;
        }
    }

    /** Skips the ad if the countdown is over. @returns {boolean} True if it closed. */
    trySkip() {
        if (this.canSkip) this.close();
        return this.closed;
    }

    /**
     * Space, Enter, Escape, Tab, or X skip once allowed; every other key is ignored.
     * @param {string} key - Lowercase key name.
     * @returns {boolean} True if the ad closed.
     */
    handleKey(key) {
        if ([" ", "enter", "escape", "tab", "x"].includes(key)) return this.trySkip();
        return false;
    }

    /** A click anywhere skips once allowed. @returns {boolean} True if the ad closed. */
    handleClick() {
        return this.trySkip();
    }

    /**
     * Where the TV and its video go on a screen of the given size.
     * @returns {{tv: Object, video: Object}} Rectangles as {x, y, w, h}, in screen pixels.
     */
    layout(screenWidth, screenHeight) {
        const b = SodaAd.BORDER;
        const roomW = screenWidth * SodaAd.SCREEN_FRACTION - 2 * b;
        const roomH = screenHeight * SodaAd.SCREEN_FRACTION - 2 * b - SodaAd.HEADER - SodaAd.FOOTER;
        const w = Math.max(0, Math.floor(Math.min(SodaAd.MAX_WIDTH, roomW, roomH * 16 / 9)));
        const h = Math.floor(w * 9 / 16);
        const tvW = w + 2 * b;
        const tvH = h + 2 * b + SodaAd.HEADER + SodaAd.FOOTER;
        const tv = { x: Math.round((screenWidth - tvW) / 2), y: Math.round((screenHeight - tvH) / 2), w: tvW, h: tvH };
        const video = { x: tv.x + b, y: tv.y + b + SodaAd.HEADER, w, h };
        return { tv, video };
    }

    /**
     * Draws the TV over the game and lines the video up inside it, in screen pixels.
     * Call after everything else, so the HUD is covered too.
     */
    display() {
        const { tv, video } = this.layout(width, height);
        push();
        noStroke();
        fill(0, 0, 0, 190);
        rect(0, 0, width, height);
        pixelPanel(tv.x, tv.y, tv.w, tv.h);
        fill(0);
        rect(video.x, video.y, video.w, video.h);

        textAlign(CENTER, CENTER);
        fill(255, 210, 90);
        textSize(18);
        text("MESSAGE FROM SPONSOR", tv.x + tv.w / 2, tv.y + SodaAd.BORDER + SodaAd.HEADER / 2 - 2);
        textSize(13);
        fill(this.canSkip ? 255 : UI.muted);
        text(this.canSkip ? "SPACE or click: Skip ad" : "Skip ad in " + this.skipIn,
            tv.x + tv.w / 2, video.y + video.h + SodaAd.FOOTER / 2 + 2);
        pop();
        this.placeFrame(video);
    }

    /**
     * Moves the video element over the TV's screen, allowing for the canvas
     * being scaled or moved on the page.
     * @param {{x: number, y: number, w: number, h: number}} video - Screen area in canvas pixels.
     */
    placeFrame(video) {
        if (!this.frame || typeof drawingContext === "undefined") return;
        const page = drawingContext.canvas.getBoundingClientRect();
        const sx = page.width / width;
        const sy = page.height / height;
        Object.assign(this.frame.style, {
            left: page.left + video.x * sx + "px",
            top: page.top + video.y * sy + "px",
            width: video.w * sx + "px",
            height: video.h * sy + "px"
        });
    }
}
