import assert from "node:assert/strict";
import test from "node:test";
import { CheckpointStorage, CHECKPOINT_KEY } from "../src/progression/checkpointStorage.js";
import { SaveGame } from "../src/progression/saveGame.js";
import { Inventory } from "../src/ui/inventory.js";
import { Upgrades } from "../src/progression/upgrades.js";
import { BattlePass } from "../src/progression/battlePass.js";
import { Player } from "../src/entities/player.js";
import { applyGear } from "../src/combat/itemEffects.js";
import { gameSettings } from "../src/config/gameSettings.js";
import { GameOver } from "../src/ui/gameOver.js";
import { beginTestInventory, restoreTestInventory } from "../src/world/spellTest.js";

function disk() {
    const data = new Map();
    return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
}
function models(storage) {
    const player = new Player(0,0);
    player.stats.balance = gameSettings;
    return { storage, player, inventory: new Inventory(storage), upgrades: new Upgrades(storage),
        pass: new BattlePass(storage), save: new SaveGame(storage) };
}
function commit(m, floor = 1) {
    m.inventory.save(); m.upgrades.save(); m.pass.save();
    m.save.save({stats:m.player.stats,dungeonLevel:floor,bossesDefeated:floor-1,bossOrder:[2,0,3,1]});
    return m.storage.commit();
}
function start(d = disk()) {
    const m = models(new CheckpointStorage(d));
    m.player.stats.applyClass("Fire");
    m.inventory.startNewGame("fire_bolt");
    m.inventory.addGold(200);
    m.player.stats.experience = 70;
    return { d,m };
}
function restored(storage) {
    storage.restore();
    const m = models(storage), data = m.save.load();
    SaveGame.restoreStats(m.player.stats,data);
    applyGear(m.player,m.inventory);
    m.player.stats.heal(m.player.stats.maxHealth); m.player.stats.restoreMana(m.player.stats.maxMana);
    return { ...m,data };
}

