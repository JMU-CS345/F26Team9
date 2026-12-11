import { UI, pixelPanel, pixelSlider, pixelBox, selectionArrow, fitMenu, menuPoint, inRect, keycap } from "./pixelUI.js";
import { PremiumStore, PREMIUM_OFFERS } from "./premiumStore.js";
import { TIER_COUNT } from "../progression/battlePass.js";
import { TEXT_SCALES, setTextScale, fitText } from "./textScale.js";

// Brighter gold for highlights, from the Premium Store and Battle Pass.
const GOLD = [235, 200, 110];

/**
 * The pause menu. A header bar along the top switches between tabs:
 * - Adventure: three large cards, for travelling between the dungeon and the
 *   town, the Battle Pass, and the Premium Store.
 * - Character: the player's class and stats.
 * - Controls: every key in the game.
 * - Settings: sound, brightness and text size.
 * Everything works with the keyboard alone (Q/E tabs, A/D or W/S to move,
 * SPACE to choose) or the mouse alone (click tabs, arrows, cards and rows).
 */
export class Menu {
    static W = 900;
    static H = 580;
    static TABS = ["Adventure", "Character", "Controls", "Settings"];
    static CARDS = ["Travel", "Battle Pass", "Premium Store"];

    /**
     * Creates a new pause menu and loads saved settings.
     */
    constructor() {
        this.isOpen = false;
        this.tab = "Adventure";

        // Rows of the Settings tab, from top to bottom.
        this.settings = ["Sound", "Brightness", "Text Size", "Gameplay Controls", "Reset Game Progress"];
        this.selectedSetting = 0;

        // Cards of the Adventure tab, from left to right.
        this.selectedCard = 0;

        // Where the player is; the game sets these before drawing, since only
        // it knows. The Travel card goes to town from the dungeon, and back
        // down from the town.
        this.inTown = false;
        this.dungeonLevel = 1;
        this.playerLevel = 1;
        this.gold = 0;
        // The player's stats for the Character tab, or null before a class is chosen.
        this.stats = null;
        this.bossesDefeated = 0;
        // Why travel can't be used right now, or null when it can.
        this.teleportBlocked = null;

        // Joke real-money store opened from its card.
        this.store = new PremiumStore();

        // Battle Pass screen; the game sets this, since it needs the inventory.
        this.battlePass = null;

        // Available text sizes.
        this.textSizes = ["Small", "Medium", "Large"];

        // Default settings.
        this.textSizeIndex = 1;
        this.sound = 50;
        this.brightness = 100;

        // Restore previously saved settings.
        this.loadSettings();

        // Apply the current settings.
        this.applySettings();
    }

    /**
     * Opens or closes the pause menu. It always opens on the Adventure tab.
     * Saves current settings when closing.
     */
    toggle() {
        this.isOpen = !this.isOpen;

        if (this.isOpen) {
            this.tab = "Adventure";
            this.selectedCard = 0;
            this.selectedSetting = 0;
        } else {
            // Save settings when closing the menu.
            this.store.isOpen = false;
            this.battlePass?.close();
            this.saveSettings();
        }
    }

    /** Switches to a tab by name. */
    showTab(name) {
        if (!Menu.TABS.includes(name)) return;
        this.tab = name;
        this.draggingSlider = null;
    }

    /** Switches to the tab to the left (-1) or right (1), wrapping around. */
    cycleTab(direction) {
        const count = Menu.TABS.length;
        const index = Menu.TABS.indexOf(this.tab);
        this.showTab(Menu.TABS[(index + direction + count) % count]);
    }

    /** The Travel card's name, which depends on where the player is. */
    travelLabel() {
        return this.inTown ? "Return to Dungeon" : "Teleport to Town";
    }

    /**
     * What SPACE does right now.
     * @returns {string|null} "travel", "battlepass", "store" or "controls"
     *   (show the Controls tab), or null when the highlighted row has no
     *   action (such as a slider) or the tab has nothing to choose.
     */
    activeAction() {
        if (!this.isOpen) return null;
        if (this.tab === "Adventure") return ["travel", "battlepass", "store"][this.selectedCard];
        if (this.tab !== "Settings") return null;
        return [null, null, null, "controls", "resetProgress"][this.selectedSetting] ?? null;
    }

