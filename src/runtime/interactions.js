import { roomAtPlayer } from "../world/roomEncounter.js";
import { TILE_SIZE } from "./constants.js";
import { showDialogue, showMessage } from "./common.js";
import { SodaAd } from "../ui/sodaAd.js";
import { nearbyVillager } from "../entities/villager.js";
import { showParodyAd } from "./transitions.js";
import { enterDungeon } from "./worldLifecycle.js";
import { playSound } from "../sounds/sounds.js";
import { Shop, merchantOffers } from "../ui/shop.js";
import { UTENSIL_STALLS, stallGreeting, stallHeckle } from "../progression/utensilStalls.js";
import { ANTIVIRUS_BOOTH, antivirusPopup } from "../progression/antivirusStall.js";
import { EXCHANGE_BOOTH, EXCHANGE_LINES } from "../progression/stockMarket.js";
import { MERCHANT_WELCOMES, merchantCall, pickLine } from "../progression/merchantCalls.js";
import { FishingGame } from "../world/fishing.js";
import { gameSettings } from "../config/gameSettings.js";
import { ITEM_CATALOG } from "../progression/itemCatalog.js";
import { earnBattlePassXp } from "./battlePassRewards.js";

/** @returns {Chest|null} The closest unopened chest within reach of the player. */
export function nearbyChest(game) {
    const room = game.area.world.roomIds ? roomAtPlayer(game.area.world, game.player, TILE_SIZE) : null;
    return game.area.chests.find(chest => !chest.opened && chest.isNear(game.player) &&
        (!game.area.world.roomIds || (room && game.area.world.roomIds.get(Math.floor(chest.x / TILE_SIZE),
            Math.floor(chest.y / TILE_SIZE)) === room.id))) || null;
}

/**
 * The town shop the player can use from here: one whose area they stand in,
 * or the stall of a shopkeeper villager they are next to.
 * @returns {string|null} Shop ID, or null.
 */
function townShopAt(game) {
    return game.hub.town.shopAt(game.player) ?? nearbyVillager(game.hub.villagers, game.player)?.shop ?? null;
}

/**
 * Space: opens a nearby chest, or uses a vault gate or lever.
 * @returns {boolean} True if something was used.
 */
export function interact(game) {
    if (game.area.inTown) {
        if (game.hub.hidingBarrels.isHidden) {
            game.hub.hidingBarrels.popOut(game.player, game.hub.villagers);
            showMessage(game, "*POP!* Surprise!", 100);
            return true;
        }
        if (game.hub.sideQuests.nearItem(game.player)) {
            showMessage(game, game.hub.sideQuests.pickUp(game.player), 240);
            return true;
        }
        const shopId = townShopAt(game);
        if (shopId) {
            openShop(game, shopId);
            return true;
        }
        if (game.hub.sodaMachine?.isNear(game.player)) {
            game.player.stop();
            game.ui.sodaAd = new SodaAd();
            return true;
        }
        const barrel = game.hub.hidingBarrels.nearest(game.player);
        if (barrel >= 0 && game.hub.hidingBarrels.hide(game.player, barrel)) {
            showMessage(game, "You hide in the barrel. Nobody will ever know.", 120);
            return true;
        }
        if (game.hub.critters.canFeed(game.player)) {
            showMessage(game, game.hub.critters.feed(game.player) ? "You toss some bread. The ducks go wild!"
                : "The ducks are still busy with the last handful.", 120);
            return true;
        }
        const villager = nearbyVillager(game.hub.villagers, game.player);
        if (villager) {
            const quest = game.hub.sideQuests.talk(villager, game.player, game.progress.inventory);
            if (quest) showDialogue(game, quest.message);
            else villager.talkTo(game.player);
            return true;
        }
        if (!game.hub.town.atEntrance(game.player)) return false;
        showParodyAd(game, enterDungeon.bind(null, game));
        return true;
    }
    if (game.area.specialRooms?.heal(game.player)) { showMessage(game, "Restored to full health!",180); return true; }
    if (game.area.riddleStatue?.talk(game.player)) return true;
    const chest = nearbyChest(game);
    if (chest) {
        const reward = chest.open(game.progress.inventory,Math.random,game.progress.dungeonLevel);
        playSound("pickup");
        if (reward.item) {
            // The item gets a pop-up saying what it does; gold just gets a line of text.
            game.ui.itemToasts.push(reward.item);
            showMessage(game, "Chest: " + reward.name + "!  (E to assign a hotkey)", 180);
        } else {
            showMessage(game, "Chest: " + reward.name + "!", 180);
        }
        return true;
    }
    for (const vault of game.area.vaults) {
        const message = vault.interact(game.player);
        if (message) {
            showMessage(game, message, 180);
            return true;
        }
    }
    return false;
}

