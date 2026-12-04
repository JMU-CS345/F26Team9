import { gameSettings } from "./gameSettings.js";

for (const [key, label, value, min, max, step] of [
    ["orbBrightness", "Orb brightness", 1, 0, 2, 0.05],
    ["torchBrightness", "Torch / lantern brightness", 1, 0, 2, 0.05],
    ["ambient", "Ambient brightness", 1, 0, 2, 0.05],
    ["orbRadius", "Orb light radius multiplier", 1, 0.25, 2, 0.1],
    ["torchRadius", "Torch light radius multiplier", 1, 0.25, 2, 0.1],
    ["dungeonAmbient", "Dungeon ambient multiplier", 1, 0, 2, 0.05],
    ["townAmbient", "Town ambient multiplier", 1, 0, 2, 0.05],
    ["resolution", "Lighting resolution", 0.5, 0.25, 1, 0.125],
    ["maxLights", "Maximum lights", 32, 0, 32, 1],
    ["shadows", "Shadows (0 off / 1 on)", 1, 0, 1, 1],
    ["particles", "Particles (0 off / 1 on)", 1, 0, 1, 1],
    ["trails", "Projectile trails (0 off / 1 on)", 1, 0, 1, 1]
]) gameSettings.define(`Lighting.${key}`, label, value, min, max, step);

export function ambientColor(base, inTown, settings = gameSettings) {
    const scale = settings.get("Lighting.ambient") * settings.get(inTown ? "Lighting.townAmbient" : "Lighting.dungeonAmbient");
    return base.map(value => value * scale);
}

export function tuneLight(light, brightness, radius) {
    if (brightness === 1 && radius === 1) return light;
    return { ...light, radius: light.radius * radius, color: light.color.map(value => value * brightness) };
}
