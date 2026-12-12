import { drawArt } from "../rendering/spriteArt.js";
/**
 * Small town wildlife that makes the overworld feel alive: ducks paddling on
 * the pond, birds pecking about that scatter when the player comes close, and
 * a cat that lounges by the market. Critters are only for show: they do not
 * block the player and spells pass them by.
 *
 * Art comes from sprite sheets drawn by tools/generate_critter_sprites.py.
 * Every frame faces east and is mirrored for west, and, like the mage's sheet,
 * frames are drawn at half their size in the world.
 */

export const CRITTER_SHEET_PATHS = {
    duck: "src/assets/critters/duck.png",
    bird: "src/assets/critters/bird.png",
    cat: "src/assets/critters/cat.png"
};

// Frame size in each sheet, in sheet pixels.
const FRAME = { duck: 32, bird: 24, cat: 32 };

// Sheet columns.
const DUCK = { SWIM: 0, BOB: 1, DIVE: 2 };
const BIRD = { STAND: 0, PECK: 1, WINGS_UP: 2, WINGS_DOWN: 3 };
const CAT = { SIT: 0, WALK: 1, WALK_2: 2, SLEEP: 3 };

// How close the player's feet can get before a flock takes off.
export const BIRD_SCARE_DISTANCE = 55;
// The player must be this far from a flock's home before it comes back.
export const BIRD_RETURN_DISTANCE = 160;
// Height birds fly away at, in world pixels above the ground.
const BIRD_CRUISE_HEIGHT = 70;
// How far from the water the player can stand and still feed the ducks, in world pixels.
export const FEED_DISTANCE = 50;
// Bread crumbs thrown per toss, and the most that can float on the pond at once.
export const CRUMBS_PER_TOSS = 6;
const MAX_CRUMBS = 30;
// Frames a crumb takes to fly from the player's hand to the water.
const CRUMB_FLIGHT = 24;
// How fast a duck paddles to food, in world pixels per frame.
const DUCK_FOOD_SPEED = 0.9;
// How long a "Quack!" floats above a duck that just ate, in frames.
const QUACK_FRAMES = 70;
// Frames before uneaten bread sinks.
const CRUMB_SINK = 1800;

/**
 * Draws one frame of a sheet with its bottom-center at (x, y), at half size.
 * @returns {boolean} False if the sheet has not loaded.
 */
function drawFrame(sheet, kind, col, row, x, y, flip = false, alpha = 255) {
    if (!sheet || !(sheet.width > 0)) return false;
    const size = FRAME[kind];
    const w = size / 2;
    push();
    translate(x, y);
    if (flip) scale(-1, 1);
    imageMode(CORNER);
    if (alpha < 255) tint(255, alpha);
    image(sheet, -w / 2, -w, w, w, col * size, row * size, size, size);
    pop();
    return true;
}

/** @returns {number} Distance between the player's feet and a point. */
function playerDistance(player, x, y) {
    if (!player?.getHitbox) return Infinity;
    const box = player.getHitbox();
    return Math.hypot(box.x + box.w / 2 - x, box.y + box.h / 2 - y);
}

/** Water a duck can swim on: one or more ellipses, {x, y, rx, ry}. */
export class Pond {
    constructor(ellipses) {
        this.ellipses = ellipses;
    }

    contains(x, y) {
        return this.ellipses.some(e => ((x - e.x) / e.rx) ** 2 + ((y - e.y) / e.ry) ** 2 <= 1);
    }

    /**
     * @returns {boolean} True if (x, y) is on the water or within FEED_DISTANCE of it.
     *   The water is solid, so for the player this means standing at its edge.
     */
    nearShore(x, y, distance = FEED_DISTANCE) {
        return this.ellipses.some(e =>
            ((x - e.x) / (e.rx + distance)) ** 2 + ((y - e.y) / (e.ry + distance)) ** 2 <= 1);
    }

    /**
     * @returns {number[]} A point on the water a little way out from the shore
     *   closest to (x, y): where a toss from there lands.
     */
    landingPoint(x, y) {
        let best = null;
        for (const e of this.ellipses) {
            const k = Math.hypot((x - e.x) / e.rx, (y - e.y) / e.ry) || 1;
            if (!best || k < best.k) best = { e, k };
        }
        const { e, k } = best;
        // Most of the way out from the middle, along the line to the thrower.
        return [e.x + (x - e.x) / k * 0.78, e.y + (y - e.y) / k * 0.78];
    }

