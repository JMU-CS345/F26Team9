import assert from 'node:assert/strict';
import { createTutorialWorld, Tutorial, TutorialCoin } from '../src/world/tutorial.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { RoomEncounter } from '../src/world/roomEncounter.js';
import { Player, PlayerStats } from '../src/entities/player.js';
import { Inventory } from '../src/ui/inventory.js';
import { InventoryMenu } from '../src/ui/inventoryMenu.js';
import { SpellCaster } from '../src/combat/spellCaster.js';
import { applyGear, useItem } from '../src/combat/itemEffects.js';
import { gameSettings } from '../src/config/gameSettings.js';
import '../src/entities/floorBoss.js';
const t = 25;
// Verify the expanded geometry has traversable approaches and nearby torches.
{
    const world = createTutorialWorld();
    const walls = new WallCollider(world,t);
    const player = new Player(0,0);
    const clear = (x,y) => {
        player.x=(x+0.5)*t-player.size/2; player.y=(y+0.5)*t-player.size/2;
        return !walls.overlaps(player.getHitbox());
    };
    const reachable = new Set([world.start.join(',')]), queue = [world.start];
    for (let i=0;i<queue.length;i++) {
        const [x,y]=queue[i];
        for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx=x+dx, ny=y+dy, key=`${nx},${ny}`;
            if (!world.isFloor(nx,ny) || reachable.has(key)) continue;
            if (![0.25,0.5,0.75,1].every(f=>clear(x+dx*f,y+dy*f))) continue;
            reachable.add(key);queue.push([nx,ny]);
        }
    }
    for (const point of [[9,18],[17,10],[19,12],[26,12],[50,12],[79,12],[93,12]]) {
        assert.ok(reachable.has(point.join(',')),`reachable tutorial point ${point}`);
    }
    for (const [x,y] of [[5,18],[17,6],[30,8],[57,7],[60,17]]) {
        assert.ok(world.torches.some(torch=>Math.hypot(torch.col-x,torch.row-y)<=3),`torch near ${x},${y}`);
    }
    assert.equal(world.roomIds.get(15,7),-1); assert.equal(world.roomIds.get(8,16),-1);
    console.log('PASS expanded tutorial geometry, divider ownership, traversable paths and torches');
}
for (const [name, {spell}] of Object.entries(PlayerStats.CLASSES)) {
    const inv = new Inventory({getItem:()=>null,setItem:()=>{}});
    inv.startNewGame(spell);
    const p = new Player(0,0); p.stats.applyClass(name); p.stats.mana=p.stats.maxMana;
    const w = createTutorialWorld(), walls = new WallCollider(w,t), encounter = new RoomEncounter(w,t,walls);
    const tutorial = new Tutorial(w,t,walls,{},inv,p);
    assert.deepEqual(tutorial.forcefieldTiles(), [[26,10],[26,13],[27,10],[27,13],[28,10],[28,13],[29,10],[29,13],[30,10],[30,13]]);
    const place = (point) => { p.x=point[0]-p.size/2; p.y=point[1]-p.size/2; p.stop(); };
    const caster = new SpellCaster({},gameSettings); caster.walls=walls;
    const castAt = (enemy,direction,point) => {
        place(point); p.direction=direction; encounter.enter(p);
        assert.ok(encounter.targets(tutorial.enemies).includes(enemy),name+' target is active');
        assert.ok(caster.cast(spell,p,null,encounter.targets(tutorial.enemies)));
        for(let i=0;i<200&&enemy.isAlive();i++) caster.update(1,w.cols*t,w.rows*t,encounter.targets(tutorial.enemies));
        assert.ok(!enemy.isAlive(),name+' target defeated by actual spell');
        encounter.clearIfEmpty(tutorial.enemies); caster.effects=[]; caster.cooldowns={};
    };
    place(tutorial.start); assert.equal(tutorial.update(false),false); assert.equal(tutorial.stage,'move');
    assert.ok(walls.gateBlocks(20,12));
    assert.ok(!tutorial.canCast('h',false)); p.x+=10;tutorial.update(false);assert.equal(tutorial.stage,'attack');
    assert.ok(tutorial.canCast('h',false));
    // Actual projectiles from accessible approaches in both expanded pockets.
    castAt(tutorial.enemies[0], 'west', tutorial.center(9,18));
    tutorial.update(false); assert.equal(tutorial.stage,'attack');
    p.stats.mana=p.stats.maxMana;
    castAt(tutorial.enemies[1], 'north', tutorial.center(17,10));
    tutorial.update(false); assert.equal(tutorial.stage,'inventory'); assert.equal(p.stats.health,p.stats.maxHealth-30);
    assert.equal(inv.findSlot('healing_potion'),'bag:0'); assert.equal(inv.findSlot('mana_charm'),'bag:1');
    const menu=new InventoryMenu(inv,{getTextSize:()=>16}); menu.toggle();
    const move = (...keys) => keys.forEach(key=>menu.handleInput(key,tutorial.inventoryGuide));
    const space = () => menu.handleSpace(tutorial.inventoryGuide);
    assert.equal(menu.guidedSlot(tutorial.inventoryGuide),'bag:0');
    move('d'); space(); assert.equal(menu.selectedSlot,null); // cannot pick the charm first
    move('a'); space(); assert.equal(menu.selectedSlot,'bag:0');
    assert.equal(menu.guidedSlot(tutorial.inventoryGuide),'j');
    move('w'); space(); assert.equal(inv.findSlot('healing_potion'),'bag:0'); // wrong G slot
    move('d'); space(); assert.equal(inv.getAssigned('h').id,spell); // cannot replace attack
    move('d'); space(); assert.equal(inv.findSlot('healing_potion'),'j');
    assert.equal(menu.guidedSlot(tutorial.inventoryGuide),'bag:1');
    tutorial.update(true); assert.equal(tutorial.stage,'inventory');
    move('s','a'); space(); assert.equal(menu.selectedSlot,'bag:1');
    assert.equal(menu.guidedSlot(tutorial.inventoryGuide),'gear:0');
    move('d','d','d'); space(); assert.equal(inv.findSlot('mana_charm'),'bag:1'); // E2 rejected
    move('w'); space(); assert.equal(inv.findSlot('mana_charm'),'gear:0');
    assert.equal(menu.guidedSlot(tutorial.inventoryGuide),null);
    move('a'); space(); assert.equal(inv.findSlot('mana_charm'),'gear:0');
    assert.equal(inv.getAssigned('j').id,'healing_potion');assert.ok(inv.isEquipped('mana_charm'));
    tutorial.update(true);assert.equal(tutorial.stage,'close');tutorial.update(false);assert.equal(tutorial.stage,'heal');
    assert.match(tutorial.message,/J to heal/);assert.ok(!tutorial.canCast('g',false));
    assert.ok(useItem('healing_potion',{player:p,inventory:inv}).used); tutorial.potionUsed();assert.equal(p.stats.health,p.stats.maxHealth);
    assert.ok(!walls.gateBlocks(20,12));assert.ok(walls.gateBlocks(45,12));
    p.stats.mana=0;applyGear(p,inv);p.stats.update(60);assert.ok(Math.abs(p.stats.mana-PlayerStats.MANA_REGEN*60*(1+gameSettings.get("Inventory.Passive equipment.manaRegen")))<1e-8);
    p.stats.mana=p.stats.maxMana;place(tutorial.aim);tutorial.update(false);assert.equal(tutorial.stage,'aim');
    p.direction='northeast';assert.ok(!tutorial.canCast('h',false));assert.ok(tutorial.canCast('h',true));
    const previous={x:p.x,y:p.y};p.y-=60;tutorial.constrainMovement(previous);assert.equal(p.y,previous.y);
    const third=tutorial.enemies[2];castAt(third,'northeast',tutorial.aim);tutorial.update(false);assert.equal(tutorial.stage,'aim');p.stats.mana=p.stats.maxMana;castAt(tutorial.enemies[3],'southeast',tutorial.aim);tutorial.update(false);assert.equal(tutorial.stage,'map');
    tutorial.mapOpened();assert.equal(tutorial.stage,'combat');assert.ok(!walls.gateBlocks(45,12));
    place(tutorial.center(50,12));encounter.enter(p);assert.equal(encounter.activeRoom.id,2);assert.ok(walls.gateBlocks(45,12));
    assert.ok(walls.gateBlocks(63,12));tutorial.enemies[4].takeDamage(99);tutorial.update(false);assert.equal(tutorial.stage,'combat');
    tutorial.enemies[5].takeDamage(99);encounter.clearIfEmpty(tutorial.enemies);tutorial.update(false,0);
    assert.equal(tutorial.stage,'rewards');assert.ok(!walls.gateBlocks(63,12));assert.ok(walls.gateBlocks(82,12));
    tutorial.update(false,480);assert.equal(tutorial.stage,'stairs');assert.ok(!walls.gateBlocks(82,12));
    place(tutorial.exit);assert.ok(tutorial.update(false));
    const coin = new TutorialCoin(tutorial.exit[0],tutorial.exit[1],5,inv);assert.ok(coin.collect(p));assert.equal(inv.gold,5);assert.ok(!coin.collect(p));
    console.log('PASS tutorial progression, real spells, gates, inventory, regen and pickups: '+name);
}
for(const key of ['Enemies.skeleton.sword.life','Enemies.goblin.knife.life','Enemies.slime.slime.life','Minibosses.skeleton.sword.life','Minibosses.goblin.knife.life','Minibosses.slime.slime.life','Minibosses.slime.Patterns.life']) {
    assert.equal(gameSettings.definitions.get(key)?.max,7200,key);
}
console.log('PASS increased normal and miniboss projectile lifetime caps');
