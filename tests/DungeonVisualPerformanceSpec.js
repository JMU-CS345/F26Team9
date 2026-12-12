import { World, FLOOR, WALL, generateTemplateWorld } from "../src/world/worldGenerator.js";
import { WallCollider } from "../src/world/wallCollider.js";
import { LightingRenderer } from "../src/lighting/lightingRenderer.js";
import { DungeonMap } from "../src/ui/dungeonMap.js";
import { HallwayDoors } from "../src/world/hallwayDoors.js";
import { loadArt } from "../src/rendering/spriteArt.js";
import { RoomEncounter } from "../src/world/roomEncounter.js";
import { Player } from "../src/entities/player.js";

describe("Dungeon visual performance follow-up", () => {
    it("indexes overlapping gates without changing their live collision behavior", () => {
        const world = new World(8,8), walls = new WallCollider(world,25);
        const door = {tiles:[[2,3]],closed:true}, seal = {tiles:[[2,3]],closed:true};
        walls.addGate(door); walls.addGate(seal);
        let unrelatedReads = 0;
        walls.addGate({tiles:[[7,7]],get closed(){ unrelatedReads++; return true; }});
        expect(walls.gateBlocks(2,3)).toBe(true);
        door.closed=false;
        expect(walls.gateBlocks(2,3)).toBe(true);
        seal.closed=false;
        expect(walls.gateBlocks(2,3)).toBe(false);
        expect(walls.gateBlocks(3,3)).toBe(false);
        expect(walls.gateBlocks(10,2)).toBe(false);
        expect(unrelatedReads).toBe(0);
    });
    it("updates one lighting image, preserving overlapping gate seals and static walls", () => {
        const world = new World(8,8);
        world.floor.set(2,3,FLOOR.BRICK);
        world.floor.set(3,3,FLOOR.BRICK);
        const a={tiles:[[2,3],[3,3]],closed:true}, b={tiles:[[2,3],[0,0]],closed:true};
        let creates=0, loads=0, uploads=0;
        const old=globalThis.createImage;
        globalThis.createImage=(w,h)=>{
            creates++;
            return {pixels:new Uint8ClampedArray(w*h*4),loadPixels(){loads++},updatePixels(){uploads++}};
        };
        try {
            const light=Object.create(LightingRenderer.prototype);
            light.setWorld(world,25,[a,b]);
            const image=light.occlusion;
            a.closed=false;
            light.updateGateTiles(world,[a,b]);
            expect(light.blocked).toEqual(LightingRenderer.blockedTiles(world,[a,b]));
            expect(image.pixels[(3*8+3)*4]).toBe(0);
            expect(image.pixels[(3*8+2)*4]).toBe(255);
            light.updateGateTiles(world,[a,b]);
            expect(uploads).toBe(2);
            b.closed=false;
            light.updateGateTiles(world,[a,b]);
            expect(light.blocked).toEqual(LightingRenderer.blockedTiles(world,[a,b]));
            expect(image.pixels[0]).toBe(255);
            expect(image.pixels[(3*8+2)*4]).toBe(0);
            expect(light.occlusion).toBe(image);
            expect(creates).toBe(1); expect(loads).toBe(1); expect(uploads).toBe(3);
        } finally { globalThis.createImage=old; }
    });
    it("centers the small map and fits the entire floor when expanded", () => {
        const world=new World(100,80), map=new DungeonMap(world,25);
        const x=10,y=20,w=160,h=140,px=83.2,py=11.8;
        const local=map.mapView(px,py,x,y,w,h);
        expect(local.ox+px*local.scale).toBeCloseTo(x+w/2,8);
        expect(local.oy+py*local.scale).toBeCloseTo(y+h/2,8);
        expect(map.mapView(1,1,x,y,w,h).scale).toBe(local.scale);
        map.expanded=true;
        const full=map.mapView(px,py,x,y,w,h);
        expect(full.ox).toBeGreaterThanOrEqual(x);
        expect(full.oy).toBeGreaterThanOrEqual(y);
        expect(full.ox+100*full.scale).toBeLessThanOrEqual(x+w);
        expect(full.oy+80*full.scale).toBeLessThanOrEqual(y+h);
        expect(map.mapView(1,1,x,y,w,h)).toEqual(full);
    });
    it("caches only discovered terrain in both map modes", () => {
        const world=new World(10,10), map=new DungeonMap(world,25);
        world.floor.set(1,1,FLOOR.BRICK); world.floor.set(8,8,FLOOR.BRICK);
        const canvases=[];
        map.makeCanvas=()=>{
            const painted=[];
            const canvas={width:10,height:10,painted,getContext:()=>({fillRect:(x,y)=>painted.push([x,y])})};
            canvases.push(canvas); return canvas;
        };
        map.reveal(1,1); map.cacheMaps(); map.cacheMaps();
        expect(canvases.length).toBe(1);
        expect(canvases[0].painted).toEqual([[1,1]]);
        map.expanded=true; map.cacheMaps(); map.cacheMaps();
        expect(canvases.length).toBe(1);
        expect(canvases[0].painted).toEqual([[1,1]]);
        expect(map.seen.size).toBe(1);
        map.reveal(8,8); map.cacheMaps();
        expect(canvases[0].painted).toEqual([[1,1],[8,8]]);
    });
    it("hides undiscovered door markers in the expanded map", () => {
        const world=new World(10,10), map=new DungeonMap(world,25);
        world.floor.set(1,1,FLOOR.BRICK); map.reveal(1,1);
        const player={getHitbox:()=>({x:25,y:25,w:10,h:10})};
        const doors={doors:[1,8].map(c=>({x:c*25,y:25,w:25,h:25,gate:{tiles:[[c,1]]}}))};
        const names=["push","pop","fill","stroke","strokeWeight","rect","noStroke","textAlign","textSize","text","LEFT","CENTER","drawingContext"];
        const previous=names.map(name=>globalThis[name]);
        const markers=[], draws=[];
        try {
            for(const name of names) globalThis[name]=()=>{};
            let gold=false;
            globalThis.fill=(...args)=>{gold=args[0]===255 && args[1]===188;};
            globalThis.rect=(...args)=>{if(gold) markers.push(args);};
            globalThis.drawingContext={save(){},beginPath(){},rect(){},clip(){},restore(){},drawImage(canvas){draws.push(canvas);}};
            map.makeCanvas=()=>({width:10,height:10,getContext:()=>({fillRect(){}})});
            map.expanded=true; map.display(player,doors,[],800,30,340,true);
            expect(markers.length).toBe(1);
            expect(draws).toEqual([map.exploredCanvas]);
            expect(map.seen.size).toBe(1);
        } finally { names.forEach((name,i)=>{globalThis[name]=previous[i];}); }
    });
    it("hides door leaves while combat bars are closed and restores them afterward", () => {
        const world=generateTemplateWorld(51), walls=new WallCollider(world,25);
        new RoomEncounter(world,25,walls);
        const doors=new HallwayDoors(world,25,walls), door=doors.doors.find(d=>d.combatGate&&!d.locked);
        doors.doors=[door]; door.progress=1; door.opened=true; door.gate.closed=false;
        const names=["push","pop","noStroke","translate","rotate","scale","loadImage","imageMode","noTint","image","CORNER"], old=names.map(n=>globalThis[n]);
        const leaf={width:24,height:8};
        let leaves=0;
        try {
            names.forEach(n=>globalThis[n]=()=>{});
            globalThis.CORNER="corner";
            globalThis.loadImage=(path,success)=>success(leaf);
            loadArt("standard/door-leaf.png");
            globalThis.image=img=>{if(img===leaf) leaves++;};
            const draw=()=>{leaves=0; doors.display({left:0,top:0,right:Infinity,bottom:Infinity}); return leaves;};
            expect(draw()).toBe(2); door.combatGate.closed=true; expect(draw()).toBe(0);
            door.combatGate.closed=false; expect(draw()).toBe(2); expect(door.progress).toBe(1);
        } finally { names.forEach((n,i)=>globalThis[n]=old[i]); }
    });
    it("adds stone trim only to existing wall geometry and preserves opening time", () => {
        const world=generateTemplateWorld(51), walls=new WallCollider(world,25);
        const doors=new HallwayDoors(world,25,walls), player=new Player(0,0);
        expect(doors.doors.some(door=>door.trim.length>0)).toBe(true);
        for(const door of doors.doors) for(const part of door.trim) {
            expect(world.walls.get(Math.floor(part.x/25),Math.floor(part.y/25))).not.toBe(WALL.NONE);
        }
        const door=doors.doors.find(d=>!d.locked), [col,row]=door.gate.tiles[0];
        player.x=col*25; player.y=row*25;
        doors.update(player,1,45,0.22);
        expect(door.progress).toBeGreaterThan(0);
        expect(door.progress).toBeLessThan(1);
        expect(walls.gateBlocks(col,row)).toBe(true);
        doors.update(player,60,45,0.22);
        expect(door.progress).toBe(1);
        expect(walls.gateBlocks(col,row)).toBe(false);
    });
});
