import { chooseAfterFloor, finishParodyAd, showParodyAd, startLoading } from "./transitions.js";
import { chooseClass, continueGame, enterDungeon, finishDeathScreen, finishTutorial, teleportToTown } from "./worldLifecycle.js";
import { finishSoda, interact, playedEmote, startFishing } from "./interactions.js";
import { ClassChoice } from "../ui/classChoice.js";
import { developerVisible, gameplayWidth, showMessage, syncViewport, travelBlocked } from "./common.js";
import { SKIP_CONFIRM_FRAMES, SOUND_MAP } from "./constants.js";
import { applyGear, useItem } from "../combat/itemEffects.js";
import { spellSchool } from "../combat/expandedCatalog.js";
import { panToward, playSound } from "../sounds/sounds.js";
import { dropXp } from "./combatRewards.js";
import { keyBindings } from "../config/accessibility.js";

/** Clicks work for the intro, Game Over and floor choice, not class selection. */
export function mousePressed(game) {
    if (game.ui.loadingScreen) {
        game.ui.loadingScreen.skip();
        return false;
    }
    if (game.ui.parodyAd) {
        if (game.ui.parodyAd.clickAt(mouseX, mouseY)) finishParodyAd(game);
        return false;
    }
    if (!game.ui.intro.done) {
        game.ui.intro.handleKey();
        return;
    }
    if (game.ui.credits) {
        if (game.ui.credits.handleClick()) game.ui.credits = null;
        return;
    }
    if (game.ui.gameOver) {
        if (game.ui.gameOver.handleClick()) finishDeathScreen(game);
        return;
    }
    if (game.ui.shop) {
        if (game.ui.shop.handleClick(mouseX, mouseY, width, height) === "close") game.ui.shop = null;
        return;
    }
    if (game.ui.fishing) {
        if (game.ui.fishing.handleClick()) game.ui.fishing = null;
        return;
    }
    if (game.ui.sodaAd) {
        if (game.ui.sodaAd.handleClick()) finishSoda(game);
        return;
    }
    if (game.ui.floorChoice) {
        const index = game.ui.floorChoice.optionAt(mouseX, mouseY, width, height);
        if (index >= 0) chooseAfterFloor(game, game.ui.floorChoice.options[index].id);
        return;
    }
    // A click closes the controls screen, like Space does.
    if (game.ui.gameplayControls.isOpen) {
        game.ui.gameplayControls.handleKey(" ");
        return;
    }
    if (game.progress.selectedClass === null) {
        const choice = game.ui.classChoice.handleClick(mouseX, mouseY);
        if (choice === ClassChoice.CONTINUE) continueGame(game, game.ui.classChoice.saved);
        else if (choice) chooseClass(game, choice);
        return;
    }
    if (game.ui.inventoryMenu.isOpen) {
        if (game.ui.inventoryMenu.press(mouseX, mouseY, game.area.tutorial?.inventoryGuide ?? null) === "close") toggleGameMenu(game, "tab");
        return;
    }
    if (game.ui.menu.isOpen && game.ui.menu.keyBindingsScreen.isOpen) {
        game.ui.menu.keyBindingsScreen.handleClick(mouseX, mouseY);
        return;
    }
    if (game.ui.menu.isOpen && game.ui.menu.store.isOpen) {
        game.ui.menu.store.handleClick(mouseX, mouseY);
        return;
    }
    if (game.ui.menu.isOpen && game.ui.menu.battlePass.isOpen) {
        game.ui.menu.battlePass.handleClick(mouseX, mouseY);
        if (!game.ui.menu.battlePass.isOpen) closedBattlePass(game);
        return;
    }
    if (game.ui.menu.isOpen) {
        runMenuAction(game, game.ui.menu.handleClick(mouseX, mouseY));
        return;
    }
    if (developerVisible(game) && game.ui.developerMenu.handleClick(mouseX, mouseY, gameplayWidth(game))) return;
    if (game.area.dungeonEntrance?.active) return;
    // With the emote wheel open, a click plays the emote under the mouse.
    if (game.ui.emoteWheel.isOpen) {
        game.ui.emoteWheel.pointAt(mouseX - gameplayWidth(game) / 2, mouseY - height / 2);
        playedEmote(game, game.ui.emoteWheel.release());
        return;
    }
    if (game.ui.minimapRect && mouseX >= game.ui.minimapRect.x && mouseX <= game.ui.minimapRect.x + game.ui.minimapRect.size
        && mouseY >= game.ui.minimapRect.y && mouseY <= game.ui.minimapRect.y + game.ui.minimapRect.size) {
        toggleMap(game);
        return;
    }
    if (game.area.tutorial && !game.ui.menu.isOpen && !game.ui.inventoryMenu.isOpen && !game.ui.gameplayControls.isOpen) {
        const b = skipTutorialButton(game);
        if (mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h) pressSkipTutorial(game);
    }
}

