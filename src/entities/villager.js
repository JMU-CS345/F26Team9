import { Entity } from "./entity.js";
import { PotionGlow } from "../combat/itemEffects.js";
import { findPath } from "../world/pathfinding.js";

/**
 * Townsfolk who wander near a home spot, chat when the player presses Space,
 * and react (harmlessly) to anything the player throws at them. Villagers are
 * passed to spells and fire bombs in place of enemies while in town, so they
 * get hit exactly like enemies do, but they never lose health or die: each
 * spell triggers its own reaction instead.
 */

export const VILLAGER_TYPES = ["farmer", "baker", "guard", "elder"];

/** Sprite sheet for each villager type, in the same layout as the mage's. */
export const VILLAGER_SHEET_PATHS = Object.fromEntries(VILLAGER_TYPES.map(type =>
    [type, "src/assets/npcs/villager-" + type + "-walk-8dir.png"]));

// Column order of every walk sheet; each column has two walk-frame rows.
const SHEET_DIRECTIONS = ["south", "southeast", "east", "northeast",
    "north", "northwest", "west", "southwest"];
const FRAME_SIZE = 64;

/**
 * Cuts two walk frames per facing direction out of a villager sheet.
 * @param {p5.Image} sheet - Loaded villager sprite sheet.
 * @returns {Object} Direction-to-[frame0, frame1] mapping.
 */
export function createVillagerSprites(sheet) {
    const sprites = {};
    SHEET_DIRECTIONS.forEach((direction, column) => {
        sprites[direction] = [0, 1].map(row =>
            sheet.get(column * FRAME_SIZE, row * FRAME_SIZE, FRAME_SIZE, FRAME_SIZE));
    });
    return sprites;
}

/**
 * How each thing the player can do affects a villager.
 *   state: what the villager does for a while ("burning" runs in panic,
 *     "frozen"/"shocked"/"stunned" cannot move, "dazed" stumbles in circles,
 *     "healed" hops happily, "curious" stops to look at the player).
 *   frames: how long it lasts, in 60 FPS frames.
 *   knock: knockback speed, along the hit or away from a blast.
 *   soot: frames the villager stays blackened afterwards.
 *   hostile: counts toward the villager losing patience with the player.
 */
export const VILLAGER_REACTIONS = {
    fire_bolt: { state: "burning", frames: 180, hostile: true, soot: 300 },
    ice_shard: { state: "frozen", frames: 180, hostile: true },
    mind_spike: { state: "dazed", frames: 210, hostile: true },
    stone_shot: { state: "stunned", frames: 45, knock: 5, hostile: true },
    lightning: { state: "shocked", frames: 80, soot: 360, hostile: true },
    fire_bomb: { state: "stunned", frames: 60, knock: 7, soot: 600, hostile: true },
    heal_spell: { state: "healed", frames: 120 },
    potion: { state: "curious", frames: 100 },
    hit: { state: "stunned", frames: 30, hostile: true }
};

// Hostile hits in a short while before a villager loses patience: guards give
// chase, everyone else runs away.
export const VILLAGER_PATIENCE = 3;

