import { drawArt } from "../rendering/spriteArt.js";

/**
 * Villager side quests. Each time the player comes back to town, a few
 * villagers have lost something somewhere out of the way (the windmill, the
 * docks, the woods: see questSpots in town.json). The player takes one job at
 * a time, finds the item, and brings it back for gold. Heading into the dungeon
 * ends the job unfinished.
 *
 * All art is existing PNGs: the lost item's icon (from src/assets/items) floats
 * over the villager offering the job and over the spot where it lies, and a
 * gold coin floats over the villager once the item is found.
 */

/** Things each kind of villager loses. {where} becomes the spot's description. */
export const QUEST_ITEMS = {
    farmer: [
        { name: "Pet Slime", art: "items/slime_head.png",
            ask: "My pet slime Gloopy wandered off {where}. Could you bring him home?",
            thanks: "Gloopy! You're all sticky. Thank you, friend!" },
        { name: "Barn Lantern", art: "items/enchanted_lantern.png",
            ask: "I left my lantern {where} after the late harvest. Fetch it for me?",
            thanks: "Now I can find the barn again. Much obliged!" }
    ],
    baker: [
        { name: "Egg Timer", art: "items/enchanted_hourglass.png",
            ask: "I dropped my egg timer {where}. My bread's been burning ever since!",
            thanks: "My egg timer! No more charcoal loaves." },
        { name: "Jar of Ember Jam", art: "items/flame_jar.png",
            ask: "A jar of my ember jam fell off the delivery cart {where}. Could you find it?",
            thanks: "Not a drop spilled! You're a treasure." },
        { name: "Secret Recipe", art: "items/spell_of_knowledge.png",
            ask: "The wind blew my secret recipe away {where}. Please don't read it!",
            thanks: "You didn't read it, did you? ...Thank you!" }
    ],
    guard: [
        { name: "Patrol Lantern", art: "items/enchanted_lantern.png",
            ask: "I dropped my lantern on patrol {where}. Don't tell the captain.",
            thanks: "The captain will never know. Good work." },
        { name: "Lucky Medallion", art: "items/golden_rune.png",
            ask: "Lost my lucky medallion {where}. I can't guard anything without it.",
            thanks: "My luck is back! Nobody gets past me now." }
    ],
    elder: [
        { name: "Old Diary", art: "items/ancient_tome.png",
            ask: "I left my diary {where} while napping. My memory isn't what it was.",
            thanks: "Ah, my diary! Now, what was I doing?" },
        { name: "Wedding Ring", art: "items/arcane_ring.png",
            ask: "I lost my wedding ring {where}. Fifty years I've worn it!",
            thanks: "Fifty years and one afternoon. Thank you, dear." },
        { name: "Locket", art: "items/heart_pendant_1.png",
            ask: "My locket slipped off {where}. It has my late cat's picture in it.",
            thanks: "Whiskers, there you are. Bless you." },
        { name: "Toy Crown", art: "items/goblin_crown.png",
            ask: "My grandson lost his toy crown {where}. He refuses to rule without it.",
            thanks: "Long live the little king! Thank you." }
    ]
};

/** Every PNG side quests use, for preloading. */
export const QUEST_ART = [...new Set([
    ...Object.values(QUEST_ITEMS).flat().map(item => item.art), "pickups/gold-coin.png"])];

/** How many villagers have a job each time the player comes back to town. */
export const OFFERS_PER_VISIT = 3;

/** How close the player's feet must be to pick up a lost item, in world pixels. */
export const PICKUP_RANGE = 30;

/**
 * Gold for a job: farther from the villager's home pays more.
 * @param {{x: number, y: number}} home - Where the villager lives (feet).
 * @param {{x: number, y: number}} spot - Where the item was lost.
 * @returns {number} Gold, a multiple of 5, from 30 up.
 */
export function questReward(home, spot) {
    const distance = Math.hypot(spot.x - home.x, spot.y - home.y);
    return 30 + Math.round(distance / 40 / 5) * 5;
}

