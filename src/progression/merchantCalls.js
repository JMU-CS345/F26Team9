/**
 * What the two market stall keepers by the fountain shout to draw the player
 * over (see pitchMerchants in runtime/interactions.js).
 */
export const MERCHANT_CALLS = [
    "Potions! Fresh potions here!",
    "Adventurer! Yes, you! Come take a look!",
    "Heading into the dungeon? Don't go without a potion!",
    "Healing draughts! Still warm!",
    "Mana running dry? We've got just the thing!",
    "Fire bombs! Goblins hate 'em!",
    "Speed potions! Outrun anything down there!",
    "Shield potions! Skeletons won't know what hit 'em!",
    "Best prices around the fountain!",
    "Over here, mage! Step right up!",
    "Fortune potions! Feeling lucky?",
    "Don't walk past! You'll regret it in the dungeon!"
];

// Said when today's deal is on; {item} is replaced with its name.
export const MERCHANT_DEAL_CALLS = [
    "Today only! {item}, half price!",
    "{item}, 50% off! Don't miss it!",
    "Deal of the day: {item}! Half off!"
];

// Said once when the player walks up to the stall.
export const MERCHANT_WELCOMES = [
    "Welcome, welcome! Have a look!",
    "Ah, a customer! Browse all you like!",
    "You won't find better potions anywhere!"
];

/**
 * Picks a line, never the same one twice in a row.
 * @param {string[]} lines - Lines to choose from.
 * @param {string|null} last - The line said last time.
 * @param {Function} random - Returns a number in [0, 1).
 * @returns {string}
 */
export function pickLine(lines, last = null, random = Math.random) {
    const choices = lines.length > 1 ? lines.filter(line => line !== last) : lines;
    return choices[Math.floor(random() * choices.length) % choices.length];
}

/**
 * A shout from the stall: usually a general call, sometimes today's deal.
 * @param {string|null} dealName - Name of the half-price item, if any.
 * @param {string|null} last - The line shouted last time.
 * @param {Function} random - Returns a number in [0, 1).
 * @returns {string}
 */
export function merchantCall(dealName = null, last = null, random = Math.random) {
    if (dealName && random() < 0.35) {
        return pickLine(MERCHANT_DEAL_CALLS.map(line => line.replace("{item}", dealName)), last, random);
    }
    return pickLine(MERCHANT_CALLS, last, random);
}
