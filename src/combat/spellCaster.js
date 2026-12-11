import { EXPANDED_SPELLS } from "./expandedCatalog.js";
import { ExpandedEffect, buff, setBuff } from "./expandedEffects.js";
import { gameSettings } from "../config/gameSettings.js";
import { DIRECTION_VECTORS, Projectile, LightningStrike, HealBurst, findAimTarget, steerToward } from "./spellEffects.js";

// How far in front of the caster's center a spell appears.
const CAST_OFFSET = 22;

// Health restored by the heal spell.
export const HEAL_AMOUNT = 30;

// How far lightning reaches from the caster.
const LIGHTNING_RANGE = 140;


// Numeric spell defaults; the same entries generate the developer controls.
export const SPELL_PARAMETERS = {
    fire_bolt: { damage: 1.5, speed: 7, range: 520, lightRadius: 85, manaCost: 8, cooldown: 30 },
    ice_shard: { damage: 1, speed: 8, range: 460, lightRadius: 80, manaCost: 8, cooldown: 30 },
    mind_spike: { damage: 2, speed: 9, range: 520, lightRadius: 80, manaCost: 12, cooldown: 36 },
    stone_shot: { damage: 3, speed: 5, range: 340, lightRadius: 60, manaCost: 8, cooldown: 40 },
    lightning: { damage: 2, range: LIGHTNING_RANGE, lightRadius: 100, manaCost: 15, cooldown: 60 },
    heal_spell: { heal: HEAL_AMOUNT, duration: 480, lightRadius: 60, manaCost: 20, cooldown: 1800 }
};

Object.assign(SPELL_PARAMETERS, EXPANDED_SPELLS);

export function defineSpellSettings(prefix, id, boss = false) {
    const base = SPELL_PARAMETERS[id];
    const define = (key, label, initial, min, max, step, priority) =>
        gameSettings.define(prefix + "." + id + "." + key, label, initial, min, max, step, {
            priority, integer: ["cooldown","duration","interval","count","minimum","stun"].includes(key)
        });
    if (base.damage !== undefined) define("damage", "Base damage", base.damage, 0, 500, 0.5, 0);
    if (base.speed !== undefined) {
        define("speed", "Projectile speed", base.speed, 0.5, 20, 0.5, 1);
        define("size", "Projectile size (x)", 1, 0.25, 2, 0.1, 2);
        define("spriteBrightness", "Projectile brightness (x)", 1, 0, 3, 0.05, 4);
        define("collisionRadius", "Collision radius", 0, 0, 20, 1, 8);
    }
    if (!boss) {
        if (base.damage !== undefined) {
            define("aimStrength", "Aim assist (0 = off)", 0.08, 0, 1, 0.01, 12);
            define("aimAngle", "Aim cone half-angle (degrees)", 20, 0, 60, 1, 13);
            define("aimRange", "Aim detection range (px)", Math.min(240, base.range ?? 240), 0, 600, 5, 14);
        }
        define("manaCost", "Mana cost", base.manaCost, 0, 1000, 1, 3);
        define("cooldown", "Cooldown (frames)", base.cooldown, 0, 7200, 5, 6);
    }
    if (base.range !== undefined) define("range", "Maximum range", base.range, 5, 2000, 5, 7);
    define("effectBrightness", "Effect brightness (x)", 1, 0, 3, 0.05, 5);
    define("lightScale", "Light radius (x)", 1, 0.25, 2, 0.1, 9);
    if (base.heal !== undefined && !boss) define("heal", "Healing amount", base.heal, 0, 2000, 5, 0);
    if (!boss) {
        if(EXPANDED_SPELLS[id] && base.kind!=="spread" || id==="lightning") {
            define("visualSize","Effect sprite scale",1,.25,3,.1,15);
            define("animationRate","Animation speed",1,.1,3,.1,16);
            if(base.speed===undefined)define("spriteBrightness","Effect sprite brightness",1,0,3,.05,4);
        }
        const extras = { radius:[1,500,5], angle:[1,360,1], duration:[1,7200,5], interval:[1,600,1],
            count:[1,20,1], minimum:[1,20,1], fraction:[.05,1,.05], arcHeight:[0,150,5], knockback:[-150,150,5],
            stun:[0,600,5], jumpRange:[10,600,5], dodge:[0,1,.05], targeting:[0,1,.05], strength:[0,2,.05],
            regen:[0,3,.05], reduction:[0,.95,.05], slow:[0,.95,.05], opacity:[0,1,.05] };
        for (const [key, [min,max,step]] of Object.entries(extras)) if (typeof base[key] === "number")
            define(key,key.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase()),base[key],min,max,step,11);
    }
}

