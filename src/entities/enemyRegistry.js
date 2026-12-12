import { gameSettings } from "../config/gameSettings.js";

// Four enemy types, each with eight directional rows.
export const ENEMY_REGISTRY = {};
export const ENEMY_TYPES = [];

// Add a registry entry when introducing an enemy; the menu is generated from
// these definitions. New combat mechanics still belong in the enemy class.
export function registerEnemy(type, spriteRow, liftedFrame = false, attacks = []) {
    if (ENEMY_REGISTRY[type]) return;
    ENEMY_TYPES.push(type);
    ENEMY_REGISTRY[type] = { spriteRow, liftedFrame, attacks };
    const prefix = "Enemies." + type;
    const define = (key, label, initial, min, max, step, priority = 10) =>
        gameSettings.define(prefix + "." + key, label, initial, min, max, step, {
            priority, integer: /(^|\.)(xp|life|cooldown|fuse|duration|bounces|count|directionTime)$/.test(key)
        });
    define("health", "Max health", 2, 0.1, 1000, 1, 0);
    define("damage", "Base damage", 1, 0, 500, 1, 1);
    define("fireResistance", "Fire resistance", 0.2, 0, 0.9, 0.05);
    const interval = {goblin:[78,126],skeleton:[144,216],bat:[132,216],slime:[96,168]}[type];
    if (interval) {
        define("attackMin", "Minimum attack interval (frames)", interval[0], 1, 1800, 1);
        define("attackMax", "Maximum attack interval (frames)", interval[1], 1, 1800, 1);
        define("secondaryChance", "Secondary attack chance", 0.35, 0, 1, 0.05);
        define("visualScale", "Sprite scale (x)", 1, 0.25, 3, 0.05);
    }
    if (type === "bat") {
        define("firstWaitMin", "First swoop min wait (frames)", 36, 0, 600, 1);
        define("firstWaitMax", "First swoop max wait (frames)", 108, 0, 600, 1);
        define("echo.count", "Sonic projectile count", 2, 1, 12, 1);
        define("echo.speed", "Sonic speed", 5, 0.5, 15, 0.5);
        define("echo.damage", "Sonic damage (x base)", 1, 0, 20, 0.25);
        define("echo.size", "Sonic sprite size", 16, 8, 40, 1);
        define("echo.radius", "Sonic collision radius", 3, 1, 25, 1);
        define("echo.spread", "Sonic spread (rad)", 0.35, 0, 2, 0.05);
        define("echo.knockback", "Sonic knockback speed", 5, 0, 20, 0.5);
        define("echo.disruption", "Sonic movement disruption (frames)", 60, 0, 300, 5);
        define("echo.control", "Movement control during disruption", 0.25, 0, 1, 0.05);
        define("echo.sway", "Sonic sideways sway", 1.4, 0, 5, 0.1);
        define("swoop.knockback", "Swoop knockback speed", 7, 0, 20, 0.5);
        define("swoop.flankWait", "Max flank preparation (frames)", 180, 0, 300, 5);
    }
    if (type === "goblin" || type === "skeleton") {
        define("burstCount", "Consecutive shots", type === "goblin" ? 3 : 5, 1, 12, 1);
        define("burstSpacing", "Burst spacing (frames)", type === "goblin" ? 9 : 11, 1, 120, 1);
        if(type === "skeleton") define("primaryCount", "Spread volley count", 3, 1, 12, 1);
        else define("rushBombCount", "Bombs per rush", 2, 1, 5, 1);
    }
    if (type === "slime") define("radialCount", "Radial shot count", 6, 2, 12, 1);
    define("size", "Physical size", 25, 12, 40, 1, 2);
    define("brightness", "Sprite brightness (x)", 1, 0, 3, 0.05, 3);
    define("speed", "Movement speed (x)", 1, 0.25, 3, 0.25, 4);
    define("xp", "XP reward", 20, 0, 2000, 5, 5);
    define("movement.turnRate", "Turn rate (degrees/frame)", 8, 1, 30, 0.5);
    define("movement.directionTime", "Direction interval (frames)", 40, 10, 180, 5);
    define("movement.spacing", "Preferred spacing (px)",
        { skeleton: 120, goblin: 85, slime: 65, bat: 100 }[type] ?? 85, 20, 250, 5);
    for (const attack of attacks) {
        if (["sword", "knife", "slime"].includes(attack)) {
            const slime = attack === "slime";
            define(attack + ".damage", "Damage (x base)", 1, 0, 20, 0.25, 0);
            define(attack + ".speed", "Projectile speed", slime ? 2.6 : 4, 0.5, 12, 0.5, 1);
            define(attack + ".size", "Projectile size", 16, 8, 40, 2, 2);
            define(attack + ".radius", "Projectile collision radius", slime ? 4 : 3, 1, 25, 1);
            define(attack + ".brightness", "Projectile brightness (x)", 1, 0, 3, 0.05, 3);
            define(attack + ".life", "Lifetime (frames)", slime ? 200 : 80, 5, 7200, 5);
            define(attack + ".cooldown", slime ? "Hop pause (frames)" : "Cooldown (frames)", slime ? 45 : attack === "sword" ? 120 : 150, 5, 1800, 5);
            define(attack + ".range", slime ? "Attack range (0 = unlimited)" : "Attack range", slime ? 0 : 220, slime ? 0 : 5, 1200, 10);
            if (attack === "sword") define("sword.spinRate", "Bone spin (degrees/frame)", 18, 0, 90, 1);
            if (slime) {
                define("slime.bounces", "Bounce count", 2, 0, 6, 1);
                define("slime.count", "Projectile count", 2, 1, 6, 1);
                define("slime.spread", "Projectile spread (rad)", 0.9, 0, 1.8, 0.1);
            }
        } else if (attack === "bomb") {
            define("bomb.damage", "Bomb damage (x base)", 1, 0, 20, 0.25, 0);
            define("bomb.size", "Bomb sprite size", 20, 10, 40, 2, 1);
            define("bomb.brightness", "Bomb brightness (x)", 1, 0, 3, 0.05, 2);
            define("bomb.radius", "Explosion radius", 50, 10, 100, 5);
            define("bomb.fuse", "Fuse (frames)", 120, 5, 1200, 15);
            define("bomb.fireRadius", "Fire radius (px)", 45, 10, 120, 5);
            define("bomb.fireDamage", "Fire damage (x base)", 0.5, 0, 5, 0.1);
            define("bomb.fireInterval", "Fire tick interval (seconds)", 0.5, 0.1, 2, 0.1);
            define("bomb.fireDuration", "Fire duration (seconds)", 2, 0, 8, 0.25);
        } else if (attack === "rush") {
            define("rush.approachDistance", "Bomb drop distance (px)", 42, 25, 100, 1);
            define("rush.duration", "Maximum approach (frames)", 60, 10, 180, 5);
            define("rush.speed", "Rush speed", 5, 1, 10, 0.5);
            define("rush.range", "Rush activation range", 180, 35, 400, 10);
            define("rush.cooldown", "Rush cooldown (frames)", 300, 15, 1800, 15);
        } else if (attack === "swoop") {
            define("swoop.speed", "Swoop speed", 8, 2, 16, 0.5);
            define("swoop.duration", "Base swoop duration (frames)", 25, 5, 45, 5);
            define("swoop.range", "Swoop range", 200, 25, 400, 10);
            define("swoop.cooldown", "Swoop cooldown (frames)", 180, 15, 1800, 15);
            define("swoop.distance", "Maximum dash distance (px)", 240, 40, 480, 5);
            define("swoop.overshoot", "Distance past player (px)", 45, 0, 100, 5);
            define("swoop.trailLength", "Echo offset (px)", 18, 0, 30, 1);
            define("swoop.trailSize", "Echo size (px)", 20, 5, 40, 1);
            define("swoop.trailOpacity", "Echo opacity", 0.7, 0, 1, 0.05);
        }
    }
}
registerEnemy("skeleton", 0, false, ["sword"]);
registerEnemy("goblin", 1, false, ["knife", "bomb", "rush"]);
registerEnemy("slime", 2, true, ["slime"]);
registerEnemy("bat", 3, true, ["swoop"]);
export const SPRITE_SIZE = 25;
