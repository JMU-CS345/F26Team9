import { ITEM_CATALOG } from "./inventory.js";

/**
 * Takes away what the player loses on death: experience toward the next level
 * and every potion. Spells, gear, bombs, gold, character level, and permanent
 * upgrades are kept.
 * Health and mana are refilled so the player respawns ready to go.
 * @param {PlayerStats} stats - The player's stats.
 * @param {Inventory} inventory - The player's items.
 * @param {number} dungeonLevel - The dungeon level the player died on.
 * @returns {{xpLost: number, potionsLost: number, respawnLevel: number}} What was lost,
 *   and the dungeon level the town entrance leads to afterward (one floor back, at least 1).
 */
export function applyDeathPenalty(stats, inventory, dungeonLevel) {
    const xpLost = Math.floor(stats.experience);
    stats.experience = 0;

    let potionsLost = 0;
    for (const item of ITEM_CATALOG) {
        if (item.type !== "potion") continue;
        potionsLost += inventory.getQuantity(item.id);
        // Also clears the potion's hotkey.
        inventory.setQuantity(item.id, 0);
    }

    stats.heal(stats.maxHealth);
    stats.restoreMana(stats.maxMana);
    return { xpLost, potionsLost, respawnLevel: Math.max(1, dungeonLevel - 1) };
}

/**
 * The "Game Over" screen shown when the player's health reaches zero.
 * The screen fades in, and after a short pause Space, Enter, or a click sends
 * the player back to town.
 */
export class GameOver {
    // 60 FPS frames the red fade takes, and how long before input is accepted,
    // so a key held while dying does not skip the screen.
    static FADE_FRAMES = 60;
    static INPUT_DELAY = 75;

    // Fonts, declared with @font-face in index.html. If they fail to load, the
    // browser falls back to the generic family.
    static TITLE_FONT = '"Playfair Display SC", serif';
    static BODY_FONT = "Chakra Petch";

    /**
     * @param {number} diedOn - Dungeon level the player died on (0 or less for the town).
     * @param {{xpLost: number, potionsLost: number, respawnLevel: number}} penalty - From applyDeathPenalty().
     */
    constructor(diedOn, penalty) {
        this.diedOn = diedOn;
        this.penalty = penalty;
        this.age = 0;
    }

    /** @returns {boolean} True once the player can leave the screen. */
    get ready() {
        return this.age >= GameOver.INPUT_DELAY;
    }

    /**
     * Advances the fade.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        this.age += frameScale;
    }

    /**
     * @param {string} key - Lowercase key name, as in p5's key.toLowerCase().
     * @returns {boolean} True if the key returns the player to town.
     */
    handleKey(key) {
        return this.ready && (key === " " || key === "enter");
    }

    /** @returns {boolean} True if a click returns the player to town. */
    handleClick() {
        return this.ready;
    }

    /** @returns {string[]} The lines listing what was lost and kept. */
    summaryLines() {
        if (this.penalty.checkpoint) return [
            "Progress since the last checkpoint was lost",
            "Your saved items, gold and stats will be restored",
            "Health and mana will be refilled",
            this.diedOn === 1 ? "Return to the entrance of dungeon level 1" :
                "The dungeon entrance leads to level " + this.penalty.respawnLevel
        ];
        const { xpLost, potionsLost, respawnLevel } = this.penalty;
        return [
            "Lost " + xpLost + " XP",
            potionsLost > 0 ? "Lost " + potionsLost + " potion" + (potionsLost === 1 ? "" : "s") : "No potions to lose",
            "Your spells, gear, gold, and upgrades are safe",
            this.diedOn === 1 ? "Restart dungeon level 1" : "The dungeon entrance now leads to level " + respawnLevel
        ];
    }

    /**
     * Starts loading the screen's fonts (declared with @font-face in index.html),
     * so they are ready by the time the player first dies.
     */
    static loadFonts() {
        if (typeof document === "undefined" || !document.fonts) return;
        for (const font of ["700 16px " + GameOver.TITLE_FONT,
            '16px "' + GameOver.BODY_FONT + '"', '600 16px "' + GameOver.BODY_FONT + '"']) {
            document.fonts.load(font).catch(() => {});
        }
    }

    /**
     * Draws "GAME OVER" like the title screen's MAGEQUEST lettering: a gold
     * gradient with a warm glow behind it.
     * @param {number} y - Vertical center of the title, in screen pixels.
     * @param {number} alpha - Opacity from 0 to 1.
     */
    drawTitle(y, alpha) {
        const size = Math.min(80, width / 9);
        const ctx = drawingContext;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = "700 " + size + "px " + GameOver.TITLE_FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        // Same colors as title.png: pale gold at the top to deep amber below.
        const gradient = ctx.createLinearGradient(0, y - size * 0.45, 0, y + size * 0.45);
        gradient.addColorStop(0, "#fde6a6");
        gradient.addColorStop(0.5, "#ebb766");
        gradient.addColorStop(1, "#b87430");
        ctx.fillStyle = gradient;
        ctx.shadowColor = "rgba(255, 190, 110, 0.75)";
        ctx.shadowBlur = size * 0.4;
        ctx.fillText("GAME OVER", width / 2, y);
        // A second pass without the glow keeps the letters crisp.
        ctx.shadowBlur = 0;
        ctx.fillText("GAME OVER", width / 2, y);
        ctx.restore();
    }

    /** Draws the screen over the game, in screen pixels. */
    display() {
        const fade = Math.min(1, this.age / GameOver.FADE_FRAMES);
        push();
        noStroke();
        fill(30, 0, 4, 215 * fade);
        rect(0, 0, width, height);

        const y = height * 0.32;
        this.drawTitle(y, fade);

        textAlign(CENTER, CENTER);
        textFont(GameOver.BODY_FONT);
        textStyle(NORMAL);
        fill(235, 220, 220, 255 * fade);
        textSize(18);
        text(this.diedOn > 0 ? "You fell on dungeon level " + this.diedOn : "You fell", width / 2, y + 60);

        textSize(15);
        this.summaryLines().forEach((line, i) => {
            fill(i < 2 ? color(255, 160, 150, 255 * fade) : color(200, 220, 200, 255 * fade));
            text(line, width / 2, y + 105 + i * 26);
        });

        if (this.ready) {
            // Gentle pulse so the prompt draws the eye.
            const pulse = 170 + 85 * Math.sin(this.age * 0.08);
            textStyle(BOLD);
            fill(255, 215, 120, pulse);
            textSize(17);
            text(this.diedOn === 1 ? "SPACE or click to return to dungeon entrance" : "SPACE or click to return to town", width / 2, y + 230);
        }
        pop();
    }
}
