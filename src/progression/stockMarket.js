import { MAX_GOLD } from "./inventory.js";

/**
 * The Goldmoor Stock Exchange, run from the notice board north of the
 * fountain. The player buys and sells shares in the town's businesses with
 * gold, and can come out ahead or behind.
 *
 * Prices take a random step every time the player heads into the dungeon,
 * and jump when the player does something the market cares about (buying
 * the spoon, killing goblins, dying...). The market is also slightly rigged,
 * which is the joke: a stock dips on the next step after the player buys it,
 * and rises after they sell it.
 *
 * Prices, holdings and the news are saved with the checkpoint, like upgrades.
 */
export const STOCK_STORAGE_KEY = "mageQuestStocks_v1";

/**
 * The listed companies. swing is how far one step can move the price, as a
 * fraction; icon names a 16 x 16 PNG in src/assets/items/.
 */
export const STOCKS = [
    { ticker: "SPN", name: "Sterling's Spoons", start: 120, swing: 0.12, icon: "golden_spoon" },
    { ticker: "FRK", name: "Forsythe Forks", start: 110, swing: 0.12, icon: "golden_fork" },
    { ticker: "NRTN", name: "Nortin Antivirus", start: 60, swing: 0.15, icon: "protective_ward_1" },
    { ticker: "PEPS", name: "Peppsi", start: 40, swing: 0.08, icon: "stock_peps" },
    { ticker: "GBLN", name: "Goblin Mining Co.", start: 80, swing: 0.1, icon: "goblin_crown" },
    { ticker: "DUCK", name: "Duck Pond Holdings", start: 15, swing: 0.6, icon: "stock_duck" }
];

/** Steady upward drift per step, so patient investors can win sometimes. */
export const MARKET_DRIFT = 0.03;
/** The "rigged" part: how much a stock drops after the player buys it, and rises after they sell. */
export const BUY_DIP = 0.15;
export const SELL_POP = 0.1;
/** Price steps kept for the charts. */
export const HISTORY_LENGTH = 12;
/** Headlines kept. */
export const NEWS_LENGTH = 5;

/**
 * Things that move the market straight away: price multipliers by ticker
 * ("*" for every stock), and a headline, or null for a quiet move.
 */
export const MARKET_EVENTS = {
    spoon_bought: { moves: { SPN: 1.4, FRK: 0.7 }, news: "SPN soars as a mage buys The Spoon. FRK in freefall." },
    fork_bought: { moves: { FRK: 1.4, SPN: 0.7 }, news: "FRK surges on historic fork sale. Sterling 'not upset'." },
    antivirus_plan: { moves: { NRTN: 1.25 }, news: "NRTN up after another customer fails to cancel." },
    antivirus_popup: { moves: { NRTN: 1.01 }, news: null },
    soda: { moves: { PEPS: 1.05 }, news: "PEPS fizzes higher. Analysts: 'It's the bubbles.'" },
    goblin_killed: { moves: { GBLN: 0.98 }, news: "GBLN slides as a mage keeps defeating its workforce." },
    death: { moves: { "*": 0.9 }, news: "Markets tumble as investors lose confidence in the mage." }
};

/** Corporate announcements that sometimes come with a step. */
export const CEO_NEWS = [
    "Sterling announces the Spoon 2. It is the same spoon.",
    "Forsythe Forks unveils a fifth prong. Regulators alarmed.",
    "Nortin reports record profits from the cancel button.",
    "Peppsi recalls 3,000 cans for being 'too fizzy'.",
    "Goblin Mining Co. says its workers are 'like family'. Workers disagree.",
    "DUCK quacks. Nobody knows what it means. Stock moves anyway.",
    "Analysts rate every stock 'Hold'. Analysts asked to stop."
];

/** What the broker says. Shaped like KEEPER_LINES in shop.js, plus sold. */
export const EXCHANGE_LINES = {
    welcome: "Buy high, sell low. That's the Goldmoor way.",
    bought: ["Bold move. It'll go down now.", "Congratulations, you're an investor!",
        "Diamond hands, friend.", "To the moon! Or the dungeon. One of those."],
    sold: ["Sold! Watch it go up now.", "Taking profits? Or losses. Mostly losses.",
        "Paper hands!", "Cashing out? Coward. Smart coward."],
    poor: "Insufficient funds. Have you tried being rich?",
    full: "Your coin purse is full. Spend some first.",
    other: "Can't do that. Market rules. I made them up."
};

