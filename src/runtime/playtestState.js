import { beginTestInventory, restoreTestInventory } from "../world/spellTest.js";
import { clearEnemyBombs, showMessage } from "./common.js";
import { TILE_SIZE } from "./constants.js";
import { applyGear } from "../combat/itemEffects.js";
import { applyLightingSettings } from "./lighting.js";
import { ItemToasts } from "../ui/itemToast.js";
import { createActiveArea } from "./session.js";

// Keep references to the normal area and models. Only their temporary test
// contents are changed. Never dispose normal-world entities during a test.
export function captureTestState(game, fill) {
    const { player, progress, combat, render, ui } = game;
    game.spellTest = {
        area: game.area,
        inventory: beginTestInventory(progress.inventory, fill),
        player: { ...player },
        stats: { ...player.stats },
        playerCaster: captureCaster(combat.spellCaster),
        bossCaster: captureCaster(combat.bossCaster),
        dungeonLevel: progress.dungeonLevel,
        bossesDefeated: progress.bossesDefeated,
        bossOrder: progress.bossOrder,
        debugProgress: progress.debugProgress,
        ranks: { ...progress.upgrades.ranks },
        pass: { xp: progress.battlePass.xp, premium: progress.battlePass.premium,
            claimedFree: [...progress.battlePass.claimedFree],
            claimedPremium: [...progress.battlePass.claimedPremium] },
        values: { ...progress.checkpointStorage.values },
        transition: { ...game.transition },
        camera: { ...render.camera, focusOffset: [...render.camera.focusOffset], shakeOffset: [...render.camera.shakeOffset] },
        lightOrb: { ...render.lightOrb },
        statBars: ui.statBars,
        itemToasts: ui.itemToasts,
        interactPrompt: ui.interactPrompt,
        minimapRect: ui.minimapRect
    };
    game.area = createActiveArea();
    ui.itemToasts = new ItemToasts();
    // The original buff and trinity objects must not be ticked by the test.
    player.magicBuffs = {};
    player.trinity = null;
    player.repelShots = false;
}

function captureCaster(caster) {
    return { effects: caster.effects, cooldowns: caster.cooldowns, cooldownTotals: caster.cooldownTotals };
}

function restoreFields(target, snapshot) {
    for (const key of Object.keys(target)) {
        if (!Object.hasOwn(snapshot, key)) delete target[key];
    }
    Object.assign(target, snapshot);
}

export function exitSpellTest(game) {
    if (!game.spellTest) return;
    const old = game.spellTest;
    const { player, progress, combat, render, ui } = game;
    game.spellTest = null;
    clearEnemyBombs(game);
    ui.floorChoice = null;
    ui.emoteWheel.cancel();
    // Restore the parked world in one operation; its doors, enemies and
    // projectile collections keep their original identities.
    game.area = old.area;
    Object.assign(game.transition, old.transition);
    restoreTestInventory(progress.inventory, old.inventory);
    progress.checkpointStorage.values = old.values;
    restoreFields(player, old.player);
    restoreFields(player.stats, old.stats);
    progress.upgrades.ranks = old.ranks;
    Object.assign(progress.battlePass, old.pass);
    progress.bossOrder = old.bossOrder;
    progress.debugProgress = old.debugProgress;
    progress.dungeonLevel = old.dungeonLevel;
    progress.bossesDefeated = old.bossesDefeated;
    Object.assign(combat.spellCaster, old.playerCaster, { walls: game.area.walls });
    Object.assign(combat.bossCaster, old.bossCaster, { walls: game.area.walls });
    if (!game.area.inTown) {
        render.worldRenderer.build(game.area.world, 0, 0);
        render.lighting.setWorld(game.area.world, TILE_SIZE, game.area.walls.gates);
    } else {
        render.lighting.occlusion = null;
    }
    game.area.gateLightState = "";
    applyGear(player, progress.inventory);
    applyLightingSettings(game);
    // Developer preferences and the current viewport stay live; the paused
    // camera's location, focus and shake are restored without undoing resize.
    const { viewWidth, viewHeight, zoom } = render.camera;
    Object.assign(render.camera, old.camera, { viewWidth, viewHeight, zoom });
    render.camera.clamp();
    Object.assign(render.lightOrb, old.lightOrb);
    ui.statBars = old.statBars;
    ui.itemToasts = old.itemToasts;
    ui.interactPrompt = old.interactPrompt;
    ui.minimapRect = old.minimapRect;
    showMessage(game, "Playtest exited. Normal progression restored.", 180);
}
