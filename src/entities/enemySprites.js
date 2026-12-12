import { ENEMY_REGISTRY, SPRITE_SIZE } from "./enemyRegistry.js";

// Resolve the existing sprite sheet relative to this module for Vite builds.
export const ENEMY_SPRITE_PATH = new URL("../enemy_sprites (1).png", import.meta.url).href;
export const ENEMY_ITEM_PATH = new URL("../assets/enemy_items.png", import.meta.url).href;

// enemy_items.png is four 25px frames wide; rows are counted from zero.
export function createEnemyItemSprites(sheet) {
    const rows = { bone: 1, sword: 8, knife: 3, slime: 9, echo: 10, bomb: 7, explosion: 13 };
    const result = {};
    for (const [name, row] of Object.entries(rows)) {
        result[name] = [];
        for (let frame = 0; frame < 4; frame++) {
            result[name].push(sheet.get(frame * 25, row * 25, 25, 25));
        }
    }
    return result;
}
const DIRECTIONS = [
    "south", "southeast", "east", "northeast",
    "north", "northwest", "west", "southwest"
];

/**
 * Cuts two walking frames per direction from the existing enemy sprite sheet.
 * The full sheet is 100 x 800 pixels (four columns and 32 rows).
 * @param {p5.Image} sheet - Image loaded in preload() with loadImage().
 * @param {string} type - "skeleton", "goblin", "slime", or "bat".
 * @returns {Object} Sprites that work with Entity's animation methods.
 */
export function createEnemySprites(sheet, type = "skeleton") {
    const typeIndex = ENEMY_REGISTRY[type]?.spriteRow;
    if (typeIndex === undefined) throw new Error("Unknown enemy type: " + type);

    const sprites = {};
    for (let row = 0; row < DIRECTIONS.length; row++) {
        const y = (typeIndex * DIRECTIONS.length + row) * SPRITE_SIZE;
        // Entity currently alternates between two animation frames.
        sprites[DIRECTIONS[row]] = [
            sheet.get(0, y, SPRITE_SIZE, SPRITE_SIZE),
            sheet.get(SPRITE_SIZE, y, SPRITE_SIZE, SPRITE_SIZE)
        ];
    }
    if (ENEMY_REGISTRY[type].liftedFrame) {
        for (let row = 0; row < DIRECTIONS.length; row++) {
            sprites[DIRECTIONS[row]].push(sheet.get(50,
                (typeIndex * DIRECTIONS.length + row) * SPRITE_SIZE, 25, 25));
        }
    }
    return sprites;
}
