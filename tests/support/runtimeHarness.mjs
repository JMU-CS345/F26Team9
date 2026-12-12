// Use real runtime handlers and models; only browser input/audio are simulated.
import { createSession } from "../../src/runtime/session.js";
import { keyPressed } from "../../src/runtime/input.js";
import { Inventory } from "../../src/progression/inventory.js";
import { Player } from "../../src/entities/player.js";
import { sounds } from "../../src/sounds/sounds.js";

export function memoryStorage() {
    const data = new Map();
    return { getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

export function hotbarContext({ inventory, player, spellCaster, tutorial = null, selectedClass = "Fire" } = {}) {
    const game = createSession();
    game.player = player ?? new Player(0, 0);
    game.progress.inventory = inventory ?? new Inventory(memoryStorage());
    game.progress.selectedClass = selectedClass;
    game.ui.intro = { done: true };
    game.ui.gameplayControls = { handleKey: () => false };
    game.ui.menu = { isOpen: false };
    game.ui.inventoryMenu = { isOpen: false };
    game.ui.developerMenu = { isOpen: false };
    game.area.tutorial = tutorial;
    game.combat.spellCaster = spellCaster;
    return game;
}

export function pressHotbar(game, name = "j") {
    const previousKey = globalThis.key;
    const previousKeyIsDown = globalThis.keyIsDown;
    globalThis.key = name;
    globalThis.keyIsDown = () => false;
    try { return keyPressed(game, { key: name, repeat: false }); }
    finally {
        globalThis.key = previousKey;
        globalThis.keyIsDown = previousKeyIsDown;
    }
}

export function withSound(name, onPlay, action) {
    const previous = sounds[name];
    sounds[name] = { isLoaded: () => true, setVolume() {}, play: onPlay };
    try { return action(); }
    finally { if (previous === undefined) delete sounds[name]; else sounds[name] = previous; }
}