// What each villager says. "talk" lines cycle when the player presses Space;
// the rest are picked at random when the matching thing happens.
export const VILLAGER_LINES = {
    farmer: {
        talk: ["Crops are coming in nicely this year.",
            "Something's been digging under my fence at night. Something big.",
            "Mind the river. The current's stronger than it looks.",
            "Going down the stairs? Bring me back a turnip if you find one."],
        fire_bolt: ["My overalls are ON FIRE!", "Not the hat! NOT THE HAT!"],
        ice_shard: ["F-f-frost already? The c-crops...", "Brrrr!"],
        mind_spike: ["Why are the chickens talking to me?", "I can taste colors..."],
        stone_shot: ["Ow! Rocks belong in the field!", "Oof!"],
        lightning: ["Bzzt! My hair!", "So THAT'S what lightning feels like."],
        fire_bomb: ["My eyebrows!", "Was that a bomb?!"],
        heal_spell: ["My back hasn't felt this good in years!"],
        potion: ["What's in those bottles, anyway?"],
        hit: ["Hey!"],
        fed_up: ["Leave me be, you menace!"]
    },
    baker: {
        talk: ["Fresh bread! Well... fresh this morning.",
            "The merchant by the fountain overcharges. Don't tell him I said so.",
            "Toss your experience into the fountain. Folks say it makes you stronger.",
            "Come back in one piece and I'll bake you something."],
        fire_bolt: ["I said CRISPY, not ME!", "Fire! Somebody get a bucket!"],
        ice_shard: ["Keep my d-dough cold, not ME!"],
        mind_spike: ["Did the bread just wink at me?"],
        stone_shot: ["Ow! That's harder than my day-old rolls!"],
        lightning: ["Eek! My whisk is magnetized!"],
        fire_bomb: ["Did the oven explode again?!"],
        heal_spell: ["Oh my, I feel wonderful!"],
        potion: ["Careful, those things stain aprons."],
        hit: ["Watch it!"],
        fed_up: ["Help! The mage has gone mad!"]
    },
    guard: {
        talk: ["The dungeon stairs are north. Nobody comes back the same.",
            "Stay out of trouble, mage.",
            "Keep your spells pointed at monsters, not citizens.",
            "Each floor goes deeper. Each floor gets meaner."],
        fire_bolt: ["Hot! Hot! The armor makes it worse!"],
        ice_shard: ["F-frozen to my p-post..."],
        mind_spike: ["Halt! Who goes... wait, where am I?"],
        stone_shot: ["Assaulting an officer? Bold."],
        lightning: ["Metal armor! Why did it have to be METAL?!"],
        fire_bomb: ["Explosives in town?!"],
        heal_spell: ["...Thanks. I'm still watching you."],
        potion: ["No drinking on duty. Your duty, I mean."],
        hit: ["Oi!"],
        fed_up: ["HALT! That's enough, mage!"],
        caught: ["Consider this a warning. Next time it's the stocks."]
    },
    elder: {
        talk: ["In my day, we fought slimes with a stick. Uphill.",
            "The fountain grants power to those who offer their experience.",
            "The dungeon changes every time you enter it. Trust nothing.",
            "Rest, young one. The town will be here when you return."],
        fire_bolt: ["Warm! Finally, my old bones are warm!", "Ah, my beard!"],
        ice_shard: ["Brrr... reminds me of the long winter."],
        mind_spike: ["I remember everything... and nothing."],
        stone_shot: ["Ow! Have you no respect for your elders?"],
        lightning: ["Ah! That cleared up my arthritis!"],
        fire_bomb: ["Eh? What? Speak up!"],
        heal_spell: ["I feel sixty again!"],
        potion: ["Back in my day, potions tasted like dirt."],
        hit: ["Hmph!"],
        fed_up: ["Hooligan! I'm telling your mother!"]
    }
};

// Walking speed of each type, in world pixels per 60 FPS frame (the mage walks at 2).
const WALK_SPEEDS = { farmer: 0.75, baker: 0.7, guard: 0.8, elder: 0.5 };

// States that keep a villager rooted to the spot.
const ROOTED = new Set(["frozen", "shocked", "stunned", "healed", "curious"]);

// How close the player's feet must be to a villager's feet to talk.
export const TALK_RANGE = 34;

// How long a line of speech stays up, in 60 FPS frames.
const SPEECH_FRAMES = 160;
// How long a villager stares at something they walked over to check, in 60 FPS frames.
export const VISIT_LOOK_FRAMES = 300;
// Walking speed while hurrying over to look, as a multiple of their usual speed.
const VISIT_HURRY = 1.5;
// Most tiles searched when planning a walk; keeps a hopeless search from stalling a frame.
const VISIT_SEARCH = 6000;

export class Villager extends Entity {
    /**
     * @param {Object} spot - {type, name, x, y, wander}: x and y are where the
     *   villager's feet start, and wander is how far from there they stroll.
     * @param {Object} sprites - Directional frames from createVillagerSprites().
     * @param {Function} random - Returns a number in [0, 1); replaceable in tests.
     */
    constructor(spot, sprites = {}, random = Math.random) {
        const type = VILLAGER_LINES[spot.type] ? spot.type : "farmer";
        super(0, 0, 32, WALK_SPEEDS[type], sprites);
        this.type = type;
        this.name = spot.name || type[0].toUpperCase() + type.slice(1);
        this.random = random;
        // Same feet as the player, so villagers fit the same gaps.
        this.hitbox = { x: 9, y: 22, w: 14, h: 8 };
        this.animationDelay = 12;
        this.home = {
            x: spot.x - (this.hitbox.x + this.hitbox.w / 2),
            y: spot.y - (this.hitbox.y + this.hitbox.h / 2)
        };
        this.wanderRadius = spot.wander ?? 100;
        this.talkIndex = 0;
        this.reset();
    }

