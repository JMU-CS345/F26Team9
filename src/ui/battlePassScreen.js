import { inRect, pixelPanel } from "./pixelUI.js";
import { fitText } from "./textScale.js";
import {
    TIERS, TIER_COUNT, RARITIES, SEASON, PREMIUM_PRICE, rewardLabel
} from "../progression/battlePass.js";

// The game's menu palette (see pixelUI.js), as arrays so alpha can be added.
const GOLD = [235, 200, 110];      // highlights: claimable rewards, the buy button
const EDGE = [190, 160, 110];      // UI.edge: gold trim
const INNER = [33, 30, 43];        // UI.inner: dark wells, and text on gold
const BUTTON = [83, 71, 98];       // UI.button
const SELECTED = [101, 83, 110];   // UI.selected
const MUTED = [200, 190, 220];     // UI.muted: secondary text
const ROW_EDGE = [116, 101, 121];  // UI.rowEdge
const TRACK = [45, 40, 47];        // UI.track
const HANDLE = [176, 172, 179];    // UI.handle
const INK = INNER;

/**
 * The full-screen Battle Pass menu. Two tracks of reward cards (free on top,
 * battle pass below) scroll sideways by tier, with the tier progress bar and
 * the purchase button above them and details of the selected reward below.
 */
export class BattlePassScreen {
    static W = 1040;
    static H = 640;
    static VISIBLE = 8;
    static CARD_W = 100;
    static CARD_GAP = 8;
    static CARD_H = 120;

    /**
     * @param {BattlePass} pass - The season's progress.
     * @param {Object} hooks
     * @param {function(string): Object|null} hooks.lookup - Finds a catalog item by ID.
     * @param {function(Object[]): void} hooks.onClaim - Gives claimed rewards to the player.
     * @param {function(Object): boolean} hooks.canReceive - Whether the player has room for
     *     a reward (an item stack can't go past its limit); rewards without room stay unclaimed.
     * @param {Object} hooks.wallet - Has gold and spendGold(amount), such as the inventory.
     */
    constructor(pass, { lookup = () => null, onClaim = () => {}, canReceive = () => true, wallet = null } = {}) {
        this.pass = pass;
        this.lookup = lookup;
        this.onClaim = onClaim;
        this.canReceive = canReceive;
        this.wallet = wallet;
        this.isOpen = false;
        this.selectedTier = 1;
        this.selectedTrack = "free";
        this.firstVisible = 1;
        this.banner = null;
        this.bannerUntil = 0;
        // How far the page is scrolled down, from 0 (top) to 1 (bottom), used
        // only when the window is too short to show the whole screen.
        this.scrollY = 0;
        // The scrollbar being dragged: "h", "v" or null, and where the drag began.
        this.dragging = null;
        this.dragStart = null;
    }

    /** Opens on the first reward waiting to be claimed, or the current tier. */
    open() {
        this.isOpen = true;
        this.banner = null;
        this.scrollY = 0;
        this.dragging = null;
        let tier = 0;
        for (let t = 1; t <= this.pass.tier && !tier; t++) {
            if (this.pass.canClaim(t, "free")) { tier = t; this.selectedTrack = "free"; }
            else if (this.pass.canClaim(t, "premium")) { tier = t; this.selectedTrack = "premium"; }
        }
        if (!tier) { tier = Math.min(TIER_COUNT, this.pass.tier + 1); this.selectedTrack = "free"; }
        this.select(tier);
    }

    close() {
        this.isOpen = false;
        this.dragging = null;
    }

    /** Selects a tier and scrolls so it is on screen. */
    select(tier) {
        this.selectedTier = Math.max(1, Math.min(TIER_COUNT, tier));
        const visible = BattlePassScreen.VISIBLE;
        if (this.selectedTier < this.firstVisible) this.firstVisible = this.selectedTier;
        if (this.selectedTier >= this.firstVisible + visible) this.firstVisible = this.selectedTier - visible + 1;
        this.firstVisible = Math.max(1, Math.min(BattlePassScreen.lastFirst(), this.firstVisible));
    }

    /** The highest tier that can be the first one shown. */
    static lastFirst() {
        return Math.max(1, TIER_COUNT - BattlePassScreen.VISIBLE + 1);
    }

    /**
     * Scrolls the tiers sideways without losing the selection off screen.
     * @param {number} first - Tier to show first.
     */
    scrollTo(first) {
        const visible = BattlePassScreen.VISIBLE;
        this.firstVisible = Math.max(1, Math.min(BattlePassScreen.lastFirst(), Math.round(first)));
        this.selectedTier = Math.max(this.firstVisible, Math.min(this.firstVisible + visible - 1, this.selectedTier));
    }

    /** Selects a track and scrolls the page so its row is in view. */
    selectTrack(track) {
        this.selectedTrack = track;
        const v = this.view();
        if (!v.overflow) return;
        // Rows sit about a third and half way down the screen.
        this.scrollY = track === "free" ? Math.min(this.scrollY, 0.35) : Math.max(this.scrollY, 0.55);
    }

