import assert from "node:assert/strict";
import {generateTemplateWorld} from "../src/world/worldGenerator.js";
import {minimumNormalRooms} from "../src/world/templateGenerator.js";
import {WallCollider} from "../src/world/wallCollider.js";
import {HallwayDoors} from "../src/world/hallwayDoors.js";
import {SpecialRooms} from "../src/world/specialRooms.js";
import {DungeonMap} from "../src/ui/dungeonMap.js";
import {ClassChoice} from "../src/ui/classChoice.js";
import {Inventory} from "../src/ui/inventory.js";
import {Player} from "../src/entities/player.js";
import {Enemy} from "../src/entities/enemy.js";
import {gameSettings} from "../src/config/gameSettings.js";
import {ParodyAd} from "../src/ui/parodyAd.js";
import {Menu} from "../src/ui/menu.js";
import {GameplayControls} from "../src/ui/gameplayControls.js";
import {applyDeathPenalty} from "../src/ui/gameOver.js";
import {SpellCaster} from "../src/combat/spellCaster.js";
import {XpDrop} from "../src/world/xpDrop.js";
import {RoomEncounter} from "../src/world/roomEncounter.js";
import {itemFacts} from "../src/ui/itemInfo.js";
const storage={getItem:()=>null,setItem:()=>{}};
const inv=new Inventory(storage);
for(const spell of ["fire_bolt","mind_spike","stone_shot"]){
    inv.startNewGame(spell); assert.equal(inv.getQuantity("healing_potion"),3);
    inv.startNewGame(spell); assert.equal(inv.getQuantity("healing_potion"),3);
    for(const n of [0,1,3,8]) {inv.setQuantity("healing_potion",n); inv.restoreFirstFloorPotions(); assert.equal(inv.getQuantity("healing_potion"),3);}
}
const choice=new ClassChoice(); assert.equal(choice.handleKey(" "),"Earth");
choice.handleKey("d");assert.equal(choice.handleKey(" "),"Mind");choice.handleKey("d");assert.equal(choice.handleKey(" "),"Fire");
let fallback=0;
for(let i=0;i<300;i++){
    const world=generateTemplateWorld(i,{extended:true,bossArena:i%8+1,roomCount:8+i%13,chestCount:2+i%2});
    assert.ok(world,`seed ${i}`); if(world.seed!==i)fallback++;
    for(const c of ["Boss entrance","Dungeon exit","Abandoned camp"])assert.equal(world.rooms.filter(r=>r.category===c).length,1);
    const entrance=world.rooms.find(r=>r.category==="Boss entrance"), boss=world.rooms.find(r=>r.category==="Miniboss");
    assert.equal(boss.parentId,entrance.id);
    const approach=world.corridors.find(c=>c.from===entrance.id&&c.to===boss.id);
    assert.ok(approach);assert.equal(approach.turns,0);
    assert.ok(Math.hypot(approach.points[1][0]-approach.points[0][0],approach.points[1][1]-approach.points[0][1])>=8);assert.equal(world.rooms.find(r=>r.category==="Dungeon exit").parentId,boss.id);assert.ok(minimumNormalRooms(world.rooms,world.corridors)>=3);
    const walls=new WallCollider(world,25), doors=new HallwayDoors(world,25,walls);
    const exit=doors.doors.find(d=>d.requiresBoss);assert.equal(doors.doors.filter(d=>d.requiresBoss).length,2);assert.ok(exit.gate.closed);assert.equal(exit.bossUnlocked,false);
    doors.unlockExit();assert.ok(exit.bossUnlocked);
    const rooms=new SpecialRooms(world,25,"goblin"),player=new Player(0,0);
    const [wx,wy]=approach.cells[Math.floor(approach.cells.length/2)];
    assert.match(rooms.warningAt({getHitbox:()=>({x:wx*25,y:wy*25,w:10,h:10})}),/miniboss/);
    assert.equal(rooms.warningAt({getHitbox:()=>({x:world.start[0]*25,y:world.start[1]*25,w:10,h:10})}),null);
    const [x,y]=rooms.center(rooms.camp);player.x=x-player.size/2;player.y=y-player.size/2;
    player.stats.health=1;assert.ok(rooms.heal(player));assert.equal(player.stats.health,player.stats.maxHealth);assert.equal(rooms.heal(player),false);
    const [ex,ey]=rooms.center(rooms.exit);player.x=ex-player.size/2;player.y=ey-player.size/2;
    assert.equal(rooms.exitAt(player),null);rooms.unlocked=true;assert.equal(rooms.exitAt(player),"town");
    const map=new DungeonMap(world,25),corridor=world.corridors[0],point=corridor.cells[Math.floor(corridor.cells.length/2)];
    const [cx,cy]=point;const walker={getHitbox:()=>({x:cx*25,y:cy*25,w:10,h:10})};map.update(walker);
    assert.ok(corridor.cells.every(([a,b])=>map.seen.has(b*world.cols+a)));
    const map2=new DungeonMap(world,25);
    const nearDoor=doors.doors.find(d=>d.corridor===corridor && d.room.id===corridor.from);
    const farDoor=doors.doors.find(d=>d.corridor===corridor && d.room.id===corridor.to);
    assert.ok(nearDoor && farDoor);
    map2.visited.add(nearDoor.room.id);nearDoor.opened=true;nearDoor.gate.closed=false;
    map2.update(walker,doors);
    assert.ok(corridor.cells.every(([a,b])=>map2.seen.has(b*world.cols+a)));
    assert.ok(farDoor.gate.tiles.every(([a,b])=>map2.seen.has(b*world.cols+a)));
    assert.ok(!map2.visited.has(farDoor.room.id));
    assert.ok(!map2.revealedRooms.has(farDoor.room.id));
    farDoor.opened=true;farDoor.gate.closed=false;
    map2.update(walker,doors);
    assert.ok(map2.revealedRooms.has(farDoor.room.id));
    assert.ok(farDoor.room.floor.every(([x,y])=>map2.seen.has((farDoor.room.y+y)*world.cols+farDoor.room.x+x)));
    assert.ok(!map2.visited.has(farDoor.room.id));
}
for(let i=0;i<3;i++){
    const ad=new ParodyAd(i,null);ad.x=.95;ad.y=.05;assert.equal(ad.click(),false);assert.equal(ad.stage,1);
    ad.x=.5;ad.y=.65;assert.ok(ad.click());assert.ok(ad.done);
    const nested=new ParodyAd(i,null);nested.x=.95;nested.y=.05;nested.click();nested.x=.16;nested.y=.28;nested.click();assert.equal(nested.stage,2);nested.x=.5;nested.y=.83;assert.equal(nested.click(),false);assert.equal(nested.done,false);
    nested.y=.77;assert.equal(nested.click(),false);
    nested.y=.68;assert.ok(nested.click());
    const close=new ParodyAd(i,null);close.stage=2;close.x=.86;close.y=.28;assert.ok(close.click());
}
const skeleton=new Enemy(0,0,{}, {type:"skeleton",balance:gameSettings,random:()=>.99});skeleton.enhancedCombat=true;skeleton.throwCooldown=0;const shots=[];
skeleton.updateSkeletonAttack(new Player(100,0),shots,1);assert.equal(shots.length,gameSettings.get("Enemies.skeleton.primaryCount"));assert.ok(skeleton.throwCooldown>=gameSettings.get("Enemies.skeleton.attackMin")&&skeleton.throwCooldown<=gameSettings.get("Enemies.skeleton.attackMax"));
const bat=new Enemy(0,0,{}, {type:"bat",balance:gameSettings,random:()=>.5});bat.enhancedCombat=true;const player=new Player(100,0);
assert.equal(bat.updateBatSwoop(player,{},25,{},[],1,[]),false);assert.ok(bat.swoopCooldown>=35&&bat.swoopCooldown<=108);
const caster=new SpellCaster({},gameSettings);player.x=0;player.y=0;player.direction="east";
const target=new Enemy(40,15,{}, {type:"goblin",balance:gameSettings});assert.ok(caster.cast("stone_shot",player,null,[target]));assert.equal(caster.effects[0].aimTarget,target);
assert.equal(gameSettings.get("Spells.stone_shot.damage"),3);assert.equal(gameSettings.get("Spells.fire_bolt.damage"),1.5);
console.log(`PASS: 300 extended layouts (fallback ${fallback}); class order, potions, camp, exit, map, ads, skeleton, bat, close-range aim and damage defaults.`);

