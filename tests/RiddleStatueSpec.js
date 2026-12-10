import { RiddleStatue, RIDDLES, TALK_RANGE, placeRiddleStatue } from "../src/world/riddleStatue.js";
import { EMOTES } from "../src/ui/emoteWheel.js";

/** Jasmine unit tests for riddle statues answered with emotes. */
const TILE = 25;

function playerAt(x, y) {
    return { getHitbox: () => ({ x: x - 5, y: y - 5, w: 10, h: 10 }) };
}
const emote = id => EMOTES.find(e => e.id === id);

describe("Riddle statues", function () {
    it("has riddles for every emote, and only for emotes", function () {
        expect(Object.keys(RIDDLES).sort()).toEqual(EMOTES.map(e => e.id).sort());
        for (const options of Object.values(RIDDLES)) expect(options.length).toBeGreaterThan(0);
    });

    it("asks its riddle when the player talks to it up close", function () {
        const statue = new RiddleStatue(100, 100, () => 0);
        expect(statue.talk(playerAt(400, 400))).toBeFalse();
        expect(statue.talk(playerAt(100, 110))).toBeTrue();
        expect(statue.state).toBe("asking");
        expect(statue.speech).toBe(statue.riddle);
    });

    it("ignores emotes before the riddle and from far away", function () {
        const statue = new RiddleStatue(100, 100, () => 0);
        expect(statue.hearEmote(emote(statue.answer), playerAt(100, 110))).toBeNull();
        statue.talk(playerAt(100, 110));
        expect(statue.hearEmote(emote(statue.answer), playerAt(100 + TALK_RANGE * 3, 100))).toBeNull();
        expect(statue.state).toBe("asking");
    });

    it("rewards the right emote", function () {
        const statue = new RiddleStatue(100, 100, () => 0);
        statue.talk(playerAt(100, 110));
        expect(statue.hearEmote(emote(statue.answer), playerAt(100, 110))).toBeTrue();
        expect(statue.state).toBe("solved");
    });

    it("falls silent for good after a wrong emote", function () {
        const statue = new RiddleStatue(100, 100, () => 0);
        statue.talk(playerAt(100, 110));
        const wrong = EMOTES.find(e => e.id !== statue.answer);
        expect(statue.hearEmote(wrong, playerAt(100, 110))).toBeFalse();
        expect(statue.state).toBe("broken");
        expect(statue.hearEmote(emote(statue.answer), playerAt(100, 110))).toBeNull();
        expect(statue.prompt(playerAt(100, 110))).toBeNull();
    });

    it("can only be solved once", function () {
        const statue = new RiddleStatue(100, 100, () => 0);
        statue.talk(playerAt(100, 110));
        statue.hearEmote(emote(statue.answer), playerAt(100, 110));
        statue.talk(playerAt(100, 110));
        expect(statue.hearEmote(emote(statue.answer), playerAt(100, 110))).toBeNull();
    });
});

describe("Placing riddle statues", function () {
    // Room 1 is a 6x6 open room; room 0 is a single tile.
    const world = {
        rooms: [{ id: 0, x: 20, y: 20, w: 1, h: 1 }, { id: 1, x: 0, y: 0, w: 6, h: 6 }],
        roomIds: { get: (c, r) => (c >= 0 && r >= 0 && c < 6 && r < 6 ? 1 : c === 20 && r === 20 ? 0 : -1) },
        isFloor: (c, r) => (c >= 0 && r >= 0 && c < 6 && r < 6) || (c === 20 && r === 20),
        isWall: () => false
    };

    it("stands with open floor all around it, on a free tile", function () {
        const used = new Set(["2,2"]);
        for (let i = 0; i < 20; i++) {
            const statue = placeRiddleStatue(world, TILE, Math.random, () => true, new Set(used));
            if (!statue) continue;
            const col = Math.floor(statue.x / TILE), row = Math.floor(statue.y / TILE);
            expect(col).toBeGreaterThan(0); expect(col).toBeLessThan(5);
            expect(row).toBeGreaterThan(0); expect(row).toBeLessThan(5);
            expect(col + "," + row).not.toBe("2,2");
        }
    });

    it("only uses rooms it is allowed to", function () {
        expect(placeRiddleStatue(world, TILE, () => 0, room => room.id === 0)).toBeNull();
    });

    it("sometimes places none", function () {
        expect(placeRiddleStatue(world, TILE, () => 0.99)).toBeNull();
    });
});