function projectileStyle(tuning, caster, size = [48, 36]) {
    return { speed: tuning.speed, range: tuning.range, damage: spellDamage(tuning.damage, caster),
        size: size.map(value => value * (tuning.size ?? 1)), sizeScale: tuning.size ?? 1, lightRadius: tuning.lightRadius * (tuning.lightScale ?? 1),
        spriteBrightness: tuning.spriteBrightness ?? 1, effectBrightness: tuning.effectBrightness ?? 1,
        collisionRadius: tuning.collisionRadius ?? 0,
        aimStrength: tuning.aimStrength ?? 0, aimAngle: tuning.aimAngle ?? 20, aimRange: tuning.aimRange ?? 0 };
}

/**
 * Damage a spell deals: its base damage plus the caster's gear bonus (the Arcane Staff).
 * @param {number} base - The spell's own damage.
 * @param {Entity} caster - Entity casting the spell.
 * @returns {number} Total damage.
 */
export function spellDamage(base, caster) {
    const power = base + ((caster && caster.spellPower) || 0);
    return caster?.isBoss ? power * (caster.setting?.("spellDamage", 1) ?? 1) : power;
}

/**
 * Spell definitions keyed by inventory item id.
 * cooldown is in 60 FPS frames; manaCost is taken from the caster's stats, if it
 * has any; create() returns the new effect.
 * create() receives the walls (or null) so spells can stop where a wall is.
 */
export const SPELLS = {
    fire_bolt: {
        cooldown: SPELL_PARAMETERS.fire_bolt.cooldown,
        manaCost: SPELL_PARAMETERS.fire_bolt.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.fire_bolt) => new Projectile(x, y, dir, {
            sheet: art.fireball, compact: (art.fireCompact ?? art.compact) ? "elemental" : null, trail: art.fireTrail, ...projectileStyle(tuning, caster), lightColor: [1.0, 0.55, 0.2], sparkColor: [255, 170, 70],
            wobble: { amplitude: 3, wavelength: 220 }
        })
    },
    ice_shard: {
        cooldown: SPELL_PARAMETERS.ice_shard.cooldown,
        manaCost: SPELL_PARAMETERS.ice_shard.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.ice_shard) => new Projectile(x, y, dir, {
            sheet: art.iceball, compact: (art.iceCompact ?? art.compact) ? "elemental" : null, trail: art.iceTrail, ...projectileStyle(tuning, caster), lightColor: [0.45, 0.75, 1.0], sparkColor: [140, 200, 255],
            wobble: { amplitude: 2, wavelength: 240 }
        })
    },
    // Mind's starting spell: a fast psychic bolt that hits harder but costs more mana.
    mind_spike: {
        cooldown: SPELL_PARAMETERS.mind_spike.cooldown,
        manaCost: SPELL_PARAMETERS.mind_spike.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.mind_spike) => new Projectile(x, y, dir, {
            sheet: art.mind || art.iceball, compact: art.mind ? "mind" : (art.iceCompact ?? art.compact) ? "elemental" : null, trail: art.mindTrail,
            tint: art.mind ? null : [205, 140, 255], ...projectileStyle(tuning, caster), lightColor: [0.75, 0.45, 1.0], sparkColor: [200, 150, 255],
            wobble: { amplitude: 4, wavelength: 160 }
        })
    },
    // Earth's starting spell: a slow, heavy rock with a short reach.
    stone_shot: {
        cooldown: SPELL_PARAMETERS.stone_shot.cooldown,
        manaCost: SPELL_PARAMETERS.stone_shot.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.stone_shot) => new Projectile(x, y, dir, {
            sheet: art.stone || art.fireball, compact: art.stone ? "stone" : (art.fireCompact ?? art.compact) ? "elemental" : null, trail: art.stoneTrail,
            tint: art.stone ? null : [175, 140, 105], ...projectileStyle(tuning, caster, [40, 40]), lightColor: [0.7, 0.55, 0.35], sparkColor: [170, 140, 100]
        })
    },
    lightning: {
        cooldown: SPELL_PARAMETERS.lightning.cooldown,
        manaCost: SPELL_PARAMETERS.lightning.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.lightning) => {
            // The bolt ends at the first wall in its path.
            const reach = walls ? walls.castRay(x, y, dir, tuning.range) : tuning.range;
            return new LightningStrike(x, y, x + dir[0] * reach, y + dir[1] * reach,
                art.sparkle, spellDamage(tuning.damage, caster), tuning);
        }
    },
    heal_spell: {
        cooldown: SPELL_PARAMETERS.heal_spell.cooldown,
        manaCost: SPELL_PARAMETERS.heal_spell.manaCost,
        create: (art, x, y, dir, caster, walls, tuning = SPELL_PARAMETERS.heal_spell) => {
            // Minibosses have no stats; they heal through their own heal().
            if (caster.stats) setBuff(caster,"heal_spell",tuning);
            else if (caster.heal) caster.heal();
            return new HealBurst(caster, art.healing || art.sparkle, tuning);
        }
    }
};