    /** Puts the villager back at home, calm and quiet. Called on entering town. */
    reset() {
        this.x = this.home.x;
        this.y = this.home.y;
        this.direction = "south";
        this.reaction = null;
        this.speech = null;
        this.sootFrames = 0;
        this.grudge = 0;
        this.grudgeTimer = 0;
        this.temper = 0;
        this.talkFrames = 0;
        this.knockX = 0;
        this.knockY = 0;
        this.target = null;
        this.idleFrames = 30 + this.random() * 120;
        this.stuckFrames = 0;
        this.panicTimer = 0;
        this.dazeAngle = 0;
        this.age = this.random() * 1000;
        this.seenEffects = new WeakSet();
        // A walk over to look at something: see investigate().
        this.visit = null;
        this.stop();
    }

    /** Villagers can always be hit again: spells treat them as living targets. */
    isAlive() {
        return true;
    }

    /** @returns {number[]} The middle of the villager's feet, [x, y]. */
    get feet() {
        return [this.x + this.hitbox.x + this.hitbox.w / 2, this.y + this.hitbox.y + this.hitbox.h / 2];
    }

    /** @returns {string|null} The current reaction state, or null when calm. */
    get state() {
        return this.reaction ? this.reaction.state : null;
    }

    /**
     * Called by spells and fire bombs. Villagers take no damage; they react.
     * @param {number} amount - Ignored.
     * @param {Object} source - {spell, x, y, dx, dy}: what hit them, where, and
     *   which way it was travelling.
     */
    takeDamage(amount, source = {}) {
        this.react(source.spell || "hit", source);
    }

    /**
     * Starts the reaction to a spell, item, or anything else.
     * @param {string} kind - Key of VILLAGER_REACTIONS (unknown kinds count as "hit").
     * @param {Object} source - {x, y, dx, dy}, used for knockback.
     */
    react(kind, source = {}) {
        if (!VILLAGER_REACTIONS[kind]) kind = "hit";
        const reaction = VILLAGER_REACTIONS[kind];
        this.reaction = { state: reaction.state, frames: reaction.frames, kind };
        this.target = null;
        this.talkFrames = 0;
        if (reaction.soot) this.sootFrames = Math.max(this.sootFrames, reaction.soot);
        if (reaction.knock) {
            let [dx, dy] = [source.dx, source.dy];
            if (dx === undefined && source.x !== undefined) {
                const [fx, fy] = [this.x + this.size / 2, this.y + this.size / 2];
                const length = Math.hypot(fx - source.x, fy - source.y);
                [dx, dy] = length > 0 ? [(fx - source.x) / length, (fy - source.y) / length] : [0, 1];
            }
            if (dx !== undefined) {
                this.knockX = dx * reaction.knock;
                this.knockY = dy * reaction.knock;
            }
        }

        if (reaction.hostile) {
            this.grudge++;
            this.grudgeTimer = 600;
            if (this.grudge >= VILLAGER_PATIENCE) {
                // Fed up: guards chase the player, everyone else runs away.
                this.temper = 300;
                this.grudge = 0;
                this.say(this.pick("fed_up"));
                return;
            }
        }
        this.say(this.pick(kind));
    }

    /**
     * Reacts to spells and potions the player uses nearby that do not hit
     * anyone: a heal spell splashes onto villagers close to the caster, and a
     * potion catches their eye.
     * @param {Object[]} effects - The player's active spell and item effects.
     */
    noticeEffects(effects) {
        const [cx, cy] = [this.x + this.size / 2, this.y + this.size / 2];
        for (const effect of effects) {
            if (this.seenEffects.has(effect)) continue;
            let kind = null;
            let range = 0;
            if (effect.spell === "heal_spell" && effect.center) { kind = "heal_spell"; range = 70; }
            else if (effect instanceof PotionGlow) { kind = "potion"; range = 90; }
            if (!kind) continue;
            const [ex, ey] = effect.center;
            if (Math.hypot(ex - cx, ey - cy) > range) continue;
            this.seenEffects.add(effect);
            this.react(kind);
            if (kind === "potion") this.face(ex, ey);
        }
    }

