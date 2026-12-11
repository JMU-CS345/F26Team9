import { EXPANDED_ITEMS } from "./expandedCatalog.js";
import { buff, setBuff } from "./expandedEffects.js";
import { gameSettings } from "../config/gameSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
import { shakeScreen } from "../rendering/camera.js";
/**
 * What happens when the player presses the hotkey of a non-spell item.
 * Spells are handled by SpellCaster; everything else (potions, tools, gear) is here.
 */

// Health restored by a healing potion.
export const HEAL_POTION_AMOUNT = 40;

// Mana restored by a mana potion.
export const MANA_POTION_AMOUNT = 70;

// How long potion effects last, in 60 FPS frames.
export const SPEED_POTION_FRAMES = 900;   // 15 seconds.
export const SHIELD_POTION_FRAMES = 720;  // 12 seconds.

// Fire bomb: damage dealt to every enemy within the radius of the player.
export const BOMB_DAMAGE = 3;
export const BOMB_RADIUS = 70;

// Passive gear bonuses, active only while equipped.
export const STAFF_SPELL_POWER = 1;
export const BOOTS_SPEED_BONUS = 0.2;
// The old staff is retired; keep its ID for save migration.
gameSettings.define("Inventory.Passive equipment.bootsSpeed", "Boots speed bonus (fraction)", BOOTS_SPEED_BONUS, 0, 2, 0.01);
gameSettings.define("Inventory.Passive equipment.manaRegen", "Crystal mana regen bonus (fraction)", 0.5, 0, 3, 0.05);

const itemPrefix = "Inventory.Items.";
for(const item of EXPANDED_ITEMS) {
    const max = item.value>1 ? 500 : item.family==="ward" ? .8 : 1;
    gameSettings.define(itemPrefix+item.id+".value", "Effect strength", item.value, 0, max, item.value>1?1:.05);
}
for(const [id,amount] of Object.entries({healing_potion:HEAL_POTION_AMOUNT,mana_potion:MANA_POTION_AMOUNT,fire_bomb:BOMB_DAMAGE}))
    gameSettings.define(itemPrefix+id+".amount","Amount",amount,0,500,1);
for(const [id,duration] of Object.entries({speed_potion:SPEED_POTION_FRAMES,shield_potion:SHIELD_POTION_FRAMES,focus_potion:1200}))
    gameSettings.define(itemPrefix+id+".duration","Duration (frames)",duration,1,7200,5,{integer:true});
for(const id of ["xp_potion","fortune_potion"]) gameSettings.define(itemPrefix+id+".rooms","Combat rooms",3,1,20,1,{integer:true});
gameSettings.define(itemPrefix+"speed_potion.value","Speed bonus",.75,0,3,.05);
gameSettings.define(itemPrefix+"fire_bomb.radius","Blast radius",BOMB_RADIUS,1,500,5);
gameSettings.define(itemPrefix+"trinity_orb.interval","Fire interval (frames)",300,1,3600,5);
gameSettings.define(itemPrefix+"trinity_orb.range","Attack range",220,1,1000,5);
gameSettings.define(itemPrefix+"trinity_orb.radius","Orbit radius",30,5,100,1);
export const itemSetting = (id,key="value") => gameSettings.get(itemPrefix+id+"."+key);

/**
 * Copies gear bonuses from the inventory onto the player. Call each frame so
 * picking up or removing gear (chests, developer menu) takes effect at once.
 * @param {Player} player - Player receiving the bonuses.
 * @param {Inventory} inventory - The player's items.
 */