/** Feet of a villager or player, as [x, y]. */
function feetOf(entity) {
    if (entity.feet) return entity.feet;
    const box = entity.getHitbox();
    return [box.x + box.w / 2, box.y + box.h / 2];
}

/** Where a villager's feet start, as {x, y}. */
function homeOf(villager) {
    const hb = villager.hitbox;
    return { x: villager.home.x + hb.x + hb.w / 2, y: villager.home.y + hb.y + hb.h / 2 };
}

export class SideQuests {
    /**
     * @param {Object[]} spots - Out-of-the-way places, {id, where, x, y}, from town.json.
     * @param {Function} random - Returns a number from 0 to 1.
     */
    constructor(spots, random = Math.random) {
        this.spots = spots;
        this.random = random;
        // Villager -> {item, spot, reward}: jobs on offer this visit.
        this.offers = new Map();
        // The accepted job: {giver, item, spot, reward, found}. Only one at a time.
        this.active = null;
        this.completed = 0;
        this.abandoned = 0;
        this.age = 0;
    }

    pickFrom(list) {
        return list[Math.floor(this.random() * list.length) % list.length];
    }

    /**
     * New jobs for a new town visit.
     * @param {Villager[]} villagers - Everyone in town.
     */
    refresh(villagers) {
        this.offers.clear();
        const usedSpots = new Set(this.active ? [this.active.spot.id] : []);
        const pool = villagers.filter(v => v !== this.active?.giver && !v.shop && QUEST_ITEMS[v.type]);
        for (let n = 0; n < OFFERS_PER_VISIT && pool.length; n++) {
            const villager = pool.splice(Math.floor(this.random() * pool.length) % pool.length, 1)[0];
            const spots = this.spots.filter(spot => !usedSpots.has(spot.id));
            if (!spots.length) break;
            // Lean toward places far from the villager's home, so jobs send the player across town.
            const home = homeOf(villager);
            const far = [...spots].sort((a, b) =>
                Math.hypot(b.x - home.x, b.y - home.y) - Math.hypot(a.x - home.x, a.y - home.y));
            const spot = this.pickFrom(far.slice(0, Math.max(1, Math.ceil(far.length / 2))));
            usedSpots.add(spot.id);
            this.offers.set(villager, { item: this.pickFrom(QUEST_ITEMS[villager.type]), spot, reward: questReward(home, spot) });
        }
    }

    /**
     * Ends the accepted job unfinished, as when the player heads into the dungeon.
     * Its tracker and map marker go away, and no reward is paid.
     * @returns {Object|null} The job that was dropped, or null if there was none.
     */
    abandon() {
        const dropped = this.active;
        this.active = null;
        if (dropped) this.abandoned++;
        return dropped;
    }

    /** @returns {Object|null} The job a villager is offering, if any. */
    offerFor(villager) {
        return this.offers.get(villager) ?? null;
    }

    /** @returns {string} The ask with the spot filled in. */
    static askText(job) {
        return job.item.ask.replace("{where}", job.spot.where);
    }

    /**
     * Talking to a villager who has a job, is waiting on one, or is owed an item.
     * @param {Villager} villager - Who the player is talking to.
     * @param {Entity} player - The player, for the villager to face.
     * @param {Inventory} inventory - Where the reward goes.
     * @returns {{message: string, gold: number}|null} What to show, or null if the
     *   villager has nothing to do with quests (they chat as usual).
     */
    talk(villager, player, inventory) {
        const active = this.active;
        if (active?.giver === villager) {
            villager.talkTo(player);
            if (!active.found) {
                villager.say("Any luck finding my " + active.item.name + "?");
                return { message: "Look " + active.spot.where + ". It's marked on your map (M).", gold: 0 };
            }
            inventory.addGold(active.reward);
            villager.say(active.item.thanks);
            this.active = null;
            this.completed++;
            return { message: villager.name + " pays you " + active.reward + " gold!", gold: active.reward };
        }
        const offer = this.offerFor(villager);
        if (!offer) return null;
        villager.talkTo(player);
        if (active) {
            villager.say("I could use a hand, once you've helped " + active.giver.name + ".");
            return { message: "Finish your job for " + active.giver.name + " first.", gold: 0 };
        }
        this.offers.delete(villager);
        this.active = { giver: villager, ...offer, found: false };
        villager.say("Could you help me? I'll pay " + offer.reward + " gold.");
        return { message: villager.name + ": \"" + SideQuests.askText(offer) + "\"", gold: 0 };
    }

