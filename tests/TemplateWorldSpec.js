import { generateTemplateWorld } from '../src/world/worldGenerator.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { createVaults } from '../src/world/vault.js';

describe('Template worlds',()=>{
    it('carves exact rooms, leaves unused doors solid and places existing vaults',()=>{
        const world=generateTemplateWorld(42);
        const walls=new WallCollider(world,25);
        expect(world.rooms.length).toBe(12);
        expect(world.vaults.length).toBe(1);
        for(const room of world.rooms){
            for(const [x,y] of room.floor) expect(world.roomIds.get(room.x+x,room.y+y)).toBe(room.id);
            for(const door of room.doors) for(const [x,y] of door.tiles){
                expect(world.isFloor(room.x+x,room.y+y)).toBe(door.used);
                expect(world.roomIds.get(room.x+x,room.y+y)).toBe(-1);
            }
        }
        const vaults=createVaults(world,25,walls,()=>0.5);
        for(const vault of vaults) {
            expect(world.isFloor(Math.floor(vault.chest.x/25),Math.floor(vault.chest.y/25))).toBeTrue();
            expect(walls.gateBlocks(...vault.gate.tiles[0])).toBeTrue();
            vault.openGate();
            expect(walls.gateBlocks(...vault.gate.tiles[0])).toBeFalse();
        }
    });
});

import { spawnEnemies } from '../src/entities/enemy.js';
import { chooseBossRoom, spawnMiniboss, inRoom } from '../src/entities/miniboss.js';

describe('Template entity spawning',()=>{
    it('uses actual floor markers and keeps the special rooms free of ordinary enemies',()=>{
        for(let tier=1;tier<=4;tier++) {
            const world=generateTemplateWorld(tier,{bossTier:tier});
            const walls=new WallCollider(world,25);
            const enemies=spawnEnemies(world,25,{},()=>0.5);
            expect(enemies.length).toBe(world.rooms.filter(r=>r.category!=="Miniboss").reduce((sum,r)=>sum+r.recommendedEnemyCount,0));
            for(const e of enemies) {
                expect(world.roomIds.get(Math.floor((e.x+e.size/2)/25),Math.floor((e.y+e.size/2)/25))).toBe(e.roomId);
                expect(walls.overlaps({x:e.x,y:e.y,w:e.size,h:e.size})).toBeFalse();
            }
            const room=chooseBossRoom(world);
            const boss=spawnMiniboss(world,room,25,{},tier,()=>0.5);
            expect(inRoom(room,boss.x+boss.size/2,boss.y+boss.size/2,25)).toBeTrue();
            expect(walls.overlaps({x:boss.x,y:boss.y,w:boss.size,h:boss.size})).toBeFalse();
        }
    });
});

import { spawnChests } from '../src/world/chest.js';
import { createRandom } from '../src/world/worldGenerator.js';

describe('Dedicated chest rooms', () => {
    it('places one chest in every treasure room and none in combat rooms', () => {
        for (const roomCount of [8, 12, 20]) for (const chestCount of [2, 3]) {
            const world = generateTemplateWorld(42, {roomCount, chestCount});
            const walls = new WallCollider(world, 25);
            const used = new Set();
            const vaults = createVaults(world, 25, walls, createRandom(42), used);
            const chests = [...vaults.map(v => v.chest),
                ...spawnChests(world, 25, createRandom(42), chestCount - vaults.length, used)];
            expect(vaults.length).toBe(chestCount - 1);
            expect(chests.length).toBe(chestCount);
            const ids = chests.map(c => world.roomIds.get(Math.floor(c.x / 25), Math.floor(c.y / 25)));
            expect(new Set(ids).size).toBe(chestCount);
            expect(ids.every(id => world.rooms[id]?.category === 'Treasure / utility')).toBeTrue();
        }
    });
});
