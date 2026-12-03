import { UI } from "./pixelUI.js";

export function frameStatistics(history) {
    if (!history.length) return null;
    const times = history.map(frame => frame.ms);
    const average = times.reduce((sum, ms) => sum + ms, 0) / times.length;
    const slow = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(times.length * 0.05)));
    const slowAverage = slow.reduce((sum, ms) => sum + ms, 0) / slow.length;
    return { fps: 1000 / times.at(-1), averageFps: 1000 / average,
        lowFps: 1000 / slowAverage };
}

/** Read-only FPS monitor; no sampling or graph work while closed. */
export class PerformanceMonitor {
    constructor() {
        this.isOpen = false;
        this.history = [];
        this.lastSample = -Infinity;
        this.statistics = null;
    }

    toggle() {
        this.isOpen = !this.isOpen;
        this.clear();
    }

    clear() {
        this.history = [];
        this.statistics = null;
        this.lastSample = -Infinity;
    }

    record(ms, now) {
        if (!this.isOpen || !Number.isFinite(ms) || ms <= 0) return;
        if (ms > 1000 || this.history.length && now - this.history.at(-1).time > 1000) {
            this.clear();
            return;
        }
        this.history.push({ ms, time: now });
        while (this.history.length > 600 || now - this.history[0].time > 10000) this.history.shift();
    }

    sample(now) {
        if (!this.isOpen || now - this.lastSample < 250) return;
        this.lastSample = now;
        this.statistics = frameStatistics(this.history);
    }

    panelWidth(viewWidth) { return Math.max(1, Math.min(166, viewWidth - 16)); }

    panelHeight(viewHeight) { return Math.max(1, Math.min(30, viewHeight - 83)); }

    display(viewWidth, viewHeight) {
        if (!this.isOpen) return;
        const w = this.panelWidth(viewWidth), h = this.panelHeight(viewHeight);
        const x = viewWidth - w - 8, y = 75;
        push();
        drawingContext.save();
        drawingContext.beginPath();
        drawingContext.rect(x, y, w, h);
        drawingContext.clip();
        fill(UI.panel);
        stroke(UI.edge);
        strokeWeight(1);
        rect(x + 0.5, y + 0.5, w - 1, h - 1);
        noStroke();
        fill(255);
        textAlign(LEFT, TOP);
        textSize(10);
        const s = this.statistics;
        const line = s ? `FPS ${s.fps.toFixed(0)}  Avg ${s.averageFps.toFixed(0)}  5% low ${s.lowFps.toFixed(0)}` : "FPS —  Avg —  5% low —";
        textSize(10 * Math.min(1, (w - 10 > 0 ? w - 10 : 1) / Math.max(1, textWidth(line))));
        text(line, x + 5, y + 3);
        // Five-second graph directly below the single text row.
        const graphH = 9, graphY = y + 17;
        if (s && graphY + graphH <= y + h - 3) {
            const now = this.history.at(-1)?.time || 0;
            stroke(UI.muted);
            noFill();
            beginShape();
            for (const frame of this.history) {
                if (frame.time < now - 5000) continue;
                vertex(x + 5 + (w - 10) * (1 - (now - frame.time) / 5000),
                    graphY + graphH - Math.min(1, (1000 / frame.ms) / 60) * graphH);
            }
            endShape();
        }
        drawingContext.restore();
        pop();
    }
}