    /** @returns {number[]} A random point on the water. */
    randomPoint(random) {
        const e = this.ellipses[Math.floor(random() * this.ellipses.length) % this.ellipses.length];
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random());
        return [e.x + Math.cos(angle) * e.rx * distance, e.y + Math.sin(angle) * e.ry * distance];
    }
}

/** A duck that paddles between random spots on a pond, floats, and dives. */
export class Duck {
    constructor(pond, variant, random = Math.random) {
        this.pond = pond;
        this.variant = variant; // 0 drake, 1 hen.
        this.random = random;
        this.reset();
    }

    reset() {
        [this.x, this.y] = this.pond.randomPoint(this.random);
        this.target = null;
        this.food = null;
        this.quackFrames = 0;
        this.restFrames = this.random() * 200;
        this.diveFrames = 0;
        this.facingWest = this.random() < 0.5;
        this.age = this.random() * 100;
        this.ripples = [];
        this.rippleTimer = 0;
    }

    /**
     * @param {number} frameScale - Frames passed, where 1 is one frame at 60 FPS.
     * @param {Entity} player - Ducks paddle away when the player comes close.
     * @param {Object[]} crumbs - Bread on the water, from Critters.feed(); ducks go for it first.
     */
    update(frameScale, player, crumbs = []) {
        this.age += frameScale;
        this.quackFrames = Math.max(0, this.quackFrames - frameScale);
        for (const ripple of this.ripples) ripple.age += frameScale;
        this.ripples = this.ripples.filter(ripple => ripple.age < 50);
        if (this.goForFood(frameScale, crumbs)) return;

        if (this.diveFrames > 0) {
            this.diveFrames -= frameScale;
            if (this.diveFrames <= 0) this.ripples.push({ x: this.x, y: this.y, age: 0 });
            return;
        }

        // Paddle off when the player comes to the water's edge nearby.
        if (playerDistance(player, this.x, this.y) < 50 && (!this.target || this.target.fleeing !== true)) {
            const box = player.getHitbox();
            const [px, py] = [box.x + box.w / 2, box.y + box.h / 2];
            let best = null;
            for (let i = 0; i < 6; i++) {
                const [tx, ty] = this.pond.randomPoint(this.random);
                const d = Math.hypot(tx - px, ty - py);
                if (!best || d > best.d) best = { x: tx, y: ty, d };
            }
            this.target = { x: best.x, y: best.y, fleeing: true };
        }

        if (!this.target) {
            this.restFrames -= frameScale;
            if (this.restFrames > 0) return;
            if (this.random() < 0.25) {
                this.diveFrames = 60 + this.random() * 60;
                this.ripples.push({ x: this.x, y: this.y, age: 0 });
                this.restFrames = 60 + this.random() * 200;
                return;
            }
            const [tx, ty] = this.pond.randomPoint(this.random);
            this.target = { x: tx, y: ty };
        }

        const speed = this.target.fleeing ? 0.7 : 0.3;
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= speed * frameScale) {
            this.target = null;
            this.restFrames = 80 + this.random() * 300;
            return;
        }
        const nx = this.x + dx / distance * speed * frameScale;
        const ny = this.y + dy / distance * speed * frameScale;
        if (this.pond.contains(nx, ny)) {
            this.x = nx;
            this.y = ny;
        } else {
            this.target = null; // A shore in the way; pick somewhere else.
        }
        if (Math.abs(dx) > 0.5) this.facingWest = dx < 0;
        this.rippleTimer -= frameScale;
        if (this.rippleTimer <= 0) {
            this.rippleTimer = 22;
            this.ripples.push({ x: this.x - (this.facingWest ? -4 : 4), y: this.y, age: 0 });
        }
    }

    /**
     * Paddles to the nearest crumb on the water and eats it. Food beats fear:
     * a duck going for bread ignores the player.
     * @returns {boolean} True if the duck is busy with food this frame.
     */
    goForFood(frameScale, crumbs) {
        if (this.food && (this.food.eaten || !crumbs.includes(this.food))) this.food = null;
        if (!this.food) {
            let best = null;
            for (const crumb of crumbs) {
                if (crumb.eaten || crumb.flight < CRUMB_FLIGHT) continue;
                const d = Math.hypot(crumb.x - this.x, crumb.y - this.y);
                if (!best || d < best.d) best = { crumb, d };
            }
            if (!best) return false;
            this.food = best.crumb;
        }
        if (this.diveFrames > 0) {
            // Pop back up when food arrives.
            this.diveFrames = 0;
            this.ripples.push({ x: this.x, y: this.y, age: 0 });
        }
        this.target = null;
        const dx = this.food.x - this.x;
        const dy = this.food.y - this.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= DUCK_FOOD_SPEED * frameScale + 1) {
            this.food.eaten = true;
            this.food = null;
            this.quackFrames = QUACK_FRAMES;
            this.ripples.push({ x: this.x, y: this.y, age: 0 });
            this.restFrames = 60 + this.random() * 120;
            return true;
        }
        this.x += dx / distance * DUCK_FOOD_SPEED * frameScale;
        this.y += dy / distance * DUCK_FOOD_SPEED * frameScale;
        if (Math.abs(dx) > 0.5) this.facingWest = dx < 0;
        this.rippleTimer -= frameScale;
        if (this.rippleTimer <= 0) {
            this.rippleTimer = 14;
            this.ripples.push({ x: this.x - (this.facingWest ? -4 : 4), y: this.y, age: 0 });
        }
        return true;
    }

    display(sheet) {
        noFill();
        strokeWeight(0.75);
        for (const ripple of this.ripples) {
            const t = ripple.age / 50;
            const w = 6 + 14 * t, h = 3 + 6 * t;
            drawArt("standard/bubble.png", 0, 0, 1, 1, ripple.x - w / 2, ripple.y + 1 - h / 2, w, h, 140 * (1 - t));
        }
        noStroke();
        const diving = this.diveFrames > 0;
        const col = diving ? DUCK.DIVE : Math.floor(this.age / 30) % 2 ? DUCK.BOB : DUCK.SWIM;
        drawFrame(sheet, "duck", col, this.variant, this.x, this.y + 3, this.facingWest);
        if (this.quackFrames > 0) {
            // "Quack!" drifts up and fades.
            const t = 1 - this.quackFrames / QUACK_FRAMES;
            push();
            textAlign(CENTER, BOTTOM);
            textSize(7);
            stroke(30, 30, 40, 220 * (1 - t));
            strokeWeight(2);
            fill(255, 240, 150, 255 * (1 - t));
            text("Quack!", this.x, this.y - 10 - 8 * t);
            pop();
        }
    }
}

