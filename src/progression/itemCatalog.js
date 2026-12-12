import { EXPANDED_SPELLS, EXPANDED_ITEMS, STARTING_SCHOOLS, RETIRED_ITEMS } from "../combat/expandedCatalog.js";
/**
 * Items that can be placed on G/H/J/K/L.
 * - potion: used up when pressed (see itemEffects.js).
 * - spell: cast with mana; never used up (see spellCaster.js).
 * - tool: used up when pressed, like the Fire Bomb.
 * - gear: works passively while equipped; cannot occupy a hotkey.
 * New items go at the end so developer-menu rows keep their order.
 */
const BASE_ITEMS = [
    { id: "healing_potion", name: "Healing Potion", shortName: "Heal", type: "potion", symbol: "+", color: [205, 72, 89] },
    { id: "mana_potion", name: "Mana Potion", shortName: "Mana", type: "potion", symbol: "M", color: [70, 115, 230] },
    { id: "speed_potion", name: "Speed Potion", shortName: "Speed", type: "potion", symbol: ">", color: [230, 167, 58] },
    { id: "shield_potion", name: "Shield Potion", shortName: "Shield", type: "potion", symbol: "O", color: [88, 184, 204] },
    { id: "fire_bolt", name: "Fire Bolt", shortName: "Fire", type: "spell", symbol: "F", color: [227, 112, 60] },
    { id: "ice_shard", name: "Ice Shard", shortName: "Ice", type: "spell", symbol: "I", color: [98, 182, 241] },
    { id: "lightning", name: "Lightning Zap", shortName: "Bolt", type: "spell", symbol: "L", color: [233, 215, 83] },
    { id: "heal_spell", name: "Heal Spell", shortName: "Cure", type: "spell", symbol: "H", color: [98, 202, 132] },
    { id: "fire_bomb", name: "Fire Bomb", shortName: "Bomb", type: "tool", symbol: "*", color: [196, 66, 44] },
    { id: "arcane_staff", name: "Arcane Staff", shortName: "Staff", type: "gear", symbol: "/", color: [150, 98, 214] },
    { id: "swift_boots", name: "Swift Boots", shortName: "Boots", type: "gear", symbol: "B", color: [139, 104, 70] },
    { id: "mind_spike", name: "Mind Spike", shortName: "Mind", type: "spell", symbol: "S", color: [165, 105, 230] },
    { id: "stone_shot", name: "Stone Shot", shortName: "Stone", type: "spell", symbol: "R", color: [150, 115, 80] },
    { id: "mana_charm", name: "Mana Crystal", shortName: "Charm", type: "gear", symbol: "M", color: [75, 165, 240] }
];

const schoolColor = { Fire: [227,112,60], Mind: [165,105,230], Earth: [150,115,80] };
export const ITEM_CATALOG = [...BASE_ITEMS.map(item => ({ ...item,
    school: STARTING_SCHOOLS[item.id], rarity: item.id === "mana_charm" ? 1 : 0,
    retired: RETIRED_ITEMS.includes(item.id) })),
    ...Object.entries(EXPANDED_SPELLS).map(([id, spell]) => ({ id, name: spell.name,
        shortName: spell.name.split(" ")[0], type: "spell", symbol: "*", color: schoolColor[spell.school] ?? [110,165,230],
        school: spell.school, rarity: spell.rarity, description: spell.description })),
    ...EXPANDED_ITEMS.map(item => ({ ...item, shortName: item.name.split(" ")[0],
        symbol: "*", color: item.type === "gear" ? [170,150,210] : [110,190,150] }))];
