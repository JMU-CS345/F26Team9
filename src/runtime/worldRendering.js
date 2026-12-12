import { TILE_SIZE, VOID_COLOR } from "./constants.js";
import { dungeonValue, gameplayWidth } from "./common.js";
import { Camera } from "../rendering/camera.js";
import { refreshGateLighting } from "./worldLifecycle.js";
import { getLights } from "./lighting.js";
import { drawEquipmentEffects } from "../combat/encounterMagic.js";
import { drawDebugGeometry } from "./developerControls.js";
import { debugEnabled } from "../config/debugSettings.js";
import { accessibility } from "../config/accessibility.js";
import { drawAimMarker } from "../ui/aimMarker.js";

/** Draws the world, lighting and emissive effects in their original order. */
export function renderWorld(game) {
    background(...VOID_COLOR);
    drawingContext.save();
    drawingContext.beginPath();
    drawingContext.rect(0, 0, gameplayWidth(game), height);
    drawingContext.clip();

    const view = game.render.camera.viewBounds;
    const visible = (x, y, w, h) => Camera.visible(view, x, y, w, h);

    // The world and player are drawn through the camera, in world pixels.
    push();
    game.render.camera.apply();
    if (game.area.inTown) {
        game.render.townRenderer.display(game.render.camera);
        game.hub.sodaMachine?.display();
        game.hub.critters.displayWater(visible);
    } else { game.render.worldRenderer.display(view); game.area.specialRooms?.display(visible); game.area.lavaRoom?.display(TILE_SIZE, visible); }
    refreshGateLighting(game);
    for (const vault of game.area.vaults) vault.display();
    if (game.area.dungeonEntrance && visible(game.area.dungeonEntrance.center - 3*TILE_SIZE, game.area.dungeonEntrance.top, 6*TILE_SIZE, 4*TILE_SIZE)) game.area.dungeonEntrance.display();
    game.area.hallwayDoors?.display(view);
    if (game.area.encounter) game.area.encounter.displayGates();
    game.area.tutorial?.display();
    for (const chest of game.area.chests) if (visible(chest.x - chest.size / 2, chest.y - chest.size / 2, chest.size, chest.size)) chest.display();
    game.area.riddleStatue?.display();
    for (const bomb of game.area.enemyBombs) {
        const r = bomb.fireRadius;
        if (bomb.fireFrames > 0 && visible(bomb.x - r, bomb.y - r, r * 2, r * 2)) bomb.displayFire();
    }
    for (const enemy of game.area.enemies) if (enemy.isAlive() && visible(enemy.x - 40, enemy.y - 40, enemy.size + 80, enemy.size + 80)) enemy.display(game.assets.enemyItemSprites);
    for (const shot of game.area.enemyProjectiles) {
        const r = Math.max(12, shot.size * Math.SQRT1_2);
        if (visible(shot.x - r, shot.y - r, r * 2, r * 2)) shot.display(game.assets.enemyItemSprites);
    }
    for (const bomb of game.area.enemyBombs) {
        const r = Math.max(bomb.radius, bomb.size / 2);
        const dx=Math.cos(bomb.angle??0)*(bomb.length??0),dy=Math.sin(bomb.angle??0)*(bomb.length??0);
        if (visible(bomb.x+Math.min(0,dx)-r,bomb.y+Math.min(0,dy)-r,Math.abs(dx)+r*2,Math.abs(dy)+r*2)) bomb.display(game.assets.enemyItemSprites);
    }
    // Villagers, critters, and lantern posts further up the screen than the player are drawn behind them.
    const playerFeet = game.player.getHitbox().y + game.player.hitbox.h / 2;
    const townFolk = game.area.inTown ? [
        ...game.hub.villagers.filter(v => visible(v.x - 12, v.y - 12, v.size + 24, v.size + 24))
            .map(v => ({ sortY: v.feet[1], display: () => v.display() })),
        ...game.hub.critters.groundDrawables(visible),
        ...game.hub.sideQuests.drawables(visible),
        ...game.hub.town.lanterns.filter(l => l.isPost && visible(l.x - 10, l.y - 11, 21, 37))
            .map(l => ({ sortY: l.footY, display: () => game.render.townRenderer.displayLanternPost(l) }))
    ].sort((a, b) => a.sortY - b.sortY) : [];
    for (const folk of townFolk) if (folk.sortY <= playerFeet) folk.display();
    if (!(game.area.inTown && game.hub.hidingBarrels.isHidden)) game.player.display();
    if (game.area.inTown) game.hub.hidingBarrels.display();
    for (const folk of townFolk) if (folk.sortY > playerFeet) folk.display();
    // Torches, drops, and sparkles are drawn before lighting, so they fade into the
    // dark like everything else instead of showing through walls in unlit rooms.
    for (const torch of game.area.torches) if (visible(torch.x - 3, torch.y - 10, 6, 10)) torch.display();
    for (const drop of game.area.xpDrops) if (visible(drop.x - drop.size / 2, drop.y - drop.size / 2, drop.size, drop.size)) drop.display();
    for (const vault of game.area.vaults) vault.displayOverlay();
    for (const chest of game.area.chests) if (!chest.rich && visible(chest.x - chest.size / 2 - 8, chest.y - chest.size / 2 - 24, chest.size + 16, chest.size + 24)) chest.displayOverlay();
    // Light strands and tree tops cover the player, so they can walk under them.
    if (game.area.inTown) {
        game.render.townRenderer.displayStrands(game.render.camera);
        game.render.townRenderer.displayCanopy(game.render.camera, game.player);
        game.hub.critters.displaySky(visible);
    }
    pop();

    const lights = getLights(game);
    game.render.lighting.display(lights, millis() / 1000, game.render.camera.scroll, game.render.camera.zoom);

    // Spells and the orb are light sources, so draw them after lighting where
    // darkness cannot dim them.
    push();
    game.render.camera.apply();
    game.combat.spellCaster.display(view);
    if(!game.area.inTown)drawEquipmentEffects(game.player,game.progress.inventory,game.area.walls);
    game.combat.bossCaster.display(view);
    drawPlayerAimMarker(game);
    if (game.area.earthquake?.sealedRoom({room: game.area.encounter?.activeRoom, player: game.player, world: game.area.world, tileSize: TILE_SIZE})) game.area.earthquake.display();
    game.area.riddleStatue?.displayGlow();
    if (game.area.encounter?.activeRoom===game.area.bossRoom) for(const b of game.area.floorBosses)if(b.isAlive())b.displayWarnings();
    game.render.lightOrb.display();
    game.hub.sodaBubbles.display();
    if(game.area.encounter) game.area.encounter.displayDebug(dungeonValue(game, "showRooms",0),dungeonValue(game, "showMarkers",0),dungeonValue(game, "showCorridors",0));
    drawDebugGeometry(game);
    pop();
    if (game.area.inTown) for (const villager of game.hub.villagers) villager.displaySpeech(game.render.camera);
    game.area.riddleStatue?.displaySpeech(game.render.camera, game.player);
    if (!(game.area.inTown && game.hub.hidingBarrels.isHidden)) {
        const [headX, headY] = game.render.camera.toScreen(game.player.x + game.player.size / 2, game.player.y + 1);
        game.ui.emoteWheel.displayBubble(headX, headY);
    }
    if (debugEnabled("lightRadii")) {
        push(); noFill(); stroke(255, 220, 120, 140);
        for (const light of lights) circle(light.x, light.y, light.radius * 2);
        pop();
    }

    drawingContext.restore();

}

/** The optional aim marker from Settings, shown in the dungeon only. */
function drawPlayerAimMarker(game) {
    const color = accessibility.aimMarker.color;
    if (!color || game.area.inTown || !game.player) return;
    const enemies = game.area.encounter ? game.area.encounter.targets(game.area.enemies) : game.area.enemies;
    drawAimMarker(game.player, game.combat.spellCaster.castOrigin(game.player), enemies ?? [], game.area.walls, color);
}
