import { ITEM_CATALOG, MAX_ITEMS } from "../ui/inventory.js";
import { gameSettings } from "../config/gameSettings.js";
import { drawArt } from "../rendering/spriteArt.js";
import { drawItemIcon } from "../ui/itemIcons.js";

/**
 * Treasure chests: 2-3 per level. Some sit out in rooms away from the start; the
 * rest are "rich" chests locked inside vaults (see vault.js).
 * Walking up to one and pressing Space opens it once and adds its reward to the inventory.
 */

// Chests per level.
export const MIN_CHESTS = 2;
export const MAX_CHESTS = 3;

// How close (world pixels, center to center) the player must be to open a chest.
export const OPEN_RANGE = 24;

// Gold given when a chest rolls gold, or when its item cannot be carried.
export const GOLD_MIN = 15;
export const GOLD_MAX = 40;

// Extra gold in a vault chest, on top of its item.
export const VAULT_BONUS_GOLD = 25;

const POTIONS = ["healing_potion", "mana_potion", "speed_potion", "shield_potion"];
const GEAR = ["arcane_staff", "swift_boots"];
// Every spell, including the other classes' starting spells.
const WEAPON_SPELLS = ["fire_bolt", "ice_shard", "lightning", "heal_spell", "mind_spike", "stone_shot"];

/**
 * Loot table. Healing potions are listed on their own, on top of the general
 * potion roll, because they no longer come in the starting kit.
 * Rolls that would give something the player cannot use (a second copy of
 * gear or a spell they already know, or a 10th potion) turn into gold instead.
 */
export const LOOT_TABLE = [
    { kind: "gold", weight: 25 },
    { kind: "item", ids: ["healing_potion"], weight: 20 },
    { kind: "item", ids: POTIONS, weight: 20 },
    { kind: "item", ids: ["fire_bomb"], weight: 15 },
    { kind: "gear", ids: GEAR, weight: 10 },
    { kind: "gear", ids: WEAPON_SPELLS, weight: 10 }
];

const chestPrefix = "Drops & objects.";
const lootLabels = ["Gold", "Healing potion", "Any potion", "Fire bomb", "Equipment", "Spell"];
gameSettings.define(chestPrefix + "chestSize", "Chest size", 20, 10, 40, 2, { priority: 1, integer: false });
gameSettings.define(chestPrefix + "chestRange", "Chest interaction distance", OPEN_RANGE, 8, 120, 2, { integer: false });
gameSettings.define(chestPrefix + "goldMin", "Chest gold minimum", GOLD_MIN, 0, 5000, 5);
gameSettings.define(chestPrefix + "goldMax", "Chest gold maximum", GOLD_MAX, 0, 5000, 5);
gameSettings.define(chestPrefix + "vaultGold", "Vault bonus gold", VAULT_BONUS_GOLD, 0, 5000, 5);
LOOT_TABLE.forEach((entry, i) => gameSettings.define(chestPrefix + "Loot weights." + i,
    lootLabels[i] + " weight", entry.weight, 0, 100, 5));
const chestSetting = key => gameSettings.get(chestPrefix + key);

/**
 * Picks a chest's reward.
 * @param {function(): number} random - Random number source in [0, 1).
 * @param {Inventory} inventory - Used to skip gear and spells already owned.
 * @param {boolean} rich - Vault chests never roll plain gold; they always hold an item.
 * @returns {Object} {type: "gold", amount} or {type: "item", id}.
 */
