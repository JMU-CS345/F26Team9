import { drawArt } from "../rendering/spriteArt.js";

// Tile ownership excludes potential/used doorway cells and corridors.
export function boxInRoom(world, roomId, box, tileSize) {
    if (!world.roomIds || roomId === undefined) return true;
    const left=Math.floor(box.x/tileSize), top=Math.floor(box.y/tileSize);
    const right=Math.floor((box.x+box.w-0.0001)/tileSize);
    const bottom=Math.floor((box.y+box.h-0.0001)/tileSize);
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
        if(world.roomIds.get(x,y)!==roomId) return false;
    }
    return true;
}

export function roomAtPlayer(world,player,tileSize) {
    if(!world.roomIds) return null;
    const box=player.getHitbox();
    const id=world.roomIds.get(Math.floor((box.x+box.w/2)/tileSize),Math.floor((box.y+box.h/2)/tileSize));
    return world.rooms[id] ?? null;
}

export function combatRoom(room) {
    return room && room.recommendedEnemyCount>0;
}

export class RoomEncounter {
    constructor(world,tileSize,walls=null) {
        this.world=world;
        this.tileSize=tileSize;
        this.activeRoom=null;
        this.walls=walls;
        for(const room of world.rooms) {
            room.gates=[];
            if(!combatRoom(room)) continue;
            for(const door of room.doors.filter(d=>d.used)) {
                const gate={tiles:door.tiles.map(([x,y])=>[room.x+x,room.y+y]),closed:false,
                    horizontal:door.side==='N'||door.side==='S'};
                room.gates.push(gate);
                if(walls) walls.addGate(gate);
            }
        }
    }

    // Wait until the player's entire sprite has crossed the threshold.
    enter(player,seal=true) {
        if(!seal) for(const room of this.world.rooms) for(const gate of room.gates) gate.closed=false;
        const room=roomAtPlayer(this.world,player,this.tileSize);
        // A sealed encounter stays active even if the player's feet overlap wall art.
        if (seal && this.activeRoom?.gates.some(gate=>gate.closed) && room!==this.activeRoom) {
            return this.activeRoom;
        }
        if(!combatRoom(room)||room.state==='cleared') {this.activeRoom=null;return null;}
        if(room.state==='unvisited') {
            const body={x:player.x,y:player.y,w:player.size,h:player.size};
            if(!boxInRoom(this.world,room.id,body,this.tileSize)) {this.activeRoom=null;return null;}
            room.state='active';
        }
        this.activeRoom=room;
        const body={x:player.x,y:player.y,w:player.size,h:player.size};
        if(seal && boxInRoom(this.world,room.id,body,this.tileSize)) {
            for(const gate of room.gates) gate.closed=true;
        }
        return room;
    }

    // Developer teleport is an explicit escape, not a completed encounter.
    leave() {
        if (this.activeRoom) for (const gate of this.activeRoom.gates) gate.closed = false;
        this.activeRoom = null;
    }

    targets(enemies) {
        return this.activeRoom ? enemies.filter(e=>e.roomId===this.activeRoom.id&&e.isAlive()) : [];
    }

    clearIfEmpty(enemies) {
        let clearedCurrent=false;
        for(const room of this.world.rooms) {
            if(room.state!=='active'||enemies.some(e=>e.roomId===room.id&&e.isAlive())) continue;
            room.state='cleared';
            for(const gate of room.gates) gate.closed=false;
            if(this.activeRoom===room) {this.activeRoom=null;clearedCurrent=true;}
        }
        return clearedCurrent;
    }

    displayDebug(showRooms,showMarkers,showCorridors) {
        if(!showRooms&&!showMarkers&&!showCorridors) return;
        const t=this.tileSize;
        push(); noFill(); strokeWeight(1);
        if(showCorridors) {
            stroke(80,200,220);
            for(const route of this.world.corridors) for(const [x,y] of route.cells) rect(x*t,y*t,t,t);
        }
        for(const room of this.world.rooms) {
            if(showRooms) {
                stroke(room.state==='active'?255:100,room.state==='cleared'?240:140,90);
                for(const [x,y] of room.floor) rect((room.x+x)*t,(room.y+y)*t,t,t);
                noStroke(); fill(255); textSize(10); text(room.templateId,room.x*t,room.y*t); noFill();
            }
            if(showMarkers) for(const marker of ['E','B','P','C']) {
                stroke(marker==='E'?255:90,marker==='E'?70:220,marker==='B'?255:100);
                for(const [x,y] of room.markers[marker]) rect((room.x+x)*t+4,(room.y+y)*t+4,t-8,t-8);
            }
        }
        pop();
    }

    displayGates() {
        push(); noStroke();
        for(const room of this.world.rooms) for(const gate of room.gates) {
            if(!gate.closed) continue;
            for(const [col,row] of gate.tiles) {
                const t=this.tileSize,x=col*t,y=row*t;
                if(drawArt('dungeon/vault-gates.png',gate.horizontal?0:1,0,2,1,x,y,t,t)) continue;
                fill(35,30,35); rect(x,y,t,t);
                fill(170,105,75);
                for(let i=2;i<t;i+=5) {
                    if(gate.horizontal) rect(x+i,y,2,t);
                    else rect(x,y+i,t,2);
                }
            }
        }
        pop();
    }
}

// Recover a stalled enemy only at a clear, owned candidate away from the player.
export function recoverEnemy(enemy,room,world,walls,player,enemies,tileSize,frameScale) {
    const moved=enemy.lastRoomX!==enemy.x||enemy.lastRoomY!==enemy.y;
    enemy.lastRoomX=enemy.x; enemy.lastRoomY=enemy.y;
    const distance=Math.hypot(enemy.x+enemy.size/2-player.x-player.size/2,
        enemy.y+enemy.size/2-player.y-player.size/2);
    enemy.stalledFrames=moved||distance<100 ? 0 : (enemy.stalledFrames??0)+frameScale;
    const outside=!boxInRoom(world,room.id,{x:enemy.x,y:enemy.y,w:enemy.size,h:enemy.size},tileSize);
    if(enemy.stalledFrames<600 && !(world.confineEnemies!==false&&outside)) return;
    const candidates=enemy.isBoss ? room.markers.B : room.markers.E;
    for(const [x,y] of candidates) {
        const box={x:(room.x+x+0.5)*tileSize-enemy.size/2,
            y:(room.y+y+0.5)*tileSize-enemy.size/2,w:enemy.size,h:enemy.size};
        const overlaps=other=>box.x<other.x+other.size&&box.x+box.w>other.x&&box.y<other.y+other.size&&box.y+box.h>other.y;
        if(overlaps(player)||enemies.some(e=>e!==enemy&&e.isAlive()&&overlaps(e))||
            !boxInRoom(world,room.id,box,tileSize)||walls.overlaps(box)) continue;
        enemy.x=box.x;enemy.y=box.y;enemy.wanderTarget=null;
        enemy.rushFrames=0;enemy.swoopFrames=0;enemy.stalledFrames=0;
        break;
    }
}

// Distribute integer room XP exactly, while preserving the existing boss formula.
export function allocateRoomXp(room,enemies) {
    const ordinary=enemies.filter(e=>e.roomId===room.id&&!e.isBoss);
    if(!ordinary.length) return 0;
    const total=room.category==='Large / elite' ? 55 : room.recommendedEnemyCount<=2 ? 25 : room.recommendedEnemyCount>=5 ? 45 : 38;
    ordinary.forEach((enemy,i)=>enemy.xpAmount=Math.floor(total/ordinary.length)+(i<total%ordinary.length?1:0));
    return total;
}