export function applyGear(player, inventory) {
    player.spellPower = 0;
    const equipped=id=>inventory.isEquipped(id)?itemSetting(id)??0:0;
    player.gearManaCost=equipped("arcane_ring");player.gearCooldown=equipped("enchanted_hourglass");
    player.gearAim=equipped("precision_lens");player.gearView=equipped("eagle_eye");player.gearLight=equipped("enchanted_lantern");
    player.gearLeech=equipped("vampiric_ring");player.gearXp=equipped("ancient_tome");
    player.gearEnemyAttack=equipped("cursed_hourglass");player.gearEnemySpeed=equipped("heavy_rune");
    player.gearConfusion=equipped("confusion_idol");
    inventory.goldMultiplier=1+equipped("golden_rune")+(player.fortuneRooms>0?itemSetting("fortune_potion"):0);
    player.gearDamageReduction=0;
    const health=player.stats.gearHealth??0,mana=player.stats.gearMana??0;
    player.stats.gearHealth=0;player.stats.gearMana=0;
    for(const item of EXPANDED_ITEMS)if(item.family&&inventory.isEquipped(item.id)){
        if(item.family==="pendant")player.stats.gearHealth+=itemSetting(item.id);
        if(item.family==="amulet")player.stats.gearMana+=itemSetting(item.id);
        if(item.family==="ward")player.gearDamageReduction+=itemSetting(item.id);
    }
    if(health!==player.stats.gearHealth||mana!==player.stats.gearMana)player.stats.syncBalance();
    player.equippedHat=inventory.equipment.find(id=>inventory.getItem(id)?.family==="hat")??null;
    player.stats.gearManaRegen = inventory.isEquipped("mana_charm") ? gameSettings.get("Inventory.Passive equipment.manaRegen") : 0;
    player.stats.gearManaRegen += buff(player,"energy")?.regen??0;
    player.gearSpeedBonus = inventory.isEquipped("swift_boots") ? gameSettings.get("Inventory.Passive equipment.bootsSpeed") : 0;
}

/**
 * Uses an inventory item. Consumables are only used up when they did something,
 * so drinking a healing potion at full health keeps the potion.
 * @param {string} id - Catalog item id.
 * @param {Object} context - {player, inventory, enemies, effects, onDefeat}.
 *   effects: array that visual effects are pushed to (the SpellCaster's effects).
 *   onDefeat: called with each enemy a bomb defeats.
 * @returns {Object} {used: boolean, message: string}
 */
export function useItem(id, context) {
    const { player, inventory, enemies = [], effects = null, onDefeat = null, walls = null, dungeonMap = null } = context;
    const stats = player.stats;
    if (!inventory.has(id)) return { used: false, message: "You have no " + id };

    const consume = message => {
        inventory.consume(id);
        return { used: true, message };
    };

    switch (id) {
        case "healing_potion":
            if (stats.health >= stats.maxHealth) return { used: false, message: "Already at full health" };
            stats.heal(itemSetting(id,"amount"));
            if (effects) effects.push(new PotionGlow(player, [110, 255, 140]));
            return consume("Healing Potion: +" + itemSetting(id,"amount") + " HP");
        case "mana_potion":
            if (stats.mana >= stats.maxMana) return { used: false, message: "Mana is already full" };
            stats.restoreMana(itemSetting(id,"amount"));
            if (effects) effects.push(new PotionGlow(player, [120, 160, 255]));
            return consume("Mana Potion: +" + itemSetting(id,"amount") + " MP");
        case "speed_potion":
            player.speedBoostFrames = itemSetting(id,"duration");
            player.potionSpeed = itemSetting(id);
            if (effects) effects.push(new PotionGlow(player, [255, 200, 80]));
            return consume("Speed Potion: faster for " + itemSetting(id,"duration") / 60 + "s");
        case "shield_potion":
            player.shieldFrames = itemSetting(id,"duration");
            if (effects) effects.push(new PotionGlow(player, [120, 220, 255]));
            return consume("Shield Potion: no damage for " + itemSetting(id,"duration") / 60 + "s");
        case "focus_potion":
            setBuff(player,id,{duration:itemSetting(id,"duration"),strength:itemSetting(id)});
            return consume("Focus Potion: improved aim assistance");
        case "xp_potion":
            player.xpRooms=itemSetting(id,"rooms");return consume("XP Potion: bonus XP for the next combat rooms");
        case "fortune_potion":
            player.fortuneRooms=itemSetting(id,"rooms");return consume("Fortune Potion: bonus gold for the next combat rooms");
        case "spell_of_knowledge":
            if(!dungeonMap?.revealAll) return {used:false,message:"Only works in a dungeon"};
            if(dungeonMap.knowledge) return {used:false,message:"This floor is already revealed"};
            dungeonMap.revealAll();return consume("The map of this floor has been revealed");
        case "fire_bomb": {
            const cx = player.x + player.size / 2;
            const cy = player.y + player.size / 2;
            let hits = 0;
            for (const enemy of enemies) {
                if (!enemy.isAlive() || enemy.friendly) continue;
                const ex = enemy.x + enemy.size / 2;
                const ey = enemy.y + enemy.size / 2;
                if (Math.hypot(ex - cx, ey - cy) > itemSetting(id,"radius") + enemy.size / 4) continue;
                const distance=Math.hypot(ex-cx,ey-cy);
                if (walls?.world?.roomIds && distance>0 &&
                    walls.castRay(cx,cy,[(ex-cx)/distance,(ey-cy)/distance],distance)<distance) continue;
                enemy.takeDamage(itemSetting(id,"amount"), { spell: "fire_bomb", x: cx, y: cy });
                hits++;
                if (!enemy.isAlive() && onDefeat) onDefeat(enemy);
            }
            if (effects) effects.push(new Blast(cx, cy, itemSetting(id,"radius")));
            shakeScreen(5, 18);
            return consume(hits ? "Fire Bomb hit " + hits + (hits === 1 ? " enemy" : " enemies")
                                : "Fire Bomb: nothing in range");
        }
        case "arcane_staff":
            return { used: false, message: "Equip the Arcane Staff for its passive bonus" };
        case "swift_boots":
            return { used: false, message: "Equip the Swift Boots for their passive bonus" };
        default:
            return { used: false, message: "Nothing happens" };
    }
}