// Normal settings persistence and controls return behavior, using a minimal DOM stub.
const store={}; const canvas={style:{}};
globalThis.document={querySelectorAll:()=>[],querySelector:()=>canvas};
globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v};
const settings=new Menu();settings.toggle();settings.showTab("Settings");settings.handleInput("s");
for(let i=0;i<20;i++)settings.changeSetting(1);assert.equal(settings.brightness,150);
settings.displayBrightness();assert.equal(canvas.style.filter,"brightness(150%)");
assert.equal(new Menu().brightness,150);
for(let i=0;i<30;i++)settings.changeSetting(-1);assert.equal(settings.brightness,50);
while(settings.settings[settings.selectedSetting]!=="Gameplay Controls"&&settings.selectedSetting<settings.settings.length-1)settings.handleInput("s");assert.equal(settings.settings[settings.selectedSetting],"Gameplay Controls");assert.equal(settings.activeAction(),"controls");
const controls=new GameplayControls();controls.show(true);assert.ok(controls.handleKey("tab"));assert.ok(!controls.isOpen);
controls.show(true);assert.ok(controls.handleKey(" "));assert.ok(!controls.isOpen);
controls.show();controls.handleKey("tab");assert.ok(controls.isOpen);
for(const spell of ["fire_bolt","mind_spike","stone_shot"]) {
 inv.startNewGame(spell); const stats=new Player(0,0).stats;
 for(let n=0;n<5;n++){inv.setQuantity("healing_potion",n);applyDeathPenalty(stats,inv,1);inv.restoreFirstFloorPotions();assert.equal(inv.getQuantity("healing_potion"),3);assert.equal(inv.getAssigned("j").id,"healing_potion");}
 applyDeathPenalty(stats,inv,2);assert.equal(inv.getQuantity("healing_potion"),0);
}
console.log("PASS: settings brightness limits, CSS filter, persistence, controls reopening, repeated first-floor potion reset.");

