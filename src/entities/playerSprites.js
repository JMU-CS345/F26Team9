// The PNG is 512 x 128: eight 64 x 64 columns, two animation rows.
const SPRITE_SIZE = 64;

const PLAYER_DIRECTIONS = [
    "south", "southeast", "east", "northeast",
    "north", "northwest", "west", "southwest"
];

/**
 * Cuts two animation frames per facing direction out of the PNG.
 * @param {p5.Image} sheet - Loaded character sprite sheet.
 * @returns {Object} Direction-to-animation-frame mapping.
 */
export function createPlayerSprites(sheet) {
    const sprites = {};
    for (let column = 0; column < PLAYER_DIRECTIONS.length; column++) {
        const frames = [];
        for (let row = 0; row < 2; row++) {
            const frame = sheet.get(column * SPRITE_SIZE, row * SPRITE_SIZE, SPRITE_SIZE, SPRITE_SIZE);
            // The supplied sheet has detached stray pixels in the right margin.
            // Clear only that margin on extracted frames; preserve the original PNG and anchor.
            if (frame.loadPixels && frame.updatePixels) {
                frame.loadPixels();
                for (let y = 0; y < SPRITE_SIZE; y++) {
                    for (let x = 52; x < SPRITE_SIZE; x++) {
                        frame.pixels[(y * SPRITE_SIZE + x) * 4 + 3] = 0;
                    }
                }
                frame.updatePixels();
            }
            frames.push(frame);
        }
        sprites[PLAYER_DIRECTIONS[column]] = frames;
    }
    return sprites;
}
