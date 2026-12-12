import { StockMarket, STOCKS, MARKET_EVENTS, BUY_DIP, SELL_POP, MARKET_DRIFT, HISTORY_LENGTH, EXCHANGE_LINES }
    from "../src/progression/stockMarket.js";
import { Inventory, MAX_GOLD } from "../src/progression/inventory.js";
import { CheckpointStorage } from "../src/progression/checkpointStorage.js";
import { Shop } from "../src/ui/shop.js";

function memoryStorage() {
    const saved = {};
    return { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); },
        removeItem: k => { delete saved[k]; } };
}

function wallet(gold) {
    const inventory = new Inventory(memoryStorage());
    inventory.gold = gold;
    return inventory;
}

// random() of 0.5 makes the random part of a step zero, leaving only the drift and the rigging.
const steady = () => 0.5;

describe("Stock market", function () {
    it("starts every stock at its listed price", function () {
        const market = new StockMarket(memoryStorage(), steady);
        for (const stock of STOCKS) expect(market.prices[stock.ticker]).toBe(stock.start);
    });

    it("buys a share for today's price and sells it back for today's price", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(1000);
        expect(market.buy(inventory, "SPN").ok).toBeTrue();
        expect(inventory.gold).toBe(1000 - 120);
        expect(market.shares.SPN).toBe(1);
        market.prices.SPN = 200;
        const sale = market.sell(inventory, "SPN");
        expect(sale.ok).toBeTrue();
        expect(sale.message).toContain("+80");
        expect(inventory.gold).toBe(1000 - 120 + 200);
        expect(market.shares.SPN).toBe(0);
    });

    it("can lose money too", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(1000);
        market.buy(inventory, "GBLN");
        market.prices.GBLN = 20;
        market.sell(inventory, "GBLN");
        expect(inventory.gold).toBe(1000 - 80 + 20);
    });

    it("refuses to buy without the gold, and to sell shares the player doesn't own", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(10);
        expect(market.buy(inventory, "SPN").ok).toBeFalse();
        expect(market.sell(inventory, "SPN").ok).toBeFalse();
        expect(inventory.gold).toBe(10);
    });

    it("won't sell when the gold wouldn't fit in the coin purse", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(1000);
        market.buy(inventory, "SPN");
        inventory.gold = MAX_GOLD;
        expect(market.sell(inventory, "SPN").ok).toBeFalse();
        expect(market.shares.SPN).toBe(1);
    });

    it("pays a sale at its real price, whatever gold boosts the player has", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(500);
        market.buy(inventory, "PEPS");
        inventory.goldMultiplier = 3;
        market.sell(inventory, "PEPS");
        expect(inventory.gold).toBe(500);
    });

    it("drifts up a little each step, and records the history", function () {
        const market = new StockMarket(memoryStorage(), steady);
        market.step();
        expect(market.prices.PEPS).toBe(Math.round(40 * (1 + MARKET_DRIFT)));
        expect(market.history.PEPS).toEqual([40, market.prices.PEPS]);
        for (let i = 0; i < 20; i++) market.step();
        expect(market.history.PEPS.length).toBe(HISTORY_LENGTH);
    });

    it("is rigged: a stock dips after the player buys it and rises after they sell", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(5000);
        market.buy(inventory, "SPN");
        market.buy(inventory, "FRK");
        market.sell(inventory, "FRK");
        market.step();
        expect(market.prices.SPN).toBe(Math.round(120 * (1 + MARKET_DRIFT - BUY_DIP)));
        expect(market.prices.FRK).toBe(Math.round(110 * (1 + MARKET_DRIFT - BUY_DIP + SELL_POP)));
        // Only the next step is rigged.
        const before = market.prices.SPN;
        market.step();
        expect(market.prices.SPN).toBe(Math.round(before * (1 + MARKET_DRIFT)));
    });

    it("reacts to what happens in town and in the dungeon", function () {
        const market = new StockMarket(memoryStorage(), steady);
        market.note("fork_bought");
        expect(market.prices.FRK).toBe(Math.round(110 * MARKET_EVENTS.fork_bought.moves.FRK));
        expect(market.prices.SPN).toBe(Math.round(120 * MARKET_EVENTS.fork_bought.moves.SPN));
        expect(market.headline).toBe(MARKET_EVENTS.fork_bought.news);
        market.note("death");
        expect(market.prices.DUCK).toBe(Math.round(15 * 0.9));
    });

    it("never lets a price fall below 1 gold", function () {
        const market = new StockMarket(memoryStorage(), steady);
        for (let i = 0; i < 200; i++) market.note("goblin_killed");
        expect(market.prices.GBLN).toBe(1);
    });

    it("keeps prices and shares through the checkpoint, and forgets unsaved trades", function () {
        const browser = memoryStorage();
        const checkpoint = new CheckpointStorage(browser);
        const market = new StockMarket(checkpoint, steady);
        market.buy(wallet(1000), "DUCK");
        market.step();
        checkpoint.commit();
        market.buy(wallet(1000), "DUCK");
        checkpoint.restore();
        market.load();
        expect(market.shares.DUCK).toBe(1);
        const reloaded = new StockMarket(new CheckpointStorage(browser), steady);
        expect(reloaded.shares.DUCK).toBe(1);
        expect(reloaded.prices.DUCK).toBe(market.prices.DUCK);
    });

    it("trades through the shop: SPACE buys, E sells, and the broker reacts", function () {
        const market = new StockMarket(memoryStorage(), steady);
        const inventory = wallet(1000);
        const shop = new Shop("Exchange", { name: "Gold", balance: () => inventory.gold },
            market.offers(inventory), null, { kind: "market", lines: EXCHANGE_LINES });
        expect(shop.offers.length).toBe(STOCKS.length);
        expect(shop.offers[0].history()).toEqual([120]);
        expect(shop.purchase(0).ok).toBeTrue();
        expect(EXCHANGE_LINES.bought).toContain(shop.speech);
        expect(shop.offers[0].detail()).toContain("Own 1");
        shop.handleKey("e");
        expect(market.shares.SPN).toBe(0);
        expect(EXCHANGE_LINES.sold).toContain(shop.speech);
        expect(shop.sell(0).ok).toBeFalse();
    });
});
