import { generateTemplateLayout, roomsSeparated, key, minimumNormalRooms } from '../src/world/templateGenerator.js';
import { createRandom } from '../src/world/worldGenerator.js';

describe('Connected template generation', () => {
    it('detects shortcuts through elite rooms', () => {
        const rooms = ['Start / recovery','Open combat','Pillar / cover','Irregular','Miniboss','Large / elite']
            .map((category,id) => ({category,id}));
        const edges = [[0,1],[1,2],[2,3],[3,4],[0,5]].map(([from,to])=>({from,to}));
        expect(minimumNormalRooms(rooms,edges)).toBe(3);
        expect(minimumNormalRooms(rooms,[...edges,{from:5,to:3}])).toBe(1);
    });
    it('creates reproducible separated rooms with connected two-tile doors', () => {
        const layout=generateTemplateLayout(12,createRandom(100));
        expect(layout).toEqual(generateTemplateLayout(12,createRandom(100)));
        expect(layout.rooms.length).toBe(12);
        expect(minimumNormalRooms(layout.rooms,layout.corridors)).toBeGreaterThanOrEqual(3);
        for(const room of layout.rooms) {
            expect(room.x).toBeGreaterThan(0);
            expect(room.y).toBeGreaterThan(0);
            expect(layout.rooms.filter(r=>r!==room).every(r=>roomsSeparated(r,room))).toBeTrue();
            const paths=layout.corridors.filter(c=>c.from===room.id||c.to===room.id);
            expect(paths.length).toBe(room.doors.filter(d=>d.used).length);
        }
        const floor=new Set(layout.corridors.flatMap(c=>c.cells.map(p=>key(...p))));
        for(const room of layout.rooms) for(const [x,y] of room.floor.concat(room.doors.filter(d=>d.used).flatMap(d=>d.tiles))) floor.add(key(x+room.x,y+room.y));
        const queue=[...floor].slice(0,1), seen=new Set(queue);
        for(let i=0;i<queue.length;i++) {
            const [x,y]=queue[i].split(',').map(Number);
            for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                const k=key(x+dx,y+dy);
                if(floor.has(k)&&!seen.has(k)){seen.add(k);queue.push(k);}
            }
        }
        expect(seen.size).toBe(floor.size);
    });
});
