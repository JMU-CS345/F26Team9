import { GameplayControls } from "../src/ui/gameplayControls.js";
import { GameOver } from "../src/ui/gameOver.js";
import { Player, PlayerStats, StatBars } from "../src/entities/player.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { gameSettings, GameSettings } from "../src/config/gameSettings.js";
import { registerDungeonSettings } from "../src/config/dungeonSettings.js";
import { generateTemplateWorld, createRandom } from "../src/world/worldGenerator.js";
import { WallCollider } from "../src/world/wallCollider.js";
import { RoomEncounter } from "../src/world/roomEncounter.js";
import { DungeonEntrance } from "../src/world/dungeonEntrance.js";
import { HallwayDoors } from "../src/world/hallwayDoors.js";
import { DungeonMap } from "../src/ui/dungeonMap.js";
import { Camera } from "../src/rendering/camera.js";
import { createVaults } from "../src/world/vault.js";
import { spawnChests } from "../src/world/chest.js";

function place(player, col, row) {
    player.x = (col+0.5)*25-player.hitbox.x-player.hitbox.w/2;
    player.y = (row+0.5)*25-player.hitbox.y-player.hitbox.h/2;
}

describe("Next stage menus and HUD", () => {
    it("consumes the controls confirmation and reports the first-floor restart", () => {
        const controls = new GameplayControls();
        controls.show();
        expect(controls.handleKey(" ",true)).toBe(true);
        expect(controls.isOpen).toBe(true);
        expect(controls.handleKey(" ")).toBe(true);
        expect(controls.isOpen).toBe(false);
        const screen = new GameOver(1,{xpLost:0,potionsLost:0,respawnLevel:1});
        expect(screen.summaryLines()[3]).toBe("Restart dungeon level 1");
    });
    it("eases gains but keeps the original damage feedback", () => {
        gameSettings.reset("HUD");
        const stats = new PlayerStats();
        stats.takeDamage(50);
        const bars = new StatBars(stats);
        const before = bars.fills.health;
        stats.heal(30);
        bars.update(1);
        expect(bars.fills.health).toBeGreaterThan(before);
        expect(bars.fills.health).toBeLessThan(bars.fraction("health"));
        expect(bars.hurt).toBe(0);
        for(let i=0;i<60;i++) bars.update(1);
        expect(bars.fills.health).toBe(bars.fraction("health"));
        stats.takeDamage(10);
        bars.update(1);
        expect(bars.hurt).toBe(1);
        expect(bars.trails.health).toBeGreaterThan(bars.fills.health);
    });
    it("records the cooldown duration at cast time and drains the remaining time", () => {
        const player = new Player(0,0), caster = new SpellCaster({});
        expect(caster.cast("fire_bolt",player)).toBe(true);
        const total = caster.cooldownTotals.fire_bolt;
        expect(total).toBeGreaterThan(0);
        expect(caster.cooldownRemaining("fire_bolt")).toBe(total);
        caster.update(1,1000,1000,[]);
        expect(caster.cooldownRemaining("fire_bolt")).toBe(total-1);
        expect(caster.cooldownTotals.fire_bolt).toBe(total);
    });
});

