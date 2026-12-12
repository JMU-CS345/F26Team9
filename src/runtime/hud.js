import { drawArt } from "../rendering/spriteArt.js";
import { developerVisible, dungeonValue, gameplayWidth } from "./common.js";
import { inRoom } from "../entities/miniboss.js";
import { ARRIVE_FRAMES, GATE_FADE_FRAMES, GATE_FRAMES, TILE_SIZE } from "./constants.js";
import { UI, instructionBox, pixelBox } from "../ui/pixelUI.js";
import { drawItemIcon } from "../ui/itemIcons.js";
import { gameSettings } from "../config/gameSettings.js";
import { keyBindings } from "../config/accessibility.js";
import { skipTutorialButton, updatePauseMenuInfo } from "./input.js";
import { finishSoda } from "./interactions.js";

/** Gold, keys held, and any running lever timer, under the stat bars. */
export function drawTreasureStatus(game) {
    push();
    noStroke();
    textAlign(LEFT, TOP);
    textSize(13);
    if (!drawArt("pickups/gold-coin.png", 0, 0, 1, 1, 20, 162, 10, 10)) {
        fill(235, 190, 60);
        rect(20, 162, 10, 10, 2);
        fill(255, 244, 161);
        rect(23, 165, 4, 4);
    }
    fill(235);
    let line = "Gold: " + game.progress.inventory.gold;
    const keys = game.area.vaults.filter(vault => vault.hasKey).length;
    if (keys) line += "    Vault key x" + keys;
    const opened = game.area.chests.filter(chest => chest.opened).length;
    if (!game.area.inTown && !game.area.tutorial) line += "    Chests: " + opened + " / " + game.area.chests.length;
    text(line, 38, 160);
    for (const vault of game.area.vaults) {
        if (vault.lockType === "lever" && vault.timer > 0 && !vault.solved) {
            fill(255, 170, 90);
            text("Vault gate closes in " + Math.ceil(vault.timer / 60) + "s!", 20, 180);
        }
    }
    if (game.player.shieldFrames > 0 || game.player.speedBoostFrames > 0) {
        const effects = [];
        if (game.player.shieldFrames > 0) effects.push("Shield " + Math.ceil(game.player.shieldFrames / 60) + "s");
        if (game.player.speedBoostFrames > 0) effects.push("Speed " + Math.ceil(game.player.speedBoostFrames / 60) + "s");
        fill(150, 220, 255);
        text(effects.join("    "), 20, 198);
    }
    // The side quest in progress, under everything else.
    const quest = game.hub.sideQuests?.trackerText();
    if (quest) {
        fill(255, 215, 120);
        stroke(20, 16, 24, 200);
        strokeWeight(3);
        textSize(13);
        text(quest, 20, game.player.shieldFrames > 0 || game.player.speedBoostFrames > 0 ? 216 : 198);
    }
    pop();
}

/** The current dungeon level, in the top-right corner. */
export function drawDungeonLevel(game) {
    push();
    noStroke();
    fill(235);
    textAlign(RIGHT, TOP);
    textSize(16);
    text(game.area.tutorial ? "Tutorial" : game.area.inTown ? "Town" : "Dungeon level " + game.progress.dungeonLevel, gameplayWidth(game) - 20, 20);
    pop();
}

/** The miniboss's name and health across the top while the player is in its room. */
export function drawBossBar(game) {
    if (!game.area.floorBosses.some(b=>b.isAlive()) || !game.area.bossRoom) return;
    if (!inRoom(game.area.bossRoom, game.player.x + game.player.size / 2, game.player.y + game.player.size / 2, TILE_SIZE)) return;
    const barWidth = Math.min(420, gameplayWidth(game) - 40);
    const x = (gameplayWidth(game) - barWidth) / 2;
    push();
    for(const [index,boss] of game.area.floorBosses.entries()){
    const y = 50+index*38;
    noStroke();
    fill(235);
    textAlign(CENTER, BOTTOM);
    textSize(15);
    text(boss.name + (boss.milestone==="architect"?" — Stage "+["I","II","III"][boss.stage-1]:"  (Tier " + boss.tier + ")" + (boss.enraged ? "  - Enraged!" : "")), gameplayWidth(game) / 2, y - 4);
    fill(20, 18, 26, 220);
    rect(x, y, barWidth, 14, 4);
    fill(boss.enraged ? 230 : 190, 45, 55);
    rect(x + 2, y + 2, (barWidth - 4) * boss.health / boss.maxHealth, 10, 3);
    }
    pop();
}

/**
 * The "dungeon gates open" banner after a miniboss falls, the fade to black as
 * the player walks through, and the fade in on the next level.
 */
