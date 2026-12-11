import { drawArt, drawArtRegion } from "../rendering/spriteArt.js";
import { drawCursor } from "./cursor.js";

/**
 * Fictional ad shown between some screens; no action authorizes a real payment.
 * Its pointer follows the mouse (click to press buttons), or moves with WASD
 * and clicks with SPACE.
 */
export class ParodyAd {
    constructor(index, continuation) {
        this.index = index % 3;
        this.continuation = continuation;
        this.stage = 0;
        this.x = 0.5;
        this.y = 0.5;
        this.done = false;
        // Last mouse position seen, so the pointer only jumps to the mouse when it moves.
        this.lastMouse = null;
    }
    /** Where the ad sits on screen, in pixels. */
    layout() {
        const h=Math.min(height-54, width*16/9-16, 850), w=h*9/16;
        return { x:(width-w)/2, y:(height-h)/2-6, w, h };
    }
    /** Puts the pointer at a screen position (clamped to the ad). */
    pointAt(mx, my) {
        const { x, y, w, h } = this.layout();
        this.x = Math.max(0, Math.min(1, (mx - x) / w));
        this.y = Math.max(0, Math.min(1, (my - y) / h));
    }
    /**
     * A mouse click at a screen position.
     * @returns {boolean} Whether the ad is finished.
     */
    clickAt(mx, my) {
        this.pointAt(mx, my);
        return this.click();
    }
    move(dx, dy) {
        this.x = Math.max(0, Math.min(1, this.x + dx));
        this.y = Math.max(0, Math.min(1, this.y + dy));
    }
    update(frames) {
        // Moving the mouse takes the pointer there; WASD still nudges it.
        if (typeof mouseX === "number") {
            const moved = this.lastMouse && (this.lastMouse[0] !== mouseX || this.lastMouse[1] !== mouseY);
            if (moved) this.pointAt(mouseX, mouseY);
            this.lastMouse = [mouseX, mouseY];
        }
        this.move((Number(keyIsDown(68))-Number(keyIsDown(65)))*0.012*frames,
            (Number(keyIsDown(83))-Number(keyIsDown(87)))*0.012*frames);
    }
    hit(x,y,w,h) { return this.x>=x && this.x<=x+w && this.y>=y && this.y<=y+h; }
    click() {
        if (this.done) return false;
        // Hitboxes use the same normalized coordinates as the PNGs.
        if (this.stage===0 && this.hit(.87,0,.13,.07)) this.stage=1;
        else if (this.stage===1 && this.hit(.10,.25,.12,.07)) this.stage=2;
        else if (this.stage===1 && this.hit(.24,.60,.52,.09)) this.done=true;
        else if (this.stage===2 && (this.hit(.80,.22,.12,.08) ||
            this.hit(.22,.63,.56,.09))) this.done=true;
        return this.done;
    }
    display() {
        const { x, y, w, h } = this.layout();
        push(); noStroke(); fill(0,0,0,235); rect(0,0,width,height);
        const page = this.stage===0 ? this.index : this.stage+2;
        drawArt(`v12/ad-${page}.png`,0,0,1,1,x,y,w,h);
        if (this.stage===2) {
            // Reuse the blank purple area to cover the old button, keeping the original frame.
            drawArtRegion("v12/ad-4.png",.205,.726,.017,.079,x+w*.225,y+h*.726,w*.55,h*.079);
        }
        // Override the old key wording on the generated middle page.
        if (this.stage===1) {
            fill(253,222,155); rect(x+w*.22,y+h*.547,w*.56,h*.043,2);
            fill(69,24,18); textAlign(CENTER,CENTER); textSize(Math.max(10,w*.035));
            text("Click X to remove ads",x+w*.5,y+h*.568);
        }
        noStroke(); fill(255); textAlign(CENTER,CENTER); textSize(14);
        text("Click to press   (or WASD to move, SPACE to click)",width/2,Math.min(height-10,y+h+17)); pop();
        // The game's own pointer, tip on the spot a click would press.
        drawCursor(x+w*this.x, y+h*this.y);
    }
}
