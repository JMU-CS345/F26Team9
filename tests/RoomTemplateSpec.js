import { ROOM_TEMPLATES } from '../src/world/roomTemplates.js';

describe('Approved room templates', () => {
    it('contains 40 unique rectangular tile arrays with connected walkable interiors', () => {
        expect(new Set(ROOM_TEMPLATES.map(room => room.id)).size).toBe(40);
        for (const room of ROOM_TEMPLATES) {
            expect(room.layout.length).toBe(room.height);
            expect(room.layout.every(row => row.length === room.width)).toBeTrue();
            const floor = new Set();
            room.layout.forEach((row, y) => [...row].forEach((tile, x) => {
                expect('#.ODEPCBT '.includes(tile)).toBeTrue();
                if ('.EPCB'.includes(tile)) floor.add(`${x},${y}`);
            }));
            const queue = [room.focus];
            const seen = new Set([room.focus.join(',')]);
            expect(floor.has(room.focus.join(','))).toBeTrue();
            for (let i = 0; i < queue.length; i++) {
                const [x,y] = queue[i];
                for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                    const next = [x+dx,y+dy], key = next.join(',');
                    if (floor.has(key) && !seen.has(key)) { seen.add(key); queue.push(next); }
                }
            }
            expect(seen.size).toBe(floor.size);
            for (const door of room.doors) {
                expect(door.tiles.length).toBe(2);
                for (const [x,y] of door.tiles) expect(room.layout[y][x]).toBe('D');
            }
        }
    });
});
