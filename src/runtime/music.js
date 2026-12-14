import { playMusic, setMusicLevel } from "../sounds/sounds.js";
import { inRoom } from "../entities/miniboss.js";
import { TILE_SIZE } from "./constants.js";

// Music volume while a menu or popup is open, as a fraction of full volume.
export const DIMMED_MUSIC = 0.4;

/**
 * Picks the background music for where the player is:
 * - the town theme in town (and over the opening intro, as a title theme),
 * - the boss theme while the player is in the boss room with a boss alive
 *   (the same moment the boss health bar shows),
 * - the dungeon theme everywhere else in the dungeon, the tutorial included.
 */
export function musicFor(game) {
    if (!game.ui.intro?.done) return "town";
    if (!game.player || !game.area) return null;
    if (game.area.inTown) return "town";
    if (inBossFight(game)) return "boss";
    return "dungeon";
}

/** Whether a floor boss is alive and the player is inside its room. */
export function inBossFight(game) {
    const room = game.area.bossRoom;
    if (!room || !game.area.floorBosses?.some(boss => boss.isAlive())) return false;
    return inRoom(room, game.player.x + game.player.size / 2, game.player.y + game.player.size / 2, TILE_SIZE);
}

/**
 * How loud the music should be: paused (0) while an ad plays, since the ad has
 * its own sound; dimmed while a menu or popup is open; otherwise full (1).
 */
export function musicLevelFor(game) {
    if (game.ui.sodaAd || game.ui.parodyAd) return 0;
    return popupOpen(game) ? DIMMED_MUSIC : 1;
}

/** Whether any menu, screen or popup is covering the game. */
export function popupOpen(game) {
    const ui = game.ui;
    if (!ui.intro?.done) return false;
    return Boolean(game.progress?.selectedClass === null
        || ui.menu?.isOpen || ui.inventoryMenu?.isOpen || ui.gameplayControls?.isOpen || ui.developerMenu?.isOpen
        || ui.shop || ui.fishing || ui.floorChoice || ui.gameOver || ui.credits
        || game.area?.dungeonMap?.expanded || (game.area?.inTown && game.hub?.townMap?.expanded));
}

/** Called once per frame; switches tracks only when the area changes. */
export function updateMusic(game) {
    setMusicLevel(musicLevelFor(game));
    // Between areas, keep whatever is playing rather than flicking between themes.
    // The music never stops on these screens: the current track keeps looping.
    if (game.ui.loadingScreen || game.ui.parodyAd || game.ui.gameOver) return;
    const track = musicFor(game);
    if (track) playMusic(track);
}