/** The mouse wheel scrolls the developer sidebar when the mouse is over it. */
export function mouseWheel(game, event) {
    if (game.ui.menu.isOpen && game.ui.menu.battlePass.isOpen) {
        game.ui.menu.battlePass.scroll(event.deltaY, event.deltaX, mouseX, mouseY, event.shiftKey);
        return false;
    }
    if (game.ui.inventoryMenu?.isOpen) {
        game.ui.inventoryMenu.scroll(event.deltaY);
        return false;
    }
    if (developerVisible(game) && mouseX >= gameplayWidth(game)) {
        game.ui.developerMenu.handleWheel(event.deltaY);
        return false;
    }
}

/** Expands or shrinks the dungeon map, from M or a click on it. */
export function toggleMap(game) {
    if (!game.area.dungeonMap || game.ui.menu.isOpen || game.ui.inventoryMenu.isOpen) return;
    if (game.area.tutorial?.stage === "map") { game.area.dungeonMap.expanded = true; game.area.tutorial.mapOpened(); }
    else game.area.dungeonMap.expanded = !game.area.dungeonMap.expanded;
}

/** Drags a pause menu slider while the button is held. */
export function mouseDragged(game) {
    if (game.ui.inventoryMenu?.isOpen) game.ui.inventoryMenu.dragTo(mouseX, mouseY, game.area.tutorial?.inventoryGuide ?? null);
    else if (game.ui.menu.battlePass?.isOpen) game.ui.menu.battlePass.drag(mouseX, mouseY);
    else game.ui.menu.dragSlider(mouseX);
}

export function mouseReleased(game) {
    if (game.ui.inventoryMenu?.isOpen) game.ui.inventoryMenu.release(mouseX, mouseY, game.area.tutorial?.inventoryGuide ?? null);
    game.ui.menu.battlePass?.release();
    game.ui.menu.releaseSlider();
}

/**
 * The pause menu's travel row: from the dungeon it teleports to town; from
 * town it goes back down to the level the dungeon entrance leads to, the same
 * way as walking into the entrance.
 */
export function travelFromMenu(game) {
    if (game.area.inTown) showParodyAd(game, enterDungeon.bind(null, game));
    else if (game.spellTest) teleportToTown(game);
    else startLoading(game, "town", teleportToTown.bind(null, game));
}

/** Screen rectangle of the Skip Tutorial button, in the bottom-right corner. */
export function skipTutorialButton(game) {
    const w = 190, h = 40;
    return { x: gameplayWidth(game) - w - 20, y: height - h - 20, w, h };
}

/** The first X press or click asks for confirmation; a second one within 3 seconds skips. */
export function pressSkipTutorial(game) {
    if (!game.area.tutorial || game.ui.inventoryMenu.isOpen || game.ui.menu.isOpen) return;
    if (game.ui.skipTutorialFrames > 0) {
        game.ui.skipTutorialFrames = 0;
        game.ui.emoteWheel.cancel();
        finishTutorial(game);
    } else game.ui.skipTutorialFrames = SKIP_CONFIRM_FRAMES;
}

/** Repeat held slider keys after an initial delay; never auto-repeat test stats. */
export function updateHeldSlider(game) {
    if (developerVisible(game)) game.ui.developerMenu.updateRepeat(millis(), code => keyIsDown(code));
    else game.ui.developerMenu.heldKey = null;
    const active = game.ui.menu.isOpen && game.ui.menu.tab === "Settings" && !game.ui.gameplayControls.isOpen && !game.ui.menu.keyBindingsScreen.isOpen && !game.ui.menu.store.isOpen && !game.ui.menu.battlePass.isOpen ? game.ui.menu : null;
    const adjustable = Boolean(active);
    const left = keyIsDown(65);
    const right = keyIsDown(68);
    const direction = adjustable && left !== right ? (left ? -1 : 1) : 0;
    if (direction !== game.ui.heldSliderDirection) {
        game.ui.heldSliderDirection = direction;
        game.ui.heldSliderFrames = 0;
    }
    if (!direction) return;
    game.ui.heldSliderFrames++;
    // The first step already happens in keyPressed; avoid repeating a quick tap.
    if (game.ui.heldSliderFrames >= 16 && (game.ui.heldSliderFrames - 16) % 6 === 0) {
        active.changeSetting(direction);
    }
}

