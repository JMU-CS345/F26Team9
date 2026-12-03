import { frameStatistics, PerformanceMonitor } from "../src/ui/developerStats.js";

describe("Performance monitor", () => {
    it("computes FPS from mean durations rather than mean reciprocals", () => {
        const stats = frameStatistics([{ ms: 10 }, { ms: 30 }]);
        expect(stats.averageFps).toBe(50);
        expect(stats.lowFps).toBeCloseTo(1000 / 30);
        expect(Object.keys(stats)).toEqual(["fps", "averageFps", "lowFps"]);
    });
    it("uses the slowest five percent and keeps the panel compact", () => {
        const frames = Array.from({ length: 100 }, (_, i) => ({ ms: i < 5 ? 20 + 10 * i : 10 }));
        expect(frameStatistics(frames).lowFps).toBe(25);
        expect(new PerformanceMonitor().panelHeight(1080)).toBe(30);
        expect(new PerformanceMonitor().panelWidth(1920)).toBe(166);
        expect(new PerformanceMonitor().panelHeight(120)).toBe(30);
        expect(new PerformanceMonitor().panelHeight(100)).toBe(17);
        expect(new PerformanceMonitor().panelWidth(120)).toBe(104);
    });
    it("does not sample when closed and keeps history bounded", () => {
        const monitor = new PerformanceMonitor();
        monitor.record(10, 0);
        expect(monitor.history.length).toBe(0);
        monitor.toggle();
        for (let i = 0; i < 800; i++) monitor.record(10, i * 10);
        expect(monitor.history.length).toBe(600);
        monitor.record(2000, 10000);
        expect(monitor.history.length).toBe(0);
        monitor.toggle();
        expect(monitor.isOpen).toBeFalse();
    });
    it("refreshes FPS only at the configured interval", () => {
        const monitor = new PerformanceMonitor();
        monitor.toggle();
        monitor.record(20, 0);
        monitor.sample(0);
        expect(monitor.statistics.fps).toBe(50);
        monitor.record(10, 100);
        monitor.sample(100);
        expect(monitor.statistics.fps).toBe(50);
        monitor.sample(250);
        expect(monitor.statistics.fps).toBe(100);
        monitor.toggle();
        monitor.sample(1000);
        expect(monitor.statistics).toBeNull();
    });
});