const rarityNames=["brown","blue","gold"];
const rewardTypes=["gold","potion","tool","spell","gear"];
const categoryWeights=[[15,30,10,30,15],[0,15,5,45,35],[0,0,0,45,55]];
const qualityWeights=[[75,23,2,0],[15,50,30,5],[0,10,50,40]];
for(let i=0;i<rarityNames.length;i++){
    const name=rarityNames[i],prefix=chestPrefix+"Chest rarity."+name+".";
    gameSettings.define(prefix+"spawn","Normal spawn weight",[65,27,8][i],0,100,1);
    gameSettings.define(prefix+"vault","Vault spawn weight",[15,60,25][i],0,100,1);
    rewardTypes.forEach((type,j)=>gameSettings.define(prefix+"Reward."+type,type+" weight",categoryWeights[i][j],0,100,1));
    qualityWeights[i].forEach((value,j)=>gameSettings.define(prefix+"Quality."+j,["Common","Uncommon","Rare","Legendary"][j]+" weight",value,0,100,1));
}
gameSettings.define(chestPrefix+"Chest rarity.classWeight","Class spell weight multiplier",4,1,20,.5);
function weighted(entries,random){
    const sum=entries.reduce((total,e)=>total+e.weight,0);
    if(sum<=0)return null;
    let value=random()*sum;
    for(const entry of entries){if(value<entry.weight)return entry;value-=entry.weight;}
    return entries.findLast(e=>e.weight>0);
}
export function chooseChestRarity(rich=false,random=Math.random){
    return weighted(rarityNames.map(name=>({name,weight:chestSetting("Chest rarity."+name+"."+(rich?"vault":"spawn"))})),random)?.name??"brown";
}
export function rollChestLoot(random, inventory, rich = false, rarity = rich?"blue":"brown") {
    const min=Math.min(chestSetting("goldMin"),chestSetting("goldMax")),max=Math.max(chestSetting("goldMin"),chestSetting("goldMax"));
    const gold=()=>({type:"gold",amount:min+Math.floor(random()*(max-min+1))});
    const prefix="Chest rarity."+rarity+".";
    const eligible=ITEM_CATALOG.filter(item=>!item.retired&&(!item.school||!inventory.school||item.school===inventory.school)&&
        (["gear","spell"].includes(item.type)?!inventory.has(item.id):inventory.getQuantity(item.id)<MAX_ITEMS));
    const itemsFor=type=>eligible.filter(item=>item.type===type&&chestSetting(prefix+"Quality."+item.rarity)>0);
    const categories=rewardTypes.filter(type=>type==="gold"?!rich:itemsFor(type).length>0).map(type=>({type,weight:chestSetting(prefix+"Reward."+type)}));
    const category=weighted(categories,random)?.type;
    if(!category||category==="gold")return gold();
    const pool=itemsFor(category);
    const qualities=[0,1,2,3].filter(r=>pool.some(item=>item.rarity===r)).map(r=>({r,weight:chestSetting(prefix+"Quality."+r)}));
    const quality=weighted(qualities,random)?.r;
    const item=weighted(pool.filter(item=>item.rarity===quality).map(item=>({item,weight:item.school&&item.school===inventory.school?chestSetting("Chest rarity.classWeight"):1})),random)?.item;
    return item?{type:"item",id:item.id}:gold();
}

/** A chest on the dungeon floor. Model plus drawing; it holds no p5 state. */
export class Chest {
    /**
     * @param {number} x - Center x in world pixels.
     * @param {number} y - Center y in world pixels.
     * @param {boolean} rich - True for a vault chest: always an item, plus bonus gold.
     */
    constructor(x, y, rich = false, random = Math.random) {
        this.x = x;
        this.y = y;
        this.rich = rich;
        this.rarity=chooseChestRarity(rich,random);
        this.opened = false;
        this.reward = null;
        this.openAge = 0; // Frames since opening, for the lid and reward animation.
    }

    /**
     * @param {Player} player - The player.
     * @returns {boolean} True if the player is close enough to open the chest.
     */
    isNear(player) {
        const cx = player.x + player.size / 2;
        // Use the player's feet, which is where they stand on the floor.
        const cy = player.y + player.size * 0.8;
        return Math.hypot(this.x - cx, this.y - cy) <= chestSetting("chestRange");
    }