    /**
     * Stops, turns to the player, and says the next of their usual lines.
     * @param {Entity} player - The player talking to them.
     * @returns {string} What they said.
     */
    talkTo(player) {
        const lines = VILLAGER_LINES[this.type].talk;
        const line = lines[this.talkIndex % lines.length];
        this.talkIndex++;
        this.target = null;
        this.talkFrames = SPEECH_FRAMES;
        this.face(player.x + player.size / 2, player.y + player.size / 2);
        this.stop();
        this.say(line);
        return line;
    }

    /** Shows a speech bubble over the villager. */
    say(text) {
        if (text) this.speech = { text, frames: SPEECH_FRAMES };
    }

    /** @returns {string|undefined} A random line for the situation. */
    pick(kind) {
        const lines = VILLAGER_LINES[this.type][kind] || VILLAGER_LINES[this.type].hit;
        return lines[Math.floor(this.random() * lines.length) % lines.length];
    }

    /** Turns toward a point without moving. */
    face(x, y) {
        this.updateDirection(x - (this.x + this.size / 2), y - (this.y + this.size / 2));
    }

    /**
     * Moves and animates the villager.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @param {TownCollider|null} walls - Solid parts of the town.
     * @param {Entity|null} player - Villagers will not walk into the player.
     * @param {number} worldWidth - Width of the town in world pixels.
     * @param {number} worldHeight - Height of the town in world pixels.
     */
    update(frameScale, walls = null, player = null, worldWidth = Infinity, worldHeight = Infinity) {
        this.walls = walls;
        this.player = player;
        this.bounds = [worldWidth, worldHeight];
        this.age += frameScale;
        if (this.speech && (this.speech.frames -= frameScale) <= 0) this.speech = null;
        this.sootFrames = Math.max(0, this.sootFrames - frameScale);
        this.talkFrames = Math.max(0, this.talkFrames - frameScale);
        if (this.grudge > 0 && (this.grudgeTimer -= frameScale) <= 0) {
            this.grudge--;
            this.grudgeTimer = 600;
        }

        // Knockback slides them along, still blocked by walls.
        if (Math.abs(this.knockX) + Math.abs(this.knockY) > 0.05) {
            this.step(this.knockX * frameScale, this.knockY * frameScale, false);
            const slow = Math.pow(0.82, frameScale);
            this.knockX *= slow;
            this.knockY *= slow;
        } else {
            this.knockX = this.knockY = 0;
        }

        if (this.reaction && (this.reaction.frames -= frameScale) <= 0) this.reaction = null;
        const state = this.state;

        if (state === "frozen") return; // Frozen mid-stride.
        if (ROOTED.has(state)) {
            if (state === "curious" && player) this.face(player.x + player.size / 2, player.y + player.size / 2);
            this.updateAnimation(false, frameScale);
            return;
        }
        if (state === "burning") {
            // Run around in a panic, changing direction every so often.
            this.panicTimer -= frameScale;
            if (this.panicTimer <= 0 || !this.panicDirection) {
                const angle = this.random() * Math.PI * 2;
                this.panicDirection = [Math.cos(angle), Math.sin(angle)];
                this.panicTimer = 20 + this.random() * 15;
            }
            const moved = this.walk(this.panicDirection, 2.2, frameScale);
            if (!moved) this.panicTimer = 0;
            return;
        }
        if (state === "dazed") {
            // Stumble around in slow circles.
            this.dazeAngle += 0.06 * frameScale;
            this.walk([Math.cos(this.dazeAngle), Math.sin(this.dazeAngle)], 0.5, frameScale);
            return;
        }
        if (this.temper > 0 && player) {
            this.temper -= frameScale;
            this.updateTemper(player, frameScale);
            return;
        }
        if (this.talkFrames > 0) {
            this.updateAnimation(false, frameScale);
            return;
        }
        if (this.visit) {
            this.updateVisit(frameScale);
            return;
        }
        this.wander(frameScale);
    }