    /**
     * How the screen fits the window. It shrinks to fit the width; if it is
     * then still taller than the window, it scrolls up and down instead of
     * shrinking further, so the cards stay readable.
     * @returns {{s: number, offset: number, overflow: boolean, visible: number}}
     *   Scale, vertical scroll in menu units, whether scrolling is needed, and
     *   the fraction of the page's height on screen.
     */
    view() {
        // Without a canvas (in tests) everything fits.
        if (typeof width !== "number") return { s: 1, offset: 0, overflow: false, visible: 1 };
        const W = BattlePassScreen.W, H = BattlePassScreen.H, margin = 8;
        const s = Math.min(1, width / (W + 24), height / (H * 0.6));
        const overflow = H * s > height - margin * 2;
        if (!overflow) return { s, offset: 0, overflow, visible: 1 };
        const half = (height / 2 - margin) / s;
        const min = half - H / 2, max = H / 2 - half;
        return { s, offset: min + (max - min) * this.scrollY, overflow, visible: (height - margin * 2) / (H * s) };
    }

    /** Converts a mouse position to unscaled menu coordinates. */
    toMenu(mx, my) {
        const v = this.view();
        return { x: (mx - width / 2) / v.s + width / 2, y: (my - height / 2) / v.s + height / 2 + v.offset };
    }

    /** The vertical scrollbar's track and thumb, in screen pixels, or null. */
    verticalBar() {
        const v = this.view();
        if (!v.overflow) return null;
        const track = { x: width - 16, y: 8, w: 10, h: height - 16 };
        const th = Math.max(30, track.h * v.visible);
        return { track, thumb: { x: track.x, y: track.y + (track.h - th) * this.scrollY, w: track.w, h: th } };
    }

    /** The tier scrollbar's track and thumb, in menu coordinates. */
    horizontalBar(l) {
        const track = { x: l.stripX, y: l.premiumY + BattlePassScreen.CARD_H + 38, w: l.stripW, h: 12 };
        const tw = Math.max(24, track.w * Math.min(1, BattlePassScreen.VISIBLE / TIER_COUNT));
        const t = BattlePassScreen.lastFirst() > 1 ? (this.firstVisible - 1) / (BattlePassScreen.lastFirst() - 1) : 0;
        return { track, thumb: { x: track.x + (track.w - tw) * t, y: track.y, w: tw, h: track.h } };
    }

    /** Scrolls the page up or down by a fraction of its height. */
    scrollPage(amount) {
        if (!this.view().overflow) return;
        this.scrollY = Math.max(0, Math.min(1, this.scrollY + amount));
    }

    /** Shows a message across the screen for a couple of seconds. */
    flash(text, now = typeof millis === "function" ? millis() : 0) {
        this.banner = text;
        this.bannerUntil = now + 2200;
    }

    /** Claims the selected reward. @returns {Object|null} The reward. */
    claimSelected() {
        const tier = this.selectedTier, track = this.selectedTrack;
        const reward = this.pass.claim(tier, track, r => this.canReceive(r));
        if (reward) {
            this.onClaim([reward]);
            this.flash("CLAIMED: " + rewardLabel(reward, this.lookup).toUpperCase());
        } else if (this.pass.canClaim(tier, track)) {
            this.flash("NO ROOM FOR " + rewardLabel(TIERS[tier - 1][track], this.lookup).toUpperCase() + ": USE SOME FIRST");
        } else if (this.pass.isClaimed(tier, track)) this.flash("ALREADY CLAIMED");
        else if (!this.pass.isUnlocked(tier)) this.flash("REACH TIER " + tier + " TO UNLOCK");
        else this.flash("PURCHASE THE BATTLE PASS TO CLAIM");
        return reward;
    }

    /** Claims everything that is ready. @returns {Object[]} The rewards. */
    claimAll() {
        // Rewards are given one at a time, so each room check sees the ones before it.
        const rewards = this.pass.claimAll(r => {
            if (!this.canReceive(r)) return false;
            this.onClaim([r]);
            return true;
        });
        const left = this.pass.unclaimedCount();
        if (rewards.length) {
            this.flash(rewards.length + " REWARD" + (rewards.length > 1 ? "S" : "") + " CLAIMED!"
                + (left ? "  " + left + " WAITING FOR ROOM" : ""));
        } else if (left) this.flash("NO ROOM: USE SOME ITEMS FIRST");
        else this.flash("NOTHING TO CLAIM YET");
        return rewards;
    }

    /** Buys the premium track with gold. */
    buy() {
        const result = this.wallet ? this.pass.buyPremium(this.wallet) : "poor";
        if (result === "bought") this.flash("BATTLE PASS UNLOCKED!");
        else if (result === "owned") this.flash("YOU ALREADY OWN THE BATTLE PASS");
        else this.flash("NEED " + PREMIUM_PRICE + " GOLD");
        return result;
    }