export const EXCHANGE_BOOTH = {
    title: "Goldmoor Stock Exchange",
    keeper: { name: "Barnaby Bullmarket", type: "broker" },
    tagline: "Past performance guarantees nothing"
};

/**
 * A price times a factor, rounded to whole gold, but always moving at least
 * 1 gold in the factor's direction (so small moves don't round away), and
 * never below 1.
 */
export function movePrice(price, factor) {
    let next = Math.round(price * factor);
    if (factor < 1 && next >= price) next = price - 1;
    if (factor > 1 && next <= price) next = price + 1;
    return Math.max(1, next);
}

function stockFor(ticker) {
    return STOCKS.find(stock => stock.ticker === ticker);
}

export class StockMarket {
    /**
     * @param {Storage} storage - Checkpoint storage, browser storage or a test substitute.
     * @param {Function} random - Returns a number from 0 to 1; replaceable in tests.
     */
    constructor(storage = localStorage, random = Math.random) {
        this.storage = storage;
        this.random = random;
        this.load();
    }

    /** Starting prices, no shares, no news. */
    reset() {
        this.prices = Object.fromEntries(STOCKS.map(stock => [stock.ticker, stock.start]));
        this.history = Object.fromEntries(STOCKS.map(stock => [stock.ticker, [stock.start]]));
        this.shares = Object.fromEntries(STOCKS.map(stock => [stock.ticker, 0]));
        // Total gold paid for the shares still held, for profit and loss.
        this.paid = Object.fromEntries(STOCKS.map(stock => [stock.ticker, 0]));
        this.news = ["The Goldmoor Stock Exchange is open! What could go wrong?"];
        this.boughtSinceStep = new Set();
        this.soldSinceStep = new Set();
    }

    load() {
        this.reset();
        try {
            const saved = JSON.parse(this.storage.getItem(STOCK_STORAGE_KEY) ?? "null");
            if (!saved || typeof saved !== "object") return;
            for (const { ticker } of STOCKS) {
                const price = saved.prices?.[ticker];
                if (Number.isFinite(price) && price >= 1) this.prices[ticker] = Math.round(price);
                const history = saved.history?.[ticker];
                if (Array.isArray(history) && history.length && history.every(Number.isFinite)) {
                    this.history[ticker] = history.slice(-HISTORY_LENGTH);
                }
                const shares = saved.shares?.[ticker];
                if (Number.isInteger(shares) && shares > 0) this.shares[ticker] = shares;
                const paid = saved.paid?.[ticker];
                if (Number.isFinite(paid) && paid > 0 && this.shares[ticker] > 0) this.paid[ticker] = paid;
            }
            if (Array.isArray(saved.news) && saved.news.length) {
                this.news = saved.news.filter(line => typeof line === "string").slice(-NEWS_LENGTH);
            }
        } catch (error) {
            console.warn("Could not load the stock market:", error);
        }
    }

    save() {
        try {
            this.storage.setItem(STOCK_STORAGE_KEY, JSON.stringify({
                prices: this.prices, history: this.history, shares: this.shares, paid: this.paid, news: this.news
            }));
        } catch (error) {
            console.warn("Could not save the stock market:", error);
        }
    }

    /** Adds a headline, skipping a repeat of the latest one. */
    report(line) {
        if (!line || this.news[this.news.length - 1] === line) return;
        this.news.push(line);
        if (this.news.length > NEWS_LENGTH) this.news.shift();
    }

    /** @returns {string} The newest headline. */
    get headline() {
        return this.news[this.news.length - 1];
    }

    /**
     * Something happened that the market cares about: prices move now.
     * @param {string} event - A key of MARKET_EVENTS.
     */
    note(event) {
        const effect = MARKET_EVENTS[event];
        if (!effect) return;
        for (const { ticker } of STOCKS) {
            const factor = effect.moves[ticker] ?? effect.moves["*"];
            if (factor) this.prices[ticker] = movePrice(this.prices[ticker], factor);
        }
        this.report(effect.news);
    }