    /**
     * Handles keyboard navigation within the menu.
     * Q/E switch tabs. On Adventure, A/D (or W/S) pick a card; on Settings,
     * W/S pick a row and A/D adjust it.
     *
     * @param {string} pressedKey - Key pressed by the user.
     */
    handleInput(pressedKey) {
        if (!this.isOpen) {
            return;
        }

        if (["q", "["].includes(pressedKey)) { this.cycleTab(-1); return; }
        if (["e", "]"].includes(pressedKey)) { this.cycleTab(1); return; }

        if (this.tab === "Character" || this.tab === "Controls") return;

        if (this.tab === "Adventure") {
            const count = Menu.CARDS.length;
            if (["a", "w", "arrowleft", "arrowup"].includes(pressedKey)) this.selectedCard = (this.selectedCard - 1 + count) % count;
            if (["d", "s", "arrowright", "arrowdown"].includes(pressedKey)) this.selectedCard = (this.selectedCard + 1) % count;
            return;
        }

        // W moves up one setting.
        if (pressedKey === "w" || pressedKey === "arrowup") {
            this.selectedSetting = Math.max(
                0, this.selectedSetting - 1
            );
        }

        // S moves down one setting.
        if (pressedKey === "s" || pressedKey === "arrowdown") {
            this.selectedSetting = Math.min(
                this.settings.length - 1,
                this.selectedSetting + 1
            );
        }

        // A decreases the selected setting.
        if (pressedKey === "a" || pressedKey === "arrowleft") {
            this.changeSetting(-1);
        }

        // D increases the selected setting.
        if (pressedKey === "d" || pressedKey === "arrowright") {
            this.changeSetting(1);
        }
    }

    /**
     * Changes the currently selected setting.
     * Updates and saves the value immediately.
     *
     * @param {number} direction - -1 to decrease, 1 to increase.
     */
    changeSetting(direction) {
        // Sound: Adjust by 5%.
        if (this.selectedSetting === 0) {
            this.sound = Math.max(
                0, Math.min(100, this.sound + direction * 5)
            );
        }

        // Brightness: Adjust by 5%.
        if (this.selectedSetting === 1) {
            this.brightness = Math.max(
                50, Math.min(150, this.brightness + direction * 5)
            );
        }

        // Text Size: Small, Medium, or Large.
        if (this.selectedSetting === 2) {
            this.textSizeIndex = Math.max(
                0, Math.min(2, this.textSizeIndex + direction)
            );
        }

        // Apply changes immediately.
        this.applySettings();

        // Save the new values.
        this.saveSettings();
    }

    /**
     * Returns the base font size for menu titles and HUD messages, before the
     * Text Size scale that applies to all text.
     *
     * @returns {number} Font size.
     */
    getTextSize() {
        // Text Size now scales every textSize() call (see textScale.js), so
        // this is the base size before that scale; scaling it here as well
        // would apply the setting twice.
        return 18;
    }

    /**
     * Applies settings to the game.
     * Updates the volume of existing HTML audio elements.
     */
    applySettings() {
        // Text Size scales all text in the game.
        setTextScale(TEXT_SCALES[this.textSizeIndex] ?? 1);

        // Convert sound percentage to a value from 0 to 1.
        const volume = this.sound / 100;

        // Update the volume of each HTML audio element.
        document.querySelectorAll("audio").forEach(audio => {
            audio.volume = volume;
        });
    }

    /**
     * Darkens the game screen based on the brightness setting.
     */
    displayBrightness() {
        // CSS brightness affects the composed canvas, not the world light settings.
        const canvas = document.querySelector("canvas.p5Canvas");
        const filter = `brightness(${this.brightness}%)`;
        if (canvas && canvas.style.filter !== filter) canvas.style.filter = filter;
    }

    /**
     * Saves the current settings to browser localStorage.
     */
    saveSettings() {
        const data = {
            textSizeIndex: this.textSizeIndex,
            sound: this.sound,
            brightness: this.brightness
        };

        try {
            localStorage.setItem(
                "mageQuestSettings",
                JSON.stringify(data)
            );
        } catch (error) {
            console.warn("Could not save settings:", error);
        }
    }

