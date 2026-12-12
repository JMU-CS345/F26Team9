// Offline asset and rendering-call regression. No real p5 canvas is used.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { loadArt } from "../src/rendering/spriteArt.js";
import { loadItemIcons } from "../src/ui/itemIcons.js";
import { ITEM_CATALOG } from "../src/ui/inventory.js";
import { RiddleStatue } from "../src/world/riddleStatue.js";
import { Earthquake } from "../src/world/floorHazards.js";
import { LoadingScreen } from "../src/ui/loadingScreen.js";
import { BattlePassScreen } from "../src/ui/battlePassScreen.js";
import { InventoryMenu } from "../src/ui/inventoryMenu.js";
import { drawCursor } from "../src/ui/cursor.js";
import { drawMagicSprite } from "../src/combat/expandedEffects.js";

function png(path) {
    const buffer = readFileSync(new URL("../" + path, import.meta.url));
    assert.equal(buffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", path);
    return { path, width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}
const draws = [];
Object.assign(globalThis, {
    CORNER: "corner", push() {}, pop() {}, translate() {}, rotate() {}, scale() {},
    tint() {}, noTint() {}, imageMode() {}, noStroke() {},
    loadImage(path, loaded) { loaded(png(path)); },
    image(img, x, y, w, h, sx, sy, sw, sh) {
        assert.ok([x, y, w, h].every(Number.isFinite), img.path);
        assert.ok(w > 0 && h > 0, img.path);
        if (sx !== undefined) {
            assert.ok([sx, sy, sw, sh].every(Number.isInteger), img.path + ": whole sprite cells");
            assert.ok(sx >= 0 && sy >= 0 && sx + sw <= img.width && sy + sh <= img.height, img.path);
        }
        draws.push({ path: img.path, sx, sy, sw, sh });
    }
});
const names = readdirSync(new URL("../src/assets/standard/", import.meta.url));
const source = readFileSync(new URL("../src/runtime/startup.js", import.meta.url), "utf8");
for (const name of names) {
    assert.ok(source.includes('"standard/' + name + '"'), "not preloaded: " + name);
    loadArt("standard/" + name);
}
for (const path of ["pickups/gold-coin.png", "pickups/xp-crystal.png", "effects/mind-projectile.png"])
    loadArt(path);
loadItemIcons(ITEM_CATALOG);
for (const item of ITEM_CATALOG) {
    const img = png("src/assets/items/" + item.id + ".png");
    assert.deepEqual([img.width, img.height], [16, 16], item.id);
}
for (const [name, w, h] of [["statue", 56, 19], ["lava", 100, 25], ["loading-rune", 384, 96], ["warning-ring", 120, 40]]) {
    const img = png("src/assets/standard/" + name + ".png");
    assert.deepEqual([img.width, img.height], [w, h], name);
}
const statue = new RiddleStatue(100, 200, () => 0);
for (const [index, state] of ["idle", "asking", "solved", "broken"].entries()) {
    statue.state = state;
    statue.display();
    assert.equal(draws.at(-1).path, "src/assets/standard/statue.png");
    assert.equal(draws.at(-1).sx, index * 14);
}
Earthquake.prototype.drawRock(100, 100, 1);
assert.equal(draws.at(-1).path, "src/assets/standard/rock.png");
Earthquake.prototype.drawStar(100, 100);
assert.equal(draws.at(-1).path, "src/assets/standard/spark.png");
const loading = new LoadingScreen({ kind: "dungeon", random: () => 0 });
loading.drawOrb(100, 100, 390, 1);
assert.equal(draws.at(-1).sx, 288);
InventoryMenu.prototype.drawBackpack(10, 10);
assert.equal(draws.at(-1).path, "src/assets/standard/backpack.png");
drawCursor(10, 20);
assert.equal(draws.at(-1).path, "src/assets/standard/cursor.png");
BattlePassScreen.prototype.drawRewardIcon.call({ lookup: id => ITEM_CATALOG.find(i => i.id === id) }, { kind: "item", id: "healing_potion" }, 40, 40);
assert.equal(draws.at(-1).path, "src/assets/items/healing_potion.png");
for (let age = 0; age < 60; age += 5) {
    drawMagicSprite("mind", 0, 0, 24, age);
    assert.equal(draws.at(-1).sw, 48);
}
console.log(`PASS: ${names.length} preloaded standard PNGs, ${ITEM_CATALOG.length} item PNGs, native animation grids, all statue states and sprite-backed draw calls.`);
