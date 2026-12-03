import { findPath } from "../src/world/pathfinding.js";

/** Jasmine unit tests for A* pathfinding on a tile grid. */
describe("findPath", function () {
    // Builds an isOpen function from rows of text: "." is open, "#" is blocked.
    function grid(rows) {
        return {
            cols: rows[0].length,
            rows: rows.length,
            isOpen: (col, row) => rows[row][col] === "."
        };
    }

    function solve(map, start, goal) {
        const g = grid(map);
        return findPath(g.cols, g.rows, g.isOpen, start, goal);
    }

    // Every step must be to a neighboring open tile.
    function expectConnected(map, path) {
        for (let i = 1; i < path.length; i++) {
            const dc = Math.abs(path[i][0] - path[i - 1][0]);
            const dr = Math.abs(path[i][1] - path[i - 1][1]);
            expect(Math.max(dc, dr)).toBe(1);
            expect(map[path[i][1]][path[i][0]]).toBe(".");
        }
    }

    it("goes straight across an open room", function () {
        const map = [".....", ".....", "....."];
        const path = solve(map, [0, 1], [4, 1]);
        expect(path).toEqual([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]);
    });

    it("takes diagonal steps when they are shorter", function () {
        const map = ["....", "....", "....", "...."];
        const path = solve(map, [0, 0], [3, 3]);
        expect(path.length).toBe(4);
        expectConnected(map, path);
    });

    it("finds the way around a wall through a gap", function () {
        const map = [
            "...#...",
            "...#...",
            ".......",
            "...#..."
        ];
        const path = solve(map, [0, 0], [6, 0]);
        expect(path[0]).toEqual([0, 0]);
        expect(path[path.length - 1]).toEqual([6, 0]);
        expect(path.some(([col, row]) => col === 3 && row === 2)).toBe(true);
        expectConnected(map, path);
    });

    it("never cuts across the corner of a wall", function () {
        const map = [
            "..",
            "#."
        ];
        // The diagonal from (1,1) to (0,0) would brush the wall at (0,1).
        const path = solve(map, [1, 1], [0, 0]);
        expect(path).toEqual([[1, 1], [1, 0], [0, 0]]);
    });

    it("returns null when the goal cannot be reached", function () {
        const map = ["..#..", "..#..", "..#.."];
        expect(solve(map, [0, 0], [4, 0])).toBeNull();
    });

    it("returns null when the start or goal is blocked", function () {
        const map = ["..#"];
        expect(solve(map, [2, 0], [0, 0])).toBeNull();
        expect(solve(map, [0, 0], [2, 0])).toBeNull();
    });

    it("returns just the start when it is the goal", function () {
        expect(solve(["..."], [1, 0], [1, 0])).toEqual([[1, 0]]);
    });
});