    /** @returns {boolean} True while walking over to look at something, looking, or walking back. */
    get isVisiting() {
        return this.visit !== null;
    }

    /**
     * Plans a walk around buildings to where the feet should end up, over the
     * town's floor grid (the one the light orb uses).
     * @param {number} feetX - Goal for the middle of the feet, in world pixels.
     * @param {number} feetY - Goal for the middle of the feet, in world pixels.
     * @returns {number[][]|null} Top-left positions to walk through in order, or null if there is no way.
     */
    planWalk(feetX, feetY) {
        const grid = this.walls?.world;
        const tile = this.walls?.tileSize;
        if (!grid || !tile) return null;
        const [fx, fy] = this.feet;
        const start = [Math.floor(fx / tile), Math.floor(fy / tile)];
        const goal = [Math.floor(feetX / tile), Math.floor(feetY / tile)];
        const tiles = findPath(grid.cols, grid.rows, (c, r) => grid.isFloor(c, r), start, goal, VISIT_SEARCH);
        if (!tiles) return null;
        const offsetX = this.hitbox.x + this.hitbox.w / 2;
        const offsetY = this.hitbox.y + this.hitbox.h / 2;
        const steps = tiles.slice(1).map(([c, r]) => [(c + 0.5) * tile - offsetX, (r + 0.5) * tile - offsetY]);
        steps.push([feetX - offsetX, feetY - offsetY]);
        return steps;
    }

    /**
     * Walks over to a spot to stare at something odd, says a line on arrival,
     * then walks back home. Spells and talking still interrupt as usual.
     * @param {number} feetX - Where to stand: middle of the feet, in world pixels.
     * @param {number} feetY - Where to stand: middle of the feet, in world pixels.
     * @param {number[]} look - [x, y] to face while there.
     * @param {string} line - What to say on arrival.
     * @returns {boolean} True if the villager set off; false if busy or there is no way there.
     */
    investigate(feetX, feetY, look, line) {
        if (this.visit || this.reaction || this.temper > 0) return false;
        const path = this.planWalk(feetX, feetY);
        if (!path) return false;
        this.visit = { path, index: 0, look, line, phase: "going", frames: 0, stuck: 0 };
        this.target = null;
        return true;
    }