    /**
     * Handles one key press while open.
     * @param {string} key - Lowercase key, with Space as " ".
     * @returns {boolean} True if the key was used.
     */
    handleKey(key) {
        if (!this.isOpen) return false;
        if (["a", "arrowleft"].includes(key)) this.select(this.selectedTier - 1);
        else if (["d", "arrowright"].includes(key)) this.select(this.selectedTier + 1);
        else if (["w", "arrowup"].includes(key)) this.selectTrack("free");
        else if (["s", "arrowdown"].includes(key)) this.selectTrack("premium");
        else if (["q", "["].includes(key)) this.page(-1);
        else if (["r", "]"].includes(key)) this.page(1);
        else if (key === "home") this.select(1);
        else if (key === "end") this.select(TIER_COUNT);
        else if (key === "pageup") this.scrollPage(-0.5);
        else if (key === "pagedown") this.scrollPage(0.5);
        else if (key === " " || key === "enter") this.claimSelected();
        else if (key === "c") this.claimAll();
        else if (key === "e") this.buy();
        else if (["escape", "tab", "b", "x"].includes(key)) this.close();
        return true;
    }

    /** Where everything is drawn, in unscaled menu coordinates. */
    layout() {
        const W = BattlePassScreen.W, H = BattlePassScreen.H;
        const x = (width - W) / 2, y = (height - H) / 2;
        const stripX = x + 130, freeY = y + 190, premiumY = y + 322;
        const cards = [];
        for (let i = 0; i < BattlePassScreen.VISIBLE; i++) {
            const tier = this.firstVisible + i;
            if (tier > TIER_COUNT) break;
            const cx = stripX + i * (BattlePassScreen.CARD_W + BattlePassScreen.CARD_GAP);
            cards.push({ tier, track: "free", x: cx, y: freeY, w: BattlePassScreen.CARD_W, h: BattlePassScreen.CARD_H });
            cards.push({ tier, track: "premium", x: cx, y: premiumY, w: BattlePassScreen.CARD_W, h: BattlePassScreen.CARD_H });
        }
        const stripW = BattlePassScreen.VISIBLE * (BattlePassScreen.CARD_W + BattlePassScreen.CARD_GAP) - BattlePassScreen.CARD_GAP;
        return {
            x, y, w: W, h: H, cards, stripX, stripW, freeY, premiumY,
            back: { x: x + 28, y: y + 24, w: 110, h: 34 },
            buy: { x: x + W - 300, y: y + 74, w: 276, h: 70 },
            claimAll: { x: x + W - 300, y: y + 534, w: 276, h: 46 },
            left: { x: stripX - 44, y: freeY + 100, w: 34, h: 64 },
            right: { x: stripX + stripW + 10, y: freeY + 100, w: 34, h: 64 }
        };
    }

    /** Clicks select/claim cards, press the buttons and grab the scrollbars. */
    handleClick(mx, my) {
        if (!this.isOpen) return;
        const vbar = this.verticalBar();
        if (vbar && inRect({ x: mx, y: my }, vbar.track.x - 4, vbar.track.y, vbar.track.w + 8, vbar.track.h)) {
            // Grab the thumb, or jump so the thumb centers on the click.
            if (!inRect({ x: mx, y: my }, vbar.thumb.x - 4, vbar.thumb.y, vbar.thumb.w + 8, vbar.thumb.h)) {
                this.scrollY = Math.max(0, Math.min(1, (my - vbar.track.y - vbar.thumb.h / 2) / (vbar.track.h - vbar.thumb.h)));
            }
            this.dragging = "v";
            this.dragStart = { mouse: my, value: this.scrollY };
            return;
        }
        const l = this.layout();
        const p = this.toMenu(mx, my);
        const hbar = this.horizontalBar(l);
        if (inRect(p, hbar.track.x, hbar.track.y - 6, hbar.track.w, hbar.track.h + 12)) {
            if (!inRect(p, hbar.thumb.x, hbar.thumb.y - 6, hbar.thumb.w, hbar.thumb.h + 12)) {
                const t = (p.x - hbar.track.x - hbar.thumb.w / 2) / (hbar.track.w - hbar.thumb.w);
                this.scrollTo(1 + Math.max(0, Math.min(1, t)) * (BattlePassScreen.lastFirst() - 1));
            }
            this.dragging = "h";
            this.dragStart = { mouse: p.x, value: this.firstVisible };
            return;
        }
        if (inRect(p, l.back.x, l.back.y, l.back.w, l.back.h)) { this.close(); return; }
        if (inRect(p, l.buy.x, l.buy.y, l.buy.w, l.buy.h)) { this.buy(); return; }
        if (inRect(p, l.claimAll.x, l.claimAll.y, l.claimAll.w, l.claimAll.h)) { this.claimAll(); return; }
        if (inRect(p, l.left.x, l.left.y, l.left.w, l.left.h)) { this.page(-1); return; }
        if (inRect(p, l.right.x, l.right.y, l.right.w, l.right.h)) { this.page(1); return; }
        const card = l.cards.find(c => inRect(p, c.x, c.y, c.w, c.h));
        if (!card) return;
        // A second click on the selected card claims it.
        const again = card.tier === this.selectedTier && card.track === this.selectedTrack;
        this.selectedTier = card.tier;
        this.selectedTrack = card.track;
        if (again || this.pass.canClaim(card.tier, card.track)) this.claimSelected();
    }

