import { FishingGame, CATCH_KINDS, BITE_WAIT, REEL_PASSES, CASTS_PER_VISIT, BOOTS_ID, rollKind, awardCatch }
    from "../src/world/fishing.js";
import { merchantOffers, pickDeal, dealPrice, MERCHANT_STOCK } from "../src/ui/shop.js";
import { Inventory } from "../src/ui/inventory.js";

function newInventory(gold = 0) {
    const saved = {};
    const inventory = new Inventory({ getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    inventory.startNewGame("fire_bolt");
    inventory.addGold(gold);
    return inventory;
}

/** A game whose bite is forced to the given kind. */
function gameFor(kind, inventory = newInventory(), casts = { left: CASTS_PER_VISIT }) {
    const game = new FishingGame(inventory, casts, { random: () => 0 });
    game.kind = kind;
    return game;
}

/** Runs the game until the marker is in (or out of) the green zone. */
function reelTo(game, wantInZone) {
    for (let i = 0; i < 2000 && game.inZone() !== wantInZone; i++) game.frames += 0.25;
}

describe("Fishing", () => {
    it("weights the catches, with boots rarest", () => {
        expect(rollKind(() => 0)).toBe("junk");
        expect(rollKind(() => 0.999)).toBe("boots");
        const weights = Object.values(CATCH_KINDS).map(kind => kind.weight);
        expect(CATCH_KINDS.boots.weight).toBe(Math.min(...weights));
        expect(CATCH_KINDS.boots.zone).toBeLessThan(CATCH_KINDS.junk.zone);
    });

    it("waits for a bite, then shows the timing bar", () => {
        const game = gameFor("junk");
        expect(game.phase).toBe("waiting");
        game.update(BITE_WAIT.max);
        expect(game.phase).toBe("reeling");
    });

    it("scares the fish off when reeled too early", () => {
        const game = gameFor("junk");
        game.reel();
        expect(game.phase).toBe("result");
        expect(game.result.kind).toBe("miss");
    });

    it("lands the catch when the marker is in the green", () => {
        const inventory = newInventory();
        const game = gameFor("gold", inventory);
        game.update(BITE_WAIT.max);
        reelTo(game, true);
        game.reel();
        expect(game.result.kind).toBe("gold");
        expect(inventory.gold).toBe(game.result.gold);
        expect(inventory.gold).toBeGreaterThan(0);
    });

    it("loses the fish outside the green or when too slow", () => {
        const game = gameFor("potion");
        game.update(BITE_WAIT.max);
        reelTo(game, false);
        game.reel();
        expect(game.result.kind).toBe("miss");

        const slow = gameFor("potion");
        slow.update(BITE_WAIT.max);
        slow.update(REEL_PASSES / CATCH_KINDS.potion.speed * 60 + 1);
        expect(slow.result.kind).toBe("miss");
    });

    it("gives real Swift Boots once, then soggy ones", () => {
        const inventory = newInventory();
        expect(awardCatch("boots", inventory).item.id).toBe(BOOTS_ID);
        expect(inventory.has(BOOTS_ID)).toBe(true);
        const second = awardCatch("boots", inventory);
        expect(second.item).toBeNull();
        expect(second.name).toBe("Soggy Boot");
    });

    it("puts fished potions in the bag", () => {
        const inventory = newInventory();
        const result = awardCatch("potion", inventory, () => 0);
        expect(inventory.getQuantity(result.item.id)).toBeGreaterThan(0);
    });

    it("runs out of casts until the next town visit", () => {
        const casts = { left: 1 };
        const game = gameFor("junk", newInventory(), casts);
        expect(casts.left).toBe(0);
        game.reel(); // too early
        game.reel(); // cast again: none left
        expect(game.result.kind).toBe("none");
        expect(game.handleKey("escape")).toBe(true);
    });
});

describe("Market deal", () => {
    it("never picks the same deal twice in a row", () => {
        const first = pickDeal(() => 0);
        for (let r = 0; r < 1; r += 0.05) expect(pickDeal(() => r, first)).not.toBe(first);
    });

    it("lists the deal first at half price, and charges that", () => {
        const inventory = newInventory(1000);
        const { id, price } = MERCHANT_STOCK[2];
        const offers = merchantOffers(inventory, id);
        expect(offers[0].icon.id).toBe(id);
        expect(offers[0].price()).toBe(dealPrice(price));
        expect(offers[0].deal.was).toBe(price);
        expect(offers.filter(offer => offer.deal).length).toBe(1);
        offers[0].buy();
        expect(inventory.gold).toBe(1000 - dealPrice(price));
    });

    it("keeps full prices with no deal", () => {
        const offers = merchantOffers(newInventory());
        expect(offers.map(offer => offer.price())).toEqual(MERCHANT_STOCK.map(entry => entry.price));
    });
});