    /** Follows the current visit: there, a look, and back home. */
    updateVisit(frameScale) {
        const visit = this.visit;
        if (visit.phase === "looking") {
            this.face(visit.look[0], visit.look[1]);
            this.updateAnimation(false, frameScale);
            visit.frames -= frameScale;
            if (visit.frames <= 0) {
                const home = this.planWalk(this.home.x + this.hitbox.x + this.hitbox.w / 2,
                    this.home.y + this.hitbox.y + this.hitbox.h / 2);
                if (!home) {
                    this.endVisit(frameScale);
                    return;
                }
                Object.assign(visit, { path: home, index: 0, phase: "returning", stuck: 0 });
            }
            return;
        }
        const speed = this.speed * (visit.phase === "going" ? VISIT_HURRY : 1);
        const [tx, ty] = visit.path[visit.index];
        const dx = tx - this.x;
        const dy = ty - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= speed * frameScale) {
            this.x = tx;
            this.y = ty;
            this.nextVisitStep(frameScale);
            return;
        }
        const moved = this.walk([dx / distance, dy / distance], speed, frameScale);
        visit.stuck = moved ? 0 : visit.stuck + frameScale;
        // Something is in the way (the player, usually): skip ahead, and give up if it lasts.
        if (visit.stuck > 30) this.nextVisitStep(frameScale);
        if (visit.stuck > 120) this.endVisit(frameScale);
    }

    nextVisitStep(frameScale) {
        const visit = this.visit;
        visit.index++;
        if (visit.index < visit.path.length) return;
        if (visit.phase === "going") {
            visit.phase = "looking";
            visit.frames = VISIT_LOOK_FRAMES;
            this.face(visit.look[0], visit.look[1]);
            this.say(visit.line);
        } else {
            this.endVisit(frameScale);
        }
    }

    endVisit(frameScale) {
        this.visit = null;
        this.arrive(frameScale);
    }

    /** Guards chase the player until they catch up; everyone else keeps away. */
    updateTemper(player, frameScale) {
        const [px, py] = [player.x + player.size / 2, player.y + player.size / 2];
        const [cx, cy] = [this.x + this.size / 2, this.y + this.size / 2];
        const distance = Math.hypot(px - cx, py - cy) || 1;
        const toward = [(px - cx) / distance, (py - cy) / distance];
        if (this.type === "guard") {
            if (distance < 26) {
                this.temper = 0;
                this.talkFrames = SPEECH_FRAMES;
                this.face(px, py);
                this.updateAnimation(false, frameScale);
                this.say(this.pick("caught"));
                return;
            }
            this.walk(toward, 1.7, frameScale);
        } else {
            this.walk([-toward[0], -toward[1]], 1.8, frameScale);
        }
        if (this.temper <= 0) this.target = null;
    }

    /** Strolls to random spots near home, pausing in between. */
    wander(frameScale) {
        if (!this.target) {
            this.updateAnimation(false, frameScale);
            this.idleFrames -= frameScale;
            if (this.idleFrames <= 0) {
                this.target = this.pickTarget();
                this.stuckFrames = 0;
                if (!this.target) this.idleFrames = 30 + this.random() * 60;
            }
            return;
        }
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= this.speed * frameScale) {
            this.x = this.target.x;
            this.y = this.target.y;
            this.arrive(frameScale);
            return;
        }
        const moved = this.walk([dx / distance, dy / distance], this.speed, frameScale);
        this.stuckFrames = moved ? 0 : this.stuckFrames + frameScale;
        if (this.stuckFrames > 20) this.arrive(frameScale);
    }

    arrive(frameScale) {
        this.target = null;
        this.idleFrames = 90 + this.random() * 240;
        this.updateAnimation(false, frameScale);
    }

    /**
     * Chooses a spot near home that can be reached in a straight line.
     * @returns {Object|null} {x, y} top-left position, or null if none was found.
     */
    pickTarget() {
        for (let attempt = 0; attempt < 10; attempt++) {
            const angle = this.random() * Math.PI * 2;
            const distance = Math.sqrt(this.random()) * this.wanderRadius;
            const spot = attempt === 9
                ? { ...this.home } // Last resort: head home.
                : { x: this.home.x + Math.cos(angle) * distance, y: this.home.y + Math.sin(angle) * distance };
            if (Math.hypot(spot.x - this.x, spot.y - this.y) < 8) continue;
            if (this.clearPath(spot.x, spot.y)) return spot;
        }
        return null;
    }

    /** @returns {boolean} True if the villager's feet fit all along the line to (x, y). */
    clearPath(x, y) {
        if (!this.walls) return true;
        const steps = Math.max(1, Math.ceil(Math.hypot(x - this.x, y - this.y) / 4));
        for (let i = 1; i <= steps; i++) {
            const box = this.hitboxAt(this.x + (x - this.x) * i / steps, this.y + (y - this.y) * i / steps);
            if (this.walls.overlaps(box)) return false;
        }
        return true;
    }

    hitboxAt(x, y) {
        return { x: x + this.hitbox.x, y: y + this.hitbox.y, w: this.hitbox.w, h: this.hitbox.h };
    }

    /**
     * Walks one update along a direction, facing it and animating.
     * @returns {boolean} True if the villager moved at all.
     */
    walk(direction, speed, frameScale) {
        this.updateDirection(direction[0], direction[1]);
        const moved = this.step(direction[0] * speed * frameScale, direction[1] * speed * frameScale, true);
        this.updateAnimation(moved, frameScale);
        return moved;
    }

    /**
     * Moves by (dx, dy) one axis at a time, so walls are slid along rather than
     * stuck to. Stays in the world and, when asked, out of the player's way.
     * @returns {boolean} True if the position changed.
     */
    step(dx, dy, avoidPlayer) {
        const [startX, startY] = [this.x, this.y];
        for (const [axis, delta] of [["x", dx], ["y", dy]]) {
            if (!delta) continue;
            const before = this.playerDistance();
            this[axis] += delta;
            const limit = (axis === "x" ? this.bounds?.[0] : this.bounds?.[1]) ?? Infinity;
            const outside = this[axis] < 0 || this[axis] > limit - this.size;
            const blocked = this.walls?.overlaps(this.getHitbox())
                || (avoidPlayer && this.touchesPlayer() && this.playerDistance() < before);
            if (outside || blocked) this[axis] -= delta;
        }
        return this.x !== startX || this.y !== startY;
    }

    playerDistance() {
        if (!this.player) return Infinity;
        const [fx, fy] = this.feet;
        const box = this.player.getHitbox();
        return Math.hypot(box.x + box.w / 2 - fx, box.y + box.h / 2 - fy);
    }

    touchesPlayer() {
        if (!this.player?.getHitbox) return false;
        const a = this.getHitbox();
        const b = this.player.getHitbox();
        return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    }

    /** @returns {Object[]} A glow while burning, shocked, or freshly healed. */
    getLights() {
        const [x, y] = [this.x + this.size / 2, this.y + this.size / 2];
        const flicker = 1 + 0.1 * Math.sin(this.age * 0.4);
        switch (this.state) {
            case "burning": return [{ x, y, radius: 60 * flicker, color: [1.0, 0.55, 0.2] }];
            case "shocked": return [{ x, y, radius: 45, color: Math.floor(this.age / 3) % 2 ? [0.7, 0.7, 1.0] : [0.3, 0.3, 0.6] }];
            case "healed": return [{ x, y, radius: 45, color: [0.2, 0.8, 0.3] }];
            default: return [];
        }
    }

    /** The color the sprite is tinted, combining the current state and soot. */
    tintColor() {
        let color = [255, 255, 255];
        const flash = Math.floor(this.age / 3) % 2 === 0;
        switch (this.state) {
            case "burning": color = [255, 170 + 40 * Math.sin(this.age * 0.5), 120]; break;
            case "frozen": color = [150, 205, 255]; break;
            case "shocked": color = flash ? [255, 255, 160] : [130, 130, 255]; break;
            case "dazed": color = [225, 190, 255]; break;
            case "healed": color = [190, 255, 190]; break;
        }
        // Soot shows once the flames or sparks are over.
        if (this.sootFrames > 0 && this.state !== "burning" && this.state !== "shocked") {
            const soot = Math.min(1, this.sootFrames / 120) * 0.55;
            color = color.map(c => c * (1 - soot));
        }
        return color;
    }

    /** Draws the villager and whatever is happening to them, in world pixels. */
    display() {
        const sprite = this.getCurrentSprite();
        const state = this.state;
        let ox = 0;
        let oy = 0;
        if (state === "shocked") ox = Math.floor(this.age) % 2 === 0 ? 1 : -1;
        if (state === "healed") oy = -Math.abs(Math.sin(this.age * 0.2)) * 4;
        const x = this.x + ox;
        const y = this.y + oy;

        push();
        if (sprite && sprite.width > 0) {
            imageMode(CORNER);
            const color = this.tintColor();
            if (color.some(c => c !== 255)) tint(...color);
            if (state === "stunned" && this.reaction.frames > this.reactionLength() - 10) {
                // Squashed for a moment by the hit.
                image(sprite, x - 2, y + 3, this.size + 4, this.size - 3);
            } else {
                image(sprite, x, y, this.size, this.size);
            }
            noTint();
        } else {
            noStroke();
            fill(...this.tintColor());
            rect(x + 9, y + 4, 14, 26);
        }
        this.displayEffect(x, y);
        pop();
    }

    reactionLength() {
        return VILLAGER_REACTIONS[this.reaction?.kind]?.frames ?? 0;
    }

    /** Flames, ice, stars, sparks, sparkles, or smoke drawn over the villager. */
    displayEffect(x, y) {
        const cx = x + this.size / 2;
        const t = this.age;
        noStroke();
        switch (this.state) {
            case "burning":
                for (let i = 0; i < 5; i++) {
                    const life = (t * 1.5 + i * 9) % 24;
                    const fx = cx - 6 + ((i * 7) % 13) + Math.sin(t * 0.3 + i) * 1.5;
                    const fy = y + 14 - life * 0.7;
                    const r = 4 * (1 - life / 24) + 1;
                    fill(255, 120, 30, 200 * (1 - life / 24));
                    ellipse(fx, fy, r * 1.4, r * 2);
                    fill(255, 230, 120, 230 * (1 - life / 24));
                    ellipse(fx, fy + 1, r * 0.7, r);
                }
                break;
            case "frozen":
                fill(170, 220, 255, 90);
                stroke(220, 245, 255, 180);
                strokeWeight(0.75);
                rect(x + 7, y + 3, 18, 28, 2);
                noStroke();
                fill(255, 255, 255, 170);
                rect(x + 9, y + 5, 2, 8);
                rect(x + 12, y + 5, 1, 4);
                break;
            case "shocked":
                stroke(255, 255, 170, 220);
                strokeWeight(0.75);
                noFill();
                for (let i = 0; i < 3; i++) {
                    const a = t * 0.7 + i * 2.1;
                    const sx = cx + Math.cos(a) * 11;
                    const sy = y + 14 + Math.sin(a) * 12;
                    beginShape();
                    vertex(sx, sy);
                    vertex(sx + 2, sy + 2);
                    vertex(sx, sy + 3);
                    vertex(sx + 2, sy + 5);
                    endShape();
                }
                break;
            case "dazed":
                for (let i = 0; i < 3; i++) {
                    const a = t * 0.12 + i * (Math.PI * 2 / 3);
                    const sx = cx + Math.cos(a) * 8;
                    const sy = y + 2 + Math.sin(a) * 2.5;
                    fill(i % 2 ? [200, 150, 255] : [255, 230, 110]);
                    rect(sx - 1.5, sy - 0.5, 3, 1);
                    rect(sx - 0.5, sy - 1.5, 1, 3);
                }
                break;
            case "healed":
                for (let i = 0; i < 4; i++) {
                    const life = (t + i * 12) % 40;
                    const sx = cx - 8 + i * 5;
                    const sy = y + 20 - life * 0.6;
                    fill(120, 255, 140, 230 * (1 - life / 40));
                    rect(sx - 1.5, sy - 0.5, 3, 1);
                    rect(sx - 0.5, sy - 1.5, 1, 3);
                }
                break;
            case "curious":
                fill(255, 240, 150);
                rect(cx - 0.5, y - 6, 1.5, 4);
                rect(cx - 0.5, y - 1, 1.5, 1.5);
                break;
        }
        // Wisps of smoke while sooty.
        if (this.sootFrames > 0 && this.state !== "burning") {
            const life = t % 50;
            fill(90, 85, 85, 120 * (1 - life / 50) * Math.min(1, this.sootFrames / 120));
            ellipse(cx + 3 + Math.sin(t * 0.1) * 2, y + 6 - life * 0.3, 3 + life * 0.08, 3 + life * 0.08);
        }
    }

    /**
     * Draws the speech bubble over the villager, in screen pixels, so the text
     * stays sharp at any zoom. Call outside camera.apply().
     * @param {Camera} camera - Camera in use.
     */
    displaySpeech(camera) {
        if (!this.speech) return;
        const [sx, sy] = camera.toScreen(this.x + this.size / 2, this.y + 1);
        const fade = Math.min(1, this.speech.frames / 20);
        push();
        textSize(12);
        textAlign(CENTER, CENTER);
        const w = textWidth(this.speech.text) + 16;
        const h = 20;
        const left = sx - w / 2;
        const top = sy - h - 10;
        noStroke();
        fill(250, 244, 226, 235 * fade);
        rect(left, top, w, h, 5);
        triangle(sx - 5, top + h - 1, sx + 5, top + h - 1, sx, top + h + 6);
        fill(40, 30, 36, 255 * fade);
        text(this.speech.text, sx, top + h / 2);
        pop();
    }
}

/**
 * The villager the player is close enough to talk to, if any.
 * @param {Villager[]} villagers - Villagers in town.
 * @param {Entity} player - The player.
 * @returns {Villager|null} The nearest villager within TALK_RANGE.
 */
export function nearbyVillager(villagers, player) {
    const box = player.getHitbox();
    const [px, py] = [box.x + box.w / 2, box.y + box.h / 2];
    let best = null;
    let bestDistance = TALK_RANGE;
    for (const villager of villagers) {
        const [vx, vy] = villager.feet;
        const distance = Math.hypot(vx - px, vy - py);
        if (distance <= bestDistance) {
            best = villager;
            bestDistance = distance;
        }
    }
    return best;
}
