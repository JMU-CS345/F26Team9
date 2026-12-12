import { GATE_FADE_FRAMES, SHOW_PARODY_ADS } from "./constants.js";
import { ParodyAd } from "../ui/parodyAd.js";
import { FloorChoice } from "../ui/floorChoice.js";
import { LoadingScreen } from "../ui/loadingScreen.js";

export function showParodyAd(game, continuation = null) {
    // With the ads turned off, go straight on to whatever the ad was in front of.
    if (!SHOW_PARODY_ADS) { continuation?.(); return; }
    if (!game.ui.parodyAd) { game.player.stop(); game.ui.parodyAd = new ParodyAd(game.ui.adIndex++, continuation); }
}

export function finishParodyAd(game) {
    const continuation=game.ui.parodyAd?.continuation;
    game.ui.parodyAd=null;
    if (continuation) continuation();
}

/**
 * Closes the floor-cleared panel and starts the fade out to the chosen place.
 * @param {string} destination - FloorChoice.CONTINUE or FloorChoice.TOWN.
 */
export function chooseAfterFloor(game, destination) {
    game.ui.floorChoice = null;
    game.transition.gateDestination = destination;
    game.transition.gateTitle = destination === FloorChoice.TOWN ? "Heading back to town..." : "The dungeon gates open!";
    // A short beat with the banner, then the fade to black.
    game.transition.gateTimer = GATE_FADE_FRAMES + 30;
}

/**
 * Shows the loading screen, which runs the travel (building the new area)
 * while it is up, then fades into the game.
 * @param {string} kind - "dungeon" or "town", for the screen's look.
 * @param {Function} action - Moves the player to the new place.
 * @param {Object} options - floor (defaults to the current level) and label.
 */
export function startLoading(game, kind, action, { floor = game.progress.dungeonLevel, label = null } = {}) {
    if (game.ui.loadingScreen) return;
    game.ui.loadingScreen = new LoadingScreen({ kind, floor, label, action, mage: game.assets.playerSpriteSheet });
}
