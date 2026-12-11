import { gameSettings } from "../config/gameSettings.js";

// Developer-tunable, under Dungeon > Riddles in the P menu.
gameSettings.define("Dungeon.Riddles.statueChance", "Riddle statue chance per floor", 0.4, 0, 1, 0.05);
gameSettings.define("Dungeon.Riddles.rewardGold", "Riddle reward gold", 60, 0, 500, 5);

// How close, in world pixels from the player's feet to the statue's base,
// the player must be to talk to it or have an emote count as an answer.
export const TALK_RANGE = 48;
// One pixel of statue art, in world pixels.
const PIXEL = 2;

/**
 * Riddles, keyed by the id of the emote that answers them (see EMOTES in
 * emoteWheel.js). Each line of a riddle is one line of its speech bubble.
 */
export const RIDDLES = {
    hello: [
        ["Two travellers meet on a dark road.", "What is the first thing they say?"],
        ["I have waited a thousand years", "for someone to greet me properly..."]
    ],
    gg: [
        ["The duel is over. It was fairly fought.", "What do you tell your opponent?"],
        ["Win or lose, a true mage", "says two letters at the end. Which?"]
    ],
    laugh: [
        ["A goblin slipped on his own bomb.", "How do you react?"],
        ["I told the last mage a joke", "about a skeleton with no guts. Well?"]
    ],
    alert: [
        ["A trap clicks under your foot!", "What do you shout?"],
        ["A bat swoops from the dark", "straight at your face! You cry..."]
    ],
    confused: [
        ["Show me a question", "without using a single word."],
        ["What does a puzzled mage", "show above their head?"]
    ],
    thinking: [
        ["What is the sound", "of a mage deep in thought?"],
        ["Silence, a pause, a trailing thought.", "Show me."]
    ],
    sad: [
        ["Your torch blows out", "and will never light again. You feel..."],
        ["Every friend I ever had", "crumbled to dust long ago. You feel..."]
    ],
    love: [
        ["I was carved by a careful hand.", "What do you feel for the one who made me?"],
        ["Cats, potions, and a warm hearth.", "What does every mage feel for them?"]
    ]
};

const PRAISE = ["Yes... you understand me.", "Correct! Few mages are so wise.", "Well answered, little mage."];

// Hooded statue on a pedestal. D dark stone, S stone, L light stone, M moss, E eyes.
const ART = [
    "....DDDDDD....", "...DSSSSSSD...", "..DSSLLLLSSD..", "..DSDDDDDDSD..", "..DSDEDDEDSD..",
    "..DSDDDDDDSD..", "..DSSDDDDSSD..", "...DSSSSSSD...", "..DDSSLLSSDD..", ".DSSSSLLSSSSD.",
    ".DSSSSLLSSSSD.", ".DSSMSLLSSSSD.", ".DSSSSLLSSMSD.", "..DSSSLLSSSD..", ".DDDDDDDDDDDD.",
    "DLLLLLLLLLLLLD", "DSSSSSSSSSSSSD", "DSSDDSSSSDDSSD", "DDDDDDDDDDDDDD"
];
const CRACKS = [[3, 8], [4, 9], [4, 10], [5, 11], [9, 2], [8, 3], [9, 4], [10, 15], [11, 16]];
const ART_W = ART[0].length * PIXEL;
const ART_H = ART.length * PIXEL;

/**
 * A stone statue that asks a riddle. The player answers by emoting near it:
 * the right emote earns a reward, a wrong one silences it for good.
 * States: "idle" (waiting), "asking", "solved" or "broken".
 */
export class RiddleStatue {
    /**
     * @param {number} x - World x of the center of the statue's base.
     * @param {number} y - World y of the bottom of the statue's base.
     * @param {Function} random - Returns numbers in [0, 1).
     */
    constructor(x, y, random = Math.random) {
        this.x = x;
        this.y = y;
        this.random = random;
        const ids = Object.keys(RIDDLES);
        this.answer = ids[Math.floor(random() * ids.length)];
        const options = RIDDLES[this.answer];
        this.riddle = options[Math.floor(random() * options.length)];
        this.state = "idle";
        this.speech = null;
        this.time = 0;
    }

    /** @returns {boolean} Whether the player's feet are close enough to talk. */
    isNear(player) {
        const box = player.getHitbox();
        return Math.hypot(box.x + box.w / 2 - this.x, box.y + box.h / 2 - this.y) <= TALK_RANGE;
    }

    /** @returns {string|null} The HUD prompt for a nearby player, or null. */
    prompt(player) {
        if (!this.isNear(player)) return null;
        if (this.state === "idle") return "SPACE: Talk to the statue";
        if (this.state === "asking") return "Answer the riddle with an emote: hold Q";
        return null;
    }

    /**
     * SPACE near the statue: it asks (or repeats) its riddle.
     * @returns {boolean} Whether the statue used the key press.
     */
    talk(player) {
        if (!this.isNear(player)) return false;
        if (this.state === "idle" || this.state === "asking") {
            this.state = "asking";
            this.speech = this.riddle;
            return true;
        }
        if (this.state === "broken") { this.speech = ["..."]; return true; }
        this.speech = ["Go on, little mage."];
        return true;
    }

    /**
     * An emote the player played. Counts as an answer only while the statue is
     * asking and the player is near it.
     * @param {Object} emote - One of EMOTES.
     * @returns {boolean|null} True if correct, false if wrong, null if it was not an answer.
     */
    hearEmote(emote, player) {
        if (this.state !== "asking" || !emote || !this.isNear(player)) return null;
        if (emote.id === this.answer) {
            this.state = "solved";
            this.speech = [PRAISE[Math.floor(this.random() * PRAISE.length)], "Take this, little mage."];
            return true;
        }
        this.state = "broken";
        this.speech = ["Wrong. I shall speak no more."];
        return false;
    }

