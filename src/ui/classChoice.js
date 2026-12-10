import { drawArt } from "../rendering/spriteArt.js";
import { PlayerStats } from "../entities/player.js";
import { drawItemIcon } from "./itemIcons.js";
import { UI, pixelPanel, pixelBox, selectionArrow, keycap, fitMenu, menuPoint, inRect } from "./pixelUI.js";
import { fitText } from "./textScale.js";

const GOLD = [235, 200, 110];

/** Starting class selection, by keyboard or mouse. */
export class ClassChoice {
    static CONTINUE = "continue";
    static W = 900;
    static H = 580;

    /** Shown on each card. Skulls rate how hard the class is to play. */
    static INFO = {
        Earth: { title: "Rock", color: [176, 132, 88], skulls: 1,
            text: "Any mage can learn to pick up rocks; however, rocks are particularly effective." },
        Mind: { title: "Mind", color: [165, 105, 230], skulls: 2,
            text: "Mind mages rely on a balance of power and precision to defeat their enemies." },
        Fire: { title: "Fire", color: [227, 112, 60], skulls: 3,
            text: "Only the bravest and most accurate mages become fire mages, as their spells are more precise and the mobs are fire-resistant." }
    };

    /** Stat bars and the value that fills each one. */
    static STATS = [["Health", "maxHealth", 150, [205, 72, 89]], ["Mana", "maxMana", 50, [70, 115, 230]],
        ["Attack", "attack", 70, [230, 167, 58]], ["Defense", "defense", 20, [120, 190, 150]]];

    constructor() {
        this.classes = ["Earth", "Mind", "Fire"];
        this.selected = 0;
        // Saved progress from SaveGame.load(), offered on C. Null when there is none.
        this.saved = null;
    }

    /**
     * Moves the highlight with A/D; returns the class only when confirmed, or
     * ClassChoice.CONTINUE when C resumes a saved game.
     */
    handleKey(key) {
        if (key === "c" && this.saved) return ClassChoice.CONTINUE;
        if (key === "a") this.selected = Math.max(0, this.selected - 1);
        if (key === "d") this.selected = Math.min(this.classes.length - 1, this.selected + 1);
        return key === " " ? this.classes[this.selected] : null;
    }

    /** The panel, the three cards and the Continue button, in menu coordinates. */
    layout() {
        const W = ClassChoice.W, H = ClassChoice.H;
        const panel = { x: width / 2 - W / 2, y: height / 2 - H / 2, w: W, h: H };
        const gap = 20, cardW = (W - 56 - gap * 2) / 3;
        const cards = this.classes.map((_, i) => ({ x: panel.x + 28 + i * (cardW + gap), y: panel.y + 92, w: cardW, h: 396 }));
        const cont = this.saved ? { x: panel.x + W - 28 - 400, y: panel.y + H - 56, w: 400, h: 36 } : null;
        return { panel, cards, cont };
    }

    /**
     * Picks the clicked class, or continues the save when its button is clicked.
     * @returns {string|null} Same as handleKey: a class name, CONTINUE, or null.
     */
    handleClick(mx, my) {
        const l = this.layout();
        const p = menuPoint(mx, my, ClassChoice.W, ClassChoice.H);
        for (let i = 0; i < l.cards.length; i++) {
            const c = l.cards[i];
            if (inRect(p, c.x, c.y, c.w, c.h)) {
                this.selected = i;
                return this.classes[i];
            }
        }
        if (l.cont && inRect(p, l.cont.x, l.cont.y, l.cont.w, l.cont.h)) return ClassChoice.CONTINUE;
        return null;
    }

    /** Draws the class cards with their starting spells and stats. */
    display(inventory) {
        const l = this.layout();
        push();
        noStroke();
        fill(0, 0, 0, 175);
        rect(0, 0, width, height);
        fitMenu(ClassChoice.W, ClassChoice.H);
        const hoverPoint = menuPoint(mouseX, mouseY, ClassChoice.W, ClassChoice.H);
        pixelPanel(l.panel.x, l.panel.y, l.panel.w, l.panel.h);
        this.drawHeader(l.panel);

        // Hovering a class selects it, once the mouse has moved.
        const moved = this.lastMouse && (this.lastMouse.x !== mouseX || this.lastMouse.y !== mouseY);
        this.lastMouse = { x: mouseX, y: mouseY };
        if (moved) l.cards.forEach((c, i) => { if (inRect(hoverPoint, c.x, c.y, c.w, c.h)) this.selected = i; });

        l.cards.forEach((c, i) => this.drawCard(c, this.classes[i], i === this.selected, inventory));
        this.drawFooter(l, hoverPoint);
        pop();
    }