    /**
     * Loads previously saved settings from browser localStorage.
     */
    loadSettings() {
        try {
            const saved = localStorage.getItem("mageQuestSettings");

            // Keep defaults if no settings have been saved.
            if (!saved) {
                return;
            }

            const data = JSON.parse(saved);

            // Restore text size if valid.
            if (Number.isInteger(data.textSizeIndex)) {
                this.textSizeIndex = Math.max(
                    0, Math.min(2, data.textSizeIndex)
                );
            }

            // Restore sound if valid.
            if (typeof data.sound === "number" &&
                Number.isFinite(data.sound)) {
                this.sound = Math.max(0, Math.min(100, data.sound));
            }

            // Restore brightness if valid.
            if (typeof data.brightness === "number" &&
                Number.isFinite(data.brightness)) {
                this.brightness = Math.max(
                    50, Math.min(150, data.brightness)
                );
            }
        } catch (error) {
            console.warn("Could not load settings:", error);
        }
    }

    /** Vertical center of a row on the Settings tab. */
    rowY(i) {
        return height / 2 - 160 + i * 72;
    }

    /** Where the panel, tabs, cards and arrows are, in unscaled menu coordinates. */
    layout() {
        const W = Menu.W, H = Menu.H;
        const x = (width - W) / 2, y = (height - H) / 2;
        const tabW = 150, tabsX = x + 66;
        const tabs = Menu.TABS.map((name, i) => ({ name, x: tabsX + i * tabW, y: y + 14, w: tabW, h: 50 }));
        const cardW = 236, cardH = 372, gap = 30;
        const cardsX = width / 2 - (cardW * 3 + gap * 2) / 2;
        const cards = Menu.CARDS.map((name, i) => ({ name, x: cardsX + i * (cardW + gap), y: y + 100, w: cardW, h: cardH }));
        return {
            x, y, w: W, h: H, tabs, cards,
            left: { x: x + 22, y: y + 100 + cardH / 2 - 34, w: 34, h: 68 },
            right: { x: x + W - 56, y: y + 100 + cardH / 2 - 34, w: 34, h: 68 },
            back: { x: x + 24, y: y + H - 50, w: 110, h: 32 }
        };
    }

    /**
     * Handles a mouse click on the pause menu. Clicking a tab switches to it.
     * On Adventure, clicking a card opens it and the side arrows move the
     * highlight. On Settings, clicking a row selects it, a slider jumps to the
     * clicked spot, and a text size button picks that size.
     *
     * @returns {string|null} "travel", "battlepass", "store", "controls" or
     *   "close" when the game should act on the click, otherwise null.
     */
    handleClick(mx, my) {
        if (!this.isOpen || this.store.isOpen || this.battlePass?.isOpen) return null;
        const l = this.layout();
        const p = menuPoint(mx, my, l.w, l.h);
        this.draggingSlider = null;

        const tab = l.tabs.find(t => inRect(p, t.x, t.y, t.w, t.h));
        if (tab) { this.showTab(tab.name); return null; }
        // The Q and E keycaps beside the tabs work as buttons too.
        const capsY = l.y + 39;
        if (inRect(p, l.tabs[0].x - 36, capsY - 18, 36, 36)) { this.cycleTab(-1); return null; }
        const lastTab = l.tabs[l.tabs.length - 1];
        if (inRect(p, lastTab.x + lastTab.w, capsY - 18, 36, 36)) { this.cycleTab(1); return null; }
        if (inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) return "close";

        if (this.tab === "Character" || this.tab === "Controls") return null;

        if (this.tab === "Adventure") {
            if (inRect(p, l.left.x, l.left.y, l.left.w, l.left.h)) { this.handleInput("a"); return null; }
            if (inRect(p, l.right.x, l.right.y, l.right.w, l.right.h)) { this.handleInput("d"); return null; }
            const index = l.cards.findIndex(c => inRect(p, c.x, c.y - 10, c.w, c.h + 10));
            if (index < 0) return null;
            this.selectedCard = index;
            return this.activeAction();
        }

        for (let i = 0; i < this.settings.length; i++) {
            const rowY = this.rowY(i);
            if (!inRect(p, width / 2 - 265, rowY - 30, 530, 60)) continue;
            this.selectedSetting = i;
            if (i <= 1 && inRect(p, width / 2 - 75, rowY - 20, 240, 40)) {
                this.draggingSlider = i;
                this.dragSlider(mx);
            }
            if (i === 2) {
                for (let j = 0; j < this.textSizes.length; j++) {
                    if (inRect(p, width / 2 - 65 + j * 100, rowY - 20, 90, 40)) {
                        this.textSizeIndex = j;
                        this.applySettings();
                        this.saveSettings();
                    }
                }
            }
            if (i >= 3 && inRect(p, width / 2 + 45, rowY - 20, 185, 40)) return this.activeAction();
            return null;
        }
        return null;
    }