/**
 * Opens a town shop: the market stall sells items for gold, the wishing
 * fountain sells permanent upgrades for XP, and the utensil stalls sell one
 * spoon (Sterling) and one fork (Forsythe), the antivirus booth sells
 * plans that do nothing, and the stock exchange trades shares.
 * @param {string} shopId - "merchant", "shrine", "spoon", "fork", "antivirus" or "exchange".
 */
export function openShop(game, shopId) {
    game.player.stop();
    const utensil = UTENSIL_STALLS[shopId];
    if (utensil) {
        const stalls = game.progress.utensilStalls;
        game.ui.shop = new Shop(utensil.title, { name: "Gold", balance: () => game.progress.inventory.gold },
            movesMarket(game, stalls[shopId].offers(game.progress.inventory), shopId + "_bought"), null,
            { kind: "market", keeper: { name: utensil.keeper.name, sprite: game.assets.stallKeeperSprites[shopId] },
                lines: utensil.lines, tagline: utensil.tagline, note: utensil.note });
        // Jealous if the player owns the rival's utensil.
        game.ui.shop.speech = stallGreeting(shopId, stalls);
        return;
    }
    if (shopId === "antivirus") {
        const booth = ANTIVIRUS_BOOTH;
        game.ui.shop = new Shop(booth.title, { name: "Gold", balance: () => game.progress.inventory.gold },
            movesMarket(game, game.progress.antivirusStall.offers(game.progress.inventory), "antivirus_plan"), null,
            { kind: "market", keeper: { name: booth.keeper.name, sprite: game.assets.stallKeeperSprites.antivirus },
                lines: booth.lines, tagline: booth.tagline });
        return;
    }
    if (shopId === "exchange") {
        const market = game.progress.stockMarket;
        game.ui.shop = new Shop(EXCHANGE_BOOTH.title, { name: "Gold", balance: () => game.progress.inventory.gold },
            market.offers(game.progress.inventory), null,
            { kind: "market", keeper: { name: EXCHANGE_BOOTH.keeper.name, sprite: game.assets.stallKeeperSprites.exchange },
                lines: EXCHANGE_LINES, tagline: EXCHANGE_BOOTH.tagline });
        // The broker opens with the latest market news.
        game.ui.shop.speech = market.headline;
        return;
    }
    game.ui.shop = shopId === "shrine"
        ? new Shop("Wishing Fountain", { name: "XP", unit: "XP",
            balance: () => Math.floor(game.player.stats.experience) },
            game.progress.upgrades.offers(game.player.stats), null, { kind: "fountain" })
        : new Shop("Market Stall", { name: "Gold", balance: () => game.progress.inventory.gold },
            merchantOffers(game.progress.inventory, game.hub.marketDeal),
            // A joke "microtransaction"
            { label: "+ Buy Gold: $1 each", url: "https://account.venmo.com/u/mcrouton" },
            { kind: "market", keeper: { name: "Pip the Peddler", sprite: game.assets.shopkeeperSprite } });
    const deal = shopId !== "shrine" && game.hub.marketDeal ? game.progress.inventory.getItem(game.hub.marketDeal) : null;
    if (deal) game.ui.shop.speech = "Today's deal: " + deal.name + ", half price! Gone after your next run.";
}

/** " (Today's deal: X 50% off!)" for the market prompt, or nothing. */
export function marketDealHint(game) {
    const item = game.hub.marketDeal ? game.progress.inventory.getItem(game.hub.marketDeal) : null;
    return item ? "  (Today's deal: " + item.name + " 50% off!)" : "";
}

/** Opens the fishing panel at the pond's edge. */
export function startFishing(game) {
    game.player.stop();
    game.ui.fishing = new FishingGame(game.progress.inventory, game.hub.fishingCasts, {
        onCatch: result => { if (result.item) game.ui.itemToasts.push(result.item); }
    });
}