    /** @param {number} frameScale - Frames passed since the last update (1 at 60 FPS). */
    update(frameScale = 1) {
        this.time += frameScale;
    }

    /** Draws the statue in world pixels. Call with the camera applied, before lighting. */
    display() {
        const broken = this.state === "broken";
        const palette = {
            D: broken ? "#2c2a29" : "#3d3a40", S: broken ? "#57524f" : "#77737e",
            L: broken ? "#6f6a66" : "#a7a2b0", M: "#5f7f45",
            E: this.state === "asking" ? "#7fe8ff" : this.state === "solved" ? "#ffd56a"
                : broken ? "#3a3633" : "#5b8a99"
        };
        const left = this.x - ART_W / 2, top = this.y - ART_H;
        push();
        noStroke();
        fill(0, 0, 0, 110);
        ellipse(this.x, this.y, ART_W + 6, 7);
        ART.forEach((row, r) => [...row].forEach((ch, c) => {
            if (!palette[ch]) return;
            fill(palette[ch]);
            rect(left + c * PIXEL, top + r * PIXEL, PIXEL, PIXEL);
        }));
        if (broken) {
            fill("#141212");
            for (const [c, r] of CRACKS) rect(left + c * PIXEL, top + r * PIXEL, PIXEL, PIXEL);
        }
        pop();
    }

    /** Draws the glow and sparkles after lighting, so they show in the dark. Camera applied. */
    displayGlow() {
        if (this.state !== "asking" && this.state !== "solved") return;
        const solved = this.state === "solved";
        const cy = this.y - ART_H + 10;
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 0.08);
        push();
        noStroke();
        const color = solved ? [255, 210, 100] : [120, 230, 255];
        for (let r = 34; r > 0; r -= 6) {
            fill(...color, 10 * pulse);
            circle(this.x, cy, r * 2);
        }
        // The eyes glow even in a dark room.
        fill(...color, 230);
        const eyeY = this.y - ART_H + 4 * PIXEL;
        rect(this.x - 2 * PIXEL, eyeY, PIXEL, PIXEL);
        rect(this.x + 1 * PIXEL, eyeY, PIXEL, PIXEL);
        if (solved) {
            fill(255, 228, 138, 220);
            for (let i = 0; i < 5; i++) {
                const angle = this.time * 0.03 + i * Math.PI * 2 / 5;
                const sx = this.x + Math.cos(angle) * 20, sy = cy + Math.sin(angle) * 14;
                rect(sx - 0.5, sy - 3, 1.5, 7);
                rect(sx - 3, sy - 0.5, 7, 1.5);
            }
        }
        pop();
    }

    /**
     * Draws what the statue is saying, in screen pixels.
     * @param {Object} camera - The game camera, for toScreen().
     * @param {Object} player - Speech only shows while the player is nearby.
     */
    displaySpeech(camera, player) {
        if (!this.speech || !this.isNear(player)) return;
        const [sx, sy] = camera.toScreen(this.x, this.y - ART_H);
        push();
        textSize(14);
        textAlign(CENTER, CENTER);
        const lineHeight = 19;
        const w = Math.max(...this.speech.map(line => textWidth(line))) + 24;
        const h = this.speech.length * lineHeight + 14;
        const left = sx - w / 2, top = sy - h - 18;
        noStroke();
        fill(this.state === "broken" ? color(180, 175, 170, 240) : color(250, 244, 226, 240));
        rect(left, top, w, h);
        triangle(sx - 7, top + h, sx + 7, top + h, sx, top + h + 9);
        fill(43, 37, 48);
        this.speech.forEach((line, i) => text(line, sx, top + 7 + lineHeight / 2 + i * lineHeight));
        pop();
    }
}

/**
 * Maybe places one statue on this floor, in a room without a fight, on a tile
 * with open floor all around it.
 * @param {Object} world - The generated floor.
 * @param {number} tileSize - Tile size in world pixels.
 * @param {Function} random - Returns numbers in [0, 1).
 * @param {Function} quietRoom - Whether a room may hold a statue.
 * @param {Set<string>} usedTiles - "col,row" tiles already taken; the statue's is added.
 * @returns {RiddleStatue|null}
 */
export function placeRiddleStatue(world, tileSize, random = Math.random, quietRoom = () => true, usedTiles = new Set()) {
    if (!world.roomIds || random() >= (gameSettings.get("Dungeon.Riddles.statueChance") ?? 0.4)) return null;
    const open = (col, row, id) => world.roomIds.get(col, row) === id && world.isFloor(col, row) && !world.isWall(col, row);
    const rooms = world.rooms.filter(quietRoom);
    // Shuffle so any quiet room can be picked.
    for (let i = rooms.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    }
    for (const room of rooms) {
        const spots = [];
        for (let row = room.y + 1; row < room.y + room.h - 1; row++) {
            for (let col = room.x + 1; col < room.x + room.w - 1; col++) {
                let clear = !usedTiles.has(col + "," + row);
                for (let dr = -1; dr <= 1 && clear; dr++) {
                    for (let dc = -1; dc <= 1 && clear; dc++) clear = open(col + dc, row + dr, room.id);
                }
                if (clear) spots.push([col, row]);
            }
        }
        if (!spots.length) continue;
        const [col, row] = spots[Math.floor(random() * spots.length)];
        usedTiles.add(col + "," + row);
        return new RiddleStatue((col + 0.5) * tileSize, (row + 0.9) * tileSize, random);
    }
    return null;
}
