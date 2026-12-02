/**
 * A* pathfinding on a tile grid. Model only: no drawing.
 * Moves go to any of the 8 neighboring tiles. A diagonal move is only allowed
 * when both tiles beside it are open too, so a path never cuts a wall's corner.
 */

const STRAIGHT_COST = 1;
const DIAGONAL_COST = Math.SQRT2;

const NEIGHBORS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1]
];

/**
 * Finds the shortest path between two tiles.
 * @param {number} cols - Grid width in tiles.
 * @param {number} rows - Grid height in tiles.
 * @param {function(number, number): boolean} isOpen - True if a tile can be crossed.
 * @param {number[]} start - [col, row] to start from.
 * @param {number[]} goal - [col, row] to reach.
 * @param {number} maxVisits - Gives up after expanding this many tiles.
 * @returns {number[][]|null} Tiles from start to goal inclusive, or null if unreachable.
 */
export function findPath(cols, rows, isOpen, start, goal, maxVisits = cols * rows) {
    const inside = (col, row) => col >= 0 && row >= 0 && col < cols && row < rows;
    const open = (col, row) => inside(col, row) && isOpen(col, row);
    if (!open(start[0], start[1]) || !open(goal[0], goal[1])) return null;

    const key = (col, row) => row * cols + col;
    const goalKey = key(goal[0], goal[1]);

    // Octile distance: the exact cost on an empty grid with diagonal moves.
    const estimate = (col, row) => {
        const dx = Math.abs(col - goal[0]);
        const dy = Math.abs(row - goal[1]);
        return STRAIGHT_COST * (dx + dy) + (DIAGONAL_COST - 2 * STRAIGHT_COST) * Math.min(dx, dy);
    };

    const cost = new Map([[key(start[0], start[1]), 0]]);
    const cameFrom = new Map();
    const closed = new Set();
    const frontier = new MinHeap();
    frontier.push(estimate(start[0], start[1]), start);

    let visits = 0;
    while (frontier.size > 0 && visits < maxVisits) {
        const [col, row] = frontier.pop();
        const currentKey = key(col, row);
        if (closed.has(currentKey)) continue;
        if (currentKey === goalKey) return rebuildPath(cameFrom, goal, key, cols);
        closed.add(currentKey);
        visits++;

        for (const [dc, dr] of NEIGHBORS) {
            const nc = col + dc;
            const nr = row + dr;
            if (!open(nc, nr)) continue;
            const diagonal = dc !== 0 && dr !== 0;
            if (diagonal && (!open(col + dc, row) || !open(col, row + dr))) continue;

            const nextKey = key(nc, nr);
            const nextCost = cost.get(currentKey) + (diagonal ? DIAGONAL_COST : STRAIGHT_COST);
            if (nextCost < (cost.get(nextKey) ?? Infinity)) {
                cost.set(nextKey, nextCost);
                cameFrom.set(nextKey, currentKey);
                frontier.push(nextCost + estimate(nc, nr), [nc, nr]);
            }
        }
    }
    return null;
}

/** Walks the cameFrom links back from the goal and returns the path start-first. */
function rebuildPath(cameFrom, goal, key, cols) {
    const path = [goal];
    let current = key(goal[0], goal[1]);
    while (cameFrom.has(current)) {
        current = cameFrom.get(current);
        path.push([current % cols, Math.floor(current / cols)]);
    }
    return path.reverse();
}

/** A binary heap that always pops the item with the lowest priority. */
class MinHeap {
    constructor() {
        this.items = [];
    }

    /** @returns {number} Number of items waiting. */
    get size() {
        return this.items.length;
    }

    /**
     * @param {number} priority - Lower comes out first.
     * @param {*} value - Item to store.
     */
    push(priority, value) {
        const items = this.items;
        items.push({ priority, value });
        let i = items.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (items[parent].priority <= items[i].priority) break;
            [items[parent], items[i]] = [items[i], items[parent]];
            i = parent;
        }
    }

    /** @returns {*} The value with the lowest priority, removed from the heap. */
    pop() {
        const items = this.items;
        const top = items[0];
        const last = items.pop();
        if (items.length > 0) {
            items[0] = last;
            let i = 0;
            for (;;) {
                const left = i * 2 + 1;
                const right = left + 1;
                let smallest = i;
                if (left < items.length && items[left].priority < items[smallest].priority) {
                    smallest = left;
                }
                if (right < items.length && items[right].priority < items[smallest].priority) {
                    smallest = right;
                }
                if (smallest === i) break;
                [items[smallest], items[i]] = [items[i], items[smallest]];
                i = smallest;
            }
        }
        return top.value;
    }
}