/** One bird of a flock. Its x and y are where it stands on the ground. */
class Bird {
    constructor(flock, variant, random) {
        this.flock = flock;
        this.variant = variant;
        this.random = random;
        this.land();
    }

    /** Puts the bird back on the ground at a random spot near the flock's home. */
    land() {
        const angle = this.random() * Math.PI * 2;
        const distance = Math.sqrt(this.random()) * this.flock.spread;
        this.x = this.flock.x + Math.cos(angle) * distance;
        this.y = this.flock.y + Math.sin(angle) * distance;
        this.height = 0;
        this.vx = this.vy = 0;
        this.state = "ground";
        this.pose = BIRD.STAND;
        this.poseFrames = this.random() * 60;
        this.facingWest = this.random() < 0.5;
        this.age = this.random() * 100;
    }

    /** Takes off, away from (x, y). */
    takeOff(fromX, fromY) {
        const away = Math.atan2(this.y - fromY, this.x - fromX) + (this.random() - 0.5) * 1.2;
        const speed = 2.4 + this.random() * 1.2;
        this.vx = Math.cos(away) * speed;
        this.vy = Math.sin(away) * speed;
        this.facingWest = this.vx < 0;
        this.state = "flying";
        this.flightFrames = 0;
    }

    /** Starts the flight back in, from off to one side, to a landing spot. */
    flyIn() {
        this.land();
        const [landX, landY] = [this.x, this.y];
        const from = this.random() * Math.PI * 2;
        const distance = 220;
        this.x = landX + Math.cos(from) * distance;
        this.y = landY + Math.sin(from) * distance;
        this.height = BIRD_CRUISE_HEIGHT;
        this.landing = { x: landX, y: landY, distance };
        this.state = "returning";
        this.facingWest = landX < this.x;
    }

