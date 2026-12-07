import { drawArt } from "../rendering/spriteArt.js";
import { Enemy } from "./enemy.js";
import { gameSettings } from "../config/gameSettings.js";
import { defineSpellSettings } from "../combat/spellCaster.js";

/**
 * Minibosses: one per dungeon level, guarding the room farthest from the start.
 * A miniboss is a normal enemy type drawn twice as large, with more health and
 * damage, faster attacks, and a fixed set of the player's own spells.
 * Every miniboss defeated makes the next one tougher.
 */

// Normal enemy sprites are 25 x 25; a miniboss is drawn at twice that size.
const BASE_SIZE = 25;
export const MINIBOSS_SCALE = 2;

// The four types take turns, so the first four bosses are all different.
export const MINIBOSS_TYPES = ["skeleton", "goblin", "slime", "bat"];

export const MINIBOSS_NAMES = {
    skeleton: "Bone Knight",
    goblin: "Goblin Warchief",
    slime: "King Slime",
    bat: "Brood Bat"
};

// Glow color for each boss, [r, g, b] from 0 to 1 like the spell lights.
export const MINIBOSS_GLOW = {
    skeleton: [0.75, 0.6, 0.4],   // bone / stone
    goblin: [1.0, 0.45, 0.15],    // fire
    slime: [0.4, 0.7, 1.0],       // ice
    bat: [0.75, 0.4, 1.0]         // mind
};

// Glow color while enraged.
const ENRAGED_GLOW = [1.0, 0.25, 0.2];

// Spells each type casts, from the ones the player can learn. A boss uses its
// first spell from the start; once every type has been beaten (tier 5 and up)
// it also uses its second.
export const MINIBOSS_SPELLS = {
    skeleton: ["stone_shot", "lightning"],
    goblin: ["fire_bolt", "lightning"],
    slime: ["ice_shard", "heal_spell"],
    bat: ["mind_spike", "lightning"]
};

// How far away a boss will cast at the player, in world pixels.
const SPELL_RANGE = 240;

// Below this fraction of its health a boss is enraged and casts faster.
const ENRAGE_AT = 0.5;

// Each boss inherits attack mechanics, not the ordinary enemy's settings.
for (const type of MINIBOSS_TYPES) {
    const prefix = "Minibosses." + type;
    const define = (key, label, initial, min, max, step, priority = 10) =>
        gameSettings.define(prefix + "." + key, label, initial, min, max, step, {
            priority, integer: /\.(life|cooldown|fuse|duration|bounces|count)$/.test(key)
        });
    define("health", "Health (x tier)", 1, 0.1, 20, 0.25, 0);
    define("damage", "Attack damage (x tier)", 1, 0, 20, 0.25, 1);
    define("size", "Physical size (x)", 1, 0.5, 1.5, 0.1, 2);
    define("visualScale", "Sprite scale (x)", 1, 0.25, 3, 0.05);
    define("fireResistance", "Fire resistance", 0.2, 0, 0.9, 0.05);
    define("brightness", "Sprite brightness (x)", 1, 0, 3, 0.05, 3);
    define("spellDamage", "Spell damage (x tier)", 1, 0, 20, 0.25, 4);
    define("speed", "Movement speed (x tier)", 1, 0.25, 3, 0.25, 5);
    define("xp", "XP reward (x tier)", 1, 0, 20, 0.25, 6);
    define("gold", "Gold reward (x tier)", 1, 0, 20, 0.25, 7);
    define("spellCooldown", "Spell interval (x tier)", 1, 0.25, 3, 0.25);
    define("spellRange", "Spell cast range", SPELL_RANGE, 5, 1200, 10);
    define("enrage", "Enrage health fraction", ENRAGE_AT, 0, 1, 0.05);
    if (MINIBOSS_SPELLS[type].includes("heal_spell")) define("heal", "Heal fraction", 0.25, 0, 1, 0.05);
    const attackPrefix = "Enemies." + type + ".";
    for (const [key, def] of [...gameSettings.definitions]) {
        if (!key.startsWith(attackPrefix)) continue;
        const rest = key.slice(attackPrefix.length);
        if (!rest.includes(".")) continue;
        // A zero count means the tier's normal volley, not zero projectiles.
        if (rest === "slime.count") define(rest, "Projectile count (0 = tier)", 0, 0, 12, 1);
        else define(rest, def.label, def.initial, def.min, def.max, def.step, def.priority);
    }
    for (const id of MINIBOSS_SPELLS[type]) defineSpellSettings(prefix + ".Spells", id, true);
}

/**
 * Stats for the boss of a given tier. Tier 1 is the first boss; each boss
 * defeated raises the tier by one.
 * @param {number} tier - 1 or higher.
 * @returns {Object} {type, health, damage, spellPower, speed, attackRate, volley,
 *   spellCooldown, spells}.
 */
