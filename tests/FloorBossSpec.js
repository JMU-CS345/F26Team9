import { FloorBoss, spawnFloorBoss, bossTestingRows } from '../src/entities/floorBoss.js';
import { floorBossRoom, FLOOR_BOSS_ROOMS, shuffleBossOrder, bossArenaForTier } from '../src/world/floorBossRooms.js';
import { generateTemplateWorld, createRandom } from '../src/world/worldGenerator.js';
import { chooseBossRoom, MINIBOSS_TYPES } from '../src/entities/miniboss.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { boxInRoom, RoomEncounter } from '../src/world/roomEncounter.js';
import { safePlacement, teleportPlayerToBossRoom } from '../src/config/debugSettings.js';
import { GameSettings, gameSettings } from '../src/config/gameSettings.js';
import { DeveloperMenu } from '../src/ui/developerMenu.js';
import { Player } from '../src/entities/player.js';

function fixture(tier, arena = tier) {
    const world=generateTemplateWorld(42+tier,{bossTier:tier,bossArena:arena,roomCount:8});
    const room=chooseBossRoom(world), walls=new WallCollider(world,25);
    const encounter=new RoomEncounter(world,25,walls);
    const boss=spawnFloorBoss(world,room,25,{},tier,createRandom(tier),gameSettings);
    const pos=safePlacement(world,walls,25,room,32,[boss],{x:boss.x+100,y:boss.y});
    const player={...pos,size:32,damage:0,vx:0,vy:0,stats:{isAlive:()=>true},takeDamage(amount){this.damage+=amount;},getHitbox(){return {x:this.x,y:this.y,w:32,h:32};}};
    encounter.enter(player);
    const enemies=[boss], shots=[], bombs=[];
    const step=(time=1)=>{
        boss.updatePattern(player,world,walls,25,enemies,enemies,shots,bombs,{},time);
        for(const shot of shots)shot.update(time,walls,world,25,player);
        for(const bomb of bombs)bomb.update(time,player,walls,world,25);
        for(const list of [shots,bombs])for(let i=list.length-1;i>=0;i--)if(list[i].done)list.splice(i,1);
    };
    return {world,room,walls,encounter,boss,player,enemies,shots,bombs,step};
}

describe('Random boss order', () => {
    it('shuffles all four bosses once per run with no repeats in each cycle', () => {
        const sequences = new Set();
        for (let seed = 1; seed <= 100; seed++) {
            const order = shuffleBossOrder(createRandom(seed * 7919));
            expect([...order].sort()).toEqual([0, 1, 2, 3]);
            sequences.add(order.join(','));
            const arenas = Array.from({length: 12}, (_, i) => bossArenaForTier(order, i + 1));
            expect([9,10]).toContain(arenas[4]);
            expect(arenas.slice(5, 8)).toEqual(arenas.slice(1, 4).map(a => a + 4));
            expect(arenas[8]).toBe(arenas[0]);expect(arenas[9]).toBe(11);
            expect(arenas.slice(10,12)).toEqual(arenas.slice(2,4));
            for (let i = 1; i < arenas.length; i++) if(arenas[i]<=8&&arenas[i-1]<=8) expect((arenas[i]-1)%4).not.toBe((arenas[i-1]-1)%4);
        }
        expect(sequences.size).toBeGreaterThan(10);
    });
    it('keeps the arena, mob type, artwork and settings aligned independently of difficulty', () => {
        const order = [3, 2, 0, 1];
        for (let tier = 1; tier <= 8; tier++) {
            const arena = tier===5?order[0]+5:bossArenaForTier(order, tier);
            const f = fixture(tier, arena);
            const type = MINIBOSS_TYPES[(arena - 1) % 4];
            expect(f.room.templateId).toBe(floorBossRoom(arena).id);
            expect(f.boss.type).toBe(type);
            expect(f.boss.artRow).toBe((arena - 1) % 4);
            expect(f.boss.tier).toBe(tier);
            expect(f.boss.balancePrefix).toBe('Minibosses.' + type);
            expect(f.boss.maxHealth).toBe([28, 40, 55, 65][f.boss.artRow] + Math.floor((tier - 1) / 4) * 24);
            f.boss.health = f.boss.maxHealth / 3;
            f.step();
            expect(f.enemies.slice(1).map(e => e.type)).toEqual([type, type]);
        }
    });
    it('keeps retries stable and explicit testing arenas independent of the run order', () => {
        const order = [2, 0, 3, 1];
        const arena = bossArenaForTier(order, 3);
        const retry = fixture(3, arena);
        expect(retry.boss.type).toBe('bat');
        expect(fixture(3, 1).boss.type).toBe('skeleton');
        expect(bossArenaForTier(order, 3)).toBe(arena);
        expect(order).toEqual([2, 0, 3, 1]);
    });
});