describe("Next stage dungeon features", () => {
    it("finishes both stair variants without trapping the player, and supports disabling the cutscene", () => {
        const variants = new Set();
        for(let seed=0;seed<30;seed++) {
            const world = generateTemplateWorld(seed), walls = new WallCollider(world,25), player = new Player(0,0);
            place(player,...world.start);
            const landing = player.y;
            const entrance = new DungeonEntrance(world.rooms[0],25,walls,player,true);
            variants.add(entrance.wide);
            expect(entrance.active).toBe(true);
            expect(entrance.gate.closed).toBe(false);
            for(let i=0;i<240 && entrance.active;i++) {
                entrance.update(player,1,1.8,0.6);
                expect(walls.overlaps(player.getHitbox())).toBe(false);
            }
            expect(entrance.active).toBe(false);
            expect(player.y).toBe(landing);
            expect(entrance.gate.closed).toBe(true);
            const disabled = new DungeonEntrance(world.rooms[0],25,new WallCollider(world,25),player,false);
            expect(disabled.active).toBe(false);
            expect(disabled.gate.closed).toBe(true);
        }
        expect(variants.size).toBe(2);
    });
    it("opens proximity doors but never overrides combat seals or vault gates", () => {
        const world = generateTemplateWorld(44), walls = new WallCollider(world,25), player = new Player(0,0);
        const encounter = new RoomEncounter(world,25,walls);
        const vaults = createVaults(world,25,walls,createRandom(44));
        const doors = new HallwayDoors(world,25,walls);
        expect(doors.doors.length).toBe(world.corridors.length*2);
        const door = doors.doors.find(d=>d.room.recommendedEnemyCount && !d.locked);
        const [col,row] = door.gate.tiles[0];
        place(player,col,row);
        expect(walls.gateBlocks(col,row)).toBe(true);
        doors.update(player,60,45,0.22);
        expect(door.opened).toBe(true);
        expect(walls.gateBlocks(col,row)).toBe(false);
        for(const gate of door.room.gates) gate.closed=true;
        doors.update(player,60,100,0.05);
        expect(walls.gateBlocks(col,row)).toBe(true);
        for(const vault of vaults) {
            place(player,...vault.gate.tiles[0]);
            doors.update(player,60,100,0.05);
            expect(vault.gate.closed).toBe(true);
            expect(walls.gateBlocks(...vault.gate.tiles[0])).toBe(true);
        }
    });
    it("retains one chest per treasure room across size settings", () => {
        for(const chestScale of [0.65,0.75,1]) for(let seed=0;seed<20;seed++) {
            const world = generateTemplateWorld(seed,{chestScale,chestCount:3});
            const walls = new WallCollider(world,25);
            const vaults = createVaults(world,25,walls,createRandom(seed));
            const chests = [...vaults.map(v=>v.chest),...spawnChests(world,25,createRandom(seed),1)];
            expect(chests.length).toBe(3);
            expect(new Set(chests.map(c=>world.roomIds.get(Math.floor(c.x/25),Math.floor(c.y/25)))).size).toBe(3);
        }
    });
    it("reveals visited rooms only and resets history on a new floor", () => {
        const world = generateTemplateWorld(51), player = new Player(0,0), map = new DungeonMap(world,25);
        place(player,...world.start); map.update(player);
        expect([...map.visited]).toEqual([0]);
        const room = world.rooms[1], [x,y] = room.focus;
        expect(map.seen.has((room.y+y)*world.cols+room.x+x)).toBe(false);
        place(player,room.x+x,room.y+y); map.update(player);
        expect(map.visited.has(room.id)).toBe(true);
        expect(map.pending.length).toBeGreaterThan(0);
        const small=map.panelSize(1280,720,75,180,340);
        map.expanded=true;
        expect(map.panelSize(1280,720,75,180,340)).toBeGreaterThan(small);
        expect(new DungeonMap(world,25).seen.size).toBe(0);
    });
    it("eases camera focus and clamps persistent settings", () => {
        const camera = new Camera(3);
        camera.setView(900,600); camera.setBounds(2000,2000); camera.snapTo(500,500);
        camera.followRoom(500,500,[700,700],0.3,1,0.08);
        expect(camera.x).toBeGreaterThan(500);
        expect(camera.x).toBeLessThan(501);
        const config = new GameSettings({}); registerDungeonSettings(config);
        expect(config.import({"Dungeon.chestScale":0,"Dungeon.doorSpeed":9,"Dungeon.minimapLarge":999})).toBe(true);
        expect(config.get("Dungeon.chestScale")).toBe(0.65);
        expect(config.get("Dungeon.doorSpeed")).toBe(1);
        expect(config.get("Dungeon.minimapLarge")).toBe(600);
        const data={}; const storage={getItem:key=>data[key],setItem:(key,value)=>data[key]=value};
        config.save(storage); const loaded=new GameSettings({}); registerDungeonSettings(loaded); loaded.load(storage);
        expect(loaded.get("Dungeon.chestScale")).toBe(0.65);
        loaded.reset("Dungeon"); expect(loaded.get("Dungeon.chestScale")).toBe(0.75);
    });
});
