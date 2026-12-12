// Preserve the legacy settings-registration order until registration is made explicit.
import "./combat/encounterMagic.js";
import "./entities/player.js";
import "./entities/enemy.js";
import "./ui/itemToast.js";
import "./config/debugSettings.js";
import "./ui/developerMenu.js";
import "./world/xpDrop.js";
import "./world/vault.js";
import "./entities/floorBoss.js";
import "./world/specialRooms.js";
import "./world/floorHazards.js";
import "./world/riddleStatue.js";

import { createSession } from "./runtime/session.js";
import { keyPressed, keyReleased, mousePressed, mouseDragged, mouseReleased, mouseWheel, windowResized } from "./runtime/input.js";
import { draw } from "./runtime/frame.js";
import { preload, setup } from "./runtime/startup.js";

export { createPlayerSprites } from "./entities/playerSprites.js";

const game = createSession();

if (typeof document !== "undefined") {
    document.addEventListener("mousemove", () => { game.ui.pointerInWindow = true; });
    document.documentElement.addEventListener("mouseleave", () => { game.ui.pointerInWindow = false; });
}

// p5 global mode discovers these ten callbacks on window.
Object.assign(window, {
    preload: preload.bind(null, game),
    setup: setup.bind(null, game),
    draw: draw.bind(null, game),
    keyPressed: keyPressed.bind(null, game),
    keyReleased: keyReleased.bind(null, game),
    mousePressed: mousePressed.bind(null, game),
    mouseDragged: mouseDragged.bind(null, game),
    mouseReleased: mouseReleased.bind(null, game),
    mouseWheel: mouseWheel.bind(null, game),
    windowResized: windowResized.bind(null, game)
});