describe('Floor boss overhaul',()=>{
    it('retains eight normal arenas and adds three milestone arenas',()=>{
        expect(new Set(FLOOR_BOSS_ROOMS.map(r=>r.id)).size).toBe(11);
        for(let tier=1;tier<=8;tier++){
            const f=fixture(tier);
            expect(f.room.templateId).toBe(floorBossRoom(tier).id);
            expect(boxInRoom(f.world,f.room.id,f.boss.getHitbox(),25)).toBeTrue();
            expect(f.walls.overlaps(f.boss.getHitbox())).toBeFalse();
        }
    });
    it('unlocks exactly two more attacks at one third HP without repeats',()=>{
        const b=new FloorBoss(0,0,{},1,createRandom(12));
        b.health=b.maxHealth/3+.001;
        expect(b.availableAttacks()).toEqual([0,1,2]);
        b.health=b.maxHealth/3;
        expect(b.availableAttacks()).toEqual([0,1,2,3,4]);
        const seen=new Set();
        for(let i=0;i<200;i++){
            const a=b.selectAttack();expect(a).not.toBe(b.lastAttack);seen.add(a);b.lastAttack=a;
        }
        expect(seen.size).toBe(5);
    });
    for(let tier=1;tier<=4;tier++){
        it(`summons two matching mobs exactly once for tier ${tier}`,()=>{
            const f=fixture(tier), b=f.boss;
            b.health=b.maxHealth/3;f.step();
            expect(b.phaseTwo).toBeTrue();expect(b.summoned).toBe(2);
            expect(f.enemies.length).toBe(3);
            for(const e of f.enemies.slice(1)){
                expect(e.type).toBe(b.type);expect(e.roomId).toBe(b.roomId);
                expect(e.isBoss).toBeFalsy();expect(f.walls.overlaps(e.getHitbox())).toBeFalse();
                expect(boxInRoom(f.world,b.roomId,e.getHitbox(),25)).toBeTrue();
            }
            for(let j=0;j<100;j++)f.step();expect(f.enemies.length).toBe(3);
            b.takeDamage(99999);expect(f.encounter.clearIfEmpty(f.enemies)).toBeFalse();
            for(const e of f.enemies.slice(1))e.takeDamage(99999);
            expect(f.encounter.clearIfEmpty(f.enemies)).toBeTrue();
        });
        for(let attack=0;attack<5;attack++)it(`executes tier ${tier} attack ${attack+1} within caps and room`,()=>{
            const f=fixture(tier),b=f.boss;b.phaseTwo=attack>=3;b.summoned=b.phaseTwo?2:0;
            b.attack=attack;b.wave=0;b.castSerial=1;b.planWave(f.player,f.world,f.walls,25,f.enemies);b.state='WINDUP';b.timer=1;
            let attacks=0, moved=false, emitted=false;const start=[b.x,b.y];
            for(let t=0;t<1500;t++){
                f.step();
                if(b.state==='ATTACK')attacks++;
                if(f.shots.length||f.bombs.length)emitted=true;
                moved ||= b.x!==start[0]||b.y!==start[1];
                expect(f.shots.length<=b.pattern('cap',30)).toBeTrue();
                expect(f.bombs.length<=b.pattern('bombCap',12)).toBeTrue();
                expect(boxInRoom(f.world,b.roomId,b.getHitbox(),25)).toBeTrue();
                expect(f.walls.overlaps(b.getHitbox())).toBeFalse();
                if(b.state==='MOVE')break;
            }
            expect(attacks).toBeGreaterThan(0);expect(b.state).toBe('MOVE');
            if(tier!==4||![0,3].includes(attack))expect(emitted).toBeTrue();
            for(let t=0;t<60;t++)f.step();
            expect(moved||b.x!==start[0]||b.y!==start[1]).toBeTrue();
            b.takeDamage(99999);f.step();expect(f.shots.length).toBe(0);expect(f.bombs.length).toBe(0);
        });
    }
    it('keeps new pattern settings in save, import and reset',()=>{
        const key='Minibosses.skeleton.Patterns.cap',old=gameSettings.snapshot();
        try {
            expect(gameSettings.set(key,17)).toBeTrue();
            const saved=gameSettings.snapshot();gameSettings.reset(key);
            expect(gameSettings.get(key)).toBe(150);
            expect(gameSettings.import(saved)).toBeTrue();expect(gameSettings.get(key)).toBe(17);
            expect(gameSettings.get('Enemies.skeleton.health')).toBe(old['Enemies.skeleton.health']);
        } finally {gameSettings.import(old);}
    });
    it('registers separate configurable boss phase and projectile values',()=>{
        expect(gameSettings.get('Minibosses.skeleton.Patterns.phase')).toBeCloseTo(1/3,4);
        expect(gameSettings.get('Minibosses.skeleton.Patterns.cap')).toBe(150);
        expect(gameSettings.get('Minibosses.slime.Patterns.cap')).toBe(150);
    });
});

