// Dependency-free simulation: node tests/MilestoneBossRegression.mjs
import assert from 'node:assert/strict';
import {generateTemplateWorld,createRandom} from '../src/world/worldGenerator.js';
import {chooseBossRoom} from '../src/entities/miniboss.js';
import {WallCollider} from '../src/world/wallCollider.js';
import {spawnFloorBosses,ARCHITECT_STAGES} from '../src/entities/floorBoss.js';
import {RoomEncounter,boxInRoom} from '../src/world/roomEncounter.js';
import {safePlacement,killAllEnemies} from '../src/config/debugSettings.js';
import {gameSettings} from '../src/config/gameSettings.js';
import {BossShot,BossHazard} from '../src/combat/bossAttacks.js';
import {EnemyProjectile} from '../src/combat/enemyProjectile.js';
import {bossArenaForTier} from '../src/world/floorBossRooms.js';

function fixture(slot,seed=42){
    const tier=slot===11?10:slot>=9?5:slot;
    const world=generateTemplateWorld(seed,{bossArena:slot,bossTier:tier,roomCount:8,extended:true});
    assert.ok(world);const room=chooseBossRoom(world),walls=new WallCollider(world,25);
    const bosses=spawnFloorBosses(world,room,25,{},tier,createRandom(seed),gameSettings);
    const enemies=[...bosses],shots=[],hazards=[];
    const p=safePlacement(world,walls,25,room,32,bosses,{x:bosses[0].x+100,y:bosses[0].y+100});
    assert.ok(p);
    const player={...p,size:32,vx:0,vy:0,damage:0,stats:{isAlive:()=>true},takeDamage(d){this.damage+=d;},getHitbox(){return {x:this.x,y:this.y,w:this.size,h:this.size};}};
    const encounter=new RoomEncounter(world,25,walls);encounter.enter(player);
    function step(time=3){
        for(const b of bosses)if(b.isAlive())b.updatePattern(player,world,walls,25,enemies,enemies,shots,hazards,{},time);
        for(const q of shots)q.update(time,walls,world,25,player);
        for(const h of hazards)h.update(time,player,walls,world,25);
        for(const arr of [shots,hazards])for(let i=arr.length-1;i>=0;i--)if(arr[i].done)arr.splice(i,1);
    }
    return {world,room,walls,bosses,enemies,player,shots,hazards,encounter,step};
}
let attacks=0;
for(const slot of [1,2,3,4,9,10,11]){
    const f=fixture(slot);
    assert.equal(f.bosses.length,slot===9||slot===10?2:1);
    for(const b of f.bosses){
        assert.ok(boxInRoom(f.world,f.room.id,b.getHitbox(),25));assert.ok(!f.walls.overlaps(b.getHitbox()));
        const stages=slot===11?[1,2,3]:[1];
        for(const stage of stages){
            if(slot===11){b.stage=stage;b.health=b.maxHealth*[1,.65,.3][stage-1];}
            else if(!b.milestone){b.phaseTwo=true;b.summoned=2;}
            for(const attack of b.availableAttacks()){
                b.resetAttack();b.attack=attack;b.wave=0;b.castSerial=1;
                f.shots.length=0;f.hazards.length=0;
                // Clear other hazards, suppress other boss scheduling during isolated pattern verification.
                const other=f.bosses.find(o=>o!==b);if(other){other.resetAttack();other.timer=99999;}
                assert.ok(b.planWave(f.player,f.world,f.walls,25,f.enemies,f.shots,f.hazards));
                b.state='WINDUP';b.timer=1;
                let fired=false,finished=false;
                for(let i=0;i<2500;i++){
                    f.step();fired ||= b.state==='ATTACK';
                    assert.ok(f.shots.filter(q=>q.owner===b).length<=b.pattern('cap',150));
                    assert.ok(f.hazards.filter(q=>q.owner===b).length<=b.pattern('hazardCap',b.pattern('bombCap',12)));
                    assert.ok(boxInRoom(f.world,f.room.id,b.getHitbox(),25));assert.ok(!f.walls.overlaps(b.getHitbox()));
                    if(b.state==='MOVE'){finished=true;break;}
                }
                assert.ok(fired&&finished,`${b.name} stage ${stage} attack ${attack}`);attacks++;
            }
        }
    }
}
for(const slot of [9,10]){
    const f=fixture(slot);const [a,b]=f.bosses;
    assert.equal(a.partner,b);assert.equal(b.partner,a);
    a.health=0;f.step();assert.ok(b.survivor);assert.equal(f.encounter.clearIfEmpty(f.enemies),false);
    b.health=0;assert.equal(f.encounter.clearIfEmpty(f.enemies),true);
}
const final=fixture(11),b=final.bosses[0];
assert.deepEqual(b.availableAttacks(),ARCHITECT_STAGES[0]);
b.takeDamage(1e6);assert.ok(b.isAlive());final.step();assert.equal(b.stage,2);
assert.deepEqual(b.availableAttacks(),ARCHITECT_STAGES[1]);
for(let i=0;i<30;i++)final.step();b.takeDamage(1e6);final.step();assert.equal(b.stage,3);
assert.deepEqual(b.availableAttacks(),ARCHITECT_STAGES[2]);
for(let i=0;i<30;i++)final.step();b.takeDamage(1e6);assert.equal(b.isAlive(),false);
const debug=fixture(11);killAllEnemies(debug.enemies,debug.encounter,()=>{});assert.equal(debug.bosses[0].isAlive(),false);
assert.equal(bossArenaForTier([0,1,2,3],5),9);assert.equal(bossArenaForTier([1,0,2,3],5),10);assert.equal(bossArenaForTier([0,1,2,3],10),11);
const clearWorld={isFloor:()=>true};const clearWalls={overlaps:()=>false};
const normal=new EnemyProjectile(100,100,1,0,'bone',1,{life:600});
const bossShot=new BossShot({type:'skeleton',artRow:0,roomId:0,isAlive:()=>true},100,100,0,{damage:1,life:600,speed:4,maxDistance:Infinity});
for(let i=0;i<75;i++){normal.update(1,clearWalls,clearWorld,25);bossShot.update(1,clearWalls,clearWorld,25);}
assert.equal(normal.done,true);assert.equal(bossShot.done,false);assert.ok(bossShot.distance>220);
const hazard=new BossHazard(b,0,0,{radius:40,warning:30,duration:20});hazard.owner={isAlive:()=>true};
let damage=0;const testPlayer={x:-10,y:-10,size:20,stats:{isAlive:()=>true},takeDamage(d){damage+=d;}};
const rayWalls={castRay:(x,y,dir,dist)=>dist};
hazard.update(29,testPlayer,rayWalls,clearWorld,25);assert.equal(damage,0);
hazard.update(2,testPlayer,rayWalls,clearWorld,25);hazard.update(2,testPlayer,rayWalls,clearWorld,25);assert.equal(damage,hazard.damage);
const terrain=fixture(11),architect=terrain.bosses[0];
const ground=safePlacement(terrain.world,terrain.walls,25,terrain.room,25,[terrain.player,architect],{x:architect.x+140,y:architect.y});
assert.ok(ground);
const construct=new BossHazard(architect,ground.x+12.5,ground.y+12.5,{solid:true,warning:2,duration:20,occupants:terrain.enemies});
const col=Math.floor(construct.x/25),row=Math.floor(construct.y/25);
construct.update(3,terrain.player,terrain.walls,terrain.world,25);
assert.equal(terrain.walls.gateBlocks(col,row),true);
construct.dispose();assert.equal(terrain.walls.gateBlocks(col,row),false);
console.log(`PASS: ${attacks} isolated attack patterns, both duos, all Architect stages, room bounds, hazard warnings and projectile range`);
