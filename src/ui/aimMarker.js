import { DIRECTION_VECTORS, findAimTarget } from "../combat/aiming.js";

// Matches the default spell aim assist (see spellCaster.js), so the bracketed
// enemy is the one a cast in this direction would most likely bend toward.
const AIM_TUNING = { aimStrength: 1, aimAngle: 20, aimRange: 240 };
const OUTLINE = [15, 10, 25];

/**
 * Draws the aim marker in world pixels (call inside camera.apply()): a chevron
 * and dots in the direction the player faces, and corner brackets around the
 * enemy a spell would aim at. The colour is the player's choice; shapes and a
 * dark outline keep it readable however colours look to them.
 * @param {Object} player - The player, with x, y, size and direction.
 * @param {number[]} origin - [x, y] where spells start (spellCaster.castOrigin).
 * @param {Object[]} enemies - Enemies that can be targeted.
 * @param {Object|null} walls - Wall collider, so enemies behind walls are skipped.
 * @param {number[]} color - RGB fill colour.
 */
export function drawAimMarker(player, origin, enemies, walls, color) {
    if (!color || !player) return;
    const dir = DIRECTION_VECTORS[player.direction] ?? DIRECTION_VECTORS.south;
    const [ox, oy] = origin;
    push();
    stroke(...OUTLINE);
    strokeWeight(1);
    fill(...color);

    // Three dots leading out from the player, then a chevron.
    for (let i = 0; i < 3; i++) {
        const d = 13 + i * 5;
        rectMode(CENTER);
        rect(ox + dir[0] * d, oy + dir[1] * d, 2.5, 2.5);
    }
    const tipX = ox + dir[0] * 34, tipY = oy + dir[1] * 34;
    const backX = ox + dir[0] * 28, backY = oy + dir[1] * 28;
    const side = [-dir[1], dir[0]];
    triangle(tipX, tipY, backX + side[0] * 5, backY + side[1] * 5, backX - side[0] * 5, backY - side[1] * 5);

    const target = findAimTarget(ox, oy, dir, enemies.filter(e => !e.friendly), walls, AIM_TUNING);
    if (target) drawTargetBrackets(target, color);
    pop();
}

/** Four L-shaped corners around an enemy, with a diamond above it. */
function drawTargetBrackets(enemy, color) {
    const pad = 3, len = 5;
    const x0 = enemy.x - pad, y0 = enemy.y - pad;
    const x1 = enemy.x + enemy.size + pad, y1 = enemy.y + enemy.size + pad;
    const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]];
    noFill();
    strokeCap(SQUARE);
    // The dark stroke underneath keeps the coloured one visible on any floor.
    for (const [weight, c] of [[3.5, OUTLINE], [1.5, color]]) {
        stroke(...c);
        strokeWeight(weight);
        for (const [cx, cy, sx, sy] of corners) {
            line(cx, cy, cx + sx * len, cy);
            line(cx, cy, cx, cy + sy * len);
        }
    }
    stroke(...OUTLINE);
    strokeWeight(1);
    fill(...color);
    const mx = enemy.x + enemy.size / 2, my = y0 - 6;
    quad(mx, my - 4, mx + 4, my, mx, my + 4, mx - 4, my);
}