    /**
     * Opens the chest and gives its reward. A chest can only be opened once.
     * @param {Inventory} inventory - Receives the reward.
     * @param {function(): number} random - Random number source.
     * @returns {Object|null} The reward ({type, id} or {type, amount}, plus a
     *   name for display), or null if the chest was already open.
     */
    open(inventory, random = Math.random, floor = null) {
        if (this.opened) return null;
        this.opened = true;
        let reward = rollChestLoot(random, inventory, this.rich, this.rarity);
        const missingClass=ITEM_CATALOG.filter(item=>item.school===inventory.school&&item.type==="spell"&&item.rarity<2&&!inventory.has(item.id));
        if(floor===2&&this.rarity!=="gold"&&inventory.school&&!inventory.ownedItems().some(item=>item.school===inventory.school&&item.type==="spell"&&item.rarity!==3&&!['fire_bolt','mind_spike','stone_shot'].includes(item.id))&&missingClass.length){
            reward={type:"item",id:missingClass[Math.floor(random()*missingClass.length)].id};
        }
        if (reward.type === "item" && inventory.add(reward.id)) {
            reward.name = inventory.getItem(reward.id).name;
            reward.item = inventory.getItem(reward.id);
        } else {
            if (reward.type !== "gold") {
                reward.type = "gold";
                reward.amount = Math.min(chestSetting("goldMin"), chestSetting("goldMax"));
            }
            inventory.addGold(reward.amount);
            reward.name = reward.amount + " gold";
        }
        if (this.rich) {
            const bonus = chestSetting("vaultGold");
            inventory.addGold(bonus);
            reward.bonusGold = bonus;
            reward.name += " + " + bonus + " gold";
        }
        this.reward = reward;
        return reward;
    }

    /** @param {number} frameScale - Elapsed time in 60 FPS frames. */
    update(frameScale) {
        if (this.opened) this.openAge += frameScale;
    }

    get size() { return chestSetting("chestSize") * (1+.2*Math.max(0,rarityNames.indexOf(this.rarity))); }

    /** Draws a 16 x 12 pixel-art chest; open chests show an empty, dark inside. */
    display() {
        if (drawArt(this.rarity==="brown"?"dungeon/chest.png":`dungeon/chest-${this.rarity}.png`, this.opened ? 1 : 0, 0, 2, 1,
            Math.round(this.x - this.size / 2), Math.round(this.y - this.size / 2), this.size, this.size)) return;
        const left = Math.round(this.x - 8);
        const top = Math.round(this.y - 6);
        push();
        noStroke();
        translate(this.x, this.y);
        scale(this.size / 20);
        translate(-this.x, -this.y);
        // Shadow.
        fill(0, 0, 0, 90);
        rect(left, top + 11, 16, 2);
        // Body.
        fill(110, 66, 34);
        rect(left, top + 4, 16, 8);
        fill(142, 88, 46);
        rect(left + 1, top + 5, 14, 2);
        // Metal bands.
        fill(196, 162, 70);
        rect(left + 2, top + 4, 2, 8);
        rect(left + 12, top + 4, 2, 8);
        if (this.opened) {
            // Lid tipped back and a dark, empty inside.
            fill(62, 34, 18);
            rect(left + 1, top + 2, 14, 3);
            fill(110, 66, 34);
            rect(left, top - 2, 16, 4);
            fill(196, 162, 70);
            rect(left + 2, top - 2, 2, 4);
            rect(left + 12, top - 2, 2, 4);
        } else {
            // Closed lid and lock.
            fill(128, 78, 40);
            rect(left, top, 16, 5);
            fill(160, 102, 56);
            rect(left + 1, top + 1, 14, 1);
            fill(196, 162, 70);
            rect(left + 2, top, 2, 5);
            rect(left + 12, top, 2, 5);
            fill(240, 214, 110);
            rect(left + 7, top + 4, 2, 3);
        }
        pop();
    }