/**
 * Toggles one menu and closes the others, preserving their saved values.
 * @param {string} which - "q" or "tab".
 */
export function toggleGameMenu(game, which) {
    const targets = { escape: game.ui.menu, tab: game.ui.inventoryMenu };
    if (which === "tab" && game.ui.menu.isOpen) {
        game.ui.menu.toggle();
        game.player.stop();
        return;
    }
    if (which === "tab" && game.area.tutorial && ["move", "attack"].includes(game.area.tutorial.stage)) return;
    if (game.ui.inventoryMenu.isOpen && game.area.tutorial?.inventoryGuide && !game.area.tutorial.equipped) return;
    const target = targets[which];
    const shouldOpen = !target.isOpen;
    for (const other of Object.values(targets)) {
        if (other.isOpen) other.toggle();
    }
    if (shouldOpen) target.toggle();
    game.ui.heldSliderDirection = 0;
    game.ui.heldSliderFrames = 0;
    game.player.stop();
}

/**
 * Handles global menu keys, Space to open chests and use vault locks, and G/H/J/K/L
 * to cast spells or use potions, bombs, and gear during gameplay.
 * @param {KeyboardEvent} event - p5 keyboard event.
 */
export function keyPressed(game, event) {
    if (event && event.key === "Tab") event.preventDefault();
    // Any key skips the intro to its title, then starts the game.
    if (!game.ui.intro.done) {
        if (!event || !event.repeat) game.ui.intro.handleKey();
        return false;
    }

    const pressedKey = key.toLowerCase();
    if (game.ui.loadingScreen) {
        if (!event?.repeat) game.ui.loadingScreen.skip();
        return false;
    }
    if (game.ui.parodyAd) { if ((pressedKey === " " || event?.code === "Space") && !event?.repeat && game.ui.parodyAd.click()) finishParodyAd(game); return false; }
    // The credits take every key until they end or are skipped.
    if (game.ui.credits) {
        if (!event?.repeat && game.ui.credits.handleKey(pressedKey)) game.ui.credits = null;
        return false;
    }
    // The Game Over screen takes every key until the player heads back to town.
    if (game.ui.gameOver) {
        if ((!event || !event.repeat) && game.ui.gameOver.handleKey(pressedKey)) finishDeathScreen(game);
        return false;
    }
    const controlKey = event && event.code === "Space" ? " " : pressedKey;
    if (game.ui.gameplayControls.handleKey(controlKey, Boolean(event && event.repeat))) return false;
    if (game.progress.selectedClass === null) {
        if (!event || !event.repeat) {
            const choice = game.ui.classChoice.handleKey(event && event.code === "Space" ? " " : pressedKey);
            if (choice === ClassChoice.CONTINUE) continueGame(game, game.ui.classChoice.saved);
            else if (choice) chooseClass(game, choice);
        }
        return false;
    }

    if (game.area.dungeonEntrance?.active) return false;

    // The soda commercial takes every key until it is skipped or ends.
    if (game.ui.sodaAd) {
        if ((!event || !event.repeat) && game.ui.sodaAd.handleKey(pressedKey)) finishSoda(game);
        return false;
    }

    // An open shop takes every key until the player leaves it.
    if (game.ui.shop) {
        if ((!event || !event.repeat) && game.ui.shop.handleKey(pressedKey)) game.ui.shop = null;
        return false;
    }
    // So does the fishing panel.
    if (game.ui.fishing) {
        if ((!event || !event.repeat) && game.ui.fishing.handleKey(controlKey)) game.ui.fishing = null;
        return false;
    }

    // The floor-cleared panel takes every key until a choice is made.
    if (game.ui.floorChoice) {
        if (!event || !event.repeat) {
            const chosen = game.ui.floorChoice.handleKey(pressedKey);
            if (chosen) chooseAfterFloor(game, chosen);
        }
        return false;
    }
    // The key bindings screen takes every key, so any key (even M, O or P) can be bound.
    if (game.ui.menu.isOpen && game.ui.menu.keyBindingsScreen.isOpen) {
        if (!event?.repeat) game.ui.menu.keyBindingsScreen.handleKey(controlKey, event?.keyCode ?? keyCode);
        return false;
    }
    // The action this key is bound to, named by its default key ("g", " ", "tab"...),
    // or null for a default key whose action was moved to another key.
    const gameKey = keyBindings.translate(controlKey);
    if (gameKey === "m") {
        if (!event?.repeat) toggleMap(game);
        return false;
    }
    if (pressedKey === "o") {
        if (!event || !event.repeat) game.ui.performanceMonitor.toggle();
        return false;
    }
    if (pressedKey === "p") {
        if (!event || !event.repeat) game.ui.developerMenu.toggle();
        return false;
    }
    // The Premium Store (from Settings) takes every key until TAB/ESC backs out.
    if (game.ui.menu.isOpen && game.ui.menu.store.isOpen) {
        if (!event || !event.repeat) game.ui.menu.store.handleKey(controlKey);
        return false;
    }
    // The Battle Pass takes every key until ESC/TAB/B backs out.
    if (game.ui.menu.isOpen && game.ui.menu.battlePass.isOpen) {
        if (!event || !event.repeat) {
            game.ui.menu.battlePass.handleKey(controlKey);
            if (!game.ui.menu.battlePass.isOpen) closedBattlePass(game);
        }
        return false;
    }
    // B opens the Battle Pass straight from the game.
    if (gameKey === "b" && !game.ui.menu.isOpen && !game.ui.inventoryMenu.isOpen && !game.ui.emoteWheel.isOpen) {
        if (!event?.repeat) openBattlePass(game, true);
        return false;
    }
    if (pressedKey === "escape" || gameKey === "tab") {
        if (!event || !event.repeat) toggleGameMenu(game, pressedKey === "escape" ? "escape" : "tab");
        return false;
    }

    const activeMenu = game.ui.inventoryMenu.isOpen ? game.ui.inventoryMenu
        : game.ui.menu.isOpen ? game.ui.menu : null;

    if (activeMenu) {
        // SPACE (or Enter) chooses the highlighted card or row in the pause menu.
        if (activeMenu === game.ui.menu && (controlKey === " " || controlKey === "enter")) {
            if (!event?.repeat) runMenuAction(game, game.ui.menu.activeAction());
            return false;
        }
        if (game.ui.inventoryMenu.isOpen && (pressedKey === " " || (event && event.code === "Space"))) {
            if (!event || !event.repeat) game.ui.inventoryMenu.handleSpace(game.area.tutorial?.inventoryGuide ?? null);
            return false;
        }
        // OS key repeat must not compete with our controlled A/D hold logic.
        if (event && event.repeat && ["w", "s", "a", "d", "y"].includes(pressedKey)) {
            return false;
        }
        if (["w", "s"].includes(pressedKey)) game.ui.heldSliderFrames = 0;
        if (activeMenu === game.ui.inventoryMenu) game.ui.inventoryMenu.handleInput(pressedKey, game.area.tutorial?.inventoryGuide ?? null);
        else activeMenu.handleInput(pressedKey);
        return false;
    }

    const devKey = event?.code === "ShiftRight" ? "shiftright" : pressedKey;
    if (developerVisible(game) && ["arrowup", "arrowdown", "arrowleft", "arrowright", "enter", "shiftright"].includes(devKey)) {
        if (!event || !event.repeat) {
            game.ui.developerMenu.handleInput(devKey);
            game.ui.developerMenu.beginRepeat(devKey, millis());
        }
        return false;
    }

    // Inside a barrel, only Space (to pop out) does anything.
    if (game.area.inTown && game.hub.hidingBarrels.isHidden && gameKey !== " ") {
        return false;
    }

    // X (twice) skips the rest of the tutorial.
    if (pressedKey === "x" && game.area.tutorial) {
        if (!event?.repeat) pressSkipTutorial(game);
        return false;
    }

    // Hold Q to open the emote wheel; releasing Q plays the chosen emote.
    if (gameKey === "q") {
        if (!event?.repeat && !game.ui.emoteWheel.isOpen) game.ui.emoteWheel.open();
        return false;
    }
    // While the wheel is up, the other keys wait so WASD only picks an emote.
    if (game.ui.emoteWheel.isOpen) return false;

    // F at the pond's edge starts fishing.
    if (gameKey === "f" && game.area.inTown && !game.ui.menu.isOpen && !game.ui.inventoryMenu.isOpen && game.hub.critters.canFish(game.player)) {
        if (!event?.repeat) startFishing(game);
        return false;
    }

    // Space opens chests and works vault gates and levers.
    if (gameKey === " ") {
        if (game.progress.selectedClass !== null && (!event || !event.repeat)) interact(game);
        return false;
    }

    if (game.progress.inventory.keys.includes(gameKey)) {
        if (!event || !event.repeat) {
            if (game.area.tutorial && !game.area.tutorial.canCast(gameKey, keyBindings.isDown("interact"))) return false;
            applyGear(game.player, game.progress.inventory);
            const item = game.progress.inventory.getAssigned(gameKey);
            if (item && game.combat.spellCaster.knows(item.id)) {
                if (!game.spellTest && (item.retired || (spellSchool(item.id) && spellSchool(item.id)!==game.progress.selectedClass))) {
                    showMessage(game, "This spell is not available to your class",100);return false;
                }
                if (!game.combat.spellCaster.cast(item.id, game.player, null, game.area.encounter ? game.area.encounter.targets(game.area.enemies) : game.area.enemies)) {
                    game.ui.hotkeyMessage = game.combat.spellCaster.cooldownRemaining(item.id) > 0
                        ? item.name + " is recharging"
                        : "Not enough mana for " + item.name;
                    game.ui.hotkeyMessageFrames = 40;
                } else {
                    playSound(SOUND_MAP[item.id], { pan: panToward(game.player.direction) });
                }
                return false;
            }
            if (!item) {
                showMessage(game, keyBindings.slotLabel(gameKey) + ": No item assigned (press " + keyBindings.label("inventory") + ")", 100);
                return false;
            }
            const result = useItem(item.id, {
                player: game.player, inventory: game.progress.inventory, enemies: game.area.inTown ? game.hub.villagers : game.area.encounter ? game.area.encounter.targets(game.area.enemies) : game.area.enemies,
                walls: game.area.walls, dungeonMap: game.area.dungeonMap, effects: game.combat.spellCaster.effects, onDefeat: dropXp.bind(null, game)
            });
            // Fire bombs in town catch villagers, not enemies.
            if (game.area.inTown) result.message = result.message.replace("enemies", "villagers").replace("enemy", "villager");
            if (result.used && item.id === "healing_potion") {
                game.area.tutorial?.potionUsed();
                playSound("heal");
            }
            showMessage(game, result.message, 100);
        }
        return false;
    }
}