    /** Scrolls a whole page of tiers. */
    page(direction) {
        this.scrollTo(this.firstVisible + direction * BattlePassScreen.VISIBLE);
    }

    /** Moves a grabbed scrollbar with the mouse. */
    drag(mx, my) {
        if (!this.isOpen || !this.dragging) return;
        if (this.dragging === "v") {
            const bar = this.verticalBar();
            if (!bar) return;
            const range = bar.track.h - bar.thumb.h;
            this.scrollY = Math.max(0, Math.min(1, this.dragStart.value + (my - this.dragStart.mouse) / Math.max(1, range)));
        } else {
            const bar = this.horizontalBar(this.layout());
            const range = bar.track.w - bar.thumb.w;
            const tiers = (this.toMenu(mx, my).x - this.dragStart.mouse) / Math.max(1, range) * (BattlePassScreen.lastFirst() - 1);
            this.scrollTo(this.dragStart.value + tiers);
        }
    }

    /** Lets go of a scrollbar. */
    release() {
        this.dragging = null;
    }

    /**
     * Mouse wheel: over the cards (or with Shift, or a sideways wheel) it
     * scrolls the tiers; elsewhere it scrolls the page when it doesn't fit.
     */
    scroll(deltaY, deltaX = 0, mx = 0, my = 0, shift = false) {
        if (!this.isOpen) return;
        const l = this.layout();
        const p = this.toMenu(mx, my);
        const overCards = inRect(p, l.stripX - 50, l.freeY, l.stripW + 100, l.premiumY + BattlePassScreen.CARD_H + 60 - l.freeY);
        const sideways = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : shift ? deltaY : 0;
        if (sideways) this.scrollTo(this.firstVisible + Math.sign(sideways));
        else if (!deltaY) return;
        else if (overCards || !this.view().overflow) this.scrollTo(this.firstVisible + Math.sign(deltaY));
        else this.scrollPage(Math.sign(deltaY) * 0.15);
    }

    // ---------------------------------------------------------------- drawing

    display() {
        if (!this.isOpen) return;
        const now = millis();
        push();
        this.drawBackground();
        const l = this.layout();
        const v = this.view();
        push();
        translate(width / 2, height / 2);
        scale(v.s);
        translate(-width / 2, -height / 2 - v.offset);
        textStyle(NORMAL);
        this.hover = this.toMenu(mouseX, mouseY);
        pixelPanel(l.x, l.y, l.w, l.h);

        this.drawHeader(l);
        this.drawTierProgress(l);
        this.drawBuyButton(l, now);
        this.drawTrackLabels(l);
        for (const card of l.cards) this.drawCard(card, now);
        this.drawTierNumbers(l);
        this.drawArrows(l);
        this.drawDetails(l);
        this.drawClaimAll(l, now);
        this.drawFooter(l);
        this.drawHorizontalBar(l);
        if (this.banner && now < this.bannerUntil) this.drawBanner(l, now);
        pop();
        this.drawVerticalBar();
        pop();
    }

    /** Draws a scrollbar track and thumb; the thumb lights up while grabbed or hovered. */
    drawBar(bar, active) {
        noStroke();
        fill(TRACK);
        stroke(ROW_EDGE);
        strokeWeight(1);
        rect(bar.track.x, bar.track.y, bar.track.w, bar.track.h);
        noStroke();
        fill(active ? GOLD : HANDLE);
        rect(bar.thumb.x, bar.thumb.y, bar.thumb.w, bar.thumb.h);
    }

    drawHorizontalBar(l) {
        if (BattlePassScreen.lastFirst() <= 1) return;
        const bar = this.horizontalBar(l);
        const hovered = this.hover && inRect(this.hover, bar.thumb.x, bar.thumb.y - 6, bar.thumb.w, bar.thumb.h + 12);
        this.drawBar(bar, this.dragging === "h" || hovered);
        fill(MUTED);
        textAlign(LEFT, CENTER);
        textStyle(BOLD);
        textSize(11);
        text("TIERS " + this.firstVisible + "-" + Math.min(TIER_COUNT, this.firstVisible + BattlePassScreen.VISIBLE - 1) + " OF " + TIER_COUNT,
            bar.track.x - 108, bar.track.y + bar.track.h / 2);
    }

    drawVerticalBar() {
        const bar = this.verticalBar();
        if (!bar) return;
        const hovered = inRect({ x: mouseX, y: mouseY }, bar.thumb.x - 4, bar.thumb.y, bar.thumb.w + 8, bar.thumb.h);
        this.drawBar(bar, this.dragging === "v" || hovered);
    }

    /** Darkens the game behind the screen, like the other menus. */
    drawBackground() {
        noStroke();
        fill(0, 0, 0, 170);
        rect(0, 0, width, height);
    }