    /**
     * Draws a slider with its current percentage.
     * Percentage text changes with the text size setting.
     *
     * @param {number} x - Starting x-coordinate.
     * @param {number} y - Vertical center of the slider.
     * @param {number} value - Current percentage from 0 to 100.
     */
    drawSlider(x, y, value, min = 0, max = 100) {
        const sliderWidth = 220;
        pixelSlider(x, y, sliderWidth, (value-min)/(max-min));

        // Display the current percentage.
        fill(255);
        noStroke();
        textAlign(LEFT, CENTER);
        textSize(this.getTextSize());
        text(value + "%", x + sliderWidth + 20, y);
    }


    /** Moves the slider grabbed by handleClick to the mouse's x position. */
    dragSlider(mx) {
        if (!this.isOpen || this.draggingSlider == null) return;
        const p = menuPoint(mx, 0, Menu.W, Menu.H);
        const t = Math.max(0, Math.min(1, (p.x - (width / 2 - 65)) / 220));
        const [min, max] = this.draggingSlider === 0 ? [0, 100] : [50, 150];
        const value = Math.round((min + t * (max - min)) / 5) * 5;
        if (this.draggingSlider === 0) this.sound = value;
        else this.brightness = value;
        this.applySettings();
    }

    /** Lets go of a dragged slider and saves its value. */
    releaseSlider() {
        if (this.draggingSlider == null) return;
        this.draggingSlider = null;
        this.saveSettings();
    }

    /**
     * Draws the pause menu: the header bar with its tabs, then the open tab.
     */
    display() {
        // Do not draw the menu when it is closed.
        if (!this.isOpen) {
            return;
        }

        push();
        const fontSize = this.getTextSize();
        const l = this.layout();

        // Draw a dark transparent overlay.
        noStroke();
        fill(0, 0, 0, 150);
        rect(0, 0, width, height);

        fitMenu(l.w, l.h);
        pixelPanel(l.x, l.y, l.w, l.h);
        this.drawHeader(l);
        if (this.tab === "Adventure") this.drawAdventure(l);
        else if (this.tab === "Character") this.drawCharacter(l);
        else if (this.tab === "Controls") this.drawControls(l);
        else this.drawSettings(l, fontSize);
        this.drawFooter(l, fontSize);
        pop();

        // The store and battle pass sit on top of the pause menu.
        this.store.display();
        this.battlePass?.display();
    }

    /** The header bar: Q and E keycaps around the tabs, and the player's level and gold. */
    drawHeader(l) {
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 12, l.w - 24, 54);
        stroke(UI.edge);
        strokeWeight(1);
        line(l.x + 12, l.y + 66, l.x + l.w - 12, l.y + 66);

        for (const t of l.tabs) {
            const active = t.name === this.tab;
            noStroke();
            fill(active ? 255 : UI.muted);
            textAlign(CENTER, CENTER);
            fitText(t.name, t.w - 12, active ? 22 : 19);
            text(t.name, t.x + t.w / 2, t.y + t.h / 2);
            if (active) {
                fill(UI.edge);
                rect(t.x + 40, t.y + t.h - 6, t.w - 80, 3);
                selectionArrow(t.x + t.w / 2, t.y + 6);
            }
        }
        keycap("Q", l.tabs[0].x - 18, l.y + 39);
        keycap("E", l.tabs[l.tabs.length - 1].x + l.tabs[0].w + 18, l.y + 39);