// New attacks share the original projectile implementation or one sprite-based effect.
for (const [id, base] of Object.entries(EXPANDED_SPELLS)) {
    SPELLS[id] = { manaCost:base.manaCost,cooldown:base.cooldown,
        create:(art,x,y,dir,caster,walls,tuning=base)=>new ExpandedEffect(id,tuning,caster,x,y,dir,walls) };
}
for (const id of Object.keys(SPELLS)) defineSpellSettings("Spells", id);

/** Casts spells, tracks cooldowns, and owns every active spell effect. */
export class SpellCaster {
    /**
     * @param {Object} art - Sprite sheets: {fireball, iceball, sparkle}.
     */
    constructor(art, balance = null) {
        this.balance = balance;
        this.art = art;
        this.effects = [];
        this.cooldowns = {};
        this.cooldownTotals = {};

        // Walls that stop spells; set by the game once the world exists.
        this.walls = null;
    }

    /**
     * Checks whether an item id is a spell this caster knows.
     * @param {string} id - Inventory item id.
     * @returns {boolean} True if it can be cast.
     */
    knows(id) {
        return Object.prototype.hasOwnProperty.call(SPELLS, id);
    }

    /**
     * @param {string} id - Spell id.
     * @returns {number} Frames until the spell can be cast again (0 when ready).
     */
    cooldownRemaining(id) {
        return this.cooldowns[id] || 0;
    }

    tuning(id, caster) {
        const base = SPELL_PARAMETERS[id];
        const prefix = caster.isBoss ? "Minibosses." + caster.type + ".Spells." + id : "Spells." + id;
        const result = { ...base };
        // Player Cure has a long recovery; keep the legacy boss healing cooldown.
        if (caster.isBoss && id === "heal_spell") result.cooldown = 120;
        for (const key of [...Object.keys(base), "size", "spriteBrightness", "effectBrightness", "lightScale", "collisionRadius", "visualSize", "animationRate"]) {
            const value = this.balance?.get(prefix + "." + key);
            if (value !== undefined) result[key] = value;
        }
        if (!caster.isBoss && base.damage !== undefined) {
            result.aimStrength = this.balance?.get(prefix + ".aimStrength") ?? 0.08;
            result.aimAngle = this.balance?.get(prefix + ".aimAngle") ?? 20;
            result.aimRange = Math.min(result.range ?? 240, this.balance?.get(prefix + ".aimRange") ?? 240);
        }
        return result;
    }

