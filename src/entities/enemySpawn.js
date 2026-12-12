import { Enemy } from "./enemyActor.js";
import { ENEMY_TYPES, SPRITE_SIZE } from "./enemyRegistry.js";

/** Spawn encounters at approved markers, or one enemy per room on legacy floors. */
export function spawnEnemies(world, tileSize, spritesByType, random = Math.random, balance = null, multiplier = 1) {
    const types = ENEMY_TYPES;
    const enemies = [];
    for (let i = 1; i < world.rooms.length; i++) {
        const room = world.rooms[i];
        if (world.roomIds && !room.recommendedEnemyCount) continue;
        if (world.roomIds && room.category === "Miniboss") continue;
        const positions = [];
        // Inset by one tile to stay away from wall art at room edges.
        for (let row = room.y + 1; row < room.y + room.h - 1; row++) {
            for (let col = room.x + 1; col < room.x + room.w - 1; col++) {
                if (world.isFloor(col, row)) positions.push([col, row]);
            }
        }
        if (world.roomIds) {
            positions.length = 0;
            for (const [x,y] of room.markers.E) positions.push([room.x+x,room.y+y]);
        }
        if (!positions.length) continue;
        if (world.roomIds) {
            const count = Math.min(positions.length, Math.max(1, Math.round(room.recommendedEnemyCount * multiplier)));
            const composition = room.composition === "one of each" ? types.slice() : [];
            for (const part of room.composition.split(" + ")) {
                const match = part.match(/^(?:(\d+) )?(skeleton|goblin|slime|bat)s?$/);
                if (match) for (let j=0;j<Number(match[1]||1);j++) composition.push(match[2]);
            }
            // Use the sample composition as a base, with a seeded alternate enemy.
            if (composition.length && random()<0.4) {
                composition[Math.floor(random()*composition.length)]=types[Math.floor(random()*types.length)];
            }
            for (let j=composition.length-1;j>0;j--) {
                const k=Math.floor(random()*(j+1));
                [composition[j],composition[k]]=[composition[k],composition[j]];
            }
            const entry=room.doors.find(door=>door.side===room.entrySide);
            if (entry) positions.sort((a,b)=>{
                const [x,y]=entry.tiles[0];
                const distance=([c,r])=>Math.abs(c-room.x-x)+Math.abs(r-room.y-y);
                return distance(b)-distance(a);
            });
            for (let j=0;j<count;j++) {
                // Reserve the closest alternatives to the entry until necessary.
                const choice = Math.floor(random()*Math.max(1,positions.length-(positions.length>count-j?1:0)));
                const [col,row] = positions.splice(choice,1)[0];
                const type = composition[j] ?? types[Math.floor(random()*types.length)];
                const enemy = new Enemy((col+0.5)*tileSize-SPRITE_SIZE/2,
                    (row+0.5)*tileSize-SPRITE_SIZE/2,spritesByType[type]||{},
                    {type,speed:0.85+0.3*random(),random,health:2,balance});
                enemy.roomId=room.id;
                if (type==="slime") enemy.hopPause=20+random()*50;
                enemies.push(enemy);
            }
            continue;
        }
        const type = types[(i - 1) % types.length];
        const choice = Math.min(positions.length - 1, Math.floor(random() * positions.length));
        const [col, row] = positions[choice];
        const speed = 0.85 + 0.3 * random();
        const enemy = new Enemy((col + 0.5) * tileSize - SPRITE_SIZE / 2,
            (row + 0.5) * tileSize - SPRITE_SIZE / 2,
            spritesByType[type] || {}, { type, speed, random, health: 2, balance });
        if (world.roomIds) enemy.roomId = room.id;
        enemies.push(enemy);
    }
    return enemies;
}