export function drawGateOverlay(game) {
    let dark = 0;
    if (game.transition.gateTimer > 0) dark = 1 - Math.min(1, game.transition.gateTimer / GATE_FADE_FRAMES);
    else if (game.transition.arriveTimer > 0) dark = game.transition.arriveTimer / ARRIVE_FRAMES;
    push();
    noStroke();
    if (dark > 0) {
        fill(0, 0, 0, 255 * dark);
        rect(0, 0, gameplayWidth(game), height);
    }
    if (game.transition.gateTimer > 0) {
        // Fade the banner in over its first half second.
        const alpha = 255 * Math.min(1, (GATE_FRAMES - game.transition.gateTimer) / 30);
        const y = height * 0.3;
        fill(20, 18, 26, 0.8 * alpha);
        rect(gameplayWidth(game) / 2 - 260, y - 42, 520, 84, 8);
        textAlign(CENTER, CENTER);
        fill(255, 215, 120, alpha);
        textSize(26);
        text(game.transition.gateTitle, gameplayWidth(game) / 2, y - 12);
        fill(235, 235, 235, alpha);
        textSize(14);
        text(game.transition.gateMessage, gameplayWidth(game) / 2, y + 20);
    }
    pop();
}

/** Draws the assigned hotkeys during gameplay. */
export function drawHotbar(game) {
    push();
    const slotWidth = 70;
    const gap = 7;
    const count = game.progress.inventory.keys.length;
    const startX = gameplayWidth(game) / 2 - (count * slotWidth + (count - 1) * gap) / 2;
    const y = height - 66;
    for (let i = 0; i < count; i++) {
        const key = game.progress.inventory.keys[i];
        const item = game.progress.inventory.getAssigned(key);
        const x = startX + i * (slotWidth + gap);
        pixelBox(x, y, slotWidth, 56, false, 4);
        fill(255);
        noStroke();
        textAlign(CENTER, CENTER);
        textSize(11);
        text(keyBindings.slotLabel(key), x + 9, y + 10);
        if (item) {
            drawItemIcon(item, x + 19, y + 12, 32);
            fill(255);
            textSize(10);
            // Consumable quantities sit beside the item name.
            const quantity = item.type === "potion" || item.type === "tool"
                ? " x" + game.progress.inventory.getQuantity(item.id) : "";
            text(item.shortName + quantity, x + slotWidth / 2, y + 49);
            if (game.combat.spellCaster.knows(item.id)) {
                const tuning = game.combat.spellCaster.tuning(item.id, game.player);
                if (gameSettings.get("HUD.manaLabels")) {
                    fill(game.player.stats.mana >= tuning.manaCost ? color(155, 210, 255) : color(255, 125, 125));
                    text(tuning.manaCost + " MP", x + slotWidth / 2, y - 10);
                }
                if (gameSettings.get("HUD.cooldownBars")) {
                    const remaining = game.combat.spellCaster.cooldownRemaining(item.id);
                    const total = game.combat.spellCaster.cooldownTotals[item.id] || tuning.cooldown;
                    const fraction = total > 0 ? Math.min(1, remaining / total) : 0;
                    fill(35, 30, 45); rect(x + 4, y + 3, slotWidth - 8, 4);
                    fill(255, 205, 110); rect(x + 4, y + 3, (slotWidth - 8) * fraction, 4);
                }
            }
        } else {
            fill(155);
            textSize(15);
            text("-", x + slotWidth / 2, y + 37);
        }
    }
    pop();
}

export function drawSkipTutorialButton(game) {
    const b = skipTutorialButton(game);
    const confirming = game.ui.skipTutorialFrames > 0;
    const hover = mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h;
    pixelBox(b.x, b.y, b.w, b.h, confirming || hover, 5, UI.panel);
    push();
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(confirming ? 13 : 15);
    fill(confirming ? "#ffd27a" : 255);
    text(confirming ? "Press X again to skip" : "Skip Tutorial  [X]", b.x + b.w / 2, b.y + b.h / 2 - 1);
    pop();
}

/**
 * Draws the gold MAGEQUEST lettering from the title screen in the HUD corner.
 * Falls back to plain text if the image has not loaded.
 * @param {number} x - Left edge of the letters.
 * @param {number} y - Top of the letters.
 * @param {number} letterHeight - How tall the capital letters should be.
 */
export function drawGameLogo(game, x, y, letterHeight) {
    const logo = game.assets.introImages && game.assets.introImages.title;
    if (!logo || logo.width <= 1) {
        text("MageQuest", x, y);
        return;
    }
    // title.png has a 40 px glow margin around letters about 210 px tall.
    const scale = letterHeight / 210;
    push();
    smooth();
    image(logo, x - 40 * scale, y - 40 * scale, logo.width * scale, logo.height * scale);
    pop();
}