    /**
     * One step of the market, taken each time the player heads into the
     * dungeon: every price moves at random, with a little upward drift, and
     * stocks just bought dip while stocks just sold rise.
     */
    step() {
        let biggest = null;
        for (const { ticker, swing, name } of STOCKS) {
            let change = (this.random() * 2 - 1) * swing + MARKET_DRIFT;
            if (this.boughtSinceStep.has(ticker)) change -= BUY_DIP;
            if (this.soldSinceStep.has(ticker)) change += SELL_POP;
            const before = this.prices[ticker];
            this.prices[ticker] = Math.max(1, Math.round(before * (1 + change)));
            this.history[ticker] = [...this.history[ticker], this.prices[ticker]].slice(-HISTORY_LENGTH);
            const percent = Math.round((this.prices[ticker] - before) / before * 100);
            if (!biggest || Math.abs(percent) > Math.abs(biggest.percent)) biggest = { ticker, name, percent };
        }
        this.boughtSinceStep.clear();
        this.soldSinceStep.clear();
        if (biggest && biggest.percent !== 0) {
            this.report(biggest.ticker + (biggest.percent > 0 ? " up " : " down ") + Math.abs(biggest.percent)
                + "%. " + (biggest.ticker === "DUCK" ? "Nobody knows why." : biggest.name + " shareholders "
                + (biggest.percent > 0 ? "celebrate." : "weep.")));
        }
        if (this.random() < 0.35) this.report(CEO_NEWS[Math.floor(this.random() * CEO_NEWS.length) % CEO_NEWS.length]);
    }

    /** @returns {number} How much the price moved since the previous step, as a whole percent. */
    change(ticker) {
        const history = this.history[ticker];
        const previous = history.length > 1 ? history[history.length - 2] : history[0];
        return Math.round((this.prices[ticker] - previous) / previous * 100);
    }

    /** @returns {number} Gold gained (or lost, if negative) on the shares held, at today's price. */
    profit(ticker) {
        return this.shares[ticker] * this.prices[ticker] - Math.round(this.paid[ticker]);
    }

    /**
     * Buys one share.
     * @param {Inventory} inventory - The player's gold.
     * @returns {{ok: boolean, message: string}}
     */
    buy(inventory, ticker) {
        const stock = stockFor(ticker);
        if (!stock) return { ok: false, message: "No such stock" };
        const price = this.prices[ticker];
        if (inventory.gold < price) return { ok: false, message: "Not enough gold for " + ticker + " (need " + price + ")" };
        inventory.spendGold(price);
        this.shares[ticker]++;
        this.paid[ticker] += price;
        this.boughtSinceStep.add(ticker);
        this.save();
        return { ok: true, message: "Bought 1 " + ticker + " for " + price + " gold" };
    }

    /**
     * Sells one share at today's price. Refused if the gold would not fit in
     * the coin purse, so a sale never throws gold away.
     * @param {Inventory} inventory - The player's gold.
     * @returns {{ok: boolean, message: string}}
     */
    sell(inventory, ticker) {
        const stock = stockFor(ticker);
        if (!stock) return { ok: false, message: "No such stock" };
        if (this.shares[ticker] <= 0) return { ok: false, message: "You don't own any " + ticker };
        const price = this.prices[ticker];
        if (inventory.gold + price > MAX_GOLD) return { ok: false, message: "Can't carry more gold" };
        const averageCost = this.paid[ticker] / this.shares[ticker];
        // Set directly: gold-boosting effects should not multiply a sale.
        inventory.setGold(inventory.gold + price);
        this.shares[ticker]--;
        this.paid[ticker] = this.shares[ticker] > 0 ? Math.max(0, this.paid[ticker] - averageCost) : 0;
        this.soldSinceStep.add(ticker);
        this.save();
        const gain = Math.round(price - averageCost);
        return { ok: true, message: "Sold 1 " + ticker + " for " + price + " gold ("
            + (gain >= 0 ? "+" : "") + gain + " on what you paid)" };
    }

    /**
     * One offer per stock, in the form Shop expects, plus sell() and history().
     * @param {Inventory} inventory - The player's gold.
     * @returns {Object[]}
     */
    offers(inventory) {
        return STOCKS.map(({ ticker, name, icon }) => ({
            name: ticker + "  " + name,
            icon: { id: icon, symbol: ticker[0], color: [120, 190, 120] },
            detail: () => {
                const owned = this.shares[ticker];
                const move = this.change(ticker);
                const today = (move >= 0 ? "+" : "") + move + "% since last run";
                if (!owned) return today;
                const profit = this.profit(ticker);
                return "Own " + owned + "  (" + (profit >= 0 ? "+" : "") + profit + " gold)    " + today;
            },
            price: () => this.prices[ticker],
            history: () => this.history[ticker],
            buy: () => this.buy(inventory, ticker),
            sell: () => this.sell(inventory, ticker)
        }));
    }
}
