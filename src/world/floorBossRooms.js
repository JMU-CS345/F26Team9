// Eight themed arenas. The normal room generator still rotates and connects them.
const specs = [
    ['Ruined Ossuary',22,20,'cross',[[5,5],[15,5],[5,13],[15,13]]],
    ['Siege Workshop',24,17,'offset',[[4,4],[17,8],[7,12]]],
    ['Slimy Cavern',23,21,'round',[[4,8],[17,12]]],
    ['Moonlit Shrine',26,19,'octagon',[[5,5],[19,11]]],
    ['Frost Ruins',22,20,'step',[[5,5],[15,12]]],
    ['Lava Forge',23,19,'offset',[[4,6],[16,4],[15,12]]],
    ['Overgrown Ruins',23,20,'round',[[5,5],[16,6],[5,13]]],
    ['Arcane Platform',23,21,'cross',[[5,8],[16,10]]],
    ['Twin Wardens Hall',30,25,'octagon',[[5,5],[23,5],[5,17],[23,17]]],
    ['Abyssal Court',30,25,'round',[[5,10],[23,10]]],
    ['Architect Sanctum',34,28,'octagon',[[5,5],[27,5],[5,20],[27,20]]]
];

function makeArena(spec, index) {
    const [name,w,h,shape,blocks] = spec;
    const mid = Math.floor(w / 2), cy = Math.floor(h / 2);
    const inset = y => {
        const edge = Math.min(y,h-1-y);
        if (shape === 'cross') return edge < 4 ? 5 : 0;
        if (shape === 'round') return Math.max(0, 4-edge) + (y===6 || y===h-7 ? 1 : 0);
        if (shape === 'octagon') return Math.max(0, 5-edge);
        if (shape === 'step') return edge < 2 ? 5 : edge < 5 ? 2 : 0;
        return y < 4 ? 2 : y > h-5 ? 3 : 0;
    };
    const inside = (x,y) => y>=0 && y<h && x>=inset(y) && x<w-inset(y);
    const layout = Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=> {
        if (!inside(x,y)) return ' ';
        if ([[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dy])=>!inside(x+dx,y+dy))) return '#';
        return '.';
    }));
    for (const [x,y] of blocks) for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++) {
        if (layout[y+dy]?.[x+dx]==='.') layout[y+dy][x+dx]='O';
    }
    layout[cy][mid]='B';
    if(index===8||index===9){layout[cy][mid]='.';layout[cy][mid-5]='B';layout[cy][mid+5]='B';}
    for (const [x,y] of [[mid-3,cy],[mid+3,cy],[mid,cy-4]]) {
        if ([-1,0,1].every(dy=>[-1,0,1].every(dx=>'.B'.includes(layout[y+dy]?.[x+dx]??' ')))) layout[y][x]='E';
    }
    layout[h-1][mid-1]=layout[h-1][mid]='D';
    for (const x of [mid-3,mid+3]) if(layout[0][x]==='#') layout[0][x]='T';
    return {id:'R'+(index<4?31+index:41+index-4), name, category:'Miniboss', width:w,height:h,
        worldPixels:[w*25,h*25], recommendedEnemyCount:index===8||index===9?2:1, composition:'boss encounter',
        purpose:'Open combat arena with collision-checked cover.', focus:[mid,cy],
        doors:[{side:'S',tiles:[[mid-1,h-1],[mid,h-1]]}], layout:layout.map(row=>row.join(''))};
}
export const FLOOR_BOSS_ROOMS = specs.map(makeArena);
export const floorBossRoom = tier => FLOOR_BOSS_ROOMS[tier>=9&&tier<=11?tier-1:(Math.max(1,Math.floor(tier))-1)%8];
// Shuffle once per run, not each time a floor is generated. A fixed permutation
// keeps retries consistent and guarantees all four types before any repeat.
export function shuffleBossOrder(random = Math.random) {
    const order = [0, 1, 2, 3];
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
}

// Arena slots are 1–8; difficulty tiers are independent of the shuffled type.
export function bossArenaForTier(order, tier) {
    if(tier===5) return 9+(order[0]%2);
    if(tier===10) return 11;
    const index = Math.max(0, Math.floor(tier) - 1);
    return order[index % 4] + 1 + (Math.floor(index / 4) % 2) * 4;
}

export const arenaArtIndex = id => FLOOR_BOSS_ROOMS.findIndex(room=>room.id===id);