    /**
     * Drawn after the lighting pass so it stays visible in the dark: a twinkle on
     * closed chests, and the reward's icon floating up from a chest just opened.
     */
    displayOverlay() {
        push();
        noStroke();
        if (!this.opened) {
            translate(this.x, this.y);
            scale(this.size / 20);
            translate(-this.x, -this.y);
            const t = (typeof millis === "function" ? millis() : 0) / 1000 + this.x * 0.01;
            const glint = (Math.sin(t * 3) + 1) / 2;
            if (drawArt("effects/glint.png", Math.floor(t * 6) % 3, 0, 3, 1,
                Math.round(this.x + 2), Math.round(this.y - 9), 5, 5, 60 + 160 * glint)) {
                pop();
                return;
            }
            fill(255, 240, 170, 60 + 160 * glint);
            rect(Math.round(this.x + 4), Math.round(this.y - 6), 1, 1);
            fill(255, 240, 170, 200 * glint);
            rect(Math.round(this.x + 3), Math.round(this.y - 7), 3, 1);
            rect(Math.round(this.x + 4), Math.round(this.y - 8), 1, 3);
        } else if (this.reward && this.openAge < 70) {
            const rise = Math.min(1, this.openAge / 30);
            const alpha = 255 * Math.min(1, (70 - this.openAge) / 20);
            const y = this.y - this.size / 2 - rise * 12;
            if (this.reward.item) {
                drawItemIcon(this.reward.item, this.x - 8, y - 8, 16, alpha);
            } else if (!drawArt("pickups/gold-coin.png", 0, 0, 1, 1, this.x - 4, y - 4, 8, 8, alpha)) {
                fill(235, 190, 60, alpha);
                rect(this.x - 4, y - 4, 8, 8, 1);
                fill(255, alpha);
                textAlign(CENTER, CENTER);
                textSize(6);
                text("$", this.x, y);
            }
        }
        pop();
    }
}

/**
 * Template floors place one ordinary chest per unlocked treasure room.
 * Legacy floors retain random placement outside the starting room.
 * @param {World} world - Generated level.
 * @param {number} tileSize - World pixels per tile.
 * @param {function(): number} random - Random number source.
 * @param {number|null} count - How many; null picks 2-3 at random.
 * @param {Set<string>} used - "col,row" tiles already holding plates, keys, or levers.
 * @returns {Chest[]} The chests, at tile centers.
 */
export function spawnChests(world, tileSize, random = Math.random, count = null, used = new Set()) {
    const randomInt = (min, max) => min + Math.min(max - min, Math.floor(random() * (max - min + 1)));
    if (world.roomIds) {
        const locked = new Set(world.vaults.map(vault => vault.templateRoomId));
        const rooms = world.rooms.filter(room => room.category === "Treasure / utility" && !locked.has(room.id));
        const chests = [];
        for (const room of rooms) {
            if (count !== null && chests.length >= count) break;
            for (const [x, y] of room.markers.C) {
                const col = room.x + x, row = room.y + y;
                const key = `${col},${row}`;
                if (used.has(key) || world.roomIds.get(col, row) !== room.id) continue;
                used.add(key);
                chests.push(new Chest((col + 0.5) * tileSize, (row + 0.5) * tileSize,false,random));
                break;
            }
        }
        return chests;
    }
    // Prefer rooms the player has to explore; fall back to the start room in tiny levels.
    let rooms = world.rooms.slice(1);
    if (rooms.length === 0) rooms = world.rooms.slice();

    // Shuffle so the chosen rooms differ every run.
    for (let i = rooms.length - 1; i > 0; i--) {
        const j = randomInt(0, i);
        [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    }

    const target = count ?? randomInt(MIN_CHESTS, MAX_CHESTS);
    const chests = [];
    const taken = used;
    for (let i = 0; chests.length < target && rooms.length > 0; i++) {
        // With fewer rooms than chests, rooms are reused.
        const room = rooms[i % rooms.length];
        const tiles = [];
        for (let row = room.y + 1; row < room.y + room.h - 1; row++) {
            for (let col = room.x + 1; col < room.x + room.w - 1; col++) {
                const key = col + "," + row;
                const isStart = world.start && world.start[0] === col && world.start[1] === row;
                if (world.isFloor(col, row) && !taken.has(key) && !isStart) tiles.push([col, row]);
            }
        }
        if (tiles.length === 0) {
            if (i >= rooms.length * 2) break; // No room has space left.
            continue;
        }
        const marked = room.markers?.C.map(([x,y])=>[x+room.x,y+room.y])
            .filter(([x,y])=>tiles.some(([c,r])=>x===c&&y===r));
        const choices = marked?.length ? marked : tiles;
        const [col, row] = choices[randomInt(0, choices.length - 1)];
        taken.add(col + "," + row);
        // Keep the tiles next to a chest free too, so nothing else crowds it.
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) taken.add((col + dc) + "," + (row + dr));
        chests.push(new Chest((col + 0.5) * tileSize, (row + 0.5) * tileSize,false,random));
    }
    return chests;
}