    update(frameScale) {
        this.age += frameScale;
        if (this.state === "ground") {
            this.poseFrames -= frameScale;
            if (this.poseFrames <= 0) {
                const roll = this.random();
                if (roll < 0.45) {
                    this.pose = BIRD.PECK;
                    this.poseFrames = 10 + this.random() * 10;
                } else if (roll < 0.7) {
                    // A little hop.
                    this.hop = 8;
                    if (this.random() < 0.3) this.facingWest = !this.facingWest;
                    this.pose = BIRD.STAND;
                    this.poseFrames = 8;
                } else {
                    this.pose = BIRD.STAND;
                    this.poseFrames = 20 + this.random() * 70;
                }
            }
            if (this.hop > 0) {
                this.hop -= frameScale;
                const nx = this.x + (this.facingWest ? -0.4 : 0.4) * frameScale;
                // Stay close to home.
                if (Math.hypot(nx - this.flock.x, this.y - this.flock.y) <= this.flock.spread) this.x = nx;
                else this.facingWest = !this.facingWest;
            }
        } else if (this.state === "flying") {
            this.flightFrames += frameScale;
            this.x += this.vx * frameScale;
            this.y += this.vy * frameScale;
            this.height = Math.min(BIRD_CRUISE_HEIGHT, this.height + 1.2 * frameScale);
            if (this.flightFrames > 150) this.state = "away";
        } else if (this.state === "returning") {
            const dx = this.landing.x - this.x;
            const dy = this.landing.y - this.y;
            const distance = Math.hypot(dx, dy);
            const step = 2 * frameScale;
            if (distance <= step) {
                this.x = this.landing.x;
                this.y = this.landing.y;
                this.height = 0;
                this.state = "ground";
                this.poseFrames = 20;
            } else {
                this.x += dx / distance * step;
                this.y += dy / distance * step;
                this.height = BIRD_CRUISE_HEIGHT * Math.min(1, distance / this.landing.distance);
            }
        }
    }

    get airborne() {
        return this.state === "flying" || this.state === "returning";
    }

    display(sheet) {
        if (this.state === "away") return;
        const hopLift = this.hop > 0 ? Math.sin((this.hop / 8) * Math.PI) * 2 : 0;
        if (this.airborne) {
            // Shadow on the ground, shrinking with height.
            const s = 1 - this.height / (BIRD_CRUISE_HEIGHT * 1.6);
            noStroke();
            fill(0, 0, 0, 60 * s);
            drawArt("standard/shadow.png", 0, 0, 1, 1, this.x - 3 * s, this.y - 1.25 * s, 6 * s, 2.5 * s, 60 * s);
            const col = Math.floor(this.age / 4) % 2 ? BIRD.WINGS_UP : BIRD.WINGS_DOWN;
            drawFrame(sheet, "bird", col, this.variant, this.x, this.y - this.height, this.facingWest);
        } else {
            drawFrame(sheet, "bird", this.pose, this.variant, this.x, this.y + 1 - hopLift, this.facingWest);
        }
    }
}

/** A few birds pecking around one spot. They take off together. */
export class BirdFlock {
    /**
     * @param {Object} spot - {x, y, count, spread}: home, number of birds, and
     *   how far from home they peck around.
     */
    constructor(spot, random = Math.random) {
        this.x = spot.x;
        this.y = spot.y;
        this.spread = spot.spread ?? 22;
        this.random = random;
        this.birds = [];
        const count = spot.count ?? 4;
        for (let i = 0; i < count; i++) this.birds.push(new Bird(this, this.random() < 0.7 ? 0 : 1, random));
        this.reset();
    }

    reset() {
        this.awayFrames = 0;
        for (const bird of this.birds) bird.land();
    }

    get settled() {
        return this.birds.every(bird => bird.state === "ground");
    }

