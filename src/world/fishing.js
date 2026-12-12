import { UI, pixelPanel } from "../ui/pixelUI.js";
import { fitText } from "../ui/textScale.js";
import { drawItemIcon } from "../ui/itemIcons.js";

/**
 * Fishing at the town pond: cast, wait for a bite, then stop a sliding marker
 * inside the green zone of a timing bar. What bites is decided first, and
 * harder catches have a smaller zone and a faster marker.
 */

/** Casts the player gets each time they come back to town. */
export const CASTS_PER_VISIT = 5;

/** Frames (at 60 FPS) to wait for a bite, from shortest to longest. */
export const BITE_WAIT = { min: 70, max: 220 };

/** How many times the marker crosses the bar before the fish gets away. */
export const REEL_PASSES = 4;

/**
 * What can bite, how often (weights), and how hard it is: zone is the green
 * zone's share of the bar, speed is how many bar-widths the marker moves a second.
 */
export const CATCH_KINDS = {
    junk: { weight: 40, zone: 0.3, speed: 0.9 },
    gold: { weight: 30, zone: 0.22, speed: 1.15 },
    potion: { weight: 26, zone: 0.17, speed: 1.4 },
    boots: { weight: 4, zone: 0.09, speed: 1.9 }
};

/** Junk that comes up on the line, and what the game says about it. */
export const JUNK = [
    { name: "Soggy Sock", line: "Just the one. Where's the other one?" },
    { name: "Rusty Tin Can", line: "Someone's been littering." },
    { name: "Clump of Pondweed", line: "Very green. Very wet." },
    { name: "Message in a Bottle", line: "It says: \"buy the Whale Bundle\"." },
    { name: "Very Confused Duck", line: "You let it go. It quacks at you, betrayed." },
    { name: "Tiny Fish", line: "Too small to keep. You throw it back." },
    { name: "Old Bread Crust", line: "The ducks were saving that." }
];

/** Potions that can be fished up. */
export const FISHED_POTIONS = ["healing_potion", "mana_potion", "speed_potion", "shield_potion"];

/** The real gear piece that sometimes comes up. */
export const BOOTS_ID = "swift_boots";

/**
 * Picks what bites, weighted by CATCH_KINDS.
 * @param {Function} random - Returns a number from 0 to 1.
 * @returns {string} A key of CATCH_KINDS.
 */
export function rollKind(random = Math.random) {
    const kinds = Object.entries(CATCH_KINDS);
    const total = kinds.reduce((sum, [, kind]) => sum + kind.weight, 0);
    let roll = random() * total;
    for (const [name, kind] of kinds) {
        roll -= kind.weight;
        if (roll < 0) return name;
    }
    return kinds[kinds.length - 1][0];
}

/**
 * Works out the actual catch for a kind and puts it in the player's bag.
 * A second pair of boots comes up as a soggy one instead.
 * @param {string} kind - A key of CATCH_KINDS.
 * @param {Inventory} inventory - The player's items and gold.
 * @param {Function} random - Returns a number from 0 to 1.
 * @returns {{kind: string, name: string, line: string, item: Object|null, gold: number}}
 */
export function awardCatch(kind, inventory, random = Math.random) {
    if (kind === "boots" && !inventory.has(BOOTS_ID)) {
        inventory.add(BOOTS_ID);
        const item = inventory.getItem(BOOTS_ID);
        return { kind, name: item.name, line: "A real pair of boots! Equip them for extra speed.", item, gold: 0 };
    }
    if (kind === "boots") {
        return { kind: "junk", name: "Soggy Boot", line: "You already have the good pair. This one's full of water.", item: null, gold: 0 };
    }
    if (kind === "gold") {
        const before = inventory.gold;
        inventory.addGold(5 + Math.floor(random() * 16));
        const gold = inventory.gold - before;
        return { kind, name: gold + " Gold", line: gold > 0 ? "A soggy coin pouch! Someone's loss is your gain." : "Your coin pouch is already full.", item: null, gold };
    }
    if (kind === "potion") {
        const id = FISHED_POTIONS[Math.floor(random() * FISHED_POTIONS.length) % FISHED_POTIONS.length];
        const item = inventory.getItem(id);
        const added = inventory.add(id);
        return { kind, name: item.name, line: added ? "Still corked, still good." : "Your bag is full, so you toss it back.", item: added ? item : null, gold: 0 };
    }
    const junk = JUNK[Math.floor(random() * JUNK.length) % JUNK.length];
    return { kind: "junk", name: junk.name, line: junk.line, item: null, gold: 0 };
}

