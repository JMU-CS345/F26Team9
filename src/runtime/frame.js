import { drawCursor } from "../ui/cursor.js";
import { developerVisible, syncViewport, updateTabTitle, worldPaused } from "./common.js";
import { ARRIVE_FRAMES } from "./constants.js";
import { finishTutorial, updateGates } from "./worldLifecycle.js";
import { simulateWorld } from "./simulation.js";
import { playedEmote } from "./interactions.js";
import { updateHeldSlider } from "./input.js";
import { renderWorld } from "./worldRendering.js";
import { drawHud } from "./hud.js";
import { keyBindings } from "../config/accessibility.js";
import { updateMusic } from "./music.js";

/** Draws one frame, then the game's own pointer on top when a menu wants it. */
export function draw(game) {
    trackMouse(game);
    updateMusic(game);
    drawFrame(game);
    if (game.ui.pointerInWindow && showsCursor(game)) {
        push();
        resetMatrix();
        drawCursor(mouseX, mouseY);
        pop();
    }
}

export function drawFrame(game) {
    // The opening sequence plays first; the game starts once it fades out.
    if (!game.ui.intro.done) {
        game.ui.intro.update(deltaTime);
        game.ui.intro.display();
        return;
    }

    updateTabTitle(game);
    if (game.ui.performanceMonitor.isOpen) game.ui.performanceMonitor.record(deltaTime, performance.now());
    if (game.ui.parodyAd) { game.ui.parodyAd.update(deltaTime > 0 ? Math.min(deltaTime/(1000/60),3) : 1); game.ui.parodyAd.display(); return; }
    if (game.ui.loadingScreen) {
        syncViewport(game);
        if (game.ui.loadingScreen.update(deltaTime)) {
            game.ui.loadingScreen = null;
            game.transition.arriveTimer = ARRIVE_FRAMES;
        } else if (!game.ui.loadingScreen.needsSnapshot()) {
            game.ui.loadingScreen.display();
            game.ui.menu.displayBrightness();
            return;
        }
        // Otherwise the new area is drawn once below, paused, for the screen's background.
    }
    const paused = worldPaused(game);
    syncViewport(game);
    if (!paused) updateGates(game, deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1);
    if (game.ui.parodyAd) { game.ui.parodyAd.display(); return; }
    const frameScale = deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1;
    if (!simulateWorld(game, paused, frameScale)) return;
    // Catch a Q release that keyReleased missed, e.g. when the window lost focus.
    if (game.ui.emoteWheel.isOpen && !keyBindings.isDown("emote")) playedEmote(game, game.ui.emoteWheel.release());

    if (game.area.tutorial && game.area.tutorial.update(game.ui.inventoryMenu.isOpen, paused ? 0 : frameScale)) {
        finishTutorial(game); return;
    }
    if (!paused) game.area.dungeonMap?.update(game.player, game.area.hallwayDoors, game.area.vaults);
    if (game.ui.gameOver) game.ui.gameOver.update(deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1);
    updateHeldSlider(game);

    syncViewport(game);
    renderWorld(game);
    drawHud(game, paused, frameScale);
}

/**
 * Whether to show the pointer: during the intro and on menus and screens,
 * never while playing. The parody ad draws its own.
 */
export function showsCursor(game) {
    if (!game.ui.intro.done) return true;
    // The ad draws the same pointer itself, inside the ad.
    if (game.ui.parodyAd) return false;
    if (game.progress.selectedClass === null || game.ui.gameplayControls.isOpen || game.ui.menu.isOpen || game.ui.inventoryMenu.isOpen
        || game.ui.gameOver || game.ui.floorChoice || game.ui.shop || game.ui.fishing || game.ui.sodaAd) return true;
    // The pointer shows anywhere while the developer menu is open.
    return developerVisible(game);
}

/** Notes when the mouse moves, for the emote wheel. */
export function trackMouse(game) {
    if (game.ui.lastMouse && (game.ui.lastMouse.x !== mouseX || game.ui.lastMouse.y !== mouseY)) game.ui.mouseMovedAt = millis();
    game.ui.lastMouse = { x: mouseX, y: mouseY };
}