export function minibossStats(tier, type = MINIBOSS_TYPES[(Math.max(1, Math.floor(tier)) - 1) % MINIBOSS_TYPES.length]) {
    const t = Math.max(1, Math.floor(tier));
    return {
        type,
        health: 14 + 6 * (t - 1),
        damage: 3 + t,
        // Added to each spell's own damage, like the player's Arcane Staff.
        spellPower: 2 + t,
        speed: Math.min(1.6, 1 + 0.08 * (t - 1)),
        // Multiplies the normal attack cooldowns: lower is faster.
        attackRate: Math.max(0.4, 0.85 - 0.07 * (t - 1)),
        // Projectiles thrown at once: 2 at tier 1, one more every two tiers, at most 5.
        volley: Math.min(5, 2 + Math.floor((t - 1) / 2)),
        // Frames between spells, before enraging.
        spellCooldown: Math.max(60, 170 - 12 * (t - 1)),
        spells: MINIBOSS_SPELLS[type].slice(0, t > MINIBOSS_TYPES.length ? 2 : 1)
    };
}

/** An enlarged enemy that also casts spells at the player. */
export class Miniboss extends Enemy {
    /**
     * @param {number} x - Top-left x in world pixels.
     * @param {number} y - Top-left y in world pixels.
     * @param {Object} sprites - The normal sprites for this boss's type.
     * @param {number} tier - Difficulty tier, 1 or higher.
     * @param {function(): number} random - Random number source.
     */
    constructor(x, y, sprites = {}, tier = 1, random = Math.random, balance = null, type) {
        const stats = minibossStats(tier, type);
        super(x, y, sprites, { ...stats, random, balance });
        this.isBoss = true;
        this.balancePrefix = "Minibosses." + this.type;
        this.tier = Math.max(1, Math.floor(tier));
        this.name = MINIBOSS_NAMES[this.type];
        this.size = BASE_SIZE * MINIBOSS_SCALE;
        this.baseSize = this.size;
        this.hitbox = { x: 0, y: 0, w: this.size, h: this.size };
        this.spellPower = stats.spellPower;
        this.spells = stats.spells;
        this.spellCooldownLength = stats.spellCooldown;
        this.spellCooldown = 90; // A short grace period before the first spell.
        this.nextSpell = 0;
    }

    /** @returns {boolean} True below half health, when spells come faster. */
    get enraged() {
        return this.health < this.maxHealth * this.setting("enrage", ENRAGE_AT);
    }

    /** The heal spell restores a quarter of the boss's health. */
    heal() {
        if (this.isAlive()) {
            this.health = Math.min(this.maxHealth, this.health + Math.ceil(this.maxHealth * this.setting("heal", 0.25)));
        }
    }

    /** @returns {number[]} Current glow color, [r, g, b] from 0 to 1. */
    get glowColor() {
        return this.enraged ? ENRAGED_GLOW : MINIBOSS_GLOW[this.type];
    }

    /**
     * A pulsing light in the boss's color that lights up its room.
     * @returns {Object[]} Lights as {x, y, radius, color}; none once defeated.
     */
    getLights() {
        if (!this.isAlive()) return [];
        const pulse = 1 + 0.15 * Math.sin(Date.now() / 200);
        return [{
            x: this.x + this.size / 2,
            y: this.y + this.size / 2,
            radius: 75 * pulse,
            color: this.glowColor
        }];
    }

    /** A glowing aura on the floor under the boss, then the normal enemy drawing. */
    display(items = {}) {
        const [r, g, b] = this.glowColor.map(c => c * 255);
        const pulse = 1 + 0.1 * Math.sin(Date.now() / 200);
        const x = this.x + this.size / 2;
        const y = this.y + this.size - 4;
        push();
        noStroke();
        const w = this.size * 1.5 * pulse;
        const h = this.size * 0.65 * pulse;
        if (!drawArt("effects/boss-aura.png", 0, 0, 1, 1, x - w / 2, y - h / 2,
            w, h, 150, [r, g, b])) {
            fill(r, g, b, 40);
            ellipse(x, y, w, h);
            fill(r, g, b, 70);
            ellipse(x, y, this.size * 1.1 * pulse, this.size * 0.45 * pulse);
        }
        pop();
        super.display(items);
    }

    /**
     * Picks the next spell to cast. Heal is skipped while the boss is healthy.
     * @returns {string|null} Spell id, or null if nothing is worth casting.
     */
    chooseSpell() {
        for (let i = 0; i < this.spells.length; i++) {
            const id = this.spells[(this.nextSpell + i) % this.spells.length];
            if (id === "heal_spell" && this.health > this.maxHealth * 0.6) continue;
            this.nextSpell = (this.nextSpell + i + 1) % this.spells.length;
            return id;
        }
        return null;
    }

