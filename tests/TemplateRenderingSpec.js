import { World, FLOOR } from '../src/world/worldGenerator.js';
import { WorldRenderer } from '../src/world/worldRenderer.js';

describe('Large dungeon rendering cache',()=>{
    it('allocates only nonempty chunks, draws visible chunks and releases old buffers',()=>{
        const names=['createGraphics','image'];
        const saved=names.map(name=>globalThis[name]);
        const buffers=[], draws=[];
        try {
            globalThis.createGraphics=(w,h)=>{
                const buffer={w,h,pixelDensity(){},noSmooth(){},push(){},pop(){},translate(){},image(){},noStroke(){},fill(){},rect(){},remove(){this.removed=true;}};
                buffers.push(buffer);return buffer;
            };
            globalThis.image=(...args)=>draws.push(args);
            const world=new World(200,20);
            world.floor.set(3,3,FLOOR.BRICK);world.floor.set(190,3,FLOOR.BRICK);
            const renderer=new WorldRenderer({},{});
            renderer.build(world,0,0);
            expect(buffers.length).toBe(2);
            expect(buffers.every(b=>b.w<=800&&b.h<=800)).toBeTrue();
            renderer.display({left:0,right:500,top:0,bottom:500});
            expect(draws.length).toBe(1);
            renderer.build(new World(2,2),0,0);
            expect(buffers.every(b=>b.removed)).toBeTrue();
        } finally { names.forEach((name,i)=>globalThis[name]=saved[i]); }
    });
});
