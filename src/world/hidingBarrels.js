// What a villager says on seeing a barrel wiggle.
export const BARREL_LINES = [
    "...that barrel just moved.",
    "Did that barrel just... no.",
    "I need to lay off the cider.",
    "Barrels don't wiggle. Barrels don't wiggle.",
    "Hello? Is someone in there?"
];

// What villagers say when the player pops out of a barrel right next to them.
export const POP_OUT_LINES = [
    "AAAH! It was a PERSON?!",
    "I KNEW that barrel was alive!",
    "Get out of that barrel!"
];

/**
 * The barrels around town, and the spice barrels in the general store,
 * which the player can hide in.
 * While hidden the player cannot move or cast; pressing a movement key only
 * makes the lid wiggle. The nearest villager walks over to stare at it, and
 * anyone close by comments. Purely for fun.
 */
export class HidingBarrels {
    // How close the player's feet must be to a barrel's center to climb in, in world pixels.
    static REACH = 22;
    // Radius of a barrel's top, in world pixels.
    static RADIUS = 7;
    // How far away a villager can see the lid wiggle, in world pixels.
    static NOTICE_RANGE = 120;
    // Frames before the same villager comments again.
    static NOTICE_COOLDOWN = 300;
    // How far away a villager can be and still come over to check on a wiggling barrel.
    static SUMMON_RANGE = 700;
    // Frames before another villager is sent over.
    static SUMMON_COOLDOWN = 600;
    // Where the curious villager stands: this far to the right of the barrel, in world pixels.
    static LOOK_OFFSET = 42;
    // Frames the lid keeps wiggling after a key is let go.
    static WIGGLE_FRAMES = 10;
    // Frames the lid takes to fly off when the player pops out.
    static POP_FRAMES = 18;

    /**
     * @param {number[][]} spots - [x, y] center of each barrel's top in world pixels, from town.json.
     * @param {Function} random - Returns a number from 0 to 1; replaceable in tests.
     */
    constructor(spots = [], random = Math.random) {
        this.barrels = spots.map(([x, y]) => ({ x, y }));
        this.random = random;
        this.hidden = -1;
        this.wiggle = 0;
        this.time = 0;
        this.saved = null;
        this.popping = null;
        this.cooldowns = new Map();
        this.summonCooldown = 0;
    }

    /** @returns {boolean} True while the player is inside a barrel. */
    get isHidden() {
        return this.hidden >= 0;
    }

    /**
     * @param {Entity} player - The player.
     * @returns {number} Index of the closest barrel within reach of the player's feet, or -1.
     */
    nearest(player) {
        const box = player.getHitbox();
        const fx = box.x + box.w / 2;
        const fy = box.y + box.h / 2;
        let best = -1;
        let bestDistance = HidingBarrels.REACH;
        this.barrels.forEach((barrel, i) => {
            const distance = Math.hypot(barrel.x - fx, barrel.y - fy);
            if (distance <= bestDistance) {
                best = i;
                bestDistance = distance;
            }
        });
        return best;
    }

    /**
     * Climbs into a barrel. The player keeps their spot, so they pop out where they were.
     * @param {Entity} player - The player.
     * @param {number} index - Barrel index from nearest().
     * @returns {boolean} True if the player is now hidden.
     */
    hide(player, index) {
        if (this.isHidden || !this.barrels[index]) return false;
        player.stop?.();
        this.hidden = index;
        this.saved = { x: player.x, y: player.y };
        this.wiggle = 0;
        this.popping = null;
        return true;
    }

    /**
     * Climbs back out; the lid flies off and anyone close by gets a fright.
     * @param {Entity} player - The player.
     * @param {Villager[]} villagers - Townsfolk who might be watching.
     */
    popOut(player, villagers = []) {
        if (!this.isHidden) return;
        const barrel = this.barrels[this.hidden];
        for (const villager of villagers) {
            const [vx, vy] = villager.feet;
            if (Math.hypot(vx - barrel.x, vy - barrel.y) > HidingBarrels.NOTICE_RANGE) continue;
            villager.say(POP_OUT_LINES[Math.floor(this.random() * POP_OUT_LINES.length) % POP_OUT_LINES.length]);
        }
        if (this.saved) {
            player.x = this.saved.x;
            player.y = this.saved.y;
        }
        this.popping = { barrel: this.barrels[this.hidden], frames: 0 };
        this.hidden = -1;
        this.saved = null;
        this.wiggle = 0;
    }

    /** Leaves the barrel at once with no effect, e.g. when the town is left. */
    reset() {
        this.hidden = -1;
        this.saved = null;
        this.wiggle = 0;
        this.popping = null;
        this.cooldowns.clear();
        this.summonCooldown = 0;
    }