/**
 * One fishing session at the pond, drawn over the game like a shop.
 *
 * Phases: "waiting" (bobber in the water) -> "reeling" (timing bar) ->
 * "result" (what you caught, or that it got away). SPACE casts again from the
 * result while casts are left; ESC/TAB/X walks away.
 */
export class FishingGame {
    /**
     * @param {Inventory} inventory - Where catches go.
     * @param {{left: number}} casts - Casts left this town visit; shared between sessions.
     * @param {Object} options - {random, onCatch(result)}.
     */
    constructor(inventory, casts, { random = Math.random, onCatch = null } = {}) {
        this.inventory = inventory;
        this.casts = casts;
        this.random = random;
        this.onCatch = onCatch;
        this.closed = false;
        this.result = null;
        this.landed = 0;
        this.cast();
    }

    /** Throws the line in, using up a cast. With none left, just says so. */
    cast() {
        if (this.casts.left <= 0) {
            this.phase = "result";
            this.result = { kind: "none", name: "The fish are tired", line: "Come back after your next trip into the dungeon.", item: null, gold: 0 };
            return;
        }
        this.casts.left--;
        this.phase = "waiting";
        this.frames = 0;
        this.biteAt = BITE_WAIT.min + this.random() * (BITE_WAIT.max - BITE_WAIT.min);
        this.kind = rollKind(this.random);
        this.result = null;
    }

    /** @returns {Object} The current bite's difficulty, from CATCH_KINDS. */
    get difficulty() {
        return CATCH_KINDS[this.kind];
    }

    /** Where the green zone starts on the bar, from 0 to 1. Set when the fish bites. */
    startReeling() {
        this.phase = "reeling";
        this.frames = 0;
        this.zoneStart = 0.1 + this.random() * (0.8 - this.difficulty.zone);
    }

    /**
     * Where the marker is on the bar, from 0 to 1. It bounces end to end.
     * @returns {number}
     */
    get marker() {
        const travelled = this.frames / 60 * this.difficulty.speed;
        const t = travelled % 2;
        return t <= 1 ? t : 2 - t;
    }

    /** @returns {boolean} True if the marker is inside the green zone right now. */
    inZone() {
        const m = this.marker;
        return m >= this.zoneStart && m <= this.zoneStart + this.difficulty.zone;
    }

    /** Ends the cast as a miss with a line about why. */
    miss(name, line) {
        this.phase = "result";
        this.result = { kind: "miss", name, line, item: null, gold: 0 };
    }

    /**
     * Counts time: the bite arrives, and an unreeled fish gets away.
     * @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS.
     */
    update(frameScale = 1) {
        if (this.closed) return;
        this.frames += frameScale;
        if (this.phase === "waiting" && this.frames >= this.biteAt) this.startReeling();
        else if (this.phase === "reeling" && this.frames / 60 * this.difficulty.speed >= REEL_PASSES) {
            this.miss("It got away!", "Too slow. Press SPACE while the marker is in the green.");
        }
    }

    /** SPACE: reel in. Too early scares the fish; in the green lands it. */
    reel() {
        if (this.phase === "waiting") {
            this.miss("Too early!", "You yanked the line before anything bit. Wait for the splash.");
        } else if (this.phase === "reeling") {
            if (this.inZone()) {
                this.phase = "result";
                this.result = awardCatch(this.kind, this.inventory, this.random);
                this.landed++;
                this.onCatch?.(this.result);
            } else {
                this.miss("It got away!", "Missed the green zone. The fish swims off, smug.");
            }
        } else if (this.phase === "result") {
            this.cast();
        }
    }

    /**
     * @param {string} key - Lowercase key, with Space as " ".
     * @returns {boolean} True once the player walks away.
     */
    handleKey(key) {
        if (key === " " || key === "enter" || key === "f") this.reel();
        else if (["escape", "tab", "x"].includes(key)) this.closed = true;
        return this.closed;
    }

    /** A click reels, like SPACE. @returns {boolean} True once closed. */
    handleClick() {
        this.reel();
        return this.closed;
    }

