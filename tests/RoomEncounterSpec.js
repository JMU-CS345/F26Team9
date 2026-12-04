import { RoomEncounter, boxInRoom } from '../src/world/roomEncounter.js';
import { generateTemplateWorld } from '../src/world/worldGenerator.js';
import { spawnEnemies } from '../src/entities/enemy.js';
import { WallCollider } from '../src/world/wallCollider.js';

describe('Room encounters',()=>{
    it('activates only the entered room, and clears permanently after the last enemy',()=>{
        const world=generateTemplateWorld(12), room=world.rooms[1];
        const enemies=spawnEnemies(world,25,{},()=>0.5);
        const encounters=new RoomEncounter(world,25);
        const [x,y]=room.markers.E[0];
        const player={x:(room.x+x+0.5)*25-16,y:(room.y+y+0.5)*25-16,size:32,
            getHitbox(){return {x:this.x+9,y:this.y+22,w:14,h:8};}};
        expect(encounters.enter(player)).toBe(room);
        const targets=encounters.targets(enemies);
        expect(targets.length).toBe(room.recommendedEnemyCount);
        expect(targets.every(e=>e.roomId===room.id)).toBeTrue();
        expect(encounters.clearIfEmpty(enemies)).toBeFalse();
        for(const enemy of targets) enemy.takeDamage(1000);
        expect(encounters.clearIfEmpty(enemies)).toBeTrue();
        expect(room.state).toBe('cleared');
        expect(encounters.enter(player)).toBeNull();
    });
    it('confines ordinary wandering and special movement to owned floor',()=>{
        const world=generateTemplateWorld(45), walls=new WallCollider(world,25);
        const enemies=spawnEnemies(world,25,{},()=>0.5);
        for(const enemy of enemies) {
            const player={x:enemy.x+70,y:enemy.y,size:32,takeDamage(){}};
            for(let i=0;i<180;i++) {
                enemy.updateBatSwoop(player,world,25,walls,enemies,3);
                enemy.updateGoblinRush(player,world,25,walls,enemies,[],3);
                enemy.updateWander(world,25,walls,enemies,3);
                expect(boxInRoom(world,enemy.roomId,{x:enemy.x,y:enemy.y,w:enemy.size,h:enemy.size},25)).toBeTrue();
            }
        }
    });
});

import { LightingRenderer } from '../src/lighting/lightingRenderer.js';
describe('Combat gate lifecycle',()=>{
    it('defers sealing until inside, opens after removals and updates light blocking',()=>{
        const world=generateTemplateWorld(17), room=world.rooms[1], walls=new WallCollider(world,25);
        const encounters=new RoomEncounter(world,25,walls);
        const door=room.gates[0];
        const [gx,gy]=door.tiles[0];
        const player={x:gx*25,y:gy*25,size:32,getHitbox(){return {x:this.x+9,y:this.y+22,w:14,h:8};}};
        encounters.enter(player);
        expect(door.closed).toBeFalse();
        const [x,y]=room.markers.E[0];
        player.x=(room.x+x+0.5)*25-16;player.y=(room.y+y+0.5)*25-16;
        expect(encounters.enter(player)).toBe(room);
        expect(room.gates.every(g=>g.closed)).toBeTrue();
        expect(walls.gateBlocks(gx,gy)).toBeTrue();
        expect(LightingRenderer.blockedTiles(world,walls.gates)[gy*world.cols+gx]).toBeTrue();
        expect(encounters.clearIfEmpty([])).toBeTrue();
        expect(walls.gateBlocks(gx,gy)).toBeFalse();
        expect(LightingRenderer.blockedTiles(world,walls.gates)[gy*world.cols+gx]).toBeFalse();
        expect(encounters.enter(player)).toBeNull();
    });
});

import { allocateRoomXp } from '../src/world/roomEncounter.js';
import { Camera } from '../src/rendering/camera.js';
describe('Encounter balance and camera',()=>{
    it('distributes each room XP pool exactly at the spawn capacity',()=>{
        const world=generateTemplateWorld(57);
        const enemies=spawnEnemies(world,25,{},()=>0.5,null,2);
        for(const room of world.rooms) {
            const owned=enemies.filter(e=>e.roomId===room.id);
            expect(owned.length).toBeLessThanOrEqual(room.markers.E.length);
            const total=allocateRoomXp(room,enemies);
            expect(owned.reduce((sum,e)=>sum+e.xpAmount,0)).toBe(total);
        }
    });
    it('uses a 70/30 focus and returns toward the player after clearing',()=>{
        const camera=new Camera(3);
        camera.setView(1200,900);camera.setBounds(2000,2000);camera.snapTo(500,500);
        camera.followRoom(500,500,[600,600],0.3,1000);
        expect(camera.x).toBeCloseTo(530,5);expect(camera.y).toBeCloseTo(530,5);
        camera.followRoom(500,500,null,0.3,1000);
        expect(camera.x).toBeCloseTo(500,5);
    });
});
