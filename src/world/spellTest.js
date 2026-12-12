import { World, FLOOR, FLOOR_VARIANTS, buildWalls } from "./worldGenerator.js";
import { TileLayer } from "./tileLayer.js";
import { ITEM_CATALOG } from "../progression/itemCatalog.js";
import { MAX_ITEMS } from "../progression/inventory.js";

export function createSpellTestWorld() {
    const world=new World(26,22);
    world.roomIds=new TileLayer(world.cols,world.rows,-1);
    world.corridors=[];
    const room={id:0,x:2,y:2,w:22,h:18,category:"Spell Test",templateId:"spell-test",
        focus:[11,9],recommendedEnemyCount:8,state:"unvisited",doors:[],floor:[],
        markers:{E:[],B:[],P:[],C:[],T:[]}};
    world.rooms.push(room);
    for(let y=2;y<20;y++)for(let x=2;x<24;x++){
        world.floor.set(x,y,FLOOR.COBBLE*FLOOR_VARIANTS+(x+y)%4);
        world.roomIds.set(x,y,0);room.floor.push([x-2,y-2]);
    }
    world.start=[13,15];buildWalls(world);
    world.torches=[{col:5,row:1},{col:12,row:1},{col:20,row:1},{col:5,row:20},{col:12,row:20},{col:20,row:20}];
    return world;
}

// The developer menu still references the same Inventory object; only its storage
// and contents are temporarily swapped. No test purchases can touch a real save.
export function beginTestInventory(inventory, fill = true) {
    const previous={storage:inventory.storage,quantities:{...inventory.quantities},bindings:{...inventory.bindings},
        bag:inventory.bag.slice(),equipment:inventory.equipment.slice(),gold:inventory.gold,school:inventory.school,goldMultiplier:inventory.goldMultiplier};
    inventory.storage={getItem:()=>null,setItem:()=>{}};
    if (fill) fillTestInventory(inventory);
    return previous;
}
export function fillTestInventory(inventory) {
    inventory.bag.fill(null);inventory.equipment.fill(null);
    for(const key of inventory.keys)inventory.bindings[key]=null;
    for(const item of ITEM_CATALOG)inventory.quantities[item.id]=0;
    for(const item of ITEM_CATALOG)if(!item.retired)inventory.setQuantity(item.id,item.type==="spell"?1:MAX_ITEMS);
    inventory.gold=9999;
    inventory.assign("heal_spell","g");
    inventory.assign("fire_bolt","h");
    inventory.assign("healing_potion","j");
}
export function restoreTestInventory(inventory,previous){Object.assign(inventory,previous);inventory.save();}