    /** Draws the fishing panel over the game, in screen pixels. */
    display() {
        const w = Math.min(560, width - 40), h = 330;
        const x = (width - w) / 2, y = (height - h) / 2;
        const cx = width / 2;
        push();
        noStroke();
        fill(0, 0, 0, 150);
        rect(0, 0, width, height);
        pixelPanel(x, y, w, h);

        fill(255);
        textAlign(LEFT, CENTER);
        fitText("Pond Fishing", 220, 22);
        text("Pond Fishing", x + 26, y + 34);
        textAlign(RIGHT, CENTER);
        fill(UI.muted);
        const castsText = "Casts left: " + this.casts.left;
        fitText(castsText, 200, 14);
        text(castsText, x + w - 26, y + 34);

        const water = { x: x + 20, y: y + 62, w: w - 40, h: 130 };
        this.drawWater(water);
        if (this.phase === "reeling") this.drawBar(x + 40, y + 212, w - 80);
        if (this.phase === "result") this.drawResult(cx, y + 222, w);

        noStroke();
        fill(UI.muted);
        textAlign(CENTER, CENTER);
        const hint = this.phase === "waiting" ? "Wait for a bite...    ESC: Walk away"
            : this.phase === "reeling" ? "SPACE or click: Reel in when the marker is in the green!"
            : this.casts.left > 0 ? "SPACE: Cast again    ESC: Walk away" : "ESC: Walk away";
        fitText(hint, w - 40, 13);
        text(hint, cx, y + h - 24);
        pop();
    }

    /** The pond, with ripples and the bobber, which dips and splashes on a bite. */
    drawWater(r) {
        noStroke();
        fill(44, 92, 140);
        rect(r.x, r.y, r.w, r.h);
        const t = typeof millis === "function" ? millis() / 1000 : 0;
        stroke(110, 170, 215, 120);
        strokeWeight(2);
        for (let i = 0; i < 6; i++) {
            const wy = r.y + 18 + i * 20;
            const wx = r.x + ((i * 97 + t * 25) % (r.w - 40));
            line(wx, wy, wx + 26, wy);
        }
        // Reeds on the near shore.
        stroke(70, 120, 60);
        strokeWeight(3);
        for (let i = 0; i < 5; i++) line(r.x + 12 + i * 7, r.y + r.h, r.x + 10 + i * 8 + Math.sin(t + i) * 2, r.y + r.h - 30 - (i % 2) * 10);

        const bx = r.x + r.w / 2, by = r.y + r.h / 2 + 6;
        // Fishing line from the top-left corner (the player's rod) to the bobber.
        stroke(230, 230, 230, 160);
        strokeWeight(1);
        line(r.x + 30, r.y - 10, bx, by - 8);
        if (this.phase === "result") return;
        const biting = this.phase === "reeling";
        const bob = biting ? 5 + Math.sin(t * 30) * 3 : Math.sin(t * 3) * 2;
        noStroke();
        if (biting) {
            noFill();
            stroke(200, 230, 255, 200);
            strokeWeight(2);
            const ring = 18 + (t * 60) % 22;
            ellipse(bx, by + 6, ring * 2, ring * 0.7);
            noStroke();
            fill(255, 220, 90);
            textAlign(CENTER, CENTER);
            textSize(30);
            text("!", bx, by - 34);
        }
        fill(230, 70, 70);
        arc(bx, by + bob, 18, 18, PI, TWO_PI);
        fill(245);
        arc(bx, by + bob, 18, 18, 0, PI);
    }

    /** The timing bar: green zone, and the white marker sliding across. */
    drawBar(x, y, w) {
        const h = 26;
        noStroke();
        fill(UI.inner);
        rect(x, y, w, h);
        const zone = this.difficulty;
        fill(80, 190, 100);
        rect(x + w * this.zoneStart, y, w * zone.zone, h);
        fill(255);
        rect(x + w * this.marker - 3, y - 6, 6, h + 12);
        stroke(UI.edge);
        strokeWeight(2);
        noFill();
        rect(x, y, w, h);
    }

    /** What came up: an item icon for real items, then its name and a line. */
    drawResult(cx, y, w) {
        const r = this.result;
        const good = r.kind === "gold" || r.kind === "potion" || r.kind === "boots";
        let textX = cx;
        if (r.item) {
            drawItemIcon(r.item, cx - 150, y - 4, 36);
            textX = cx + 20;
        }
        noStroke();
        textAlign(CENTER, CENTER);
        fill(r.kind === "boots" ? [255, 210, 90] : good ? [140, 230, 150] : r.kind === "miss" || r.kind === "none" ? [230, 130, 120] : 255);
        const title = r.kind === "miss" || r.kind === "none" ? r.name : "Caught: " + r.name + (r.kind === "boots" ? "!!" : "");
        fitText(title, w - (r.item ? 160 : 40), 20);
        text(title, textX, y + 6);
        fill(UI.muted);
        fitText(r.line, w - 40, 13);
        text(r.line, cx, y + 38);
    }
}