/** Ends the soda commercial and lets the bubbles fly. */
export function finishSoda(game) {
    game.ui.sodaAd?.close();
    game.ui.sodaAd = null;
    game.hub.sodaBubbles.start();
    game.progress.stockMarket?.note("soda");
    showMessage(game, "*glug glug* ...ahh. Bubbles everywhere!", 180);
}

/**
 * Makes each successful purchase from offers also move the stock market.
 * @param {Object[]} offers - Shop offers.
 * @param {string} event - A MARKET_EVENTS key.
 * @returns {Object[]} The offers, with buy() wrapped.
 */
function movesMarket(game, offers, event) {
    return offers.map(offer => ({ ...offer, buy: () => {
        const result = offer.buy();
        if (result.ok) game.progress.stockMarket?.note(event);
        return result;
    } }));
}

/** "SPACE: Browse Sterling's spoon stall", or a visit once the utensil is owned. */
function utensilPrompt(game, shopId) {
    const { item, keeper } = UTENSIL_STALLS[shopId];
    const first = keeper.name.split(" ")[0];
    return game.progress.utensilStalls[shopId].owned
        ? "SPACE: Visit " + first + " (you own " + item.name.toLowerCase() + ")"
        : "SPACE: Browse " + first + "'s " + shopId + " stall";
}

/**
 * When the player walks up to one utensil stall, the keeper next door
 * shouts something rude about it, once per visit.
 * @param {string|null} shopId - The shop the player is at now, if any.
 */
function heckleFromNextDoor(game, shopId) {
    const arrived = shopId !== game.ui.lastTownShop;
    game.ui.lastTownShop = shopId;
    const rivalId = UTENSIL_STALLS[shopId]?.rival;
    if (!arrived || !rivalId) return;
    game.hub.villagers.find(villager => villager.shop === rivalId)?.say(stallHeckle(rivalId));
}

// How close the player gets before the antivirus salesman shouts, how far
// they go before he forgets them, and how long he waits between shouts.
const PITCH_RANGE = 140;
const PITCH_FORGET = 220;
const PITCH_EVERY_MS = 6000;

/** The antivirus salesman shouts pop-up warnings at anyone who comes near. */
function pitchAntivirus(game) {
    const agent = game.hub.villagers.find(villager => villager.shop === "antivirus");
    if (!agent) return;
    const box = game.player.getHitbox();
    const [x, y] = agent.feet;
    const distance = Math.hypot(box.x + box.w / 2 - x, box.y + box.h / 2 - y);
    const now = performance.now();
    if (distance > PITCH_FORGET) game.ui.antivirusPopupAt = 0;
    else if (distance <= PITCH_RANGE && now - game.ui.antivirusPopupAt >= PITCH_EVERY_MS) {
        game.ui.antivirusPopupAt = now;
        agent.say(antivirusPopup());
        game.progress.stockMarket?.note("antivirus_popup");
    }
}

// How close the player gets before the market stall keepers start calling,
// how far they go before the keepers forget them, and the gap between calls.
const CALL_RANGE = 260;
const CALL_FORGET = 360;
const CALL_EVERY_MS = 5000;

/**
 * The two market stall keepers take turns shouting to draw the player over,
 * and the nearer one welcomes them when they walk up to the stall.
 * @param {string|null} shopId - The shop the player is at now, if any.
 */
function pitchMerchants(game, shopId) {
    const keepers = game.hub.villagers.filter(villager => villager.shop === "merchant");
    if (!keepers.length) return;
    const box = game.player.getHitbox();
    const [px, py] = [box.x + box.w / 2, box.y + box.h / 2];
    const distanceTo = keeper => Math.hypot(px - keeper.feet[0], py - keeper.feet[1]);
    const nearest = keepers.reduce((best, keeper) => distanceTo(keeper) < distanceTo(best) ? keeper : best);
    const calls = game.ui.merchantCalls ??= { at: 0, turn: 0, last: null, greeted: false };
    const now = performance.now();

    if (shopId === "merchant") {
        if (!calls.greeted) {
            calls.greeted = true;
            calls.last = pickLine(MERCHANT_WELCOMES, calls.last);
            nearest.say(calls.last);
        }
        // Wait a moment after the player leaves the stall before calling again.
        calls.at = now;
        return;
    }
    calls.greeted = false;
    const distance = distanceTo(nearest);
    // Walked away: the first call comes at once when they come back.
    if (distance > CALL_FORGET) { calls.at = 0; return; }
    if (distance > CALL_RANGE || now - calls.at < CALL_EVERY_MS) return;
    calls.at = now;
    const caller = keepers[calls.turn++ % keepers.length];
    const deal = game.hub.marketDeal ? game.progress.inventory.getItem(game.hub.marketDeal)?.name : null;
    calls.last = merchantCall(deal, calls.last);
    caller.say(calls.last);
}

