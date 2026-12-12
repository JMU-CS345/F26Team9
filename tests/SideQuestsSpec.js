import { SideQuests, QUEST_ITEMS, QUEST_ART, OFFERS_PER_VISIT, PICKUP_RANGE, questReward } from "../src/world/sideQuests.js";
import { Villager } from "../src/entities/villager.js";
import { Inventory } from "../src/ui/inventory.js";

function newInventory() {
    const saved = {};
    const inventory = new Inventory({ getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
    inventory.startNewGame("fire_bolt");
    return inventory;
}

const SPOTS = [
    { id: "a", where: "by the windmill", x: 2700, y: 200 },
    { id: "b", where: "on the docks", x: 2300, y: 1500 },
    { id: "c", where: "in the woods", x: 400, y: 2200 },
    { id: "d", where: "at the west edge", x: 180, y: 1300 }
];

function town() {
    const villagers = [
        new Villager({ type: "baker", name: "Baker Mae", x: 1300, y: 1100 }, {}, () => 0.5),
        new Villager({ type: "elder", name: "Elder Wren", x: 700, y: 1700 }, {}, () => 0.5),
        new Villager({ type: "guard", name: "Guard Tobin", x: 1400, y: 300 }, {}, () => 0.5),
        new Villager({ type: "farmer", name: "Farmer Bram", x: 2600, y: 1100 }, {}, () => 0.5)
    ];
    const quests = new SideQuests(SPOTS, () => 0);
    quests.refresh(villagers);
    return { villagers, quests };
}

/** A stand-in player whose feet are at (x, y). */
function playerAt(x, y) {
    return { x: x - 16, y: y - 26, size: 32, getHitbox: () => ({ x: x - 7, y: y - 4, w: 14, h: 8 }) };
}

describe("Side quests", () => {
    it("gives a few villagers a job each visit, each in a different place", () => {
        const { quests } = town();
        expect(quests.offers.size).toBe(Math.min(OFFERS_PER_VISIT, 4));
        const spots = [...quests.offers.values()].map(offer => offer.spot.id);
        expect(new Set(spots).size).toBe(spots.length);
    });

    it("hands out jobs that fit the villager", () => {
        const { quests } = town();
        for (const [villager, offer] of quests.offers) expect(QUEST_ITEMS[villager.type]).toContain(offer.item);
    });

    it("pays more for farther jobs", () => {
        const home = { x: 1500, y: 1300 };
        expect(questReward(home, { x: 2700, y: 200 })).toBeGreaterThan(questReward(home, { x: 1600, y: 1300 }));
        expect(questReward(home, home)).toBe(30);
    });

    it("runs a job from asking to finding to getting paid", () => {
        const { quests } = town();
        const inventory = newInventory();
        const [giver, offer] = [...quests.offers][0];
        const me = playerAt(0, 0);

        expect(quests.talk(giver, me, inventory).message).toContain(offer.spot.where);
        expect(quests.active.giver).toBe(giver);
        expect(quests.offerFor(giver)).toBeNull();

        // Not found yet: the giver just reminds you.
        expect(quests.talk(giver, me, inventory).gold).toBe(0);

        const far = playerAt(offer.spot.x + PICKUP_RANGE + 5, offer.spot.y);
        expect(quests.nearItem(far)).toBe(false);
        const there = playerAt(offer.spot.x + 5, offer.spot.y);
        expect(quests.nearItem(there)).toBe(true);
        expect(quests.mapMarker().icon).toBe(offer.item.art);
        quests.pickUp(there);
        expect(quests.mapMarker().icon).toBe("pickups/gold-coin.png");

        const before = inventory.gold;
        const paid = quests.talk(giver, me, inventory);
        expect(paid.gold).toBe(offer.reward);
        expect(inventory.gold).toBe(before + offer.reward);
        expect(quests.active).toBeNull();
        expect(quests.completed).toBe(1);
    });

    it("takes one job at a time", () => {
        const { quests } = town();
        const inventory = newInventory();
        const [[first], [second]] = [...quests.offers];
        quests.talk(first, playerAt(0, 0), inventory);
        quests.talk(second, playerAt(0, 0), inventory);
        expect(quests.active.giver).toBe(first);
        expect(quests.offerFor(second)).not.toBeNull();
    });

    it("ends an accepted job unfinished when the player heads into the dungeon", () => {
        const { villagers, quests } = town();
        const inventory = newInventory();
        const gold = inventory.gold;
        const [giver] = [...quests.offers][0];
        quests.talk(giver, playerAt(0, 0), inventory);
        expect(quests.trackerText()).not.toBeNull();

        const dropped = quests.abandon();
        expect(dropped.giver).toBe(giver);
        expect(quests.active).toBeNull();
        expect(quests.trackerText()).toBeNull();
        expect(quests.mapMarker()).toBeNull();
        expect(quests.getLights()).toEqual([]);
        expect(quests.abandoned).toBe(1);
        expect(quests.completed).toBe(0);
        expect(inventory.gold).toBe(gold);

        // Back in town, the villager no longer counts the player as helping.
        quests.refresh(villagers);
        expect(quests.active).toBeNull();
        expect(quests.offers.size).toBeGreaterThan(0);
    });

    it("has nothing to abandon without an accepted job", () => {
        const { quests } = town();
        expect(quests.abandon()).toBeNull();
        expect(quests.abandoned).toBe(0);
    });

    it("leaves villagers without jobs to chat as usual", () => {
        const { villagers, quests } = town();
        const idle = villagers.find(v => !quests.offerFor(v));
        expect(quests.talk(idle, playerAt(0, 0), newInventory())).toBeNull();
    });

    it("uses only PNG art that exists in the item and pickup folders", () => {
        for (const path of QUEST_ART) expect(path).toMatch(/^(items|pickups)\/[a-z_0-9-]+\.png$/);
    });
});