        // Player summary, top right, like the reference's name and currencies.
        noStroke();
        textAlign(RIGHT, CENTER);
        fill(255);
        fitText("Level " + this.playerLevel + " Wizard", 150, 15);
        text("Level " + this.playerLevel + " Wizard", l.x + l.w - 28, l.y + 29);
        fill(GOLD);
        const tier = this.battlePass ? "   Tier " + this.battlePass.pass.tier + "/" + TIER_COUNT : "";
        fitText(this.gold + " gold" + tier, 150, 13);
        text(this.gold + " gold" + tier, l.x + l.w - 28, l.y + 49);
    }

    /** The Adventure tab: three cards with arrows on either side and dots below. */
    drawAdventure(l) {
        // Inset well behind the cards.
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 78, l.w - 24, l.h - 150);

        l.cards.forEach((card, i) => this.drawCard(card, i, i === this.selectedCard));

        for (const [box, dir] of [[l.left, -1], [l.right, 1]]) {
            const hover = this.hoverPoint && inRect(this.hoverPoint, box.x, box.y, box.w, box.h);
            pixelBox(box.x, box.y, box.w, box.h, hover, 4);
            noStroke();
            fill(255);
            const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
            triangle(cx - dir * 6, cy - 12, cx - dir * 6, cy + 12, cx + dir * 8, cy);
        }

        // Page dots, one per card.
        const dotsY = l.y + l.h - 84;
        for (let i = 0; i < Menu.CARDS.length; i++) {
            const cx = width / 2 + (i - 1) * 22;
            const s = i === this.selectedCard ? 7 : 4;
            fill(i === this.selectedCard ? GOLD : UI.rowEdge);
            quad(cx, dotsY - s, cx + s, dotsY, cx, dotsY + s, cx - s, dotsY);
        }
    }

    /** The details shown on each card. */
    cardInfo(index) {
        if (index === 0) {
            const blocked = this.teleportBlocked;
            return {
                title: this.travelLabel(),
                subtitle: this.inTown ? "Descend into the depths" : "Rest, shop and heal up",
                banner: blocked ?? "SPACE: Go",
                ready: !blocked,
                rows: [
                    ["Location", this.inTown ? "Town" : "Level " + this.dungeonLevel],
                    ["Destination", this.inTown ? "Level " + this.dungeonLevel : "Town"],
                    ["Status", blocked ? "Unavailable" : "Ready"]
                ]
            };
        }
        if (index === 1) {
            const pass = this.battlePass?.pass;
            const ready = pass?.unclaimedCount() ?? 0;
            return {
                title: "Battle Pass",
                subtitle: "Season 1: Dungeon Dive",
                banner: ready ? ready + " reward" + (ready > 1 ? "s" : "") + " ready!" : "SPACE: Open",
                ready: true,
                rows: [
                    ["Tier", (pass?.tier ?? 0) + "/" + TIER_COUNT],
                    ["Rewards ready", String(ready)],
                    ["Pass", pass?.premium ? "Owned" : "Free"]
                ]
            };
        }
        const secondsLeft = typeof millis === "function" ? this.store.saleSecondsLeft(millis()) : 59;
        return {
            title: "Premium Store",
            subtitle: "Totally worth it",
            banner: "SPACE: Shop $$$",
            ready: true,
            rows: [
                ["Offers", String(PREMIUM_OFFERS.length)],
                ["Sale ends", "00:" + String(secondsLeft).padStart(2, "0")],
                ["Purchases", "0 (" + this.store.declines + " declined)"]
            ]
        };
    }

    /**
     * Draws one card: title, subtitle, emblem, a banner with its action, and
     * stat rows. The selected card is raised, lighter, and trimmed in gold.
     */
    drawCard(card, index, selected) {
        const info = this.cardInfo(index);
        const x = card.x, w = card.w, h = card.h, y = card.y - (selected ? 8 : 0);
        const cx = x + w / 2;

        pixelBox(x, y, w, h, false, 8, selected ? UI.selected : UI.button);
        if (selected) {
            // Gold corner trims, top-left and bottom-right, like the reference.
            noStroke();
            fill(GOLD);
            triangle(x + 3, y + 3, x + 40, y + 3, x + 3, y + 40);
            triangle(x + w - 3, y + h - 3, x + w - 40, y + h - 3, x + w - 3, y + h - 40);
            noFill();
            stroke(GOLD);
            strokeWeight(3);
            rect(x - 3, y - 3, w + 6, h + 6);
        } else if (this.hoverPoint && inRect(this.hoverPoint, x, y, w, h)) {
            noFill();
            stroke(UI.edge);
            strokeWeight(2);
            rect(x - 2, y - 2, w + 4, h + 4);
        }

        noStroke();
        textAlign(CENTER, CENTER);
        fill(255);
        fitText(info.title, w - 30, 21);
        text(info.title, cx, y + 36);
        // Small ornament under the title.
        fill(UI.edge);
        rect(cx - 30, y + 56, 60, 2);
        quad(cx, y + 52, cx + 4, y + 57, cx, y + 62, cx - 4, y + 57);
        fill(UI.muted);
        fitText(info.subtitle, w - 24, 13);
        text(info.subtitle, cx, y + 78);

        this.drawEmblem(index, cx, y + 150, selected);

        // Banner with the card's action.
        const by = y + 220;
        fill(selected ? UI.inner : UI.panel);
        rect(x + 14, by, w - 28, 34);
        fill(info.ready ? (selected ? GOLD : 255) : UI.muted);
        fitText(info.banner, w - 40, info.ready ? 16 : 13);
        text(info.banner, cx, by + 17);

        // Stat rows; the first is highlighted, like the reference.
        info.rows.forEach(([label, value], r) => {
            const ry = y + 268 + r * 30;
            if (r === 0) {
                fill(GOLD[0], GOLD[1], GOLD[2], selected ? 70 : 35);
                rect(x + 14, ry - 13, w - 28, 26);
            }
            fill(255);
            textAlign(LEFT, CENTER);
            fitText(label, (w - 48) * 0.55, 13);
            text(label, x + 24, ry);
            textAlign(RIGHT, CENTER);
            fitText(value, (w - 48) * 0.45, 13);
            text(value, x + w - 24, ry);
            if (r < info.rows.length - 1) {
                stroke(UI.rowEdge);
                strokeWeight(1);
                line(x + 20, ry + 15, x + w - 20, ry + 15);
                noStroke();
            }
        });
    }

    /** A round gold-ringed emblem with an icon for each card. */
    drawEmblem(index, cx, cy, selected) {
        push();
        noStroke();
        fill(UI.inner);
        circle(cx, cy, 108);
        stroke(selected ? GOLD : UI.edge);
        strokeWeight(3);
        noFill();
        circle(cx, cy, 100);
        strokeWeight(1);
        circle(cx, cy, 88);
        noStroke();
        fill(selected ? GOLD : UI.edge);
        if (index === 0 && !this.inTown) {
            // A little house: the town.
            triangle(cx - 26, cy - 2, cx, cy - 26, cx + 26, cy - 2);
            rect(cx - 19, cy - 2, 38, 26);
            fill(UI.inner);
            rect(cx - 5, cy + 8, 10, 16);
            rect(cx + 8, cy + 3, 7, 7);
        } else if (index === 0) {
            // Stairs going down: the dungeon.
            for (let s = 0; s < 4; s++) rect(cx - 24 + s * 12, cy - 22 + s * 12, 48 - s * 12, 10);
            triangle(cx - 26, cy + 10, cx - 14, cy + 10, cx - 20, cy + 22);
            rect(cx - 22, cy - 8, 4, 18);
        } else if (index === 1) {
            // Star with the current tier.
            beginShape();
            for (let i = 0; i < 10; i++) {
                const r = i % 2 ? 15 : 34, a = -HALF_PI + i * PI / 5;
                vertex(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            }
            endShape(CLOSE);
            fill(UI.inner);
            textAlign(CENTER, CENTER);
            textSize(16);
            text(this.battlePass?.pass.tier ?? 0, cx, cy + 3);
        } else {
            // A cut gem.
            beginShape();
            vertex(cx - 28, cy - 8);
            vertex(cx - 14, cy - 24);
            vertex(cx + 14, cy - 24);
            vertex(cx + 28, cy - 8);
            vertex(cx, cy + 28);
            endShape(CLOSE);
            fill(255, 255, 255, 120);
            triangle(cx - 14, cy - 24, cx, cy - 8, cx - 28, cy - 8);
            fill(0, 0, 0, 50);
            triangle(cx + 28, cy - 8, cx, cy + 28, cx, cy - 8);
        }
        pop();
    }

    /** The Settings tab: the old settings rows. */
    drawSettings(l, fontSize) {
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 78, l.w - 24, l.h - 150);

        // Draw each setting.
        for (let i = 0; i < this.settings.length; i++) {
            const rowY = this.rowY(i);
            const hover = this.hoverPoint && inRect(this.hoverPoint, width / 2 - 265, rowY - 30, 530, 60);

            // Every row has an outline; the focused row uses gold.
            fill(i === this.selectedSetting ? UI.selected : UI.button);
            stroke(i === this.selectedSetting || hover ? UI.edge : UI.rowEdge);
            strokeWeight(i === this.selectedSetting ? 2 : 1);
            rect(width / 2 - 265, rowY - 30, 530, 60);

            // Draw the setting label.
            noStroke();
            fill(255);
            textAlign(LEFT, CENTER);
            const label = i >= 3 ? this.settings[i] : this.settings[i] + ":";
            fitText(label, i >= 3 ? 270 : 165, fontSize);
            text(label, width / 2 - 240, rowY);

            if (i === 0) this.drawSlider(width / 2 - 65, rowY, this.sound);
            if (i === 1) this.drawSlider(width / 2 - 65, rowY, this.brightness, 50, 150);

            if (i >= 3) {
                pixelBox(width/2+45,rowY-20,185,40,i===this.selectedSetting,4);
                noStroke(); fill(255); textAlign(CENTER,CENTER); textSize(17);
                text(i === 3 ? "SPACE: View" : "SPACE: Reset",width/2+137,rowY);
            }

            // Draw the Text Size buttons.
            if (i === 2) {
                for (let j = 0; j < this.textSizes.length; j++) {
                    const buttonX = width / 2 - 65 + j * 100;
                    const buttonY = rowY - 20;

                    const active = j === this.textSizeIndex;
                    pixelBox(buttonX, buttonY, 90, 40, active, 4);
                    if (active && this.selectedSetting === 2) selectionArrow(buttonX + 45, buttonY - 3);

                    noStroke();
                    fill(255);
                    textAlign(CENTER, CENTER);
                    fitText(this.textSizes[j], 78, Math.min(fontSize, 16));
                    text(this.textSizes[j], buttonX + 45, buttonY + 20);
                }
            }
        }
    }

    /** Back button bottom-left, like the reference, and key hints. */
    drawFooter(l, fontSize) {
        const b = l.back;
        const hover = this.hoverPoint && inRect(this.hoverPoint, b.x, b.y, b.w, b.h);
        pixelBox(b.x, b.y, b.w, b.h, hover, 4);
        noStroke();
        fill(255);
        textAlign(CENTER, CENTER);
        fitText("ESC  Back", b.w - 16, 14);
        text("ESC  Back", b.x + b.w / 2, b.y + b.h / 2);

        fill(UI.muted);
        textAlign(RIGHT, CENTER);
        const hints = {
            Adventure: "Q/E or click: Tabs    A/D or arrows: Choose    SPACE or click: Open",
            Character: "Q/E or click: Tabs    ESC: Back to the game",
            Controls: "Q/E or click: Tabs    The mouse works in every menu too",
            Settings: "Q/E or click: Tabs    W/S: Navigate    A/D or drag: Adjust    SPACE: Select"
        }[this.tab];
        fitText(hints, l.w - b.w - 80, 14);
        text(hints, l.x + l.w - 28, b.y + b.h / 2);
    }

    /** The Character tab: a class emblem beside the player's stats. */
    drawCharacter(l) {
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 78, l.w - 24, l.h - 150);
        const st = this.stats;
        if (!st) {
            fill(UI.muted);
            textAlign(CENTER, CENTER);
            textSize(18);
            text("Choose a class first.", width / 2, height / 2);
            return;
        }
        // Class card on the left.
        const cx = l.x + 60, cy = l.y + 100, cw = 250, ch = 372;
        pixelBox(cx, cy, cw, ch, false, 8, UI.selected);
        noStroke();
        fill(GOLD);
        triangle(cx + 3, cy + 3, cx + 40, cy + 3, cx + 3, cy + 40);
        triangle(cx + cw - 3, cy + ch - 3, cx + cw - 40, cy + ch - 3, cx + cw - 3, cy + ch - 40);
        fill(255);
        textAlign(CENTER, CENTER);
        fitText((st.wizardClass ?? "") + " Wizard", cw - 30, 22);
        text((st.wizardClass ?? "") + " Wizard", cx + cw / 2, cy + 36);
        fill(UI.muted);
        textSize(14);
        text("Level " + st.level, cx + cw / 2, cy + 66);
        push();
        noStroke();
        fill(UI.inner);
        circle(cx + cw / 2, cy + 160, 120);
        stroke(GOLD);
        strokeWeight(3);
        noFill();
        circle(cx + cw / 2, cy + 160, 112);
        // Wizard hat.
        noStroke();
        fill(GOLD);
        triangle(cx + cw / 2 - 30, cy + 178, cx + cw / 2 + 4, cy + 112, cx + cw / 2 + 30, cy + 178);
        rect(cx + cw / 2 - 42, cy + 176, 84, 10, 4);
        fill(UI.inner);
        rect(cx + cw / 2 - 26, cy + 164, 52, 6);
        pop();
        // XP bar under the emblem.
        const need = st.experienceToNext ?? 100;
        const xp = st.experience ?? 0;
        fill(255);
        textSize(14);
        text("XP to level " + (st.level + 1), cx + cw / 2, cy + 252);
        pixelSlider(cx + 26, cy + 280, cw - 52, Math.max(0, Math.min(1, xp / need)));
        fill(UI.muted);
        textSize(13);
        text(Math.floor(xp) + " / " + need, cx + cw / 2, cy + 306);

        // Stat rows on the right.
        const rows = [
            ["Health", Math.ceil(st.health) + " / " + st.maxHealth],
            ["Mana", Math.floor(st.mana) + " / " + st.maxMana],
            ["Attack", String(st.attack)],
            ["Defense", String(st.defense)],
            ["Gold", String(this.gold)],
            ["Bosses defeated", String(this.bossesDefeated)],
            ["Location", this.inTown ? "Town" : "Dungeon level " + this.dungeonLevel],
            ["Battle Pass", "Tier " + (this.battlePass?.pass.tier ?? 0) + "/" + TIER_COUNT]
        ];
        const rx = l.x + 350, rw = 490;
        fill(255);
        textAlign(LEFT, CENTER);
        textSize(20);
        text("Stats", rx, l.y + 116);
        rows.forEach(([label, value], i) => {
            const ry = l.y + 158 + i * 40;
            fill(i % 2 ? UI.inner : UI.panel);
            if (i === 0) fill(GOLD[0], GOLD[1], GOLD[2], 50);
            rect(rx, ry - 17, rw, 34);
            fill(255);
            textSize(15);
            textAlign(LEFT, CENTER);
            text(label, rx + 14, ry);
            textAlign(RIGHT, CENTER);
            fill(i === 0 ? GOLD : 255);
            text(value, rx + rw - 14, ry);
        });
    }

    /** The Controls tab: every key, grouped, with keycaps. */
    drawControls(l) {
        noStroke();
        fill(UI.inner);
        rect(l.x + 12, l.y + 78, l.w - 24, l.h - 150);
        const groups = [
            ["Adventuring", [
                [["W", "A", "S", "D"], "Move"],
                [["SPACE"], "Hold: stand still and aim"],
                [["SPACE"], "Press: open, talk, use"],
                [["G", "H", "J", "K", "L"], "Cast spells and use items"],
                [["Q"], "Hold: emote wheel"],
                [["X", "X"], "Skip the tutorial"]
            ]],
            ["Menus", [
                [["ESC"], "Pause menu"],
                [["TAB"], "Inventory"],
                [["B"], "Battle Pass"],
                [["M"], "Expand the map"],
                [["O"], "FPS monitor"],
                [["P"], "Developer menu"]
            ]]
        ];
        groups.forEach(([title, rows], g) => {
            const gx = l.x + 46 + g * 418, gw = 390;
            fill(GOLD);
            textAlign(LEFT, CENTER);
            textSize(19);
            text(title, gx, l.y + 108);
            stroke(UI.edge);
            strokeWeight(1);
            line(gx, l.y + 124, gx + gw, l.y + 124);
            noStroke();
            rows.forEach(([keys, label], i) => {
                const ry = l.y + 156 + i * 50;
                fill(i % 2 ? UI.inner : UI.panel);
                rect(gx, ry - 21, gw, 42);
                let kx = gx + 12;
                for (const k of keys) {
                    const kw = k.length > 1 ? 16 + k.length * 9 : 30;
                    keycap(k, kx + kw / 2, ry, kw);
                    kx += kw + 6;
                }
                fill(255);
                textAlign(LEFT, CENTER);
                fitText(label, gw - 214, 15);
                text(label, gx + 206, ry);
            });
        });
        fill(UI.muted);
        textAlign(CENTER, CENTER);
        fitText("In menus: W/S/A/D or arrows to move   SPACE to choose   Q/E to switch tabs   or just use the mouse", l.w - 60, 14);
        text("In menus: W/S/A/D or arrows to move   SPACE to choose   Q/E to switch tabs   or just use the mouse",
            width / 2, l.y + l.h - 92);
    }

    /** Remembers the mouse position for hover highlights (set by the game each frame). */
    hover(mx, my) {
        this.hoverPoint = this.isOpen ? menuPoint(mx, my, Menu.W, Menu.H) : null;
    }
}