    drawHeader(l) {
        // Back button.
        this.slantedBox(l.back.x, l.back.y, l.back.w, l.back.h, BUTTON, EDGE);
        fill(255);
        textAlign(CENTER, CENTER);
        textStyle(BOLD);
        fitText("< BACK  [ESC]", l.back.w - 24, 14);
        text("< BACK  [ESC]", l.back.x + l.back.w / 2, l.back.y + l.back.h / 2);

        // Gold balance, like a currency counter.
        const gx = l.x + l.w - 198, gy = l.y + 24;
        this.slantedBox(gx, gy, 170, 36, INNER, ROW_EDGE);
        this.drawCoin(gx + 24, gy + 18, 10);
        fill(255);
        textAlign(RIGHT, CENTER);
        fitText((this.wallet?.gold ?? 0).toLocaleString("en-US"), 110, 18);
        text((this.wallet?.gold ?? 0).toLocaleString("en-US"), gx + 154, gy + 18);

        // Title.
        textAlign(LEFT, BASELINE);
        fill(GOLD);
        textSize(16);
        text("CHAPTER MAGE  -  SEASON " + SEASON.number, l.x + 28, l.y + 84);
        textStyle(BOLDITALIC);
        fill(INNER);
        fitText("BATTLE PASS", 370, 58);
        text("BATTLE PASS", l.x + 31, l.y + 141);
        fill(255);
        text("BATTLE PASS", l.x + 28, l.y + 138);
        textStyle(BOLD);
        fill(MUTED);
        fitText(SEASON.name.toUpperCase() + "   |   SEASON ENDS IN " + SEASON.daysLeft + " DAYS", 380, 14);
        text(SEASON.name.toUpperCase() + "   |   SEASON ENDS IN " + SEASON.daysLeft + " DAYS", l.x + 30, l.y + 166);
    }

    /** Tier badge and the XP bar toward the next tier. */
    drawTierProgress(l) {
        const bx = l.x + 470, by = l.y + 108;
        const p = this.pass.progress();
        // Star-shaped tier badge.
        push();
        translate(bx, by);
        noStroke();
        fill(INNER);
        this.star(3, 4, 46, 30, 8);
        stroke(EDGE);
        strokeWeight(2);
        fill(this.pass.premium ? GOLD : SELECTED);
        this.star(0, 0, 46, 30, 8);
        noStroke();
        fill(this.pass.premium ? INK : [255, 255, 255]);
        textAlign(CENTER, CENTER);
        textStyle(BOLD);
        textSize(10);
        text("TIER", 0, -12);
        textSize(26);
        text(this.pass.tier, 0, 6);
        pop();

        const x = bx + 62, y = by - 28, w = 190;
        fill(255);
        textAlign(LEFT, BASELINE);
        textStyle(BOLDITALIC);
        fitText(p.maxed ? "SEASON COMPLETE!" : "NEXT: TIER " + (this.pass.tier + 1), w, 22);
        text(p.maxed ? "SEASON COMPLETE!" : "NEXT: TIER " + (this.pass.tier + 1), x, y + 8);
        textStyle(BOLD);
        // Bar.
        noStroke();
        fill(TRACK);
        stroke(ROW_EDGE);
        strokeWeight(1);
        this.slant(x, y + 18, w, 20, 6);
        noStroke();
        fill(GOLD);
        this.slant(x, y + 18, Math.max(6, w * p.current / p.needed), 20, 6);
        textAlign(CENTER, CENTER);
        textSize(12);
        stroke(INNER);
        strokeWeight(3);
        fill(255);
        text(p.current + " / " + p.needed + " XP", x + w / 2, y + 27);
        noStroke();
        textAlign(LEFT, CENTER);
        fill(MUTED);
        text("Defeat enemies to earn XP", x, y + 52);
    }

    drawBuyButton(l, now) {
        const b = l.buy;
        if (this.pass.premium) {
            this.slantedBox(b.x, b.y, b.w, b.h, [74, 120, 84], EDGE);
            fill(255);
            textAlign(CENTER, CENTER);
            textStyle(BOLDITALIC);
            fitText("BATTLE PASS OWNED", b.w - 40, 22);
            text("BATTLE PASS OWNED", b.x + b.w / 2, b.y + b.h / 2 - 9);
            textStyle(BOLD);
            textSize(13);
            text("All premium rewards unlocked", b.x + b.w / 2, b.y + b.h / 2 + 16);
            return;
        }
        const pulse = (Math.sin(now / 220) + 1) / 2;
        this.slantedBox(b.x - pulse * 3, b.y - pulse * 3, b.w + pulse * 6, b.h + pulse * 6, [GOLD[0], GOLD[1], GOLD[2], 30 + pulse * 50], null);
        this.slantedBox(b.x, b.y, b.w, b.h, GOLD, [120, 95, 55]);
        fill(INK);
        textAlign(CENTER, CENTER);
        textStyle(BOLDITALIC);
        fitText("PURCHASE  [E]", b.w - 40, 24);
        text("PURCHASE  [E]", b.x + b.w / 2, b.y + 24);
        textStyle(BOLD);
        textSize(17);
        const label = PREMIUM_PRICE.toLocaleString("en-US");
        const lw = textWidth(label);
        this.drawCoin(b.x + b.w / 2 - lw / 2 - 12, b.y + 50, 8);
        fill(INK);
        text(label, b.x + b.w / 2 + 6, b.y + 50);
    }

