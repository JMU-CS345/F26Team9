import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Inventory, ITEM_CATALOG, MAX_ITEMS } from '../src/ui/inventory.js';
import { SpellCaster, SPELL_PARAMETERS } from '../src/combat/spellCaster.js';
import { tickBuffs } from '../src/combat/expandedEffects.js';
import { Player } from '../src/entities/player.js';
import { GameSettings, gameSettings } from '../src/config/gameSettings.js';
import { beginTestInventory, restoreTestInventory, createSpellTestWorld } from '../src/world/spellTest.js';
import { rollChestLoot } from '../src/world/chest.js';
import { applyGear } from '../src/combat/itemEffects.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { SaveGame } from '../src/progression/saveGame.js';
import { EmoteWheel, EMOTES } from '../src/ui/emoteWheel.js';
import { Town } from '../src/world/town.js';
const data = {};
const storage = {getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v;}};
const inv = new Inventory(storage);
inv.startNewGame('fire_bolt');
const items = ITEM_CATALOG.filter(i=>!i.retired);
const spells = items.filter(i=>i.type==='spell');
assert.equal(items.length,69);assert.equal(spells.length,31);assert.equal(MAX_ITEMS,99);
for(const item of items)assert.ok(existsSync(new URL(`../src/assets/items/${item.id}.png`,import.meta.url)),item.id);
for(const school of ['Fire','Mind','Earth'])assert.equal(spells.filter(s=>s.school===school).length,5);
const saved = JSON.stringify(data), old=beginTestInventory(inv);
for(const i of items)assert.equal(inv.getQuantity(i.id),i.type==='spell'?1:99,i.id);
assert.equal(JSON.stringify(data),saved);
restoreTestInventory(inv,old);assert.equal(inv.getQuantity('fire_bolt'),1);assert.equal(inv.getQuantity('mana_potion'),0);
inv.setQuantity('mana_potion',200);assert.equal(inv.getQuantity('mana_potion'),99);
for(const rarity of ['brown','blue','gold'])for(let i=0;i<1000;i++){
 const result=rollChestLoot(Math.random,inv,false,rarity);
 if(result.type==='item'){const item=inv.getItem(result.id);assert.ok(!item.retired);assert.ok(!item.school||item.school==='Fire');}
}
const world=createSpellTestWorld(),walls=new WallCollider(world,25);
for(const spell of spells){
 const p=new Player(300,350);p.direction='east';p.stats.mana=1000;p.stats.health=10;
 const caster=new SpellCaster({},gameSettings);caster.walls=walls;
 assert.ok(caster.cast(spell.id,p,null,[]),spell.id);
 assert.ok(gameSettings.definitions.has(`Spells.${spell.id}.manaCost`));
 assert.ok(gameSettings.definitions.has(`Spells.${spell.id}.cooldown`));
 for(let i=0;i<600;i++){caster.update(1,650,550,[]);tickBuffs(p,1);}
 assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y),spell.id);
 if(spell.id==='heal_spell')assert.ok(Math.abs(p.stats.health-40)<.001);
}
const settings=new GameSettings({old:7});settings.define('old','Old',3,0,10,1);settings.define('new','New',4,0,10,1);
assert.deepEqual(settings.repositoryDefaults(),{old:7});settings.set('new',8);assert.deepEqual(settings.repositoryDefaults(),{old:7,new:8});
console.log('PASS 69 active item PNGs, 31 registered spells and empty-room casts, 3 school pools, 99 stack cap, isolated test inventory, 3000 loot rolls, gradual healing and sparse settings export.');

// A checkpoint stores the unmodified maximums; inventory restores gear separately.
const resumed = new Player(0,0);
resumed.stats.balance = gameSettings;
resumed.stats.applyClass('Mind');
const oldInventory = new Inventory(storage);
oldInventory.startNewGame('mind_spike');
const pendant = items.find(i=>i.family==='pendant');
const amulet = items.find(i=>i.family==='amulet');
for(const [item,slot] of [[pendant,'gear:0'],[amulet,'gear:1']]) {
 oldInventory.add(item.id);assert.ok(oldInventory.swapSlots(oldInventory.findSlot(item.id),slot));
}
const baseHp=resumed.stats.maxHealth,baseMp=resumed.stats.maxMana;
applyGear(resumed,oldInventory);
const maxHp=resumed.stats.maxHealth,maxMp=resumed.stats.maxMana;
assert.ok(maxHp>baseHp&&maxMp>baseMp);
const game=new SaveGame(storage);
game.save({stats:resumed.stats,dungeonLevel:4,bossesDefeated:3,bossOrder:[0,1,2,3]});
const checkpoint=game.load();
assert.equal(checkpoint.stats.maxHealth,baseHp);assert.equal(checkpoint.stats.maxMana,baseMp);
const testSnapshot=beginTestInventory(oldInventory);
restoreTestInventory(oldInventory,testSnapshot);
assert.deepEqual(game.load(),checkpoint);
const loadedInventory=new Inventory(storage);
SaveGame.restoreStats(resumed.stats,checkpoint);
applyGear(resumed,loadedInventory);
assert.equal(resumed.stats.maxHealth,maxHp);assert.equal(resumed.stats.maxMana,maxMp);
assert.equal(resumed.stats.health,maxHp);assert.equal(resumed.stats.mana,maxMp);
loadedInventory.setQuantity(pendant.id,0);loadedInventory.setQuantity(amulet.id,0);
applyGear(resumed,loadedInventory);
assert.equal(resumed.stats.maxHealth,baseHp);assert.equal(resumed.stats.maxMana,baseMp);
const wheel=new EmoteWheel();wheel.open();wheel.steer({w:true,d:true});assert.equal(wheel.release(),EMOTES[1]);
const town=new Town({width:30,height:30,cellSize:5,spawn:[5,5],entrance:{x:0,y:0,w:1,h:1},barrels:[[10,10]],outdoorBarrels:[[20,20],[25,5]]},new Uint8Array(36));
assert.deepEqual(town.hidingSpots,[[10,10],[20,20],[25,5]]);
console.log('PASS checkpoint gear round trip, test inventory checkpoint isolation, diagonal emote and outdoor barrels.');