    /** @returns {boolean} True if the player is standing at the lost item. */
    nearItem(player) {
        if (!this.active || this.active.found) return false;
        const [x, y] = feetOf(player);
        return Math.hypot(x - this.active.spot.x, y - this.active.spot.y) <= PICKUP_RANGE;
    }

    /** Picks up the lost item. @returns {string} A line to show, or "" if not in reach. */
    pickUp(player) {
        if (!this.nearItem(player)) return "";
        this.active.found = true;
        return "Found the " + this.active.item.name + "! Bring it back to " + this.active.giver.name + ".";
    }

    /**
     * What SPACE would do here, for the HUD prompt.
     * @returns {string|null}
     */
    prompt(player, villager) {
        if (this.nearItem(player)) return "SPACE: Pick up the " + this.active.item.name;
        if (!villager) return null;
        if (this.active?.giver === villager && this.active.found) {
            return "SPACE: Give the " + this.active.item.name + " to " + villager.name;
        }
        if (this.offerFor(villager) && !this.active) return "SPACE: " + villager.name + " has a job for you";
        return null;
    }

    /** @returns {string|null} The current job, for the HUD under the gold. */
    trackerText() {
        const a = this.active;
        if (!a) return null;
        return a.found
            ? "Quest: Bring the " + a.item.name + " back to " + a.giver.name + " (" + a.reward + " gold)"
            : "Quest: Find " + a.giver.name + "'s " + a.item.name + " " + a.spot.where;
    }

    /** @returns {{icon: string, x: number, y: number}|null} Where the town map should point. */
    mapMarker() {
        const a = this.active;
        if (!a) return null;
        if (!a.found) return { icon: a.item.art, x: a.spot.x, y: a.spot.y };
        const [x, y] = feetOf(a.giver);
        return { icon: "pickups/gold-coin.png", x, y };
    }

    /** @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS. */
    update(frameScale) {
        this.age += frameScale;
    }

    /** @returns {number} Pixels up or down for floating icons. */
    bob(offset = 0) {
        return Math.sin((this.age + offset) * 0.08) * 2;
    }

    /**
     * Things to draw in the world, sorted with villagers by their feet: the lost
     * item where it lies, and icons over villagers' heads.
     * @param {Function} visible - visible(x, y, w, h), true if on screen.
     * @returns {{sortY: number, display: Function}[]}
     */
    drawables(visible) {
        const list = [];
        const a = this.active;
        if (a && !a.found && visible(a.spot.x - 12, a.spot.y - 30, 24, 34)) {
            list.push({ sortY: a.spot.y, display: () =>
                drawArt(a.item.art, 0, 0, 1, 1, a.spot.x - 8, a.spot.y - 18 + this.bob(), 16, 16) });
        }
        const overHead = (villager, art, i) => {
            if (!visible(villager.x, villager.y - 20, villager.size, villager.size + 20)) return;
            list.push({ sortY: villager.feet[1] + 0.5, display: () =>
                drawArt(art, 0, 0, 1, 1, villager.x + villager.size / 2 - 6, villager.y - 8 + this.bob(i * 20), 12, 12) });
        };
        if (!a) [...this.offers].forEach(([villager, offer], i) => overHead(villager, offer.item.art, i));
        if (a?.found) overHead(a.giver, "pickups/gold-coin.png", 0);
        return list;
    }

    /** @returns {Object[]} A soft glow over the lost item, so it shows at night. */
    getLights() {
        const a = this.active;
        if (!a || a.found) return [];
        return [{ x: a.spot.x, y: a.spot.y - 10, radius: 45, color: [1.0, 0.9, 0.55] }];
    }
}