/** Picks the "Space: ..." hint shown near chests, gates, and levers. */
export function updateInteractPrompt(game) {
    game.ui.villagerPrompt = false;
    if (game.area.inTown) {
        if (game.hub.hidingBarrels.isHidden) {
            game.ui.interactPrompt = "SPACE: Pop out of the barrel";
            return;
        }
        const shopId = townShopAt(game);
        heckleFromNextDoor(game, shopId);
        pitchAntivirus(game);
        pitchMerchants(game, shopId);
        const soda = !shopId && game.hub.sodaMachine?.isNear(game.player);
        const villager = shopId || soda ? null : nearbyVillager(game.hub.villagers, game.player);
        // Picking up a quest item comes first, as in interact().
        const questPrompt = game.hub.sideQuests.prompt(game.player, villager);
        game.ui.interactPrompt = game.hub.sideQuests.nearItem(game.player) ? questPrompt
            : shopId === "merchant" ? "SPACE: Browse the market stall" + marketDealHint(game)
            : shopId === "shrine" ? "SPACE: Wishing fountain (permanent upgrades)"
            : UTENSIL_STALLS[shopId] ? utensilPrompt(game, shopId)
            : shopId === "antivirus" ? "SPACE: Talk to Agent Kip (" + ANTIVIRUS_BOOTH.title + ")"
            : shopId === "exchange" ? "SPACE: Trade stocks (" + EXCHANGE_BOOTH.title + ")"
            : soda ? "SPACE: Grab a Peppsi"
            : game.hub.hidingBarrels.nearest(game.player) >= 0 ? "SPACE: Hide in the barrel"
            : game.hub.critters.canFeed(game.player) ? "SPACE: Feed the ducks    F: Go fishing (" + game.hub.fishingCasts.left + " casts left)"
            : game.hub.critters.canFish(game.player) ? "F: Go fishing (" + game.hub.fishingCasts.left + " casts left)"
            : villager ? questPrompt ?? "SPACE: Talk to " + villager.name
            : game.hub.town.atEntrance(game.player) ? "Entering dungeon level " + game.progress.dungeonLevel : null;
        game.ui.villagerPrompt = Boolean(villager) && game.ui.interactPrompt === (questPrompt ?? "SPACE: Talk to " + villager.name);
        return;
    }
    game.ui.interactPrompt = game.area.specialRooms?.warningAt(game.player) ?? (game.area.specialRooms?.canHeal(game.player) ? "SPACE: Eat from cooking pot"
        : game.area.riddleStatue?.prompt(game.player) ?? (nearbyChest(game) ? "SPACE: Open chest" : null));
    for (const vault of game.area.vaults) {
        if (game.ui.interactPrompt) break;
        game.ui.interactPrompt = vault.prompt(game.player);
    }
}

/**
 * Called when the player shows an emote: a statue nearby takes it as the
 * answer to its riddle, rewarding a right answer with gold and a potion.
 * @param {Object|null} emote - The emote played, or null if none was picked.
 */
export function playedEmote(game, emote) {
    const correct = game.area.riddleStatue?.hearEmote(emote, game.player);
    if (correct === true) {
        const gold = gameSettings.get("Dungeon.Riddles.rewardGold") ?? 60;
        game.progress.inventory.addGold(gold);
        const potions = ITEM_CATALOG.filter(item => item.type === "potion" && !item.retired);
        const potion = potions[Math.floor(Math.random() * potions.length)];
        if (potion && game.progress.inventory.add(potion.id)) game.ui.itemToasts.push(potion);
        showMessage(game, "Riddle solved!  +" + gold + " gold" + (potion ? "  +" + potion.name : ""), 200);
        earnBattlePassXp(game, 50);
    } else if (correct === false) showMessage(game, "The statue cracks and falls silent.", 150);
}