    drawTrackLabels(l) {
        const rows = [["FREE", l.freeY, MUTED], ["BATTLE\nPASS", l.premiumY, GOLD]];
        for (const [label, y, color] of rows) {
            noStroke();
            fill(INNER);
            stroke(ROW_EDGE);
            strokeWeight(1);
            this.slant(l.x + 20, y, 68, BattlePassScreen.CARD_H, 8);
            noStroke();
            fill(color);
            textAlign(CENTER, CENTER);
            textStyle(BOLDITALIC);
            textSize(15);
            text(label, l.x + 54, y + BattlePassScreen.CARD_H / 2);
        }
        if (!this.pass.premium) {
            // A lock over the premium label shows the track isn't owned.
            this.drawLock(l.x + 54, l.premiumY + BattlePassScreen.CARD_H - 22, 0.8);
        }
    }

    drawCard(card, now) {
        const reward = TIERS[card.tier - 1][card.track];
        const rarity = RARITIES[reward.rarity] ?? RARITIES.common;
        const unlocked = this.pass.isUnlocked(card.tier);
        const claimed = this.pass.isClaimed(card.tier, card.track);
        const claimable = this.pass.canClaim(card.tier, card.track);
        const ownsTrack = card.track === "free" || this.pass.premium;
        const selected = card.tier === this.selectedTier && card.track === this.selectedTrack;
        const { x, y, w, h } = card;

        // Rarity gradient: light center fading to dark edges, top to bottom.
        noStroke();
        const bands = 12;
        for (let i = 0; i < bands; i++) {
            const t = i / (bands - 1);
            const k = 1 - Math.abs(t - 0.35) * 1.3;
            fill(lerp(rarity.dark[0], rarity.light[0], k), lerp(rarity.dark[1], rarity.light[1], k), lerp(rarity.dark[2], rarity.light[2], k));
            rect(x, y + h * i / bands, w, h / bands + 1);
        }
        // Diagonal sheen.
        fill(255, 255, 255, 30);
        quad(x, y + h * 0.55, x + w, y + h * 0.2, x + w, y + h * 0.35, x, y + h * 0.7);
        // Legendary cards get a moving shine.
        if (reward.rarity === "legendary") {
            const s = ((now / 12) % (w + 80)) - 40;
            fill(255, 255, 255, 60);
            quad(x + s, y + h, x + s + 18, y + h, x + s + 38, y, x + s + 20, y);
        }

        // Reward icon and amount.
        this.drawRewardIcon(reward, x + w / 2, y + h / 2 - 10);
        fill(INNER[0], INNER[1], INNER[2], 200);
        rect(x, y + h - 26, w, 26);
        fill(255);
        textAlign(CENTER, CENTER);
        textStyle(BOLD);
        const caption = this.shortLabel(reward, w - 8);
        fitText(caption, w - 10, 13);
        text(caption, x + w / 2, y + h - 13);

        // State overlays.
        if (!unlocked || !ownsTrack) {
            fill(INNER[0], INNER[1], INNER[2], claimed ? 0 : 150);
            rect(x, y, w, h);
            this.drawLock(x + w - 16, y + 16, 0.75);
        }
        if (claimed) {
            fill(INNER[0], INNER[1], INNER[2], 150);
            rect(x, y, w, h);
            this.drawCheck(x + w / 2, y + h / 2 - 10);
        }
        if (claimable) {
            const pulse = (Math.sin(now / 160) + 1) / 2;
            noFill();
            stroke(GOLD[0], GOLD[1], GOLD[2], 120 + pulse * 135);
            strokeWeight(3 + pulse * 2);
            rect(x - 2, y - 2, w + 4, h + 4);
            noStroke();
            fill(GOLD);
            this.slant(x + 8, y + 6, 58, 18, 4);
            fill(INK);
            textSize(11);
            textAlign(CENTER, CENTER);
            text("CLAIM!", x + 37, y + 15);
        }

        // Outline: white for the selected card, light for the one under the mouse.
        const hovered = this.hover && inRect(this.hover, x, y, w, h);
        noFill();
        if (selected) { stroke(255); strokeWeight(4); }
        else if (hovered) { stroke(GOLD); strokeWeight(2); }
        else { stroke(EDGE); strokeWeight(1); }
        rect(x, y, w, h);
        noStroke();
    }

