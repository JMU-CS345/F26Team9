import { ambientColor, tuneLight } from "../config/lightingSettings.js";
import { DUNGEON_AMBIENT, TOWN_AMBIENT } from "./constants.js";
import { gameSettings } from "../config/gameSettings.js";

/**
 * Lists the lights for the current frame: the light orb, every active spell, and
 * the torches that light up part of the screen. The shader takes a limited number
 * of lights, so torches come last and the closest ones are listed first.
 * Lights are kept in world pixels and converted to the screen for the lighting pass.
 * @returns {Object[]} Lights as {x, y, radius, color: [r, g, b]} in screen pixels.
 */
export function applyLightingSettings(game) {
    game.render.lighting.ambient = ambientColor(game.area.inTown ? TOWN_AMBIENT : DUNGEON_AMBIENT, game.area.inTown);
    game.render.lighting.setResolution(gameSettings.get("Lighting.resolution"));
    game.render.lighting.maxLights = gameSettings.get("Lighting.maxLights");
    game.render.lighting.maxProjectileLights = gameSettings.get("Lighting.maxProjectileLights");
    game.render.lighting.highQualityBlur = Boolean(gameSettings.get("Lighting.highQualityBlur"));
    game.render.lighting.shadowsEnabled = Boolean(gameSettings.get("Lighting.shadows"));
    game.render.lighting.particlesEnabled = Boolean(gameSettings.get("Lighting.particles"));
}

export function getLights(game) {
    const toScreen = light => {
        const [x, y] = game.render.camera.toScreen(light.x, light.y);
        return { ...light, x, y, radius: light.radius * game.render.camera.zoom };
    };
    const centerX = game.render.camera.viewWidth / 2;
    const distanceToCenter = light => (light.x - centerX) ** 2 + (light.y - height / 2) ** 2;

    const torchBrightness = gameSettings.get("Lighting.torchBrightness");
    const torchRadius = gameSettings.get("Lighting.torchRadius");
    const allTorches = game.area.torches.flatMap(torch => torch.getLights())
        .map(light => toScreen(tuneLight(light, torchBrightness, torchRadius)));
    const torchLights = allTorches.filter(light => game.render.lighting.mayReachView(light, game.render.camera.zoom))
        .sort((a, b) => distanceToCenter(a) - distanceToCenter(b));

    const orbLights = game.render.lightOrb.getLights().map(light => tuneLight(light,
        gameSettings.get("Lighting.orbBrightness"), gameSettings.get("Lighting.orbRadius")*(1+(game.player.gearLight??0))));
    return [...orbLights, ...game.combat.spellCaster.getLights(), ...game.combat.bossCaster.getLights(),
        ...game.area.floorBosses.flatMap(b=>b.getLights()),
        ...(game.area.inTown ? game.hub.villagers.flatMap(villager => villager.getLights()) : []),
        ...(game.area.inTown ? game.hub.sideQuests.getLights() : [])].map(toScreen)
        .concat(torchLights);
}
