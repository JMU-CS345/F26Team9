export const SKIP_CONFIRM_FRAMES = 180;

export const SOUND_MAP = Object.freeze({
    fire_bolt: "fireball",
    mind_spike: "mind",
    stone_shot: "boulder",
    heal_spell: "heal"
});

// Parody ads before the dungeon (after the tutorial, at the entrance, from the
// pause menu). Set to true to bring them back.
export const SHOW_PARODY_ADS = false;

// Size of one world tile in world pixels; the tile art is 25 x 25.
export const TILE_SIZE = 25;

// Screen pixels per world pixel. A whole number keeps the pixel art crisp.
export const CAMERA_ZOOM = 3;

// Shown behind the world where there are no tiles.
export const VOID_COLOR = [16, 14, 18];

// Color where no light reaches. The town is an evening village; the dungeon is nearly dark.
export const TOWN_AMBIENT = [0.8, 0.74, 0.66];

export const DUNGEON_AMBIENT = [0.16, 0.12, 0.095];

// Frames the "gates open" banner shows before the player walks through,
// the last GATE_FADE_FRAMES of which fade to black; then the new level fades in.
export const GATE_FRAMES = 210;

export const GATE_FADE_FRAMES = 60;

export const ARRIVE_FRAMES = 45;
