import { ROOM_TEMPLATES } from './roomTemplates.js';

export const DIRECTIONS = { N: [0,-1], E: [1,0], S: [0,1], W: [-1,0] };
export const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
export const key = (x, y) => `${x},${y}`;
export const isRoomFloor = tile => typeof tile === 'string' && '.EPCB'.includes(tile);
const pick = (items, random) => items[Math.floor(random() * items.length)];

// Transform the actual tiles, then rebuild all coordinate-based metadata.
export function orientRoom(template, turns = 0, reflect = false) {
    let layout = template.layout.map(row => [...row]);
    let [fx, fy] = template.focus;
    if (reflect) {
        fx = layout[0].length - 1 - fx;
        layout = layout.map(row => row.reverse());
    }
    for (let i = 0; i < turns; i++) {
        const height = layout.length;
        layout = layout[0].map((_, x) => layout.map(row => row[x]).reverse());
        [fx, fy] = [height - 1 - fy, fx];
    }
    const h = layout.length, w = layout[0].length;
    const doors = [], markers = { E: [], P: [], C: [], B: [], T: [] };
    const floor = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const tile = layout[y][x];
        if (isRoomFloor(tile)) floor.push([x,y]);
        if (markers[tile]) markers[tile].push([x,y]);
        if (tile !== 'D') continue;
        const side = y === 0 ? 'N' : y === h-1 ? 'S' : x === 0 ? 'W' : 'E';
        let door = doors.find(d => d.side === side);
        if (!door) { door = { side, tiles: [], used: false }; doors.push(door); }
        door.tiles.push([x,y]);
    }
    return { templateId: template.id, category: template.category, name: template.name,
        recommendedEnemyCount: template.recommendedEnemyCount, composition: template.composition,
        layout: layout.map(row => row.join('')), w, h, focus: [fx,fy], doors, markers, floor };
}

// Door anchors refer to the top-left cell of a 2x2 square just outside the room.
export function doorAnchor(room, door) {
    const [x,y] = door.tiles[0];
    return [room.x+x+(door.side==='W'?-2:door.side==='E'?1:0),
        room.y+y+(door.side==='N'?-2:door.side==='S'?1:0)];
}

export const MIN_ROOMS = 8, MAX_ROOMS = 20;
const REQUIRED_NORMAL_ROOMS = 3;
const normalRoom = room => ['Open combat', 'Pillar / cover', 'Irregular', 'Divided / tactical'].includes(room.category);

export function roomCountForLevel(base, multiplier, level) {
    return Math.max(MIN_ROOMS, Math.min(MAX_ROOMS, Math.round(base * multiplier ** Math.max(0, level - 1))));
}

export function roomPlan(count, random, bossTier = 1, chestCount = null) {
    count = Math.max(MIN_ROOMS, Math.min(MAX_ROOMS, Math.round(count) || 12));
    const normal = ROOM_TEMPLATES.slice(0,24);
    const elite = ROOM_TEMPLATES.slice(24,30);
    const used = new Set();
    const choose = pool => {
        const fresh = pool.filter(t => !used.has(t.id));
        const template = pick(fresh.length ? fresh : pool, random);
        used.add(template.id);
        return template;
    };
    const result = [ROOM_TEMPLATES[34]];
    const treasureCount = Math.max(2, Math.min(3, Math.round(chestCount ?? (count >= 15 ? 3 : 2))));
    const spare = count - 2 - treasureCount - REQUIRED_NORMAL_ROOMS;
    const eliteCount = Math.min(spare, Math.max(1, Math.floor(count / 6)));
    const recoveryCount = count >= 9 && spare > eliteCount ? 1 : 0;
    const ordinaryCount = count - 2 - eliteCount - recoveryCount - treasureCount;
    for (let i=0; i<ordinaryCount; i++) result.push(choose(normal));
    for (let i=0; i<eliteCount; i++) result.push(choose(elite));
    if (recoveryCount) result.push(choose(ROOM_TEMPLATES.slice(35,37)));
    for (let i=0; i<treasureCount; i++) result.push(choose(ROOM_TEMPLATES.slice(37,40)));
    result.push(ROOM_TEMPLATES[30 + ((Math.max(1,bossTier)-1)%4)]);
    return result;
}

export function roomsSeparated(a,b) {
    return a.x+a.w+1 <= b.x || b.x+b.w+1 <= a.x ||
        a.y+a.h+1 <= b.y || b.y+b.h+1 <= a.y;
}

// A corridor is swept by a 2x2 square, including at every corner.
export function corridorCells(points) {
    const cells = new Map();
    for (let i=1; i<points.length; i++) {
        const [x,y] = points[i-1], [ex,ey] = points[i];
        if (x!==ex && y!==ey) return [];
        const dx=Math.sign(ex-x), dy=Math.sign(ey-y);
        const steps=Math.abs(ex-x)+Math.abs(ey-y);
        for(let j=0;j<=steps;j++) for(let oy=0;oy<2;oy++) for(let ox=0;ox<2;ox++) {
            const c=x+j*dx+ox, r=y+j*dy+oy;
            cells.set(key(c,r),[c,r]);
        }
    }
    return [...cells.values()];
}