    /**
     * Casts a spell from the caster's center in the direction it faces.
     * @param {string} id - Spell id.
     * @param {Entity} caster - Entity casting the spell.
     * @param {number[]|null} aim - Optional unit vector to cast along instead of the
     *   caster's facing (minibosses aim straight at the player).
     * @returns {boolean} True if the spell was cast; false if unknown, recharging,
     *   or the caster does not have enough mana.
     */
    cast(id, caster, aim = null, enemies = []) {
        if (!this.knows(id) || this.cooldownRemaining(id) > 0) return false;
        const tuning = this.tuning(id, caster);
        const expanded = EXPANDED_SPELLS[id];
        const offensive = tuning.damage !== undefined || expanded?.kind === "control" || expanded?.kind === "fear";
        if (!caster.isBoss && buff(caster,"invisibility") && offensive) return false;
        if (!caster.isBoss) {
            const precision=buff(caster,"precision"), bonus=(caster.gearAim??0)+(precision?.strength??0)+(buff(caster,"focus_potion")?.strength??0);
            tuning.aimStrength=Math.min(1,(tuning.aimStrength??0)+bonus);
            tuning.aimAngle=Math.min(60,(tuning.aimAngle??20)+(precision?.angle??0)+bonus*25);
            const amp=1+(buff(caster,"amplify")?.strength??0);
            if(tuning.damage!==undefined){tuning.size=(tuning.size??1)*amp;if(tuning.radius)tuning.radius*=amp;if(tuning.collisionRadius)tuning.collisionRadius*=amp;else if(amp>1)tuning.collisionRadius=3*amp;}
            tuning.cooldown*=1-Math.min(.35,caster.gearCooldown??0);
        }
        const cost = (tuning.manaCost || 0)*(1-Math.min(.4,caster.gearManaCost??0));
        if (caster.stats && !caster.stats.spendMana(cost)) return false;

        let dir = aim || DIRECTION_VECTORS[caster.direction] || DIRECTION_VECTORS.south;
        const [originX, originY] = this.castOrigin(caster);
        const closeTarget = !aim && tuning.speed && (!expanded || expanded.kind === "spread") ? findAimTarget(originX, originY, dir,
            enemies.filter(enemy => !enemy.friendly && Math.hypot(enemy.x + enemy.size / 2 - originX,
                enemy.y + enemy.size / 2 - originY) <= 35 + (enemy.size + caster.size) / 2),
            this.walls, { ...tuning, aimStrength: 1, aimAngle: 30, aimRange: 100 }) : null;
        const target = closeTarget || (!aim && tuning.aimStrength > 0 && (!expanded || ["spread","lob","chain"].includes(expanded.kind))
            ? findAimTarget(originX, originY, dir, enemies.filter(e=>!e.friendly), this.walls, tuning) : null);
        if (target) dir = steerToward(originX, originY, dir, target, closeTarget ? 1 : tuning.aimStrength);

        // Never start a spell on the far side of a wall the caster is facing.
        const offsetLimit = closeTarget ? Math.min(CAST_OFFSET, Math.hypot(closeTarget.x + closeTarget.size / 2 - originX, closeTarget.y + closeTarget.size / 2 - originY) / 2) : CAST_OFFSET;
        const offset = this.walls
            ? this.walls.castRay(originX, originY, dir, offsetLimit) : offsetLimit;
        const x = originX + dir[0] * offset;
        const y = originY + dir[1] * offset;

        if (expanded?.kind === "spread") {
            const angle=Math.atan2(dir[1],dir[0]);
            const starting={Fire:"fire_bolt",Mind:"mind_spike",Earth:"stone_shot"}[expanded.school];
            for(let i=0;i<tuning.count;i++){
                const a=angle+(tuning.count===1?0:i/(tuning.count-1)-.5)*tuning.angle*Math.PI/180;
                const pellet=SPELLS[starting].create(this.art,x,y,[Math.cos(a),Math.sin(a)],caster,this.walls,
                    {...SPELL_PARAMETERS[starting],...tuning,size:(tuning.size??1)*.6,aimStrength:0});
                pellet.spell=id;this.effects.push(pellet);
            }
            this.cooldowns[id]=this.cooldownTotals[id]=tuning.cooldown;return true;
        }
        const effect = id === "lightning" && !caster.isBoss
            ? new ExpandedEffect(id,{...tuning,kind:"zap",art:"electric"},caster,x,y,dir,this.walls)
            : SPELLS[id].create(this.art, x, y, dir, caster, this.walls, tuning);
        // Lets whatever the effect hits tell which spell it was (villagers react per spell).
        effect.spell = id;
        if (effect instanceof Projectile) {
            effect.aimTarget = target;
            if (closeTarget) effect.wobble = {amplitude:0,wavelength:1};
        }
        this.effects.push(effect);
        this.cooldowns[id] = tuning.cooldown;
        this.cooldownTotals[id] = tuning.cooldown;
        return true;
    }

