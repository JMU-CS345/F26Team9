import { gameSettings } from "./gameSettings.js";
import { MIN_ROOMS, MAX_ROOMS } from "../world/templateGenerator.js";

// Register before DeveloperMenu loads persisted settings.
export function registerDungeonSettings(settings = gameSettings) {
    const definitions = [
        ["roomCount", "Base rooms (level 1)", 12, MIN_ROOMS, MAX_ROOMS, 1],
        ["roomGrowth", "Room multiplier / level", 1.1, 1, 2, 0.05, value => value.toFixed(2) + "x"],
        ["enemyMultiplier", "Enemy count (next floor)", 1, 0.5, 2, 0.1, value => value.toFixed(1) + "x"],
        ["roomFocus", "Camera room focus", 0.3, 0, 0.6, 0.05, value => Math.round(value * 100) + "%"],
        ["sealDoors", "Seal combat doors", 1, 0, 1, 1],
        ["confineEnemies", "Enemy confinement", 1, 0, 1, 1],
        ["activeOnly", "Active room simulation only", 1, 0, 1, 1],
        ["showRooms", "Show room tiles", 0, 0, 1, 1],
        ["showMarkers", "Show spawn markers", 0, 0, 1, 1],
        ["showCorridors", "Show corridors", 0, 0, 1, 1]
    ];
    definitions.forEach(([key, label, initial, min, max, step, format], priority) => {
        settings.define("Dungeon." + key, label, initial, min, max, step, {
            priority, format: format ?? (max === 1 ? value => value ? "On" : "Off" : undefined)
        });
    });
}

registerDungeonSettings();