/** Draws the screen-space HUD and active overlays. */
export function drawHud(game, paused, frameScale) {
    if (game.ui.loadingScreen) {
        game.ui.loadingScreen.capture(gameplayWidth(game), height);
        game.ui.loadingScreen.display();
        game.ui.menu.displayBrightness();
        return;
    }

    // The startup popup takes precedence over the gameplay HUD.
    if (game.ui.gameplayControls.isOpen) {
        game.ui.gameplayControls.display(game.player, game.progress.inventory);
        game.ui.menu.displayBrightness();
        return;
    }

    if (game.progress.selectedClass === null) {
        game.ui.classChoice.display(game.progress.inventory);
        game.ui.menu.displayBrightness();
        return;
    }

    // The HUD and menus below are drawn in screen pixels, outside the camera.

    // Light text so the HUD stays readable over the dark ambient lighting.
    push();
    fill(235);
    noStroke();
    textAlign(LEFT, TOP);
    textSize(game.ui.menu.getTextSize());
    drawGameLogo(game, 20, 20, game.ui.menu.getTextSize());
    textSize(13);
    const k = id => keyBindings.label(id);
    text(`ESC: Menu    ${k("battlePass")}: Battle Pass    P: Dev    O: FPS    ${k("inventory")}: Inventory    ${k("interact")}: Open / Use    ${k("emote")}: Emote`, 20, 55);
    pop();

    drawDungeonLevel(game);
    drawBossBar(game);
    game.ui.statBars.display(20, 80);
    game.ui.statBars.displayHurtFlash(gameplayWidth(game));
    drawTreasureStatus(game);

    drawHotbar(game);
    const mapTop = game.ui.performanceMonitor.isOpen ? 75 + game.ui.performanceMonitor.panelHeight(height) + 8 : 75;
    const mapSize = game.area.dungeonMap && (game.area.tutorial || dungeonValue(game, "minimapVisible", 1))
        ? game.area.dungeonMap.panelSize(gameplayWidth(game), height, mapTop, dungeonValue(game, "minimapSmall",180), dungeonValue(game, "minimapLarge",340)) : 0;
    game.ui.minimapRect = !paused && mapSize >= 60 ? { x: gameplayWidth(game) - mapSize - 12, y: mapTop, size: mapSize } : null;
    game.hub.townMap.questMarker = game.area.inTown ? game.hub.sideQuests.mapMarker() : null;
    if (!paused && mapSize >= 60) game.area.dungeonMap.display(game.player,game.area.hallwayDoors,game.area.vaults,gameplayWidth(game),mapTop,mapSize,dungeonValue(game, "minimapDoors",1),game.area.chests,game.area.specialRooms);
    game.ui.itemToasts.display(mapSize >= 60 ? mapTop + mapSize + 8 : mapTop, gameplayWidth(game));
    const menuOpen = game.ui.menu.isOpen || game.ui.inventoryMenu.isOpen || game.ui.shop !== null || game.ui.fishing !== null || game.ui.sodaAd !== null;
    const dialogue = game.ui.dialogueFrames > 0 ? game.ui.dialogueMessage : null;
    const prompt = game.ui.interactPrompt;
    const hudMessage = game.area.tutorial?.message || (game.ui.villagerPrompt ? dialogue || prompt : prompt || dialogue)
        || (game.ui.hotkeyMessageFrames > 0 ? game.ui.hotkeyMessage : null);
    if (hudMessage && !menuOpen && !game.ui.gameOver && !game.ui.floorChoice) {
        instructionBox(hudMessage, gameplayWidth(game)/2, height-92, gameplayWidth(game)-24,
            Math.max(18, game.ui.menu.getTextSize()+2));
    }
    if (game.ui.hotkeyMessageFrames > 0) game.ui.hotkeyMessageFrames = Math.max(0, game.ui.hotkeyMessageFrames-frameScale);
    if (game.ui.dialogueFrames > 0) game.ui.dialogueFrames = Math.max(0, game.ui.dialogueFrames-frameScale);
    if (game.ui.skipTutorialFrames > 0) game.ui.skipTutorialFrames = Math.max(0, game.ui.skipTutorialFrames-frameScale);
    if (game.area.tutorial && !menuOpen && !game.ui.gameOver) drawSkipTutorialButton(game);

    if (!menuOpen && !game.ui.gameOver && !game.ui.floorChoice) game.ui.emoteWheel.displayWheel(gameplayWidth(game) / 2, height / 2);

    drawGateOverlay(game);
    if (game.ui.floorChoice) game.ui.floorChoice.display();
    if (game.ui.shop) game.ui.shop.display(game.ui.menu.getTextSize());
    if (game.ui.fishing) {
        game.ui.fishing.update(frameScale);
        game.ui.fishing.display();
    }
    if (game.ui.sodaAd) {
        if (game.ui.sodaAd.update(frameScale)) finishSoda(game);
        else game.ui.sodaAd.display();
    }
    if (game.ui.gameOver) game.ui.gameOver.display();
    if (game.ui.credits) {
        game.ui.credits.update(frameScale);
        if (game.ui.credits.finished(width, height)) game.ui.credits = null;
        else game.ui.credits.display();
    }

    // Render only the currently open overlay; brightness affects them all.
    updatePauseMenuInfo(game);
    game.ui.menu.display();
    if (developerVisible(game)) game.ui.developerMenu.display(gameplayWidth(game));
    game.ui.inventoryMenu.display(game.area.tutorial?.inventoryGuide ?? null);
    if (game.ui.performanceMonitor.isOpen && !paused && !game.ui.floorChoice && !game.ui.gameOver) {
        game.ui.performanceMonitor.sample(performance.now());
        game.ui.performanceMonitor.display(gameplayWidth(game), height);
    } else if (paused && game.ui.performanceMonitor.isOpen) game.ui.performanceMonitor.clear();
    game.ui.menu.displayBrightness();
}
