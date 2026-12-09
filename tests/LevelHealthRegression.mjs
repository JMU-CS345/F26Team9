import assert from "node:assert/strict";
import { PlayerStats } from "../src/entities/player.js";

for (const wizardClass of Object.keys(PlayerStats.CLASSES)) {
    const stats = new PlayerStats();
    stats.applyClass(wizardClass);
    const startingHealth = stats.maxHealth;
    stats.takeDamage(55);
    stats.spendMana(20);
    assert.equal(stats.gainExperience(99), 0);
    assert.equal(stats.health, startingHealth - 55);
    assert.equal(stats.gainExperience(1), 1);
    assert.equal(stats.maxHealth, startingHealth + 10);
    assert.equal(stats.health, startingHealth - 45);
    assert.equal(stats.mana, stats.maxMana);
    assert.equal(stats.gainExperience(500), 2);
    assert.equal(stats.maxHealth, startingHealth + 30);
    assert.equal(stats.health, startingHealth - 25);
    assert.equal(stats.changeLevel(2), 2);
    assert.equal(stats.maxHealth, startingHealth + 50);
    assert.equal(stats.health, startingHealth - 5);
    assert.equal(stats.changeLevel(-4), -4);
    assert.equal(stats.maxHealth, startingHealth + 10);
    assert.equal(stats.health, startingHealth - 5);
    stats.heal(1000);
    assert.equal(stats.gainExperience(200), 1);
    assert.equal(stats.health, stats.maxHealth);
    assert.equal(stats.changeLevel(-100), -2);
    assert.equal(stats.health, startingHealth);
    console.log(`PASS level-up health, mana and developer level changes: ${wizardClass}`);
}
