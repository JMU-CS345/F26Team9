import { ROOM_TEMPLATES } from './roomTemplates.js';
import { floorBossRoom } from './floorBossRooms.js';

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

// The stair alcove has no other exit; its internal gate can safely close behind the player.
function entranceTemplate(wide) {
    const width = wide ? 13 : 11, center = Math.floor(width / 2), height = 12;
    const layout = Array.from({length: height}, (_, y) => Array.from({length: width}, (_, x) => {
        if (y === 0 || y === height - 1 || x === 0 || x === width - 1) return '#';
        if (y <= 4 && Math.abs(x - center) > (wide ? 2 : 1)) return '#';
        return '.';
    }));
    layout[6][center] = 'P';
    layout[height - 1][center - 1] = layout[height - 1][center] = 'D';
    for (const x of [0, width - 1]) layout[7][x] = layout[8][x] = 'D';
    layout[4][2] = layout[4][width - 3] = 'T';
    // Keep the existing template ID and metadata conventions.
    const template = {...ROOM_TEMPLATES[34], name: wide ? 'Wide Stair Entrance' : 'Stone Stair Entrance',
        width, height, worldPixels: [width*25,height*25], focus: [center, 7], layout: layout.map(row => row.join(''))};
    template.doors = orientRoom(template).doors;
    return template;
}

// Compact rectangular layouts retain two-tile doorways, clear chest access and puzzle space.
export function compactTreasure(template, scale) {
    if (scale >= 1) return template;
    const w = Math.max(7, Math.round(template.width * scale));
    const h = Math.max(7, Math.round(template.height * scale));
    const layout = Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) =>
        x === 0 || x === w - 1 || y === 0 || y === h - 1 ? '#' : '.'));
    const side = template.doors[0].side;
    const mx = Math.floor(w / 2), my = Math.floor(h / 2);
    if (side === 'S') layout[h - 1][mx - 1] = layout[h - 1][mx] = 'D';
    else {
        const x = side === 'W' ? 0 : w - 1;
        layout[my - 1][x] = layout[my][x] = 'D';
    }
    const cx = side === 'E' ? 2 : w - 3, cy = 2;
    layout[cy][cx] = 'C';
    layout[0][2] = 'T';
    const result = {...template, width: w, height: h, worldPixels: [w*25,h*25],
        focus: [mx, my], layout: layout.map(row => row.join(''))};
    result.doors = orientRoom(result).doors;
    return result;
}

export function roomPlan(count, random, bossTier = 1, chestCount = null, chestScale = 0.75) {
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
    const result = [entranceTemplate(random() < 0.5)];
    const treasureCount = Math.max(2, Math.min(3, Math.round(chestCount ?? (count >= 15 ? 3 : 2))));
    const spare = count - 2 - treasureCount - REQUIRED_NORMAL_ROOMS;
    const eliteCount = Math.min(spare, Math.max(1, Math.floor(count / 6)));
    const recoveryCount = count >= 9 && spare > eliteCount ? 1 : 0;
    const ordinaryCount = count - 2 - eliteCount - recoveryCount - treasureCount;
    for (let i=0; i<ordinaryCount; i++) result.push(choose(normal));
    for (let i=0; i<eliteCount; i++) result.push(choose(elite));
    if (recoveryCount) result.push(choose(ROOM_TEMPLATES.slice(35,37)));
    for (let i=0; i<treasureCount; i++) result.push(compactTreasure(choose(ROOM_TEMPLATES.slice(37,40)), chestScale));
    result.push(floorBossRoom(bossTier));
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

const inside = (room,x,y) => x>=room.x && y>=room.y && x<room.x+room.w && y<room.y+room.h;
const shift = ([x,y],[dx,dy],n) => [x+dx*n,y+dy*n];
const perpendicular = side => side==='N'||side==='S' ? ['E','W'] : ['N','S'];

function corridorClear(cells, rooms, occupied) {
    for (const [x,y] of cells) {
        if (rooms.some(room=>inside(room,x,y))) return false;
        for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
            if (occupied.has(key(x+dx,y+dy))) return false;
        }
    }
    return true;
}

function bounds(rooms) {
    return [Math.min(...rooms.map(r=>r.x)),Math.min(...rooms.map(r=>r.y)),
        Math.max(...rooms.map(r=>r.x+r.w)),Math.max(...rooms.map(r=>r.y+r.h))];
}