    update(frameScale, player) {
        const grounded = this.birds.filter(bird => bird.state === "ground");
        const scared = grounded.find(bird => playerDistance(player, bird.x, bird.y) < BIRD_SCARE_DISTANCE);
        if (scared) {
            const box = player.getHitbox();
            const [px, py] = [box.x + box.w / 2, box.y + box.h / 2];
            for (const bird of grounded) bird.takeOff(px, py);
            this.awayFrames = 420 + this.random() * 420;
        }
        if (this.birds.every(bird => bird.state === "away")) {
            this.awayFrames -= frameScale;
            if (this.awayFrames <= 0 && playerDistance(player, this.x, this.y) > BIRD_RETURN_DISTANCE) {
                for (const bird of this.birds) bird.flyIn();
            }
        }
        for (const bird of this.birds) bird.update(frameScale);
    }
}

/** A cat that sits, strolls, and naps near home, and darts off if bumped. */
export class Cat {
    /**
     * @param {Object} spot - {x, y, wander}: where its feet start and how far it roams.
     */
    constructor(spot, random = Math.random) {
        this.home = { x: spot.x, y: spot.y };
        this.wander = spot.wander ?? 60;
        this.random = random;
        this.reset();
    }

    reset() {
        this.x = this.home.x;
        this.y = this.home.y;
        this.state = "sit";
        this.stateFrames = 60 + this.random() * 120;
        this.target = null;
        this.facingWest = false;
        this.age = this.random() * 100;
    }

    /** The cat's paws, for walls. */
    hitboxAt(x, y) {
        return { x: x - 5, y: y - 3, w: 10, h: 4 };
    }

    update(frameScale, player, walls) {
        this.age += frameScale;
        const near = playerDistance(player, this.x, this.y);

        if (near < 20 && this.state !== "flee") {
            // Bumped into: dart away from the player.
            const box = player.getHitbox();
            const angle = Math.atan2(this.y - (box.y + box.h / 2), this.x - (box.x + box.w / 2));
            this.target = { dx: Math.cos(angle), dy: Math.sin(angle) };
            this.state = "flee";
            this.stateFrames = 40;
        } else if (near < 50 && this.state === "walk") {
            // Someone's coming: stop and watch them.
            this.state = "sit";
            this.stateFrames = 120;
        }

        this.stateFrames -= frameScale;
        if (this.state === "flee") {
            this.move(this.target.dx * 2.2 * frameScale, this.target.dy * 2.2 * frameScale, walls);
            if (this.stateFrames <= 0) this.sit();
        } else if (this.state === "walk") {
            const dx = this.target.x - this.x;
            const dy = this.target.y - this.y;
            const distance = Math.hypot(dx, dy);
            const step = 0.45 * frameScale;
            if (distance <= step || this.stateFrames <= 0) this.sit();
            else if (!this.move(dx / distance * step, dy / distance * step, walls)) this.sit();
        } else if (this.stateFrames <= 0) {
            if (this.state === "sit" && this.random() < 0.3 && near > 50) {
                this.state = "sleep";
                this.stateFrames = 600 + this.random() * 600;
            } else if (near > 50) {
                this.startWalk(walls);
            } else {
                this.stateFrames = 60;
            }
        }
    }

    sit() {
        this.state = "sit";
        this.stateFrames = 120 + this.random() * 200;
    }

    startWalk(walls) {
        for (let attempt = 0; attempt < 8; attempt++) {
            const angle = this.random() * Math.PI * 2;
            const distance = Math.sqrt(this.random()) * this.wander;
            const x = this.home.x + Math.cos(angle) * distance;
            const y = this.home.y + Math.sin(angle) * distance;
            if (!walls || !walls.overlaps(this.hitboxAt(x, y))) {
                this.target = { x, y };
                this.state = "walk";
                this.stateFrames = 600;
                return;
            }
        }
        this.sit();
    }