    /**
     * Wiggles the lid while a movement key is held, and lets nearby villagers react.
     * @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS.
     * @param {boolean} moving - True if a movement key is held.
     * @param {Villager[]} villagers - Townsfolk who might notice.
     */
    update(frameScale, moving, villagers = []) {
        this.time += frameScale;
        for (const [villager, frames] of this.cooldowns) {
            if (frames <= frameScale) this.cooldowns.delete(villager);
            else this.cooldowns.set(villager, frames - frameScale);
        }
        if (this.popping) {
            this.popping.frames += frameScale;
            if (this.popping.frames >= HidingBarrels.POP_FRAMES) this.popping = null;
        }
        this.summonCooldown = Math.max(0, this.summonCooldown - frameScale);
        if (!this.isHidden) return;
        this.wiggle = moving ? HidingBarrels.WIGGLE_FRAMES : Math.max(0, this.wiggle - frameScale);
        if (!moving) return;
        const barrel = this.barrels[this.hidden];
        this.summonVillager(barrel, villagers);
        for (const villager of villagers) {
            // Someone still on their way says their line when they get there.
            if (villager.visit?.phase === "going") continue;
            if (villager.speech || this.cooldowns.has(villager)) continue;
            const [vx, vy] = villager.feet;
            if (Math.hypot(vx - barrel.x, vy - barrel.y) > HidingBarrels.NOTICE_RANGE) continue;
            const line = BARREL_LINES[Math.floor(this.random() * BARREL_LINES.length) % BARREL_LINES.length];
            villager.say(line);
            this.cooldowns.set(villager, HidingBarrels.NOTICE_COOLDOWN);
        }
    }

    /**
     * Sends the nearest free villager over to stare at the barrel, unless one
     * is already on the way or there.
     * @param {{x: number, y: number}} barrel - The wiggling barrel.
     * @param {Villager[]} villagers - Townsfolk to choose from.
     */
    summonVillager(barrel, villagers) {
        if (this.summonCooldown > 0) return;
        if (villagers.some(v => v.visit && v.visit.phase !== "returning")) return;
        const distanceTo = v => Math.hypot(v.feet[0] - barrel.x, v.feet[1] - barrel.y);
        const candidates = villagers
            .filter(v => v.investigate && distanceTo(v) <= HidingBarrels.SUMMON_RANGE)
            .sort((a, b) => distanceTo(a) - distanceTo(b));
        const line = BARREL_LINES[Math.floor(this.random() * BARREL_LINES.length) % BARREL_LINES.length];
        for (const villager of candidates) {
            if (villager.investigate(barrel.x + HidingBarrels.LOOK_OFFSET, barrel.y, [barrel.x, barrel.y], line)) {
                this.summonCooldown = HidingBarrels.SUMMON_COOLDOWN;
                return;
            }
        }
    }

    /**
     * Draws a barrel lid.
     * @param {number} x - Center x.
     * @param {number} y - Center y.
     * @param {number} angle - Tilt in radians.
     * @param {number} alpha - Opacity from 0 to 255.
     */
    static drawLid(x, y, angle = 0, alpha = 255) {
        const r = HidingBarrels.RADIUS;
        push();
        translate(x, y);
        rotate(angle);
        noStroke();
        fill(40, 26, 30, alpha);
        circle(0, 0, r * 2 + 2);
        fill(150, 98, 52, alpha);
        circle(0, 0, r * 2);
        // Planks across the lid.
        fill(120, 76, 40, alpha);
        rect(-r + 1, -2, r * 2 - 2, 1);
        rect(-r + 1, 2, r * 2 - 2, 1);
        // Iron handle.
        fill(70, 64, 72, alpha);
        rect(-2, -1, 4, 2);
        pop();
    }

    /** Draws the lid on the player's barrel, and the lid flying off. Call inside camera.apply(). */
    display() {
        if (this.isHidden) {
            const barrel = this.barrels[this.hidden];
            const shake = this.wiggle / HidingBarrels.WIGGLE_FRAMES;
            const lift = Math.abs(Math.sin(this.time * 0.45)) * 2 * shake;
            const dx = Math.sin(this.time * 0.9) * 1.2 * shake;
            // While the lid lifts, two eyes peek out of the gap.
            if (lift > 0.8) {
                push();
                noStroke();
                fill(10, 8, 14);
                rect(barrel.x - 5, barrel.y - 2, 10, 4);
                fill(255);
                rect(barrel.x - 3, barrel.y - 1, 2, 2);
                rect(barrel.x + 1, barrel.y - 1, 2, 2);
                fill(20, 20, 30);
                rect(barrel.x - 2 + Math.round(dx), barrel.y, 1, 1);
                rect(barrel.x + 2 + Math.round(dx), barrel.y, 1, 1);
                pop();
            }
            HidingBarrels.drawLid(barrel.x + dx, barrel.y - lift - 3 * Math.min(1, lift),
                Math.sin(this.time * 0.7) * 0.15 * shake);
        }
        if (this.popping) {
            // The lid flips up and away to the right, fading out.
            const t = this.popping.frames / HidingBarrels.POP_FRAMES;
            const { x, y } = this.popping.barrel;
            HidingBarrels.drawLid(x + 14 * t, y - 26 * t + 22 * t * t, t * 5, 255 * (1 - t));
        }
    }
}