/**
 * Resizes the canvas to match the browser window.
 * Called automatically whenever the window is resized.
 */
export function windowResized(game) {
    resizeCanvas(windowWidth, windowHeight);
    syncViewport(game);
}

/** Letting go of Q closes the emote wheel and plays the highlighted emote. */
export function keyReleased(game) {
    if (keyBindings.translate(key.toLowerCase()) === "q" && game.ui.emoteWheel.isOpen) playedEmote(game, game.ui.emoteWheel.release());
    return false;
}

/**
 * Opens the Battle Pass screen, which sits on the pause menu so the game is paused.
 * @param {boolean} fromHotkey - Opened with B; closing it goes back to the game.
 */
export function openBattlePass(game, fromHotkey) {
    if (!game.ui.menu.isOpen) toggleGameMenu(game, "escape");
    game.ui.battlePassFromHotkey = fromHotkey;
    game.ui.menu.battlePass.open();
}

/** After the Battle Pass closes, leaves the pause menu too if it was opened with B. */
export function closedBattlePass(game) {
    if (game.ui.battlePassFromHotkey && game.ui.menu.isOpen) toggleGameMenu(game, "escape");
    game.ui.battlePassFromHotkey = false;
}

/**
 * Acts on a choice made in the pause menu, by key or by click.
 * @param {string|null} action - From Menu.activeAction() or Menu.handleClick().
 */