function propose(parent, door, template, random, shape) {
    const first = doorAnchor(parent,door);
    const bossApproach = parent.category === 'Boss entrance' && template.category === 'Miniboss';
    if (bossApproach) shape = 0;
    const sides = [door.side];
    if(shape>=0.25) sides.push(pick(perpendicular(door.side),random));
    if(shape>=0.65) sides.push(door.side);
    const points=[first];
    for(const side of sides) {
        const length = bossApproach ? 8+Math.floor(random()*5) : sides.length===2 ? 3+Math.floor(random()*9) : 2+Math.floor(random()*4);
        points.push(shift(points.at(-1),DIRECTIONS[side],length));
    }
    const child=orientRoom(template,Math.floor(random()*4),random()<0.5);
    const entry=child.doors.find(d=>d.side===OPPOSITE[sides.at(-1)]);
    if(!entry) return null;
    const [ax,ay]=doorAnchor({...child,x:0,y:0},entry);
    const [ex,ey]=points.at(-1);
    child.x=ex-ax; child.y=ey-ay;
    return {parent,door,child,entry,points,cells:corridorCells(points),turns:sides.length-1};
}

function addConnection(candidate, rooms, corridors, occupied) {
    const {parent,door,child,entry,cells,points,turns}=candidate;
    door.used=true; entry.used=true;
    if(!rooms.includes(child)) {
        child.id=rooms.length;
        child.parentId=parent.id;
        child.entrySide=entry.side;
        child.depth=parent.depth+1;
        rooms.push(child);
    }
    corridors.push({from:parent.id,to:child.id,cells,points,turns});
    for(const [x,y] of cells) occupied.add(key(x,y));
}

// Find the minimum number of ordinary combat rooms on any start-to-boss route.
// Noncombat and elite rooms cost zero; revisiting rooms cannot reduce the cost.
export function minimumNormalRooms(rooms, corridors) {
    const boss = rooms.find(room => room.category === 'Miniboss');
    if (!boss) return 0;
    const distances = rooms.map(() => Infinity);
    distances[0] = 0;
    for (let i = 0; i < rooms.length; i++) {
        let changed = false;
        for (const {from, to} of corridors) {
            for (const [a, b] of [[from, to], [to, from]]) {
                const cost = distances[a] + Number(normalRoom(rooms[b]));
                if (cost < distances[b]) { distances[b] = cost; changed = true; }
            }
        }
        if (!changed) break;
    }
    return distances[boss.id];
}

function tryLoop(rooms,corridors,occupied,random) {
    const options=rooms.filter(r=>r.id!==0 && !['Miniboss','Treasure / utility','Boss entrance','Dungeon exit','Abandoned camp'].includes(r.category));
    for(let attempt=0;attempt<100;attempt++) {
        const parent=pick(options,random), child=pick(options,random);
        if(!parent || !child || parent===child || corridors.some(c=>
            (c.from===parent.id&&c.to===child.id)||(c.to===parent.id&&c.from===child.id))) continue;
        if (minimumNormalRooms(rooms, [...corridors, {from:parent.id,to:child.id}]) < REQUIRED_NORMAL_ROOMS) continue;
        const door=pick(parent.doors.filter(d=>!d.used),random);
        const entry=pick(child.doors.filter(d=>!d.used),random);
        if(!door||!entry) continue;
        const a=doorAnchor(parent,door), b=doorAnchor(child,entry);
        if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])>18) continue;
        const first=shift(a,DIRECTIONS[door.side],2), last=shift(b,DIRECTIONS[entry.side],2);
        // Restrict optional loops to straight, L or dogleg geometry.
        const routes=[[a,b],[a,[b[0],a[1]],b],[a,[a[0],b[1]],b],
            [a,first,[first[0],last[1]],last,b],[a,first,[last[0],first[1]],last,b]];
        for(let points of routes) {
            points=points.filter((p,i)=>i===0||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]);
            if(points.length<2) continue;
            const directions=[];
            for(let i=1;i<points.length;i++) {
                const dx=Math.sign(points[i][0]-points[i-1][0]),dy=Math.sign(points[i][1]-points[i-1][1]);
                const side=Object.keys(DIRECTIONS).find(s=>DIRECTIONS[s][0]===dx&&DIRECTIONS[s][1]===dy);
                if(!side) { directions.length=0; break; }
                if(side!==directions.at(-1)) directions.push(side);
            }
            if(!directions.length||directions.length>3||directions[0]!==door.side||directions.at(-1)!==OPPOSITE[entry.side]) continue;
            if(directions.some((d,i)=>i>0&&d===OPPOSITE[directions[i-1]])) continue;
            const cells=corridorCells(points);
            if(!cells.length||!corridorClear(cells,rooms,occupied)) continue;
            addConnection({parent,child,door,entry,cells,points,turns:directions.length-1},rooms,corridors,occupied);
            return;
        }
    }
}

