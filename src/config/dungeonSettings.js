import { gameSettings } from "./gameSettings.js";
import { MIN_ROOMS, MAX_ROOMS } from "../world/templateGenerator.js";

// Register before DeveloperMenu loads persisted settings.
export function registerDungeonSettings(settings = gameSettings) {
    const definitions = [
        ["roomCount", "Base rooms (level 1)", 12, MIN_ROOMS, MAX_ROOMS, 1],
        ["roomGrowth", "Room multiplier / level", 1.1, 1, 2, 0.05, value => value.toFixed(3) + "x"],
        ["enemyMultiplier", "Enemy count (next floor)", 1, 0.5, 2, 0.1, value => value.toFixed(2) + "x"],
        ["roomFocus", "Camera room focus", 0.3, 0, 0.6, 0.05, value => (value * 100).toFixed(1) + "%"],
        ["sealDoors", "Seal combat doors", 1, 0, 1, 1],
        ["confineEnemies", "Enemy confinement", 1, 0, 1, 1],
        ["activeOnly", "Active room simulation only", 1, 0, 1, 1],
        ["showRooms", "Show room tiles", 0, 0, 1, 1],
        ["showMarkers", "Show spawn markers", 0, 0, 1, 1],
        ["showCorridors", "Show corridors", 0, 0, 1, 1]
    ];
    definitions.push(
        ["entranceEnabled", "Entrance cutscene", 1, 0, 1, 1],
        ["entranceSpeed", "Stair walk (px / frame)", 1.8, 0.5, 5, 0.1],
        ["entranceGateTime", "Entrance gate close (s)", 0.6, 0.1, 2, 0.1],
        ["doorDistance", "Door trigger (world px)", 45, 15, 100, 5],
        ["doorSpeed", "Door opening (s)", 0.22, 0.05, 1, 0.05],
        ["chestScale", "Chest room size (next floor)", 0.75, 0.65, 1, 0.05, value => (value * 100).toFixed(1) + "%"],
        ["cameraEase", "Camera transition easing", 0.08, 0.02, 0.3, 0.01, value => value.toFixed(3)],
        ["minimapVisible", "Player minimap", 1, 0, 1, 1],
        ["minimapSmall", "Small minimap (screen px)", 180, 100, 300, 10],
        ["minimapLarge", "Expanded minimap (screen px)", 340, 200, 600, 10],
        ["minimapDoors", "Highlight unopened doors", 1, 0, 1, 1]
    );
    definitions.forEach(([key, label, initial, min, max, step, format], priority) => {
        settings.define("Dungeon." + key, label, initial, min, max, step, {
            priority, hidden: key === "sealDoors", integer: key === "doorDistance" ? false : undefined, format: format ?? (min === 0 && max === 1 && step === 1 ? value => value ? "On" : "Off" : undefined)
        });
    });
}

registerDungeonSettings();