/** An expanding ring of fire with a bright flash, shown when a bomb goes off. */
export class Blast {
    static DURATION = 24;

    constructor(x, y, radius) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.age = 0;
        this.done = false;
    }

    /** @param {number} frameScale - Elapsed time in 60 FPS frames. */
    update(frameScale) {
        this.age += frameScale;
        if (this.age >= Blast.DURATION) this.done = true;
    }

    /** @returns {number} 0 when it starts, 1 when it ends. */
    get progress() {
        return Math.min(1, this.age / Blast.DURATION);
    }

    getLights() {
        const strength = 1.6 * (1 - this.progress);
        return [{ x: this.x, y: this.y, radius: this.radius * 2,
                  color: [1.0 * strength, 0.55 * strength, 0.2 * strength] }];
    }

    display() {
        const t = this.progress;
        const size = this.radius * 2;
        if (drawArt("effects/fire-bomb-blast.png", Math.min(5, Math.floor(t * 6)), 0, 6, 1,
            this.x - size / 2, this.y - size / 2, size, size, 255 * (1 - t))) return;
        push();
        noFill();
        stroke(255, 160, 60, 255 * (1 - t));
        strokeWeight(3 * (1 - t) + 1);
        ellipse(this.x, this.y, this.radius * 2 * t, this.radius * 2 * t);
        noStroke();
        fill(255, 230, 150, 180 * (1 - t) * (1 - t));
        ellipse(this.x, this.y, this.radius * (1 - t), this.radius * (1 - t));
        pop();
    }
}

/** A short colored glow around the player after drinking a potion. */
export class PotionGlow {
    static DURATION = 30;

    constructor(player, color) {
        this.player = player;
        this.color = color;
        this.age = 0;
        this.done = false;
    }

    update(frameScale) {
        this.age += frameScale;
        if (this.age >= PotionGlow.DURATION) this.done = true;
    }

    get center() {
        return [this.player.x + this.player.size / 2, this.player.y + this.player.size / 2];
    }

    getLights() {
        const [x, y] = this.center;
        const fade = 1 - this.age / PotionGlow.DURATION;
        return [{ x, y, radius: 60, color: this.color.map(c => c / 255 * fade) }];
    }

    display() {
        const [x, y] = this.center;
        const t = this.age / PotionGlow.DURATION;
        const size = 16 + 24 * t;
        if (drawArt("effects/potion-pulse.png", Math.min(3, Math.floor(t * 4)), 0, 4, 1,
            x - size / 2, y - size / 2, size, size, 200 * (1 - t), this.color)) return;
        push();
        noFill();
        stroke(...this.color, 200 * (1 - t));
        strokeWeight(1);
        ellipse(x, y, 16 + 24 * t, 16 + 24 * t);
        pop();
    }
}