test("all four models are committed together; intermediate dungeon changes never reach disk", () => {
    const {d,m} = start(); assert.equal(commit(m,4),true);
    const snapshot=d.getItem(CHECKPOINT_KEY);
    m.inventory.addGold(50); m.inventory.consume("healing_potion");
    m.upgrades.buy("vitality",m.player.stats); m.pass.addXp(100);
    assert.equal(d.getItem(CHECKPOINT_KEY),snapshot);
    const r=restored(new CheckpointStorage(d));
    assert.equal(r.data.dungeonLevel,4); assert.equal(r.data.bossesDefeated,3);
    assert.deepEqual(r.data.bossOrder,[2,0,3,1]); assert.equal(r.inventory.gold,200);
    assert.equal(r.inventory.getQuantity("healing_potion"),3); assert.equal(r.upgrades.rank("vitality"),0);
    assert.equal(r.player.stats.experience,70); assert.equal(r.pass.xp,0);
});
test("arrival and departure commit new progression and town purchases", () => {
    const {d,m}=start();commit(m,4);m.inventory.addGold(100);m.pass.addXp(100);commit(m,5);
    m.upgrades.buy("vitality",m.player.stats); m.pass.buyPremium(m.inventory);
    m.inventory.addGold(m.pass.claim(1,"free").amount);commit(m,5);
    m.inventory.addGold(1000);m.pass.addXp(500);
    const r=restored(new CheckpointStorage(d));
    assert.equal(r.data.dungeonLevel,5);assert.equal(r.inventory.gold,225);
    assert.equal(r.upgrades.rank("vitality"),1);assert.equal(r.player.stats.experience,40);
    assert.equal(r.pass.premium,true);assert.equal(r.pass.isClaimed(1,"free"),true);assert.equal(r.pass.xp,100);
});
test("death rollback restores working copy without touching disk", () => {
    const {d,m}=start();commit(m);const original=d.getItem(CHECKPOINT_KEY);
    m.inventory.consume("healing_potion");m.player.stats.takeDamage(999);m.inventory.addGold(40);
    const r=restored(m.storage);
    assert.equal(r.inventory.getQuantity("healing_potion"),3);assert.equal(r.inventory.gold,200);
    assert.equal(r.player.stats.health,r.player.stats.maxHealth);assert.equal(r.player.stats.mana,r.player.stats.maxMana);
    assert.equal(d.getItem(CHECKPOINT_KEY),original);assert.equal(r.data.dungeonLevel,1);
});
test("equipment bonuses are not duplicated after repeated checkpoints", () => {
    const {m}=start();
    // Pick equipment from the catalog through the public item lookup.
    const id=Object.keys(m.inventory.quantities).find(id=>m.inventory.getItem(id)?.family==="pendant");
    assert.ok(id);m.inventory.add(id);const index=m.inventory.bag.indexOf(id);assert.ok(index>=0);
    assert.ok(m.inventory.swapSlots("bag:"+index,"gear:0"));applyGear(m.player,m.inventory);
    const max=m.player.stats.maxHealth;assert.ok(m.player.stats.gearHealth>0);commit(m);
    let r=restored(m.storage);assert.equal(r.player.stats.maxHealth,max);commit(r);
    r=restored(m.storage);assert.equal(r.player.stats.maxHealth,max);assert.equal(r.player.stats.health,max);
});
test("old split saves migrate without changing stored progression", () => {
    const d=disk(),m=models(d);m.player.stats.applyClass("Earth");m.inventory.startNewGame("stone_shot");m.inventory.addGold(33);
    m.save.save({stats:m.player.stats,dungeonLevel:3,bossesDefeated:2,bossOrder:[0,1,2,3]});
    const migrated=restored(new CheckpointStorage(d));assert.equal(migrated.inventory.gold,33);assert.equal(migrated.data.dungeonLevel,3);
    commit(migrated,3);m.inventory.addGold(99);assert.equal(restored(new CheckpointStorage(d)).inventory.gold,33);
});
test("reset removes new and legacy progress but preserves settings and unrelated keys", () => {
    const {d,m}=start();commit(m);d.setItem("mageQuestSave_v1","legacy");d.setItem("mageQuestSettings","preferences");d.setItem("unrelated","keep");
    assert.equal(m.storage.reset(),true);assert.equal(d.getItem(CHECKPOINT_KEY),null);assert.equal(d.getItem("mageQuestSave_v1"),null);
    assert.equal(d.getItem("mageQuestSettings"),"preferences");assert.equal(d.getItem("unrelated"),"keep");
    const r=models(new CheckpointStorage(d));assert.equal(r.save.load(),null);assert.equal(r.inventory.gold,0);assert.equal(r.pass.xp,0);
});
test("failed checkpoint write retains the previous committed snapshot", () => {
    const {d,m}=start();commit(m,2);const original=d.getItem(CHECKPOINT_KEY);
    d.setItem=()=>{throw new Error("full")};m.inventory.addGold(50);assert.equal(commit(m,3),false);
    assert.equal(d.getItem(CHECKPOINT_KEY),original);assert.equal(restored(m.storage).data.dungeonLevel,2);
});
test("developer test inventory does not overwrite checkpoint", () => {
    const {d,m}=start();commit(m);const original=d.getItem(CHECKPOINT_KEY);
    const before=beginTestInventory(m.inventory,false);m.inventory.addGold(999);m.inventory.setQuantity("healing_potion",99);
    restoreTestInventory(m.inventory,before);assert.equal(m.inventory.gold,200);assert.equal(m.inventory.getQuantity("healing_potion"),3);
    assert.equal(d.getItem(CHECKPOINT_KEY),original);
});
test("game over text identifies entrance retry and checkpoint town floor", () => {
    assert.match(new GameOver(1,{checkpoint:true,respawnLevel:1}).summaryLines()[3],/entrance.*1/);
    assert.match(new GameOver(6,{checkpoint:true,respawnLevel:4}).summaryLines()[3],/level 4/);
});
test("separate browser profiles have independent saves", () => {
    const {m}=start();commit(m,4);assert.equal(models(new CheckpointStorage(disk())).save.load(),null);
});
