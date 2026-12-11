// Temporary characterization seam: execute unmodified declarations from sketch.js.
// Replace this harness with direct runtime-module imports after a human refactor.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../../src/sketch.js", import.meta.url), "utf8");

export function declaration(name) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf("\n}", start);
    if (start < 0 || end < 0) throw new Error(`Cannot locate ${name} in sketch.js`);
    return source.slice(start, end + 2);
}

export function hotbarContext(overrides = {}) {
    return {
        key: "j", intro: { done: true }, loadingScreen: null, parodyAd: null,
        gameOver: null, gameplayControls: { handleKey: () => false },
        selectedClass: "Fire", dungeonEntrance: null, sodaAd: null, shop: null,
        fishing: null, floorChoice: null, menu: { isOpen: false },
        inventoryMenu: { isOpen: false }, emoteWheel: { isOpen: false },
        developerVisible: () => false, inTown: false, tutorial: null,
        encounter: null, enemies: [], walls: null, dungeonMap: null,
        applyGear() {}, showMessage() {}, playSound() {}, spellTest: null,
        dropXp() {}, spellSchool: () => "Fire", soundMap: {}, ...overrides
    };
}

export function pressHotbar(context) {
    runInNewContext(`${declaration("keyPressed")}\nkeyPressed({ key: "j", repeat: false });`, context);
}