describe('Boss Testing shortcuts', () => {
    it('registers thirteen confirmed shortcuts in the nested menu and routes to the correct tiers', () => {
        const calls = [];
        const settings = new GameSettings({});
        const storage = { getItem: () => null, setItem: () => {} };
        const menu = new DeveloperMenu(new Player(0, 0), {}, storage, null, null, settings);
        menu.addPage('Playtesting.Boss Testing', bossTestingRows(tier => calls.push(tier)));
        menu.toggle();
        menu.categoryIndex = menu.categories.findIndex(row => row.label === 'Playtesting');
        menu.handleInput('enter');
        menu.selectedSetting = menu.pageRows.findIndex(row => row.child === 'Boss Testing');
        menu.handleInput('enter');
        expect(menu.pageKey).toBe('Playtesting.Boss Testing');
        expect(menu.pageRows.slice(0, 4).map(row => row.label)).toEqual([
            'Bone Warden', 'Goblin Siege Chief', 'Slime Hydra', 'Eclipse Bat'
        ]);
        for (let i = 0; i < 13; i++) {
            menu.selectedSetting = i;
            menu.handleInput('enter');
            expect(calls.length).toBe(i);
            menu.handleInput('enter');
            expect(calls[i]).toBe(i + 1);
        }
        expect(calls.length).toBe(13);
    });
    it('teleports safely into all eight fresh arena variants and activates their gates', () => {
        for (let tier = 1; tier <= 8; tier++) {
            const f = fixture(tier);
            f.encounter.leave();
            f.room.state = 'unvisited';
            const player = new Player(0, 0);
            player.vx = 5; player.vy = 4;
            f.boss.state = 'WINDUP';
            expect(teleportPlayerToBossRoom(f.world, f.walls, 25, f.encounter, f.room, f.boss, player, f.enemies)).toBeTrue();
            expect(boxInRoom(f.world, f.room.id, { x: player.x, y: player.y, w: player.size, h: player.size }, 25)).toBeTrue();
            expect(f.walls.overlaps(player.getHitbox())).toBeFalse();
            expect(f.encounter.activeRoom).toBe(f.room);
            expect(f.room.gates.every(gate => gate.closed)).toBeTrue();
            expect(f.boss.state).toBe('MOVE');
            expect(player.vx).toBe(0); expect(player.vy).toBe(0);
        }
    });
    it('respects disabled sealing and does not teleport to defeated bosses', () => {
        const f = fixture(1);
        const player = new Player(0, 0);
        expect(teleportPlayerToBossRoom(f.world, f.walls, 25, f.encounter, f.room, f.boss, player, f.enemies, false)).toBeTrue();
        expect(f.room.gates.every(gate => !gate.closed)).toBeTrue();
        f.boss.takeDamage(99999);
        const position = [player.x, player.y];
        expect(teleportPlayerToBossRoom(f.world, f.walls, 25, f.encounter, f.room, f.boss, player, f.enemies)).toBeFalse();
        expect([player.x, player.y]).toEqual(position);
    });
});