    drawTierNumbers(l) {
        const y = l.premiumY + BattlePassScreen.CARD_H + 8;
        for (let i = 0; i < BattlePassScreen.VISIBLE; i++) {
            const tier = this.firstVisible + i;
            if (tier > TIER_COUNT) break;
            const x = l.stripX + i * (BattlePassScreen.CARD_W + BattlePassScreen.CARD_GAP);
            const reached = this.pass.isUnlocked(tier);
            const current = tier === this.pass.tier + 1;
            noStroke();
            fill(reached ? GOLD : current ? SELECTED : INNER);
            this.slant(x, y, BattlePassScreen.CARD_W, 24, 5);
            fill(reached ? INK : current ? [255, 255, 255] : MUTED);
            textAlign(CENTER, CENTER);
            textStyle(BOLD);
            textSize(14);
            text(tier === this.selectedTier ? "> " + tier + " <" : String(tier), x + BattlePassScreen.CARD_W / 2, y + 12);
        }
    }

    drawArrows(l) {
        const canLeft = this.firstVisible > 1;
        const canRight = this.firstVisible + BattlePassScreen.VISIBLE <= TIER_COUNT;
        for (const [box, enabled, dir] of [[l.left, canLeft, -1], [l.right, canRight, 1]]) {
            noStroke();
            fill(enabled ? BUTTON : INNER);
            stroke(enabled ? EDGE : ROW_EDGE);
            strokeWeight(1);
            rect(box.x, box.y, box.w, box.h);
            noStroke();
            fill(enabled ? 255 : 90);
            const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
            triangle(cx - dir * 7, cy - 12, cx - dir * 7, cy + 12, cx + dir * 9, cy);
        }
    }

    /** Large panel describing the selected reward. */
    drawDetails(l) {
        const reward = TIERS[this.selectedTier - 1][this.selectedTrack];
        const rarity = RARITIES[reward.rarity] ?? RARITIES.common;
        const x = l.x + 24, y = l.y + 500, w = 680, h = 92;
        noStroke();
        fill(INNER);
        stroke(ROW_EDGE);
        strokeWeight(1);
        this.slant(x, y, w, h, 10);
        noStroke();
        // Rarity stripe.
        fill(rarity.light);
        rect(x + 10, y + 10, 6, h - 20);
        this.drawRewardIcon(reward, x + 62, y + h / 2, 0.85);

        const tx = x + 110;
        textAlign(LEFT, BASELINE);
        textStyle(BOLDITALIC);
        fill(255);
        fitText(rewardLabel(reward, this.lookup).toUpperCase(), 380, 24);
        text(rewardLabel(reward, this.lookup).toUpperCase(), tx, y + 34);
        textStyle(BOLD);
        textSize(13);
        fill(rarity.light);
        text(rarity.label + "  " + (this.selectedTrack === "premium" ? "BATTLE PASS" : "FREE") + " REWARD  -  TIER " + this.selectedTier, tx, y + 56);
        fill(MUTED);
        text(this.describe(reward), tx, y + 76);

        // Status on the right of the panel.
        textAlign(RIGHT, CENTER);
        textSize(15);
        const tier = this.selectedTier, track = this.selectedTrack;
        let status, color = [255, 255, 255];
        if (this.pass.isClaimed(tier, track)) { status = "CLAIMED"; color = [120, 230, 140]; }
        else if (this.pass.canClaim(tier, track)) { status = "SPACE: CLAIM"; color = GOLD; }
        else if (!this.pass.isUnlocked(tier)) status = "REACH TIER " + tier;
        else status = "REQUIRES BATTLE PASS";
        fill(color);
        text(status, x + w - 20, y + 30);
    }

    drawClaimAll(l, now) {
        const b = l.claimAll;
        const count = this.pass.unclaimedCount();
        const pulse = count ? (Math.sin(now / 200) + 1) / 2 : 0;
        this.slantedBox(b.x, b.y, b.w, b.h, count ? lerpColor(color(...BUTTON), color(...SELECTED), pulse) : INNER, count ? EDGE : ROW_EDGE);
        fill(count ? [255, 255, 255] : MUTED);
        textAlign(CENTER, CENTER);
        textStyle(BOLDITALIC);
        const label = count ? "CLAIM ALL (" + count + ")  [C]" : "NOTHING TO CLAIM";
        fitText(label, b.w - 36, 18);
        text(label, b.x + b.w / 2, b.y + b.h / 2);
    }

    drawFooter(l) {
        fill(MUTED);
        textAlign(CENTER, CENTER);
        textStyle(BOLD);
        fitText("A/D: Tiers   Q/R: Page   W/S: Row   SPACE/click: Claim   C: Claim all   E: Buy   Wheel/drag: Scroll   ESC: Back", l.w - 60, 13);
        text("A/D: Tiers   Q/R: Page   W/S: Row   SPACE/click: Claim   C: Claim all   E: Buy   Wheel/drag: Scroll   ESC: Back",
            l.x + l.w / 2, l.y + l.h - 22);
    }

