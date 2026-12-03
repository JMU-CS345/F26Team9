import { drawArt } from "../rendering/spriteArt.js";
import { findPath } from "../world/pathfinding.js";

/**
 * A small glowing orb that floats around the player and lights the way.
 * It hovers above the player's shoulder, circling slowly and bobbing up and down.
 * It flies with momentum, easing in and out instead of snapping. When a wall is
 * between it and the player, it finds a way around with A* over the floor tiles,
 * so it never passes through walls and its light never comes from behind one.
 * It is emissive: draw it after the lighting pass.
 */
export class LightOrb {
    // Size of the circle the orb follows around its hover spot, and how high it floats.
    static ORBIT_X = 30;
    static ORBIT_Y = 12;
    static HEIGHT = 34;

    // Radians the orb moves around its orbit per 60 FPS frame.
    static ORBIT_SPEED = 0.02;

    // Fastest the orb flies, in world pixels per 60 FPS frame. Faster than the
    // player so it can catch up.
    static MAX_SPEED = 3.5;

    // Close to its spot the orb slows down: its speed is this fraction of the distance left.
    static ARRIVE = 0.1;

    // How quickly the orb's velocity turns toward where it wants to go: the
    // fraction of the difference closed per 60 FPS frame. Lower is floatier.
    static STEER = 0.18;

    // How often a path is recalculated while the player keeps moving, in frames.
    static REPLAN_FRAMES = 30;

    static LIGHT_RADIUS = 260;

    // Radius of the drawn glow around the orb, in world pixels.
    static HALO_RADIUS = 20;

    // Half the size of the box the orb collides with, and how far it bobs up and down.
    static RADIUS = 4;
    static BOB = 4;

    // Extra room left beside the orb when checking whether it can fly straight
    // somewhere at full speed. Momentum makes a fast orb curve a little off the
    // straight line, and this keeps that curve from clipping a wall's corner.
    // A slow orb barely curves, so it needs less (see canFlyTo()).
    static CLEARANCE = 6;
    static LIGHT_COLOR = [1.0, 0.85, 0.6];

    // Places the orb can hover, relative to the player's center, in order of
    // preference, and how much of the orbit to add at each. Above the shoulder
    // first; the others are for when a wall is in the way.
    static HOVER_SPOTS = [
        { x: 0, y: -34, orbit: 1 },
        { x: -24, y: -24, orbit: 0.3 },
        { x: 24, y: -24, orbit: 0.3 },
        { x: -28, y: 0, orbit: 0.3 },
        { x: 28, y: 0, orbit: 0.3 },
        { x: 0, y: 26, orbit: 0.3 }
    ];

    /**
     * @param {number} x - Starting x-coordinate.
     * @param {number} y - Starting y-coordinate.
     */
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.angle = 0;
        this.age = 0;

        // Which HOVER_SPOTS entry is in use, kept while it stays usable so the orb
        // does not hop between spots.
        this.spot = 0;