    freeProjectile(id,x,y,dir,caster,damage) {
        const tuning={...this.tuning(id,caster),damage,size:.6,aimStrength:0,range:220};
        return SPELLS[id]?.create(this.art,x,y,dir,caster,this.walls,tuning);
    }

    /**
     * Where a spell starts: the caster's center, unless that point is inside or
     * past a wall. A caster's head may overlap a wall in front of it, so in that
     * case the spell starts from the furthest clear point between the caster's
     * feet (which never enter walls) and its center.
     * @param {Entity} caster - Entity casting the spell.
     * @returns {number[]} [x, y] in world pixels.
     */
    castOrigin(caster) {
        const centerX = caster.x + caster.size / 2;
        const centerY = caster.y + caster.size / 2;
        if (!this.walls || !caster.getHitbox) return [centerX, centerY];

        const feet = caster.getHitbox();
        const feetX = feet.x + feet.w / 2;
        const feetY = feet.y + feet.h / 2;
        const length = Math.hypot(centerX - feetX, centerY - feetY);
        if (length === 0) return [centerX, centerY];

        const toCenter = [(centerX - feetX) / length, (centerY - feetY) / length];
        const clear = this.walls.castRay(feetX, feetY, toCenter, length);
        return [feetX + toCenter[0] * clear, feetY + toCenter[1] * clear];
    }

    /**
     * Advances cooldowns and effects, and removes finished effects.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     * @param {number} w - Canvas width.
     * @param {number} h - Canvas height.
     */
    update(frameScale, w, h, enemies = [], onDefeat = null) {
        for (const id of Object.keys(this.cooldowns)) {
            this.cooldowns[id] = Math.max(0, this.cooldowns[id] - frameScale);
        }
        for (const effect of this.effects) {
            effect.update(frameScale, w, h, this.walls, enemies.filter(e=>!e.friendly));
            if (onDefeat && effect.defeatedEnemy) {
                onDefeat(effect.defeatedEnemy);
                effect.defeatedEnemy = null; // Never drop XP twice for one kill.
            }
            // Lightning and bombs can defeat several enemies at once.
            if (onDefeat && effect.defeatedEnemies && effect.defeatedEnemies.length) {
                for (const enemy of effect.defeatedEnemies) onDefeat(enemy);
                effect.defeatedEnemies = [];
            }
        }
        this.effects = this.effects.filter(effect => !effect.done);
    }

    /** @returns {Object[]} Lights from every active effect. */
    getLights() {
        return this.effects.flatMap(effect => effect.getLights());
    }

    /** Draws every active effect. Call after the lighting pass so effects stay bright. */
    display(view) {
        for (const effect of this.effects) effect.display(view);
    }
}
