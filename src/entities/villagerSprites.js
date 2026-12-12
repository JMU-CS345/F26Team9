// "broker" is the stock exchange's broker, a recolored farmer.
export const VILLAGER_TYPES = ["farmer", "baker", "guard", "elder", "broker"];

/** Sprite sheet for each villager type, in the same layout as the mage's. */
export const VILLAGER_SHEET_PATHS = Object.fromEntries(VILLAGER_TYPES.map(type =>
    [type, "src/assets/npcs/villager-" + type + "-walk-8dir.png"]));

// Column order of every walk sheet; each column has two walk-frame rows.
const SHEET_DIRECTIONS = ["south", "southeast", "east", "northeast",
    "north", "northwest", "west", "southwest"];
const FRAME_SIZE = 64;

/**
 * Cuts two walk frames per facing direction out of a villager sheet.
 * @param {p5.Image} sheet - Loaded villager sprite sheet.
 * @returns {Object} Direction-to-[frame0, frame1] mapping.
 */
export function createVillagerSprites(sheet) {
    const sprites = {};
    SHEET_DIRECTIONS.forEach((direction, column) => {
        sprites[direction] = [0, 1].map(row =>
            sheet.get(column * FRAME_SIZE, row * FRAME_SIZE, FRAME_SIZE, FRAME_SIZE));
    });
    return sprites;
}
