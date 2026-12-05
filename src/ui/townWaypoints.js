import { drawArt } from "../rendering/spriteArt.js";
import { UI } from "./pixelUI.js";

// Icon art for each town destination, relative to src/assets.
export const WAYPOINT_ICONS = {
    shrine: "ui/waypoint-fountain.png",
    merchant: "ui/waypoint-stall.png",
    entrance: "ui/waypoint-stairs.png"
};

// Screen pixels kept clear at each edge, so markers stay off the HUD text,
// stat bars, hotbar, and interact prompt.
export const WAYPOINT_INSET = { left: 36, right: 36, top: 70, bottom: 150 };

/**
 * The places in town the markers point to: the wishing fountain, the market
 * stall, and the stairs down to the dungeon.
 * @param {Town} town - The town layout.
 * @returns {Object[]} One {id, label, icon, x, y} per destination: the middle of
 *   the area the player stands in to use it, in world pixels.
 */
export function townDestinations(town) {
    const labels = { shrine: "Fountain", merchant: "Market" };
    const found = town.shops
        .filter(shop => WAYPOINT_ICONS[shop.id])
        .map(shop => ({
            id: shop.id, label: labels[shop.id], icon: WAYPOINT_ICONS[shop.id],
            x: shop.x + shop.w / 2, y: shop.y + shop.h / 2
        }));
    const e = town.entrance;
    if (e) {
        found.push({ id: "entrance", label: "Dungeon", icon: WAYPOINT_ICONS.entrance,
            x: e.x + e.w / 2, y: e.y + e.h / 2 });
    }
    return found;
}

/**
 * Keeps a screen point inside a rectangle. A point outside is moved toward the
 * rectangle's center until it touches the edge, so it still lies in the
 * direction of the real point.
 * @param {number} x - Screen x-coordinate.
 * @param {number} y - Screen y-coordinate.
 * @param {{left: number, top: number, right: number, bottom: number}} box - Allowed area.
 * @returns {{x: number, y: number, inside: boolean, angle: number}} The kept point,
 *   whether it was already inside, and the angle from the center toward the real point.
 */
export function clampToScreen(x, y, box) {
    const cx = (box.left + box.right) / 2;
    const cy = (box.top + box.bottom) / 2;
    const dx = x - cx;
    const dy = y - cy;
    const angle = Math.atan2(dy, dx);
    const inside = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    if (inside) return { x, y, inside, angle };
    const halfW = Math.max(0, (box.right - box.left) / 2);
    const halfH = Math.max(0, (box.bottom - box.top) / 2);
    const scale = Math.min(
        dx === 0 ? Infinity : halfW / Math.abs(dx),
        dy === 0 ? Infinity : halfH / Math.abs(dy));
    return { x: cx + dx * scale, y: cy + dy * scale, inside, angle };
}

/**
 * Floating markers that guide the player around town. Each shows its
 * destination's icon; while the destination is on screen the marker bobs above
 * it with a tick pointing down at it, and while it is off screen the marker
 * waits at the screen's edge with the tick pointing the way. Markers glide
 * between the two instead of jumping, and fade out while the player stands at
 * their destination.
 */
export class TownWaypoints {
    // Fraction of the remaining distance closed each 60 FPS frame.
    static FOLLOW = 0.18;
    // Screen pixels the marker hovers above its destination, and its box size.
    static HOVER = 40;
    static SIZE = 40;
    // World pixels from the destination inside which the marker fades out.
    static NEAR = 70;
    // Closest two markers may sit, in screen pixels, so they never cover each other.
    static SPACING = 64;

    /** @param {Town} town - The town layout. */
    constructor(town) {
        this.markers = townDestinations(town).map(target => ({
            ...target, sx: 0, sy: 0, angle: Math.PI / 2, inside: true, alpha: 0, placed: false
        }));
        this.age = 0;
    }

    /** Makes the markers jump to their places next update instead of gliding there. */
    reset() {
        for (const marker of this.markers) {
            marker.placed = false;
            marker.alpha = 0;
        }
    }

