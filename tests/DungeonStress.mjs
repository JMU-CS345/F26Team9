// Run with node tests/DungeonStress.mjs [number of seeds]. No p5 or dependencies needed.
import assert from 'node:assert/strict';
import { generateTemplateWorld, createRandom } from '../src/world/worldGenerator.js';
import { roomsSeparated, minimumNormalRooms } from '../src/world/templateGenerator.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { spawnEnemies } from '../src/entities/enemy.js';
import { chooseBossRoom, MINIBOSS_TYPES } from '../src/entities/miniboss.js';
import { shuffleBossOrder, bossArenaForTier, floorBossRoom } from '../src/world/floorBossRooms.js';
import { spawnFloorBosses } from '../src/entities/floorBoss.js';
import { createVaults } from '../src/world/vault.js';
import { spawnChests } from '../src/world/chest.js';
import { RoomEncounter, boxInRoom, allocateRoomXp } from '../src/world/roomEncounter.js';

const count=Number(process.argv[2]??1000);
const turns=[0,0,0], sizes={};
let maxArea=0, maxWidth=0,maxHeight=0,loops=0, fallback=0, enemiesTested=0,gateCycles=0,chestsTested=0;
const started=performance.now();
function reachable(world, walls=null) {
    const start=world.start[1]*world.cols+world.start[0], queue=[start], seen=new Set(queue);
    for(let i=0;i<queue.length;i++) {
        const x=queue[i]%world.cols,y=Math.floor(queue[i]/world.cols);
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const col=x+dx,row=y+dy,k=row*world.cols+col;
            if(world.isFloor(col,row)&&!seen.has(k)&&!walls?.gateBlocks(col,row)) {seen.add(k);queue.push(k);}
        }
    }
    return seen;
}
// Independently reconstruct the room graph from the carved tiles, not the
// generator's corridor list, to catch unintended physical connections.
function physicalConnections(world) {
    const seen = new Set(), edges = [];
    for (let row=0;row<world.rows;row++) for (let col=0;col<world.cols;col++) {
        const start = row*world.cols+col;
        if (!world.isFloor(col,row) || world.roomIds.get(col,row)>=0 || seen.has(start)) continue;
        const queue=[start], adjacent=new Set();
        seen.add(start);
        for (let i=0;i<queue.length;i++) {
            const x=queue[i]%world.cols,y=Math.floor(queue[i]/world.cols);
            for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                const c=x+dx,r=y+dy,k=r*world.cols+c;
                if (!world.isFloor(c,r)) continue;
                const id=world.roomIds.get(c,r);
                if (id>=0) adjacent.add(id);
                else if (!seen.has(k)) { seen.add(k); queue.push(k); }
            }
        }
        const ids=[...adjacent];
        for (let i=0;i<ids.length;i++) for (let j=i+1;j<ids.length;j++) edges.push({from:ids[i],to:ids[j]});
    }
    return edges;
}
for(let seed=0;seed<count;seed++) {
    const roomCount=8+seed%13, bossTier=seed%10+1;
    const chestCount=2+Math.floor(seed/3)%2;
    const bossArena=bossArenaForTier(shuffleBossOrder(createRandom(seed*7919)),bossTier);
    const world=generateTemplateWorld(seed,{roomCount,bossTier,bossArena,chestCount});
    assert.ok(world,`Generation failed: ${seed}`);
    assert.equal(world.rooms.length,roomCount);
    if(world.seed!==seed) fallback++;
    sizes[roomCount]=(sizes[roomCount]??0)+1;
    assert.ok(minimumNormalRooms(world.rooms,world.corridors)>=3,`Boss shortcut ${seed}`);
    assert.equal(minimumNormalRooms(world.rooms,physicalConnections(world)),3,`Physical boss shortcut or disconnection ${seed}`);
    maxArea=Math.max(maxArea,world.cols*world.rows);
    maxWidth=Math.max(maxWidth,world.cols);maxHeight=Math.max(maxHeight,world.rows);
    loops+=world.corridors.length-roomCount+1;
    for(const corridor of world.corridors) turns[corridor.turns]++;
    // A connected network of overlapping 2x2 squares guarantees full-width hallways.
    const anchorFloor=(x,y)=>world.isFloor(x,y)&&world.isFloor(x+1,y)&&world.isFloor(x,y+1)&&world.isFloor(x+1,y+1);
    const anchorStart=[world.start[0]-1,world.start[1]-1];
    assert.ok(anchorFloor(...anchorStart));
    const anchors=[anchorStart], anchorSeen=new Set([anchorStart.join(',')]);
    for(let i=0;i<anchors.length;i++) {
        const [x,y]=anchors[i];
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const next=[x+dx,y+dy], key=next.join(',');
            if(anchorFloor(...next)&&!anchorSeen.has(key)) {anchors.push(next);anchorSeen.add(key);}
        }
    }
    for(const route of world.corridors) for(let i=1;i<route.points.length;i++) {
        const [x,y]=route.points[i-1], [ex,ey]=route.points[i];
        const dx=Math.sign(ex-x),dy=Math.sign(ey-y);
        for(let k=0;k<=Math.abs(ex-x)+Math.abs(ey-y);k++) assert.ok(anchorSeen.has(`${x+k*dx},${y+k*dy}`),`Unreachable full-width corridor ${seed}`);
    }
    const open=reachable(world);
    assert.equal(open.size,world.floor.cells.filter(v=>v!==-1).length,`Disconnected floor ${seed}`);
    for(const room of world.rooms) {
        assert.ok(world.rooms.every(r=>r===room||roomsSeparated(r,room)));
        assert.equal(room.doors.filter(d=>d.used).length,world.corridors.filter(c=>c.from===room.id||c.to===room.id).length);
        for(const door of room.doors)for(const [x,y] of door.tiles) {
            assert.equal(world.isFloor(room.x+x,room.y+y),door.used);
            assert.equal(world.roomIds.get(room.x+x,room.y+y),-1);
        }
    }
    const walls=new WallCollider(world,25), random=createRandom(seed);
    const enemies=spawnEnemies(world,25,{},random,null,seed%3===0?2:1);
    const bossRoom=chooseBossRoom(world);
    const bosses=spawnFloorBosses(world,bossRoom,25,{},bossTier,random);
    const boss=bosses[0];
    assert.equal(bossRoom.templateId,floorBossRoom(bossArena).id);
    if(bossArena<=8)assert.equal(boss.type,MINIBOSS_TYPES[(bossArena-1)%4]);
    else assert.equal(bosses.length,bossArena===11?1:2);
    assert.equal(boss.tier,bossTier);
    enemies.push(...bosses);
    for(const e of enemies) {
        const box={x:e.x,y:e.y,w:e.size,h:e.size};
        assert.ok(boxInRoom(world,e.roomId,box,25));
        assert.ok(!walls.overlaps(box));
        enemiesTested++;
    }
    for(const room of world.rooms) {
        const xp=allocateRoomXp(room,enemies);
        assert.equal(enemies.filter(e=>e.roomId===room.id&&!e.isBoss).reduce((s,e)=>s+e.xpAmount,0),xp);
    }
    const used=new Set(enemies.map(e=>`${Math.floor((e.x+e.size/2)/25)},${Math.floor((e.y+e.size/2)/25)}`));
    const vaults=createVaults(world,25,walls,random,used);
    const chests=[...vaults.map(v=>v.chest),...spawnChests(world,25,random,chestCount-vaults.length,used)];
    assert.equal(vaults.length,chestCount-1);
    assert.equal(chests.length,chestCount);
    const chestRooms=chests.map(c=>world.roomIds.get(Math.floor(c.x/25),Math.floor(c.y/25)));
    assert.equal(new Set(chestRooms).size,chestCount);
    assert.ok(chestRooms.every(id=>world.rooms[id]?.category==='Treasure / utility'));
    chestsTested+=chests.length;
    const accessible=reachable(world,walls);
    for(const chest of chests) {
        const col=Math.floor(chest.x/25), row=Math.floor(chest.y/25);
        const room=world.rooms[world.roomIds.get(col,row)];
        assert.ok(room.markers.C.some(([x,y])=>room.x+x===col&&room.y+y===row));
        assert.equal(accessible.has(row*world.cols+col),!chest.rich,`Incorrect chest access ${seed}`);
        assert.ok(open.has(row*world.cols+col));
    }
    for(const room of world.rooms.filter(r=>r.category!=='Treasure / utility')) {
        const [x,y]=room.focus;
        assert.ok(accessible.has((room.y+y)*world.cols+room.x+x),`Vault blocks mandatory room ${seed}`);
    }
    for(const vault of vaults) {
        const point=vault.key||vault.lever;
        if(point)assert.ok(accessible.has(Math.floor(point.y/25)*world.cols+Math.floor(point.x/25)),`Unreachable vault puzzle ${seed}`);
        for(const plate of vault.plates)assert.ok(accessible.has(plate.row*world.cols+plate.col));
    }
    const encounter=new RoomEncounter(world,25,walls);
    for(const room of world.rooms.filter(r=>r.recommendedEnemyCount)) {
        const [x,y]=room.markers.E[0]??room.markers.B[0];
        const player={x:(room.x+x+0.5)*25-16,y:(room.y+y+0.5)*25-16,size:32,
            getHitbox(){return {x:this.x+9,y:this.y+22,w:14,h:8};}};
        assert.equal(encounter.enter(player),room);
        assert.ok(room.gates.every(g=>g.closed));
        assert.ok(encounter.targets(enemies).length>0);
        for(const e of encounter.targets(enemies))e.takeDamage(1e6,{debugKill:true});
        assert.ok(encounter.clearIfEmpty(enemies));
        assert.ok(room.gates.every(g=>!g.closed));
        assert.equal(encounter.enter(player),null);
        gateCycles++;
    }
}
console.log(JSON.stringify({floors:count,sizes,failed:0,fallback,turns,loops,maxArea,maxWidth,maxHeight,enemiesTested,gateCycles,chestsTested,seconds:((performance.now()-started)/1000).toFixed(2)},null,2));