export function runMenuAction(game, action) {
    if (action === "travel" && !travelBlocked(game)) {
        toggleGameMenu(game, "escape");
        travelFromMenu(game);
    }
    else if (action === "battlepass") openBattlePass(game, false);
    else if (action === "store") game.ui.menu.store.open();
    else if (action === "controls") game.ui.menu.showTab("Controls");
    else if (action === "keybindings") game.ui.menu.keyBindingsScreen.open();
    else if (action === "resetProgress") {
        if (game.spellTest) { showMessage(game, "Exit playtesting before resetting progress", 180); return; }
        if (!window.confirm("Reset all saved game progress? Items, gold, upgrades and Battle Pass progress will be permanently deleted.")) return;
        if (game.progress.checkpointStorage.reset()) window.location.reload();
        else showMessage(game, "Could not reset saved progress", 240);
    }
    else if (action === "close") toggleGameMenu(game, "escape");
}

/** Gives the pause menu what its cards and tabs show about the player. */
export function updatePauseMenuInfo(game) {
    game.ui.menu.inTown = game.area.inTown;
    game.ui.menu.teleportBlocked = travelBlocked(game);
    game.ui.menu.dungeonLevel = game.progress.dungeonLevel;
    game.ui.menu.playerLevel = game.player?.stats?.level ?? 1;
    game.ui.menu.gold = game.progress.inventory?.gold ?? 0;
    game.ui.menu.stats = game.progress.selectedClass === null ? null : game.player.stats;
    game.ui.menu.bossesDefeated = game.progress.bossesDefeated;
    game.ui.menu.hover(mouseX, mouseY);
}