        // While no straight line to the player is clear: waypoints in world pixels,
        // the tile they lead to, and frames until the path is recalculated.
        this.path = null;
        this.pathGoal = null;
        this.replanTimer = 0;
    }

    /**
     * Moves the orb toward its hover spot near a target entity. With walls, it
     * flies straight there when the way is clear, and otherwise follows an A* path
     * around the walls until it can see the spot.
     * @param {Entity} target - Entity to float around.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @param {WallCollider|null} walls - Optional walls the orb must not pass through.
     */
    update(target, frameScale, walls = null) {
        this.age += frameScale;
        this.angle += LightOrb.ORBIT_SPEED * frameScale;
        const spot = this.hoverSpot(target, walls);

        if (!walls || this.canFlyTo(spot[0], spot[1], walls)) {
            this.path = null;
            this.fly(spot, true, frameScale, walls);
            return;
        }

        const waypoint = this.nextWaypoint(target, spot, walls, frameScale);
        if (!waypoint) {
            // No way through the floor from here (for example, a new level):
            // appear at the spot rather than getting stuck.
            this.x = spot[0];
            this.y = spot[1];
            this.vx = 0;
            this.vy = 0;
            this.path = null;
            return;
        }
        this.fly(waypoint, false, frameScale, walls);
    }

    /**
     * Puts the orb straight at its hover spot near a target, at rest, forgetting
     * any path. Use when the target jumps somewhere new, such as a new level.
     * @param {Entity} target - Entity to float around.
     * @param {WallCollider|null} walls - Walls of the target's new surroundings.
     */
    snapTo(target, walls = null) {
        this.spot = 0;
        const [x, y] = this.hoverSpot(target, walls);
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.path = null;
        this.pathGoal = null;
        this.replanTimer = 0;
    }

    /**
     * Where the orb wants to be: a spot near the target from HOVER_SPOTS, plus its
     * orbit. With walls, the spot must be on floor, clear of walls, and in a
     * straight line from the target's feet, so the orb never sits behind a wall.
     * @param {Entity} target - Entity the orb follows.
     * @param {WallCollider|null} walls - Walls to stay clear of.
     * @returns {number[]} [x, y] in world pixels.
     */
    hoverSpot(target, walls) {
        const centerX = target.x + target.size / 2;
        const centerY = target.y + target.size / 2;
        const orbitX = Math.cos(this.angle) * LightOrb.ORBIT_X;
        const orbitY = Math.sin(this.angle) * LightOrb.ORBIT_Y;
        const spotAt = (index, orbit) => {
            const spot = LightOrb.HOVER_SPOTS[index];
            return [centerX + spot.x + orbitX * spot.orbit * orbit,
                centerY + spot.y + orbitY * spot.orbit * orbit];
        };
        if (!walls) return spotAt(0, 1);

        const [feetX, feetY] = LightOrb.feetOf(target);
        const order = [this.spot, ...LightOrb.HOVER_SPOTS.keys()].filter(
            (index, i, all) => all.indexOf(index) === i);
        for (const index of order) {
            // Near a wall, shrink the orbit step by step before giving the spot up,
            // so the spot slides away from the wall instead of jumping.
            for (const orbit of [1, 0.75, 0.5, 0.25, 0]) {
                const point = spotAt(index, orbit);
                if (this.isGoodSpot(point, feetX, feetY, walls)) {
                    this.spot = index;
                    return point;
                }
            }
        }
        return [feetX, feetY];
    }

    /**
     * @returns {boolean} True if the orb could rest at a point: on a floor tile,
     *   its box clear of walls with CLEARANCE to spare (the same room canFlyTo()
     *   needs, so the orb never switches between flying straight and pathfinding
     *   just because a spot is close to a wall), and nothing between it and the
     *   target's feet.
     */
    isGoodSpot(point, feetX, feetY, walls) {
        const [x, y] = point;
        const tile = walls.tileSize;
        if (!walls.world.isFloor(Math.floor(x / tile), Math.floor(y / tile))) return false;
        const box = LightOrb.hitboxAt(x, y);
        const pad = LightOrb.CLEARANCE;
        const padded = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
        if (walls.overlaps(padded)) return false;
        return LightOrb.lineIsClear(feetX, feetY, x, y, walls);
    }

    /**
     * @returns {boolean} True if the orb can fly straight to a point without its
     *   box touching a wall. Checks its center line and both of its sides, with
     *   room to spare for the curve its momentum adds: all of CLEARANCE at full
     *   speed, less when slower. A slow orb resting near a wall therefore does not
     *   keep switching between flying straight and following a path.
     */
    canFlyTo(x, y, walls) {
        const length = Math.hypot(x - this.x, y - this.y);
        if (length === 0) return true;
        const speed = Math.min(1, Math.hypot(this.vx, this.vy) / LightOrb.MAX_SPEED);
        const side = LightOrb.RADIUS + LightOrb.BOB + LightOrb.CLEARANCE * speed;
        const nx = -(y - this.y) / length * side;
        const ny = (x - this.x) / length * side;
        return LightOrb.lineIsClear(this.x, this.y, x, y, walls)
            && LightOrb.lineIsClear(this.x + nx, this.y + ny, x + nx, y + ny, walls)
            && LightOrb.lineIsClear(this.x - nx, this.y - ny, x - nx, y - ny, walls);
    }

    /**
     * The next point to fly to along an A* path toward the hover spot. The path is
     * found over floor tiles and recalculated when the player reaches a new tile or
     * every REPLAN_FRAMES. The orb aims for the farthest waypoint it can fly straight
     * to, so it cuts corners smoothly instead of zigzagging between tile centers.
     * @param {Entity} target - Entity the orb follows.
     * @param {number[]} spot - Hover spot the path leads to.
     * @param {WallCollider} walls - Walls and the world's floor layout.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @returns {number[]|null} Waypoint [x, y], or null if no path exists.
     */
    nextWaypoint(target, spot, walls, frameScale) {
        const world = walls.world;
        const tile = walls.tileSize;
        const tileOf = ([x, y]) => [Math.floor(x / tile), Math.floor(y / tile)];
        let goal = tileOf(spot);
        if (!world.isFloor(goal[0], goal[1])) goal = tileOf(LightOrb.feetOf(target));

        this.replanTimer -= frameScale;
        const goalMoved = !this.pathGoal
            || this.pathGoal[0] !== goal[0] || this.pathGoal[1] !== goal[1];
        if (!this.path || goalMoved || this.replanTimer <= 0) {
            const start = this.nearestFloorTile(world, tile);
            const tiles = start && findPath(world.cols, world.rows,
                (col, row) => world.isFloor(col, row), start, goal);
            if (!tiles) return null;
            this.path = tiles.map(([col, row]) => [(col + 0.5) * tile, (row + 0.5) * tile]);
            this.pathGoal = goal;
            this.replanTimer = LightOrb.REPLAN_FRAMES;
        }

        // Skip ahead to the farthest of the next few waypoints in plain sight.
        for (let i = Math.min(this.path.length - 1, 6); i > 0; i--) {
            if (this.canFlyTo(this.path[i][0], this.path[i][1], walls)) {
                this.path = this.path.slice(i);
                break;
            }
        }
        return this.path[0];
    }

    /**
     * The floor tile the orb is over, or a floor tile touching it if the orb has
     * ended up over a wall.
     * @returns {number[]|null} [col, row], or null if no floor is nearby.
     */
    nearestFloorTile(world, tile) {
        const col = Math.floor(this.x / tile);
        const row = Math.floor(this.y / tile);
        const offsets = [[0, 0], [0, 1], [1, 0], [-1, 0], [0, -1],
            [1, 1], [-1, 1], [1, -1], [-1, -1]];
        for (const [dc, dr] of offsets) {
            if (world.isFloor(col + dc, row + dr)) return [col + dc, row + dr];
        }
        return null;
    }

    /**
     * Steers toward a point with momentum. The velocity eases toward the wanted
     * velocity by an exact exponential, so movement is smooth and the same at any
     * frame rate. When arriving, the orb slows as it gets close; on the way past a
     * waypoint it keeps full speed. Walls stop any move that would enter them.
     * @param {number[]} point - [x, y] to head for.
     * @param {boolean} arriving - True for the final spot, false for a waypoint.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @param {WallCollider|null} walls - Walls the orb must not enter.
     */
    fly(point, arriving, frameScale, walls) {
        const dx = point[0] - this.x;
        const dy = point[1] - this.y;
        const distance = Math.hypot(dx, dy);
        const speed = arriving
            ? Math.min(LightOrb.MAX_SPEED, distance * LightOrb.ARRIVE) : LightOrb.MAX_SPEED;
        const wantX = distance > 0 ? dx / distance * speed : 0;
        const wantY = distance > 0 ? dy / distance * speed : 0;

        // Velocity approaches the wanted velocity exponentially; integrating that
        // exactly over the frame gives the distance moved.
        const k = -Math.log(1 - LightOrb.STEER);
        const decay = Math.exp(-k * frameScale);
        const moveX = wantX * frameScale + (this.vx - wantX) * (1 - decay) / k;
        const moveY = wantY * frameScale + (this.vy - wantY) * (1 - decay) / k;
        this.vx = wantX + (this.vx - wantX) * decay;
        this.vy = wantY + (this.vy - wantY) * decay;

        // A safety net: paths and sight lines keep the orb clear, but if a move
        // would still enter a wall, that axis stops (unless it is already inside one).
        const wasClear = !walls || !walls.overlaps(this.getHitbox());
        this.x += moveX;
        if (wasClear && walls && walls.overlaps(this.getHitbox())) {
            this.x -= moveX;
            this.vx = 0;
        }
        this.y += moveY;
        if (wasClear && walls && walls.overlaps(this.getHitbox())) {
            this.y -= moveY;
            this.vy = 0;
        }
    }

    /** @returns {Object} The orb's collision box, tall enough to cover its bob. */
    getHitbox() {
        return LightOrb.hitboxAt(this.x, this.y);
    }

    /**
     * @param {number} x - Orb x-coordinate.
     * @param {number} y - Orb y-coordinate.
     * @returns {Object} {x, y, w, h} of the orb's collision box at that position.
     */
    static hitboxAt(x, y) {
        const r = LightOrb.RADIUS;
        return { x: x - r, y: y - r - LightOrb.BOB, w: r * 2, h: (r + LightOrb.BOB) * 2 };
    }

    /**
     * Center of an entity's feet: its head may overlap a wall in front of it, but
     * its feet never do.
     * @param {Entity} target - Entity to measure.
     * @returns {number[]} [x, y] in world pixels.
     */
    static feetOf(target) {
        const feet = target.getHitbox
            ? target.getHitbox() : { x: target.x, y: target.y, w: target.size, h: target.size };
        return [feet.x + feet.w / 2, feet.y + feet.h / 2];
    }

    /** @returns {boolean} True if no wall lies on the straight line between two points. */
    static lineIsClear(x1, y1, x2, y2, walls) {
        const length = Math.hypot(x2 - x1, y2 - y1);
        if (length === 0) return !walls.blocksPoint(x1, y1);
        const dir = [(x2 - x1) / length, (y2 - y1) / length];
        return walls.castRay(x1, y1, dir, length) >= length;
    }

    /** @returns {number} The orb's drawn y-coordinate, including its bob. */
    get drawY() {
        return this.y + Math.sin(this.age * 0.06) * 4;
    }

    /**
     * The orb's light, flickering gently like a flame.
     * @returns {Object[]} Lights as {x, y, radius, color}.
     */
    getLights() {
        const flicker = 1 + 0.05 * Math.sin(this.age * 0.13) + 0.03 * Math.sin(this.age * 0.41);
        return [{
            x: this.x,
            y: this.drawY,
            radius: LightOrb.LIGHT_RADIUS * flicker,
            color: LightOrb.LIGHT_COLOR
        }];
    }

    /** Draws a soft halo with a bright core. */
    display() {
        push();
        noStroke();
        translate(this.x, this.drawY);

        // Cache the decorative gradient as artwork; the world light is unchanged.
        const smooth = drawingContext.imageSmoothingEnabled;
        drawingContext.imageSmoothingEnabled = true;
        const haloDrawn = drawArt("effects/light-orb-halo.png", 0, 0, 1, 1, -20, -20, 40, 40);
        drawingContext.imageSmoothingEnabled = smooth;
        if (!haloDrawn) {
            // One smooth radial gradient for the halo. Stacked translucent circles
            // show as visible rings, especially when the camera is zoomed in.
            // Alpha falls off with the square of the distance, like the light itself.
            const halo = drawingContext.createRadialGradient(0, 0, 0, 0, 0, LightOrb.HALO_RADIUS);
            for (let i = 0; i <= 8; i++) {
                const t = i / 8;
                const alpha = 0.6 * (1 - t) * (1 - t);
                halo.addColorStop(t, `rgba(255, 215, 150, ${alpha.toFixed(3)})`);
            }
            drawingContext.fillStyle = halo;
            drawingContext.beginPath();
            drawingContext.arc(0, 0, LightOrb.HALO_RADIUS, 0, Math.PI * 2);
            drawingContext.fill();
        }

        if (!drawArt("effects/light-orb.png", 0, 0, 1, 1, -6.5, -6.5, 13, 13)) {
            fill(255, 236, 190);
            circle(0, 0, 11);
            fill(255);
            circle(0, 0, 5);
        }
        pop();
    }
}
