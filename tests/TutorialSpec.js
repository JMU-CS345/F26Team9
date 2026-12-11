import { createTutorialWorld, Tutorial, TutorialCoin } from '../src/world/tutorial.js';
import { WallCollider } from '../src/world/wallCollider.js';
import { Player } from '../src/entities/player.js';
import { Inventory } from '../src/ui/inventory.js';
import { applyGear } from '../src/combat/itemEffects.js';
import { gameSettings } from '../src/config/gameSettings.js';
import '../src/entities/floorBoss.js';

function setup() {
    const inventory = new Inventory({getItem:()=>null, setItem:()=>{}});
    inventory.startNewGame('fire_bolt');
    const world = createTutorialWorld();
    const walls = new WallCollider(world,25);
    const player = new Player(0,0);
    const tutorial = new Tutorial(world,25,walls,{},inventory,player);
    const place = point => { player.x=point[0]-player.size/2; player.y=point[1]-player.size/2; };
    place(tutorial.start);
    return {inventory,world,walls,player,tutorial,place};
}

describe('Interactive tutorial', () => {
    it('requires movement, inventory placement and a potion before opening the first gate', () => {
        const {tutorial,player,inventory,walls} = setup();
        expect(tutorial.stage).toBe('move');
        expect(tutorial.canCast('h',false)).toBeFalse();
        player.x+=10; tutorial.update(false);
        expect(tutorial.stage).toBe('attack');
        tutorial.enemies[0].takeDamage(99); tutorial.enemies[1].takeDamage(99); tutorial.update(false);
        expect(player.stats.health).toBe(70);
        expect(inventory.findSlot('healing_potion')).toBe('bag:0');
        expect(walls.gateBlocks(20,12)).toBeTrue();
        expect(inventory.swapSlots('bag:0','j')).toBeTrue();
        tutorial.update(true); expect(tutorial.stage).toBe('inventory');
        expect(inventory.swapSlots('bag:1','gear:0')).toBeTrue();
        tutorial.update(true); expect(tutorial.stage).toBe('close');
        tutorial.update(false); expect(tutorial.stage).toBe('heal');
        expect(tutorial.message).toContain('J to heal');
        tutorial.potionUsed(); expect(walls.gateBlocks(20,12)).toBeFalse();
    });
    it('requires a diagonal stationary shot and opening the map', () => {
        const {tutorial,player,place,walls} = setup();
        tutorial.stage='hall'; place(tutorial.aim); tutorial.update(false);
        player.direction='east'; expect(tutorial.canCast('h',true)).toBeFalse();
        player.direction='northeast'; expect(tutorial.canCast('h',false)).toBeFalse();
        expect(tutorial.canCast('h',true)).toBeTrue();
        const previous={x:player.x,y:player.y};player.y-=60;tutorial.constrainMovement(previous);
        expect(player.y).toBe(previous.y);
        tutorial.enemies[2].takeDamage(99);tutorial.update(false);
        expect(tutorial.stage).toBe('aim');player.direction='southeast';expect(tutorial.canCast('h',true)).toBeTrue();
        tutorial.enemies[3].takeDamage(99);tutorial.update(false);
        expect(tutorial.stage).toBe('map');expect(walls.gateBlocks(45,12)).toBeTrue();
        tutorial.mapOpened();expect(walls.gateBlocks(45,12)).toBeFalse();
    });
    it('awards gold once and applies the mana charm only while equipped', () => {
        const {inventory,player,tutorial,place} = setup();
        inventory.add('mana_charm');player.stats.mana=0;applyGear(player,inventory);player.stats.update(60);
        const base=player.stats.mana;
        inventory.swapSlots(inventory.findSlot('mana_charm'),'gear:0');
        player.stats.mana=0;applyGear(player,inventory);player.stats.update(60);
        expect(player.stats.mana).toBeCloseTo(base*(1+gameSettings.get("Inventory.Passive equipment.manaRegen")));
        place(tutorial.exit);
        const coin=new TutorialCoin(...tutorial.exit,5,inventory);
        expect(coin.collect(player)).toBeTrue();expect(coin.collect(player)).toBeFalse();expect(inventory.gold).toBe(5);
    });
    it('permits up to 7200 frames without altering projectile defaults', () => {
        const key='Enemies.skeleton.sword.life';
        expect(gameSettings.definitions.get(key).max).toBe(7200);
        expect(gameSettings.defaultValue(key)).toBe(gameSettings.defaults[key]);
        expect(gameSettings.definitions.get('Minibosses.slime.Patterns.life').max).toBe(7200);
    });
});