    /**
     * Casts a spell at the player when one is ready, the player is in range, and
     * no wall is in the way.
     * @param {Player} player - Target.
     * @param {SpellCaster} caster - The bosses' own spell caster (its effects hurt the player).
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @returns {string|null} The spell cast, if any.
     */
    updateSpells(player, caster, frameScale = 1) {
        if (!this.isAlive() || (player.stats && !player.stats.isAlive())) return null;
        const time = Number.isFinite(frameScale) ? Math.max(0, Math.min(frameScale, 3)) : 0;
        this.spellCooldown -= time;
        if (this.spellCooldown > 0) return null;

        const x = this.x + this.size / 2;
        const y = this.y + this.size / 2;
        const dx = player.x + player.size / 2 - x;
        const dy = player.y + player.size / 2 - y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1 || distance > this.setting("spellRange", SPELL_RANGE)) return null;
        const aim = [dx / distance, dy / distance];
        if (caster.walls && caster.walls.castRay(x, y, aim, distance) < distance - 2) return null;

        const id = this.chooseSpell();
        if (!id) return null;
        // The caster's own per-spell cooldowns are not used; the boss sets the pace.
        caster.cooldowns[id] = 0;
        if (!caster.cast(id, this, aim)) return null;
        this.updateDirection(dx, dy);
        this.spellCooldown = this.spellCooldownLength * this.setting("spellCooldown", 1) * (this.enraged ? 0.6 : 1);
        return id;
    }
}

/**
 * The room the boss guards: the room farthest from the start, preferring rooms
 * big enough for the boss to move around in.
 * @param {World} world - Generated level.
 * @returns {Object|null} A room from world.rooms, or null if there is only the start.
 */
export function chooseBossRoom(world) {
    if (world.roomIds) return world.rooms.find(room => room.category === "Miniboss") ?? null;
    if (world.rooms.length < 2) return null;
    const center = room => [room.x + room.w / 2, room.y + room.h / 2];
    const [sx, sy] = center(world.rooms[0]);
    const candidates = world.rooms.slice(1);
    const roomy = candidates.filter(room => room.w >= 6 && room.h >= 5);
    const pool = roomy.length ? roomy : candidates;
    let best = pool[0];
    let bestDistance = -1;
    for (const room of pool) {
        const [cx, cy] = center(room);
        const distance = Math.hypot(cx - sx, cy - sy);
        if (distance > bestDistance) {
            best = room;
            bestDistance = distance;
        }
    }
    return best;
}

/**
 * @returns {boolean} True if the point (world pixels) lies inside the room.
 */
export function inRoom(room, x, y, tileSize) {
    if (room.layout) {
        const tile = room.layout[Math.floor(y/tileSize)-room.y]?.[Math.floor(x/tileSize)-room.x];
        return tile !== undefined && ".EPCB".includes(tile);
    }
    return x >= room.x * tileSize && x < (room.x + room.w) * tileSize
        && y >= room.y * tileSize && y < (room.y + room.h) * tileSize;
}

/**
 * Creates the level's miniboss in the middle of its room.
 * @param {World} world - Generated level.
 * @param {Object} room - Room from chooseBossRoom().
 * @param {number} tileSize - Tile size in world pixels.
 * @param {Object} spritesByType - Normal enemy sprites keyed by type.
 * @param {number} tier - Difficulty tier.
 * @param {function(): number} random - Random number source.
 * @returns {Miniboss}
 */
export function spawnMiniboss(world, room, tileSize, spritesByType, tier, random = Math.random, balance = null) {
    const type = minibossStats(tier).type;
    const size = BASE_SIZE * MINIBOSS_SCALE;
    const [x,y] = room.markers?.B[0] ?? [Math.floor(room.w/2),Math.floor(room.h/2)];
    const col = room.x + x;
    const row = room.y + y;
    const boss = new Miniboss(col * tileSize - size / 2 + tileSize / 2,
        row * tileSize - size / 2 + tileSize / 2,
        (spritesByType && spritesByType[type]) || {}, tier, random, balance);
    if (world.roomIds) boss.roomId = room.id;
    return boss;
}

/**
 * The player as a target for boss spells. Spell effects hit "enemies" by
 * checking a square {x, y, size}; this gives them the player's body instead.
 * @param {Player} player - The player.
 * @returns {Object} Target with x, y, size, isAlive(), and takeDamage().
 */
export function playerAsTarget(player) {
    const inset = 6;
    return {
        get x() { return player.x + inset; },
        get y() { return player.y + inset; },
        get size() { return player.size - 2 * inset; },
        isAlive: () => !player.stats || player.stats.isAlive(),
        takeDamage: amount => player.takeDamage(amount)
    };
}

/**
 * XP and gold for defeating a boss of the given tier.
 * @param {number} tier - The boss's tier.
 * @returns {Object} {xp, gold}.
 */
export function minibossReward(tier, boss = null) {
    return { xp: Math.round((60 + 40 * tier) * (boss?.setting("xp", 1) ?? 1)),
        gold: Math.round(25 * tier * (boss?.setting("gold", 1) ?? 1)) };
}