    /** Moves one axis at a time, sliding along walls. @returns {boolean} True if it moved. */
    move(dx, dy, walls) {
        const [startX, startY] = [this.x, this.y];
        if (dx) {
            this.x += dx;
            if (walls?.overlaps(this.hitboxAt(this.x, this.y))) this.x -= dx;
            this.facingWest = dx < 0;
        }
        if (dy) {
            this.y += dy;
            if (walls?.overlaps(this.hitboxAt(this.x, this.y))) this.y -= dy;
        }
        return this.x !== startX || this.y !== startY;
    }

    display(sheet) {
        const moving = this.state === "walk" || this.state === "flee";
        const col = this.state === "sleep" ? CAT.SLEEP
            : moving ? (Math.floor(this.age / (this.state === "flee" ? 4 : 9)) % 2 ? CAT.WALK_2 : CAT.WALK)
            : CAT.SIT;
        noStroke();
        fill(0, 0, 0, 50);
        drawArt("standard/shadow.png", 0, 0, 1, 1, this.x - 6, this.y - 1.5, 12, 3, 80);
        drawFrame(sheet, "cat", col, 0, this.x, this.y + 1, moving && this.facingWest);
        if (this.state === "sleep") {
            // Drifting z's.
            fill(235, 235, 255, 200);
            textSize(5);
            textAlign(CENTER, CENTER);
            for (let i = 0; i < 2; i++) {
                const life = (this.age * 0.5 + i * 30) % 60;
                text("z", this.x + 6 + life * 0.1, this.y - 10 - life * 0.25);
            }
        }
    }
}

/** Every critter in town, from the "critters" section of town.json. */
export class Critters {
    /**
     * @param {Object} data - {ponds: [{x, y, rx, ry}], lake: [{x, y, rx, ry}], ducks,
     *   flocks: [{x, y, count, spread}], cats: [{x, y, wander}]}. ponds is where ducks
     *   swim; lake is the whole body of water, out to its shore (defaults to ponds).
     * @param {Object} sheets - Loaded images keyed like CRITTER_SHEET_PATHS.
     * @param {Function} random - Returns a number in [0, 1); replaceable in tests.
     */
    constructor(data = {}, sheets = {}, random = Math.random) {
        this.sheets = sheets;
        const pond = data.ponds?.length ? new Pond(data.ponds) : null;
        this.pond = pond;
        // The whole lake, for telling when the player is standing at its edge.
        this.lake = data.lake?.length ? new Pond(data.lake) : pond;
        this.random = random;
        // Bread on the way to or floating on the pond: {fromX, fromY, x, y, flight, eaten}.
        this.crumbs = [];
        this.ducks = [];
        if (pond) for (let i = 0; i < (data.ducks ?? 0); i++) this.ducks.push(new Duck(pond, i % 2, random));
        this.flocks = (data.flocks || []).map(spot => new BirdFlock(spot, random));
        this.cats = (data.cats || []).map(spot => new Cat(spot, random));
    }

    /** Puts everyone back home. Called on entering town. */
    reset() {
        for (const critter of [...this.ducks, ...this.flocks, ...this.cats]) critter.reset();
        this.crumbs = [];
    }

    /**
     * @param {Entity} player - The player.
     * @returns {boolean} True if the player is standing at the water's edge, with ducks to feed.
     */
    canFeed(player) {
        if (!this.lake || !this.ducks.length || !player?.getHitbox) return false;
        const box = player.getHitbox();
        return this.lake.nearShore(box.x + box.w / 2, box.y + box.h / 2);
    }

    /**
     * @param {Entity} player - The player.
     * @returns {boolean} True if the player is at the water's edge, where they can fish.
     */
    canFish(player) {
        if (!this.lake || !player?.getHitbox) return false;
        const box = player.getHitbox();
        return this.lake.nearShore(box.x + box.w / 2, box.y + box.h / 2);
    }

    /**
     * Tosses a handful of bread crumbs from the player onto the nearest water.
     * @param {Entity} player - The player, standing at the water's edge.
     * @returns {number} How many crumbs were thrown (0 if the pond is already full of bread).
     */
    feed(player) {
        if (!this.canFeed(player)) return 0;
        const box = player.getHitbox();
        const [fromX, fromY] = [box.x + box.w / 2, box.y - 10];
        const [cx, cy] = this.pond.landingPoint(box.x + box.w / 2, box.y + box.h / 2);
        const room = Math.max(0, MAX_CRUMBS - this.crumbs.length);
        let thrown = 0;
        for (let i = 0; i < CRUMBS_PER_TOSS && thrown < room; i++) {
            let x = cx + (this.random() - 0.5) * 36;
            let y = cy + (this.random() - 0.5) * 24;
            if (!this.pond.contains(x, y)) [x, y] = [cx, cy];
            // Staggered, so the crumbs fly out one after another.
            this.crumbs.push({ fromX, fromY, x, y, flight: -i * 3, eaten: false });
            thrown++;
        }
        return thrown;
    }

