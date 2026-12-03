import { steppedCorners } from "../src/ui/pixelUI.js";

describe("Pixel menu borders", function () {
    it("cuts each corner while keeping the full width and height", function () {
        const points = steppedCorners(10, 20, 80, 60, 6);
        expect(points.length).toBe(12);
        expect(points[0]).toEqual([16, 20]);
        expect(points[3]).toEqual([90, 26]);
        expect(points[6]).toEqual([84, 80]);
        expect(points[9]).toEqual([10, 74]);
    });

    it("has only horizontal and vertical edges, including the closing edge", function () {
        const points = steppedCorners(0, 0, 80, 60);
        points.forEach(([x, y], i) => {
            const [nextX, nextY] = points[(i + 1) % points.length];
            expect(x === nextX || y === nextY).toBe(true);
        });
    });
});
