import { HEAL_POTION_AMOUNT, MANA_POTION_AMOUNT, SPEED_POTION_FRAMES, SHIELD_POTION_FRAMES,
         BOMB_DAMAGE } from "../combat/itemEffects.js";
import { gameSettings } from "../config/gameSettings.js";
import { SPELLS, HEAL_AMOUNT } from "../combat/spellCaster.js";
import { Player } from "../entities/player.js";

/**
 * Words shown for each item in the inventory's description section and in the
 * pickup notification. Numbers come from the game's own constants, so changing
 * a potion or spell updates its description too.
 */

const seconds = frames => Number((frames / 60).toFixed(2)) + "s";
const percent = fraction => Math.round(fraction * 100) + "%";

/** @returns {Object} {summary, details} for every catalog item ID. */
function buildInfo() {
    return {
        healing_potion: {
            summary: "Restores " + HEAL_POTION_AMOUNT + " HP",
            details: "Drink to restore " + HEAL_POTION_AMOUNT + " health. Kept if you are already at full health."
        },
        mana_potion: {
            summary: "Restores " + MANA_POTION_AMOUNT + " MP",
            details: "Drink to restore " + MANA_POTION_AMOUNT + " mana for casting spells."
        },
        speed_potion: {
            summary: "Move faster for " + seconds(SPEED_POTION_FRAMES),
            details: "Drink to move " + percent(Player.SPEED_BOOST - 1) + " faster for "
                + seconds(SPEED_POTION_FRAMES) + "."
        },
        shield_potion: {
            summary: "Block all damage for " + seconds(SHIELD_POTION_FRAMES),
            details: "Drink to take no damage at all for " + seconds(SHIELD_POTION_FRAMES) + "."
        },
        fire_bolt: {
            summary: "Spell: shoots a fireball",
            details: "Shoots a fireball the way you are facing, dealing 1 damage to the first enemy it hits. The Fire class starts with it."
        },
        ice_shard: {
            summary: "Spell: shoots an ice shard",
            details: "Shoots a fast shard of ice the way you are facing, dealing 1 damage to the first enemy it hits."
        },
        lightning: {
            summary: "Spell: instant bolt",
            details: "Calls a bolt of lightning in front of you that hits the first enemy along it."
        },
        heal_spell: {
            summary: "Spell: restores " + HEAL_AMOUNT + " HP",
            details: "Heals you for " + HEAL_AMOUNT + " health gradually over eight seconds using mana instead of a potion."
        },
        mind_spike: {
            summary: "Spell: a fast psychic bolt",
            details: "Fires a fast bolt of psychic force that deals 2 damage to the first enemy it hits. The Mind class starts with it."
        },
        stone_shot: {
            summary: "Spell: hurls a heavy rock",
            details: "Hurls a slow, heavy rock a short way, dealing 2 damage to the first enemy it hits. The Earth class starts with it."
        },
        fire_bomb: {
            summary: "Explodes, hitting enemies nearby",
            details: "Throw down to deal " + BOMB_DAMAGE + " damage to every enemy around you."
        },
        arcane_staff: {
            summary: "Passive: +" + gameSettings.get("Inventory.Passive equipment.staffPower") + " spell damage",
            details: "While equipped, every damaging spell deals +" + gameSettings.get("Inventory.Passive equipment.staffPower") + " damage."
        },
        mana_charm: {
            summary: "Passive: +" + percent(gameSettings.get("Inventory.Passive equipment.manaRegen")) + " mana regen",
            details: "While equipped, mana regenerates " + percent(gameSettings.get("Inventory.Passive equipment.manaRegen")) + " faster."
        },
        swift_boots: {
            summary: "Passive: +" + percent(gameSettings.get("Inventory.Passive equipment.bootsSpeed")) + " move speed",
            details: "While equipped, you move " + percent(gameSettings.get("Inventory.Passive equipment.bootsSpeed")) + " faster."
        }
    };
}

let info = null;

/** @returns {string} A short note on what an item does, for notifications. */
export function describeItem(item) {
    if(item.description) return item.description;
    if (item.type === "gear") return buildInfo()[item.id]?.summary ?? item.type;
    info ??= buildInfo();
    if (item.id === "heal_spell") return "Spell: restores " + gameSettings.get("Spells.heal_spell.heal") + " HP";
    return info[item.id] ? info[item.id].summary : item.type;
}

/** @returns {string} A full sentence or two on what an item does. */
export function itemDetails(item) {
    if(item.description) return item.description;
    if (item.type === "gear") return buildInfo()[item.id]?.details ?? "";
    info ??= buildInfo();
    if (item.id === "heal_spell") return "Heals you for " + gameSettings.get("Spells.heal_spell.heal") + " health gradually over eight seconds using mana instead of a potion.";
    const details = info[item.id] ? info[item.id].details : "";
    const damage = gameSettings.get("Spells." + item.id + ".damage");
    return damage === undefined ? details : details.replace(/\d+ damage/, damage + " damage");
}

/**
 * @returns {string[]} Short facts about how an item is used, such as its mana
 * cost and cooldown for spells.
 */
export function itemFacts(item) {
    const spell = SPELLS[item.id];
    if (spell) {
        return ["Costs " + gameSettings.get("Spells." + item.id + ".manaCost") + " MP",
            seconds(gameSettings.get("Spells." + item.id + ".cooldown")) + " cooldown", "Never used up"];
    }
    if (item.type === "gear") return ["Works while equipped"];
    return ["Used up when used"];
}

/** @returns {string} The item's type as a heading, e.g. "Potion". */
export function itemTypeLabel(item) {
    return item.type.charAt(0).toUpperCase() + item.type.slice(1);
}