    drawBanner(l, now) {
        const left = this.bannerUntil - now;
        const alpha = Math.min(1, left / 300);
        const w = 560, h = 64, x = l.x + (l.w - w) / 2, y = l.y + l.h / 2 - 20;
        noStroke();
        fill(38, 34, 48, 235 * alpha);
        stroke(EDGE[0], EDGE[1], EDGE[2], 255 * alpha);
        strokeWeight(2);
        this.slant(x, y, w, h, 12);
        noStroke();
        fill(GOLD[0], GOLD[1], GOLD[2], 255 * alpha);
        rect(x + 12, y + h - 6, w - 24, 3);
        fill(255, 255, 255, 255 * alpha);
        textAlign(CENTER, CENTER);
        textStyle(BOLDITALIC);
        fitText(this.banner, w - 40, 24);
        text(this.banner, x + w / 2, y + h / 2 - 2);
    }

    // ------------------------------------------------------------ small parts

    /** The card's caption: the item's full name if it fits, else its short name. */
    shortLabel(reward, maxWidth = Infinity) {
        if (reward.kind === "gold") return reward.amount + " GOLD";
        if (reward.kind === "xp") return reward.amount + " XP";
        const item = this.lookup(reward.id);
        const count = reward.amount > 1 ? reward.amount + "x " : "";
        const full = count + (item?.name ?? reward.id).toUpperCase();
        if (typeof textWidth !== "function" || textWidth(full) <= maxWidth) return full;
        return count + (item?.shortName ?? reward.id).toUpperCase() + (item?.type === "potion" ? " POT." : "");
    }

    describe(reward) {
        if (reward.kind === "gold") return "Spend it at the market stall, or on the Battle Pass.";
        if (reward.kind === "xp") return "Experience for your wizard. Enough of it levels you up.";
        return this.lookup(reward.id)?.description ?? "Added to your inventory.";
    }

    drawRewardIcon(reward, cx, cy, s = 1) {
        push();
        translate(cx, cy);
        scale(s);
        if (reward.kind === "gold") {
            for (let i = 0; i < 3; i++) {
                this.drawCoin(-12 + i * 12, 8 - i * 9, 15);
            }
        } else if (reward.kind === "xp") {
            noStroke();
            fill(0, 0, 0, 60);
            this.star(2, 3, 30, 14, 5);
            fill(130, 190, 235);
            this.star(0, 0, 30, 14, 5);
            fill(255, 255, 255, 180);
            this.star(-3, -4, 10, 5, 5);
        } else {
            const item = this.lookup(reward.id);
            const [r, g, b] = item?.color ?? [180, 120, 220];
            stroke(20, 20, 40);
            strokeWeight(2);
            if (item?.type === "tool") {
                // Round bomb with a fuse.
                fill(50, 50, 60);
                circle(0, 4, 40);
                noFill();
                stroke(200, 160, 90);
                line(10, -14, 18, -24);
                noStroke();
                fill(255, 200, 60);
                circle(19, -26, 8);
                fill(255, 255, 255, 90);
                circle(-8, -4, 10);
            } else {
                // Potion bottle.
                fill(230, 230, 240);
                rect(-6, -30, 12, 12, 2);
                fill(150, 100, 60);
                rect(-7, -34, 14, 6, 2);
                fill(r, g, b);
                ellipse(0, 4, 42, 44);
                noStroke();
                fill(255, 255, 255, 110);
                ellipse(-8, -4, 10, 14);
            }
        }
        pop();
    }

    drawCoin(cx, cy, r) {
        push();
        stroke(150, 100, 10);
        strokeWeight(1.5);
        fill(250, 200, 50);
        circle(cx, cy, r * 2);
        noStroke();
        fill(255, 235, 130);
        circle(cx - r * 0.25, cy - r * 0.25, r * 0.9);
        pop();
    }

    drawLock(cx, cy, s = 1) {
        push();
        translate(cx, cy);
        scale(s);
        noFill();
        stroke(230);
        strokeWeight(3);
        arc(0, -4, 16, 18, PI, TWO_PI);
        noStroke();
        fill(230);
        rect(-11, -4, 22, 16, 2);
        fill(40);
        rect(-1.5, 0, 3, 7);
        pop();
    }

    drawCheck(cx, cy) {
        push();
        noStroke();
        fill(98, 170, 112);
        circle(cx, cy, 44);
        stroke(255);
        strokeWeight(5);
        noFill();
        beginShape();
        vertex(cx - 11, cy);
        vertex(cx - 3, cy + 9);
        vertex(cx + 12, cy - 9);
        endShape();
        pop();
    }

    star(cx, cy, outer, inner, points) {
        beginShape();
        for (let i = 0; i < points * 2; i++) {
            const r = i % 2 ? inner : outer;
            const a = -HALF_PI + i * PI / points;
            vertex(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        endShape(CLOSE);
    }

    /** A parallelogram leaning right, like Fortnite's buttons. */
    slant(x, y, w, h, lean = 8) {
        quad(x + lean, y, x + w, y, x + w - lean, y + h, x, y + h);
    }

    slantedBox(x, y, w, h, fillColor, strokeColor) {
        push();
        fill(fillColor);
        if (strokeColor) { stroke(strokeColor); strokeWeight(2); } else noStroke();
        this.slant(x, y, w, h, 10);
        pop();
    }
}