    drawHeader(p) {
        noStroke();
        fill(UI.inner);
        rect(p.x + 12, p.y + 12, p.w - 24, 54);
        stroke(UI.edge);
        strokeWeight(1);
        line(p.x + 12, p.y + 66, p.x + p.w - 12, p.y + 66);
        // A small star emblem.
        noStroke();
        fill(GOLD);
        const cx = p.x + 44, cy = p.y + 39;
        beginShape();
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 5 : 12, a = -HALF_PI + i * PI / 5;
            vertex(cx + cos(a) * r, cy + sin(a) * r);
        }
        endShape(CLOSE);
        fill(255);
        textAlign(LEFT, CENTER);
        textSize(24);
        text("Choose Your Class", p.x + 68, p.y + 39);
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        fitText("Your class sets your starting spell and stats", 380, 14);
        text("Your class sets your starting spell and stats", p.x + p.w - 28, p.y + 39);
    }

    /** One class: an emblem with its spell, difficulty, stat bars and a description. */
    drawCard(c, name, active, inventory) {
        const info = ClassChoice.INFO[name];
        const base = PlayerStats.CLASSES[name];
        const spell = inventory.getItem(base.spell);
        const [r, g, b] = info.color;
        const lift = active ? -4 : 0;
        const y = c.y + lift;

        pixelBox(c.x, y, c.w, c.h, false, 6, active ? UI.selected : UI.button);
        if (active) {
            noStroke();
            fill(GOLD);
            triangle(c.x + 2, y + 2, c.x + 22, y + 2, c.x + 2, y + 22);
            triangle(c.x + c.w - 2, y + c.h - 2, c.x + c.w - 22, y + c.h - 2, c.x + c.w - 2, y + c.h - 22);
            noFill();
            stroke(GOLD);
            strokeWeight(2);
            rect(c.x - 2, y - 2, c.w + 4, c.h + 4);
            selectionArrow(c.x + c.w / 2, y - 6);
        }

        // Emblem: the spell icon on a glow in the class's color.
        const ex = c.x + 14, ey = y + 14, ew = c.w - 28, eh = 128;
        noStroke();
        fill(UI.inner);
        rect(ex, ey, ew, eh);
        const pulse = active ? 0.5 + 0.5 * sin(millis() / 400) : 0;
        for (let k = 5; k >= 1; k--) {
            fill(r, g, b, (14 + pulse * 10) * (6 - k) / 2);
            circle(ex + ew / 2, ey + eh / 2, 24 + k * 18);
        }
        if (spell) drawItemIcon(spell, ex + ew / 2 - 32, ey + eh / 2 - 32, 64);
        stroke(r, g, b, 160);
        strokeWeight(1);
        noFill();
        rect(ex, ey, ew, eh);

        // Name, starting spell and difficulty.
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        fitText(info.title, c.w - 120, 24);
        text(info.title, c.x + 16, y + 164);
        fill(r, g, b);
        textSize(13);
        text("Starts with " + (spell ? spell.name : "a spell"), c.x + 16, y + 189);
        for (let i = 0; i < 3; i++) {
            const sx = c.x + c.w - 16 - (3 - i) * 20;
            if (i < info.skulls) drawArt("v12/skull.png", 0, 0, 1, 1, sx, y + 156, 16, 16);
            else { fill(70, 62, 84); rect(sx + 3, y + 159, 10, 10, 2); }
        }
        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        textSize(10);
        text("DIFFICULTY", c.x + c.w - 16, y + 182);

        // Stat bars.
        let sy = y + 210;
        for (const [label, key, max, color] of ClassChoice.STATS) {
            fill(UI.muted);
            textAlign(LEFT, CENTER);
            textSize(12);
            text(label, c.x + 16, sy + 6);
            const bx = c.x + 84, bw = c.w - 84 - 46;
            fill(UI.track);
            rect(bx, sy + 1, bw, 10);
            fill(color);
            rect(bx, sy + 1, bw * Math.min(1, base[key] / max), 10);
            fill(255);
            textAlign(RIGHT, CENTER);
            text(String(base[key]), c.x + c.w - 16, sy + 6);
            sy += 20;
        }

        // Description.
        stroke(UI.rowEdge);
        strokeWeight(1);
        line(c.x + 16, y + 294, c.x + c.w - 16, y + 294);
        noStroke();
        fill(225);
        textAlign(LEFT, TOP);
        textSize(12);
        text(info.text, c.x + 16, y + 302, c.w - 32);
    }

    /** Key hints bottom-left, and a Continue button when there is a save. */
    drawFooter(l, hoverPoint) {
        const p = l.panel, y = p.y + p.h - 38;
        keycap("A", p.x + 44, y);
        keycap("D", p.x + 80, y);
        noStroke();
        fill(UI.muted);
        textAlign(LEFT, CENTER);
        textSize(14);
        text("Choose", p.x + 104, y);
        keycap("SPACE", p.x + 212, y, 65);
        fill(UI.muted);
        textAlign(LEFT, CENTER);
        text("or click: Start", p.x + 252, y);
        if (!l.cont) return;
        const c = l.cont;
        const hover = inRect(hoverPoint, c.x, c.y, c.w, c.h);
        pixelBox(c.x, c.y, c.w, c.h, hover, 4);
        keycap("C", c.x + 24, c.y + c.h / 2);
        const s = this.saved;
        const name = s.wizardClass === "Earth" ? "Rock" : s.wizardClass;
        const label = "Continue: " + name + " mage, Lv " + s.stats.level + ", floor " + s.dungeonLevel;
        noStroke();
        fill(GOLD);
        textAlign(LEFT, CENTER);
        fitText(label, c.w - 60, 14);
        text(label, c.x + 48, c.y + c.h / 2);
    }
}