// Attach one room at a time to a free doorway. Reject a whole candidate before committing it.
// Small utility rooms have no enemy markers and cannot become combat encounters.
function specialTemplate(category, doors) {
    const w = 9, h = 9;
    const layout = Array.from({length:h}, (_,y)=>Array.from({length:w}, (_,x)=>
        x===0||y===0||x===w-1||y===h-1 ? '#' : '.'));
    for (const side of doors) for (const i of [3,4]) {
        if(side==='N') layout[0][i]='D';
        if(side==='S') layout[h-1][i]='D';
        if(side==='W') layout[i][0]='D';
        if(side==='E') layout[i][w-1]='D';
    }
    layout[0][2]='T'; layout[0][6]='T';
    return {id:category, name:category, category, width:w,height:h,
        focus:[4,4], recommendedEnemyCount:0, layout:layout.map(row=>row.join(''))};
}

// Add a second opening only on extended floors, leaving the original arenas intact.
function bossWithExit(template) {
    const layout = template.layout.map(row => [...row]);
    const mid = Math.floor(template.width / 2);
    layout[0][mid-1] = layout[0][mid] = 'D';
    return {...template, layout: layout.map(row => row.join(''))};
}

export function placeTemplateFloor(count,random,bossTier=1,chestCount=null,chestScale=0.75,extended=false) {
    const plan=roomPlan(count,random,bossTier,chestCount,chestScale);
    // Keep the staircase facing south in both entrance variants.
    const start={...orientRoom(plan[0]),x:0,y:0,id:0,depth:0};
    const rooms=[start], corridors=[], occupied=new Set();
    // Build the mandatory combat chain first, then attach the remaining branches.
    const sequence = [...plan.slice(1, 1 + REQUIRED_NORMAL_ROOMS),
        ...(extended ? [specialTemplate('Boss entrance',['N','S','E','W'])] : []),
        extended ? bossWithExit(plan.at(-1)) : plan.at(-1),
        ...(extended ? [specialTemplate('Dungeon exit',['N']), specialTemplate('Abandoned camp',['N'])] : []),
        ...plan.slice(1 + REQUIRED_NORMAL_ROOMS, -1)];
    for(let index=0; index<sequence.length; index++) {
        const template=sequence[index];
        const parents = index <= REQUIRED_NORMAL_ROOMS + Number(extended) ? [rooms.at(-1)] :
            template.category === 'Dungeon exit' ? rooms.filter(r=>r.category==='Miniboss') : rooms.filter(r=>
            !['Treasure / utility','Miniboss','Dungeon exit','Abandoned camp','Boss entrance'].includes(r.category)&&r.id!==0&&r.doors.some(d=>!d.used));
        if(!parents.length || !parents.some(r=>r.doors.some(d=>!d.used))) return null;
        // Sample several legal positions; prefer a compact bounding rectangle.
        let best=null, bestScore=Infinity, valid=0;
        const desiredShape=random();
        for(let attempt=0;attempt<500 && valid<8;attempt++) {
            const parent=pick(parents,random);
            const door=pick(parent.doors.filter(d=>!d.used),random);
            const c=propose(parent,door,template,random,template.category === "Dungeon exit" ? 0 : attempt<180 ? desiredShape : random());
            if(!c || rooms.some(r=>!roomsSeparated(r,c.child))) continue;
            if(corridors.some(route=>route.cells.some(([x,y])=>inside(c.child,x,y)))) continue;
            if(!corridorClear(c.cells,[...rooms,c.child],occupied)) continue;
            const [l,t,r,b]=bounds([...rooms,c.child]);
            const width=r-l+4, height=b-t+4;
            const area=width*height;
            // Prefer compact floors, and cap the bounds before allocating graphics.
            if (width>220 || height>220 || area>sequence.length*900) continue;
            const score=area+Math.max(width,height)*35+c.cells.length*2+random()*120;
            valid++;
            if(score<bestScore){best=c;bestScore=score;}
        }
        if(!best) return null;
        addConnection(best,rooms,corridors,occupied);
    }
    if(random()<0.65) tryLoop(rooms,corridors,occupied,random);
    if(minimumNormalRooms(rooms,corridors)<REQUIRED_NORMAL_ROOMS) return null;
    const all=corridors.flatMap(c=>c.cells);
    const [l,t,r,b]=bounds([...rooms,...all.map(([x,y])=>({x,y,w:1,h:1}))]);
    const offset=([x,y])=>[x-l+2,y-t+2];
    for(const room of rooms) [room.x,room.y]=offset([room.x,room.y]);
    for(const c of corridors) {c.cells=c.cells.map(offset);c.points=c.points.map(offset);}
    return {rooms,corridors,cols:r-l+4,rows:b-t+4};
}

// A bounded retry budget keeps an unlucky seed from hanging the game.
export function generateTemplateLayout(count,random,bossTier=1,chestCount=null,chestScale=0.75,extended=false) {
    for(let attempt=0;attempt<12;attempt++) {
        const layout=placeTemplateFloor(count,random,bossTier,chestCount,chestScale,extended);
        if(layout) return layout;
    }
    return null;
}
