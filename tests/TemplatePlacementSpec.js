import { ROOM_TEMPLATES } from '../src/world/roomTemplates.js';
import { orientRoom, doorAnchor, roomPlan, roomCountForLevel } from '../src/world/templateGenerator.js';
import { createRandom } from '../src/world/worldGenerator.js';

describe('Template placement helpers', () => {
    it('preserves every tile and marker through rotations and reflections', () => {
        for (const t of ROOM_TEMPLATES) for (let n=0;n<4;n++) for (const reflect of [false,true]) {
            const room = orientRoom(t,n,reflect);
            expect(room.layout.join('').split('').sort()).toEqual(t.layout.join('').split('').sort());
            expect('.EPCB'.includes(room.layout[room.focus[1]][room.focus[0]])).toBeTrue();
            expect(room.doors.length).toBe(t.doors.length);
            for (const door of room.doors) {
                expect(door.tiles.length).toBe(2);
                const [x,y] = doorAnchor({...room,x:0,y:0},door);
                expect(x<0 || y<0 || x>=room.w || y>=room.h).toBeTrue();
            }
        }
    });
    it('grows room count exponentially from the first floor and caps it', () => {
        expect([1,2,3,4,5,6].map(level => roomCountForLevel(12,1.1,level))).toEqual([12,13,15,16,18,19]);
        expect(roomCountForLevel(12,1,100)).toBe(12);
        expect(roomCountForLevel(12,2,100)).toBe(20);
        expect(roomCountForLevel(6,1,1)).toBe(8);
    });
    it('selects the default mix and boss tier deterministically', () => {
        const rooms = roomPlan(12,createRandom(42),3);
        expect(rooms.map(r=>r.id)).toEqual(roomPlan(12,createRandom(42),3).map(r=>r.id));
        expect(rooms.length).toBe(12);
        expect(rooms[0].id).toBe('R35');
        expect(rooms[11].id).toBe('R33');
    });
});