    update(frameScale, player, walls) {
        for (const crumb of this.crumbs) {
            const landing = crumb.flight < CRUMB_FLIGHT && crumb.flight + frameScale >= CRUMB_FLIGHT;
            crumb.flight += frameScale;
            if (landing) crumb.splash = 0;
            if (crumb.splash !== undefined) crumb.splash += frameScale;
        }
        // Bread nobody eats sinks after about half a minute.
        this.crumbs = this.crumbs.filter(crumb => !crumb.eaten && crumb.flight < CRUMB_SINK);
        for (const duck of this.ducks) duck.update(frameScale, player, this.crumbs);
        for (const flock of this.flocks) flock.update(frameScale, player);
        for (const cat of this.cats) cat.update(frameScale, player, walls);
    }

    /** Ducks, their ripples, and bread crumbs. Call right after drawing the town's ground. */
    displayWater(visible) {
        this.displayCrumbs(visible, false);
        for (const duck of this.ducks) if (visible(duck.x - 20, duck.y - 20, 40, 40)) duck.display(this.sheets.duck);
        this.displayCrumbs(visible, true);
    }

    /**
     * Draws crumbs floating on the water, or the ones still in the air.
     * @param {boolean} flying - True for crumbs in the air (drawn over the ducks).
     */
    displayCrumbs(visible, flying) {
        push();
        for (const crumb of this.crumbs) {
            if (crumb.flight < 0) continue;
            const inAir = crumb.flight < CRUMB_FLIGHT;
            if (inAir !== flying) continue;
            let { x, y } = crumb;
            if (inAir) {
                // An arc from the hand to the water.
                const t = crumb.flight / CRUMB_FLIGHT;
                x = crumb.fromX + (crumb.x - crumb.fromX) * t;
                y = crumb.fromY + (crumb.y - crumb.fromY) * t - Math.sin(t * Math.PI) * 26;
            }
            if (!visible(x - 6, y - 6, 12, 12)) continue;
            if (!inAir && crumb.splash < 30) {
                const t = crumb.splash / 30;
                noFill();
                stroke(220, 240, 245, 160 * (1 - t));
                strokeWeight(0.75);
                const w = 3 + 10 * t, h = 1.5 + 5 * t;
                drawArt("standard/bubble.png", 0, 0, 1, 1, x - w / 2, y + 0.5 - h / 2, w, h, 160 * (1 - t));
            }
            noStroke();
            drawArt("standard/crumb.png", 0, 0, 1, 1, x - 1.5, y - 1, 3, 2);
        }
        pop();
    }

    /**
     * Critters on the ground, to be drawn in order with the player and villagers.
     * @returns {Object[]} {sortY, display()} for each one on screen.
     */
    groundDrawables(visible) {
        const found = [];
        for (const flock of this.flocks) {
            for (const bird of flock.birds) {
                if (bird.state !== "ground" || !visible(bird.x - 8, bird.y - 12, 16, 16)) continue;
                found.push({ sortY: bird.y, display: () => bird.display(this.sheets.bird) });
            }
        }
        for (const cat of this.cats) {
            if (visible(cat.x - 10, cat.y - 18, 20, 20)) found.push({ sortY: cat.y, display: () => cat.display(this.sheets.cat) });
        }
        return found;
    }

    /** Birds in the air, drawn over everything else, tree tops included. */
    displaySky(visible) {
        for (const flock of this.flocks) {
            for (const bird of flock.birds) {
                if (bird.airborne && visible(bird.x - 10, bird.y - bird.height - 14, 20, bird.height + 18)) {
                    bird.display(this.sheets.bird);
                }
            }
        }
    }
}
