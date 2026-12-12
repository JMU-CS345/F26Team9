// Unit vectors for the eight facing directions used by Entity.
const DIAGONAL = Math.SQRT1_2;
export const DIRECTION_VECTORS = {
    east: [1, 0],
    southeast: [DIAGONAL, DIAGONAL],
    south: [0, 1],
    southwest: [-DIAGONAL, DIAGONAL],
    west: [-1, 0],
    northwest: [-DIAGONAL, -DIAGONAL],
    north: [0, -1],
    northeast: [DIAGONAL, -DIAGONAL]
};

// Acquire the closest visible enemy within the facing cone, once per cast.
export function findAimTarget(x, y, direction, enemies, walls, tuning) {
    if (!(tuning.aimStrength > 0) || !(tuning.aimRange > 0) || !(tuning.aimAngle > 0)) return null;
    const cone = Math.cos(tuning.aimAngle * Math.PI / 180);
    let nearest = Math.min(tuning.aimRange, tuning.range ?? Infinity) ** 2;
    let target = null;
    for (const enemy of enemies) {
        if (!enemy.isAlive()) continue;
        const dx = enemy.x + enemy.size / 2 - x, dy = enemy.y + enemy.size / 2 - y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared < 1 || distanceSquared > nearest) continue;
        const distance = Math.sqrt(distanceSquared);
        if (dx * direction[0] + dy * direction[1] < cone * distance) continue;
        if (walls?.castRay && walls.castRay(x, y, [dx / distance, dy / distance], distance) < distance) continue;
        nearest = distanceSquared;
        target = enemy;
    }
    return target;
}

// Steering uses only the locked target, with a small bounded correction.
export function steerToward(x, y, direction, target, strength, maxTurn = Infinity) {
    if (!target || !(strength > 0)) return direction;
    const dx = target.x + target.size / 2 - x, dy = target.y + target.size / 2 - y;
    if (dx * dx + dy * dy < 1) return direction;
    const angle = Math.atan2(direction[0] * dy - direction[1] * dx,
        direction[0] * dx + direction[1] * dy);
    const change = Math.max(-maxTurn, Math.min(maxTurn, angle * strength));
    if (!change) return direction;
    const heading = Math.atan2(direction[1], direction[0]) + change;
    return [Math.cos(heading), Math.sin(heading)];
}

export function assistedDirection(x, y, direction, enemies, walls, tuning, maxTurn = Infinity) {
    const target = findAimTarget(x, y, direction, enemies, walls, tuning);
    return steerToward(x, y, direction, target, tuning.aimStrength, maxTurn);
}