// A crystal that acquires the player keeps pursuing even beyond its original range.
const runner=new Player(0,0), crystal=new XpDrop(runner.size/2-60,runner.size/2,5);
assert.equal(crystal.update(runner),false);assert.ok(crystal.following);
const first=crystal.x;
for(let i=0;i<80;i++){runner.x+=5;crystal.update(runner);}
assert.ok(crystal.following);assert.ok(crystal.followFrames>70);assert.ok(crystal.x>first+100);
assert.ok(Math.abs(runner.x+runner.size/2-crystal.x)>90);
for(let i=0;i<600&&!crystal.collected;i++){runner.x+=5;crystal.update(runner,1,{castRay:()=>0});}
assert.ok(crystal.collected);assert.equal(runner.stats.experience,5);assert.equal(crystal.update(runner),false);
const hidden=new XpDrop(runner.x+runner.size/2+25,runner.size/2,5);
assert.equal(hidden.update(runner,1,{castRay:()=>0}),false);assert.equal(hidden.following,false);
assert.ok(itemFacts({id:"stone_shot",type:"spell"})[1].includes("0.67s"));
console.log("PASS: opened-room discovery, straight boss approach and warning, ad confirm/close only, persistent accelerating XP pursuit, rounded cooldown text.");

// Clearing an encounter attracts all of its XP, even beyond range or behind a wall.
const xpPlayer = new Player(0,0);
const xpRooms = [{id:0,state:"active",doors:[],recommendedEnemyCount:1},
    {id:1,state:"active",doors:[],recommendedEnemyCount:1}];
const xpEncounter = new RoomEncounter({rooms:xpRooms},25);
xpEncounter.activeRoom = xpRooms[0];
const remaining = new XpDrop(900,16,7), unrelated = new XpDrop(1000,16,9);
remaining.roomId = 0; unrelated.roomId = 1;
const blocked = {castRay:()=>0};
const lastEnemy = {roomId:0,isAlive:()=>true};
const otherEnemy = {roomId:1,isAlive:()=>true};
assert.equal(xpEncounter.clearIfEmpty([lastEnemy,otherEnemy]),false);
remaining.update(xpPlayer,1,blocked,xpRooms);
assert.equal(remaining.following,false);
assert.equal(xpEncounter.clearIfEmpty([otherEnemy]),true);
remaining.update(xpPlayer,1,blocked,xpRooms);
unrelated.update(xpPlayer,1,blocked,xpRooms);
assert.equal(remaining.following,true);
assert.equal(unrelated.following,false);
assert.ok(remaining.x<900);
const late = new XpDrop(600,16,3); late.roomId=0;
for(let i=0;i<600;i++){remaining.update(xpPlayer,1,blocked,xpRooms);late.update(xpPlayer,1,blocked,xpRooms);}
assert.ok(remaining.collected && late.collected);
assert.equal(xpPlayer.stats.experience,10);
assert.equal(unrelated.collected,false);
console.log("PASS: room-clear XP attraction, distant and blocked drops, unrelated room isolation, late drops and exact collection.");
