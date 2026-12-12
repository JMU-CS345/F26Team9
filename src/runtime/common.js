import { GATE_FADE_FRAMES, TILE_SIZE } from "./constants.js";
import { gameSettings } from "../config/gameSettings.js";

export function clearEnemyBombs(game) {
    for (const bomb of game.area.enemyBombs) bomb.dispose?.();
    game.area.enemyBombs = [];
}

/** @returns {number} World width in world pixels. */
export function worldWidth(game) {
    return game.area.world.cols * TILE_SIZE;
}

/** @returns {number} World height in world pixels. */
export function worldHeight(game) {
    return game.area.world.rows * TILE_SIZE;
}

/**
 * Shows a short message above the hotbar.
 * @param {string} message - Text to show.
 * @param {number} frames - How long, in frames.
 */
export function showMessage(game, message, frames = 120) {
    game.ui.hotkeyMessage = message;
    game.ui.hotkeyMessageFrames = frames;
}

/**
 * Shows what a villager says in the message box, for longer the more there is to read.
 * @param {string} message - The line to show.
 */
export function showDialogue(game, message) {
    game.ui.dialogueMessage = message;
    game.ui.dialogueFrames = dialogueDuration(message);
}

/**
 * @param {string} message - A line of dialogue.
 * @returns {number} 60 FPS frames to show it: at least 5 seconds, plus time per letter.
 */
export function dialogueDuration(message) {
    return Math.max(300, 180 + message.length * 4);
}

export function dungeonValue(game, key,fallback) {
    return gameSettings.get("Dungeon." + key) ?? fallback;
}

/** @returns {boolean} True while the screen fades out, when the player can't act. */
export function walkingThroughGates(game) {
    return game.transition.gateTimer > 0 && game.transition.gateTimer <= GATE_FADE_FRAMES;
}

/** The developer panel is suspended behind blocking menus. */
export function developerVisible(game) {
    return game.ui.developerMenu.isOpen && !game.ui.menu.isOpen && !game.ui.inventoryMenu.isOpen
        && game.progress.selectedClass !== null && !game.ui.gameplayControls.isOpen && !game.ui.gameOver && !game.ui.floorChoice && !game.ui.shop && !game.ui.fishing && !game.ui.sodaAd;
}

export function gameplayWidth(game) {
    return developerVisible(game) ? Math.max(1, Math.floor(width * 2 / 3)) : width;
}

export function syncViewport(game) {
    const w = gameplayWidth(game);
    if (game.render.camera.viewWidth === w && game.render.camera.viewHeight === height) return;
    game.render.camera.setView(w, height);
    game.render.lighting.resize(w, height);
}

/**
 * @returns {string|null} Why the pause menu's travel row (Teleport to Town, or
 * Return to Dungeon while in town) can't be used now, or null if it can.
 */
export function travelBlocked(game) {
    if (game.area.tutorial) return "Skip the tutorial first";
    if (game.spellTest) return "Leave Spell Test first";
    if (game.area.inTown && game.hub.hidingBarrels.isHidden) return "Leave the barrel first";
    return null;
}

/** Names the player's location in the browser tab: town is the overworld, the dungeon is combat. */
export function updateTabTitle(game) {
    let title = "MageQuest";
    if (game.progress.selectedClass !== null) {
        title += game.area.tutorial ? ": Tutorial" : game.area.inTown ? ": Exploring the overworld" : ": In-combat";
    }
    // Only touch the DOM when the location changes, not every frame.
    if (document.title !== title) document.title = title;
}

/** True when a blocking screen pauses normal world simulation. */
export function worldPaused(game) {
    return game.ui.loadingScreen !== null || game.progress.selectedClass === null || game.ui.gameplayControls.isOpen
        || game.ui.menu.isOpen || game.ui.inventoryMenu.isOpen
        || game.ui.floorChoice !== null || game.ui.gameOver !== null || game.ui.shop !== null || game.ui.fishing !== null || game.ui.sodaAd !== null
        || game.ui.credits !== null;
}