    /**
     * Moves each marker toward its destination's place on screen.
     * @param {Camera} camera - The camera the town is drawn with.
     * @param {number} viewWidth - Width of the gameplay area in screen pixels.
     * @param {number} viewHeight - Height of the gameplay area in screen pixels.
     * @param {number[]} playerPos - [x, y] of the player's feet in world pixels.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(camera, viewWidth, viewHeight, playerPos, frameScale = 1) {
        this.age += frameScale;
        const box = {
            left: WAYPOINT_INSET.left,
            top: WAYPOINT_INSET.top,
            right: Math.max(WAYPOINT_INSET.left, viewWidth - WAYPOINT_INSET.right),
            bottom: Math.max(WAYPOINT_INSET.top, viewHeight - WAYPOINT_INSET.bottom)
        };
        const blend = 1 - Math.pow(1 - TownWaypoints.FOLLOW, frameScale);
        const goals = this.markers.map(marker => {
            const [tx, ty] = camera.toScreen(marker.x, marker.y);
            return { tx, ty, ...clampToScreen(tx, ty - TownWaypoints.HOVER, box) };
        });
        TownWaypoints.spread(goals, box);
        this.markers.forEach((marker, i) => {
            const { tx, ty, ...kept } = goals[i];
            marker.inside = kept.inside;
            // On screen the tick points straight down at the spot; at the edge it
            // points from the marker toward the destination.
            const angle = kept.inside ? Math.PI / 2 : Math.atan2(ty - kept.y, tx - kept.x);
            if (!marker.placed) {
                marker.sx = kept.x;
                marker.sy = kept.y;
                marker.angle = angle;
                marker.placed = true;
            } else {
                marker.sx += (kept.x - marker.sx) * blend;
                marker.sy += (kept.y - marker.sy) * blend;
                // Turn the short way round.
                let turn = angle - marker.angle;
                turn = Math.atan2(Math.sin(turn), Math.cos(turn));
                marker.angle += turn * blend;
                marker.angle = Math.atan2(Math.sin(marker.angle), Math.cos(marker.angle));
            }
            const near = Math.hypot(playerPos[0] - marker.x, playerPos[1] - marker.y) < TownWaypoints.NEAR;
            const wanted = near ? 0 : 1;
            marker.alpha += (wanted - marker.alpha) * Math.min(1, 0.15 * frameScale);
        });
    }

    /**
     * Nudges marker positions apart until no two are closer than SPACING,
     * keeping each inside the allowed area. Two markers pointing the same way
     * (the fountain and the stairs are both north of the spawn) would otherwise
     * sit on top of each other at the screen's edge.
     * @param {Object[]} points - {x, y} screen positions, changed in place.
     * @param {{left: number, top: number, right: number, bottom: number}} box - Allowed area.
     */
    static spread(points, box) {
        const gap = TownWaypoints.SPACING;
        for (let pass = 0; pass < 8; pass++) {
            let moved = false;
            for (let i = 0; i < points.length; i++) {
                for (let j = i + 1; j < points.length; j++) {
                    const a = points[i];
                    const b = points[j];
                    let dx = b.x - a.x;
                    let dy = b.y - a.y;
                    let distance = Math.hypot(dx, dy);
                    if (distance >= gap) continue;
                    // Exactly on top of each other: split them sideways.
                    if (distance < 0.001) { dx = 1; dy = 0; distance = 1; }
                    const push = (gap - distance) / 2;
                    a.x -= dx / distance * push;
                    a.y -= dy / distance * push;
                    b.x += dx / distance * push;
                    b.y += dy / distance * push;
                    moved = true;
                }
            }
            for (const point of points) {
                point.x = Math.max(box.left, Math.min(box.right, point.x));
                point.y = Math.max(box.top, Math.min(box.bottom, point.y));
            }
            if (!moved) break;
        }
    }

    /** Draws the markers in screen pixels, outside the camera. */
    display() {
        const size = TownWaypoints.SIZE;
        for (let i = 0; i < this.markers.length; i++) {
            const marker = this.markers[i];
            if (marker.alpha < 0.02) continue;
            const a = 255 * marker.alpha;
            // A gentle bob, out of step for each marker.
            const bob = marker.inside ? Math.sin(this.age * 0.08 + i * 2.1) * 3 : 0;
            const x = Math.round(marker.sx);
            const y = Math.round(marker.sy + bob);

            push();
            // The tick: a small triangle just outside the box, aimed at the destination.
            translate(x, y);
            push();
            rotate(marker.angle);
            noStroke();
            fill(20, 18, 26, a * 0.85);
            triangle(size / 2 + 12, 0, size / 2 - 1, -8, size / 2 - 1, 8);
            fill(UI.edge);
            drawingContext.globalAlpha = marker.alpha;
            triangle(size / 2 + 9, 0, size / 2 + 1, -5, size / 2 + 1, 5);
            pop();

            // The icon in a small framed box.
            drawingContext.globalAlpha = marker.alpha;
            stroke(UI.edge);
            strokeWeight(2);
            fill(20, 18, 26, 210);
            rect(-size / 2, -size / 2, size, size, 4);
            const iconSize = size - 8;
            if (!drawArt(marker.icon, 0, 0, 1, 1, -iconSize / 2, -iconSize / 2, iconSize, iconSize)) {
                noStroke();
                fill(255, 230, 150);
                textAlign(CENTER, CENTER);
                textSize(14);
                text(marker.label[0], 0, 0);
            }

            // The name above the box, clear of the tick when it points down.
            noStroke();
            textAlign(CENTER, TOP);
            textSize(11);
            fill(20, 18, 26, 200);
            const w = textWidth(marker.label) + 8;
            rect(-w / 2, -size / 2 - 18, w, 15, 3);
            fill(255, 230, 150);
            text(marker.label, 0, -size / 2 - 16);
            pop();
        }
    }
}
