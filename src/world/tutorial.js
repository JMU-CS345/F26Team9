import { World, FLOOR, WALL, FLOOR_VARIANTS, buildWalls } from "./worldGenerator.js";
import { TileLayer } from "./tileLayer.js";
import { Enemy } from "../entities/enemy.js";
import { drawArt } from "../rendering/spriteArt.js";
import { XpDrop } from "./xpDrop.js";
import { gameSettings } from "../config/gameSettings.js";
import { keyBindings } from "../config/accessibility.js";

/** The movement keys as the tutorial names them, "WASD" by default. */
function moveKeys() {
    const labels = ["moveUp", "moveLeft", "moveDown", "moveRight"].map(id => keyBindings.label(id));
    return labels.every(l => l.length === 1) ? labels.join("") : labels.join("/");
}

// Fixed layout, using the same tile layers, room ownership, and collision as a dungeon.
export function createTutorialWorld() {
    const world = new World(100, 26);
    world.roomIds = new TileLayer(world.cols, world.rows, -1);
    world.corridors = [];
    const paint = (x, y, room) => {
        world.floor.set(x, y, FLOOR.COBBLE * FLOOR_VARIANTS + (x + y) % 4);
        if (!room) return;
        world.roomIds.set(x, y, room.id);
        room.floor.push([x - room.x, y - room.y]);
    };
    const room = (x, y, w, h, count, category) => {
        const r = { id: world.rooms.length, x, y, w, h, category,
            templateId: "tutorial", focus: [Math.floor(w / 2), Math.floor(h / 2)],
            recommendedEnemyCount: count, state: "unvisited", doors: [], floor: [],
            markers: { E: [], B: [], P: [], C: [], T: [] } };
        world.rooms.push(r);
        for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) paint(col, row, r);
        return r;
    };
    const connector = (x, y, w, h, from, to) => {
        const cells = [];
        for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) {
            paint(col, row, null); cells.push([col, row]);
        }
        world.corridors.push({ from, to, cells, points: [[x, y], [x + w - 1, y]] });
    };
    const start = room(2, 4, 18, 17, 2, "Start");
    const hall = room(21, 11, 24, 3, 2, "Tutorial hallway");
    // A three-tile-wide staircase of floor tiles gives a clear 45-degree shot.
    for (let i = 0; i < 5; i++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        for (const sign of [-1, 1]) {
            const x = 26 + i + dx, y = 12 + sign * i + dy;
            if (world.roomIds.get(x, y) !== hall.id) paint(x, y, hall);
        }
    }
    // The two divider walls create sheltered pockets with wide approaches.
    const divider = (x, y) => {
        world.floor.set(x, y, FLOOR.EMPTY);
        world.roomIds.set(x, y, -1);
    };
    for (let row = 4; row <= 10; row++) divider(15, row);
    for (let col = 2; col <= 13; col++) divider(col, 16);
    start.floor = start.floor.filter(([dx,dy]) => world.isFloor(start.x+dx,start.y+dy));

    const combat = room(46, 5, 17, 15, 2, "Open combat");
    room(77, 10, 5, 5, 0, "Tutorial rewards");
    room(91, 10, 5, 5, 0, "Tutorial stairs");
    connector(20, 11, 1, 3, 0, 1);
    connector(45, 11, 1, 3, 1, 2);
    connector(63, 11, 14, 3, 2, 3);
    connector(82, 11, 9, 3, 3, 4);
    // Seal the combat room at its own entrances, not at the ends of the halls.
    combat.doors = [{ used: true, side: "W", tiles: [[-1,6],[-1,7],[-1,8]] },
        { used: true, side: "E", tiles: [[17,6],[17,7],[17,8]] }];
    world.start = [6, 10];
    buildWalls(world);
    world.torches = [[6,3],[11,3],[17,3],[5,16],[11,16],[30,6],
        [30,18],[35,10],[41,10],[50,4],[57,4],[63,17],[68,10],[74,10],
        [79,9],[85,10],[89,10],[93,9]]
        .filter(([x,y]) => world.walls.get(x,y) !== WALL.NONE).map(([col,row]) => ({col,row}));
    return world;
}

export class Tutorial {
    constructor(world, tileSize, walls, sprites, inventory, player) {
        this.t = tileSize;
        this.inventory = inventory;
        this.player = player;
        this.stage = "move";
        this.start = this.center(...world.start);
        this.aim = this.center(26, 12);
        // Draw only where the branch opens onto the main hallway.
        this.branchOpening = [];
        for (let col = 21; col < 45; col++) {
            if (world.isFloor(col, 10) && world.isFloor(col, 11)) this.branchOpening.push([col, 10]);
            if (world.isFloor(col, 14) && world.isFloor(col, 13)) this.branchOpening.push([col, 13]);
        }
        this.exit = this.center(93, 12);
        this.attackId = inventory.getAssigned("h").id;
        this.prepareLoadout();
        this.gates = [20, 45, 63, 82].map(col => {
            const gate = { tiles: [11,12,13].map(row => [col,row]), horizontal: false, closed: true };
            walls.addGate(gate);
            return gate;
        });
        const spawn = (type, col, row, id, dummy) => {
            const [x,y] = this.center(col,row);
            const enemy = new Enemy(x-12.5,y-12.5,sprites[type], { type, health: dummy ? 1 : 3, speed: 0.8, damage: 3 });
            enemy.roomId = id;
            enemy.tutorialDummy = dummy;
            enemy.xpAmount = dummy ? 0 : 12;
            return enemy;
        };
        this.enemies = [spawn("skeleton", 5, 18, 0, true), spawn("skeleton", 17, 6, 0, true),
            spawn("skeleton", 30, 8, 1, true), spawn("skeleton", 30, 16, 1, true), spawn("goblin", 57, 7, 2, false),
            spawn("skeleton", 60, 17, 2, false)];
    }

    center(col,row) { return [(col+0.5)*this.t,(row+0.5)*this.t]; }
    near(point, distance) {
        return Math.hypot(this.player.x + this.player.size/2 - point[0],
            this.player.y + this.player.size/2 - point[1]) <= distance;
    }
    hotkey(id) {
        const slot = this.inventory.findSlot(id);
        return this.inventory.keys.includes(slot) ? slot : null;
    }
    get equipped() {
        return this.inventory.readSlot("j") === "healing_potion" && this.inventory.readSlot("h") === this.attackId
            && this.inventory.readSlot("gear:0") === "mana_charm";
    }
    prepareLoadout() {
        for (const item of this.inventory.ownedItems()) {
            if (![this.attackId, "healing_potion", "mana_charm"].includes(item.id)) this.inventory.setQuantity(item.id, 0);
        }
        this.inventory.setQuantity("healing_potion", 1);
        if (!this.inventory.has("mana_charm")) this.inventory.add("mana_charm");
        for (const key of this.inventory.keys) this.inventory.bindings[key] = key === "h" ? this.attackId : null;
        this.inventory.equipment.fill(null);
        this.inventory.bag.fill(null);
        this.inventory.bag[0] = "healing_potion";
        this.inventory.bag[1] = "mana_charm";
        this.inventory.save();
    }
    prepareInventory() {
        this.player.stats.health = Math.max(1, this.player.stats.maxHealth - 30);
    }
    // Keep the branch visible and shootable, but never let the player walk into it.
    constrainMovement(previous) {
        const box = this.player.getHitbox();
        if (box.x + box.w/2 >= 21*this.t && box.x + box.w/2 < 45*this.t && (box.y < 11*this.t || box.y + box.h > 14*this.t)) {
            this.player.x = previous.x;
            this.player.y = previous.y;
            this.player.stop();
        }
    }
    canCast(key, spaceHeld) {
        const id = this.inventory.getAssigned(key)?.id;
        if (this.stage === "attack") return id === this.attackId;
        if (this.stage === "heal") return id === "healing_potion";
        if (this.stage === "aim") return id === this.attackId && spaceHeld &&
            this.player.direction === (this.enemies[2].isAlive() ? "northeast" : "southeast") && this.near(this.aim, 12);
        return this.stage === "combat" || this.stage === "rewards" || this.stage === "stairs";
    }
    potionUsed() {
        if (this.stage === "heal") {
            this.stage = "hall";
            this.gates[0].closed = false;
        }
    }
    mapOpened() {
        if (this.stage === "map") {
            this.stage = "combat";
            this.gates[1].closed = false;
        }
    }
    update(inventoryOpen, frames = 1) {
        if (this.stage === "move" && !this.near(this.start, 6)) this.stage = "attack";
        if (this.stage === "attack" && this.enemies.slice(0, 2).every(enemy => !enemy.isAlive())) {
            this.prepareInventory(); this.stage = "inventory";
        }
        if (this.stage === "inventory" && this.equipped) this.stage = inventoryOpen ? "close" : "heal";
        if (this.stage === "close" && !this.equipped) this.stage = "inventory";
        if (this.stage === "close" && !inventoryOpen) this.stage = "heal";
        if (this.stage === "heal" && !this.equipped) this.stage = "inventory";
        if (this.stage === "hall" && this.near(this.aim, 32)) this.stage = "aim";
        if (this.stage === "aim" && !this.enemies[2].isAlive() && !this.enemies[3].isAlive()) this.stage = "map";
        if (this.stage === "combat" && this.enemies.slice(4).every(enemy => !enemy.isAlive())) {
            this.stage = "rewards";
            this.rewardFrames = 0;
            this.gates[2].closed = false;
        }
        if (this.stage === "rewards") {
            this.rewardFrames += frames;
            if (this.rewardFrames >= 480) {
                this.stage = "stairs";
                this.gates[3].closed = false;
            }
        }
        return this.stage === "stairs" && this.near(this.exit, 22);
    }
    get inventoryGuide() {
        if (!["inventory", "close", "heal"].includes(this.stage)) return null;
        if (this.inventory.readSlot("j") !== "healing_potion") return {
            source: this.inventory.findSlot("healing_potion"), destination: "j",
            item: "Healing Potion", label: "J on the HOTBAR", step: 1
        };
        if (this.inventory.readSlot("gear:0") !== "mana_charm") return {
            source: this.inventory.findSlot("mana_charm"), destination: "gear:0",
            item: "Mana Crystal", label: "E1 in EQUIPMENT", step: 2
        };
        return { complete: this.equipped };
    }
    get message() {
        switch (this.stage) {
            case "move": return moveKeys() + " to walk.";
            case "attack": return `${keyBindings.slotLabel(this.hotkey(this.attackId) || "h")} to attack. Defeat the two marked enemies in the room.`;
            case "inventory": return "You took damage! " + keyBindings.label("inventory") + " to open inventory. Follow the green slots to equip your items.";
            case "close": return keyBindings.label("inventory") + " to close inventory.";
            case "heal": return `${this.hotkey("healing_potion") ? keyBindings.slotLabel(this.hotkey("healing_potion")) : ""} to heal with your potion.`;
            case "hall": return "Walk down the hallway to the marked tile.";
            case "aim": return !this.hotkey(this.attackId) ? keyBindings.label("inventory") + ": put your attack spell back in the hotbar." : `Stand on the marked tile. Hold ${keyBindings.label("interact")} + ${keyBindings.label(this.enemies[2].isAlive() ? "moveUp" : "moveDown")} + ${keyBindings.label("moveRight")} to stand still and aim diagonally, then press ${keyBindings.slotLabel(this.hotkey(this.attackId) || "h")} to attack.`;
            case "map": return keyBindings.label("map") + " to open the map.";
            case "combat": return "Enemies will fire projectiles at you. Dodge them! Kill all enemies in a room to open the doors.";
            case "rewards": return this.rewardFrames < 240 ? "Enemies here drop XP and coins. Spend XP and coins in town between dungeon levels." : "If you die, you return to the previous floor via town (or retry level 1). Unspent XP and potions are lost.";
            case "stairs": return "Follow the hallway to the stairs to enter dungeon level 1.";
        }
    }
    forcefieldTiles() {
        return this.branchOpening;
    }
    drawForcefield() {
        if (["move", "attack", "inventory", "close", "heal"].includes(this.stage)) return;
        const t = this.t;
        const frame = Math.floor(frameCount / 12) % 2;
        for (const [col, row] of this.forcefieldTiles()) {
            drawArt("effects/tutorial-forcefield.png", frame, 0, 2, 1, col * t, (row + 0.5) * t, t, t, 220);
        }
    }
    drawPulse(enemy) {
        if (!enemy?.isAlive()) return;
        const cx = enemy.x + enemy.size / 2;
        const cy = enemy.y + enemy.size / 2;
        const pulse = 18 + 3 * Math.sin(frameCount / 10);
        const size = pulse * 2 + 4;
        drawArt("standard/warning-ring.png", Math.floor(frameCount / 10) % 3, 0, 3, 1,
            cx - size / 2, cy - size / 2, size, size, 180);
    }

    display() {
        const t = this.t;
        for (const enemy of this.enemies) this.drawPulse(enemy);
        this.drawForcefield();
        for (const gate of this.gates) if (gate.closed) for (const [x,y] of gate.tiles) {
            drawArt("dungeon/vault-gates.png",1,0,2,1,x*t,y*t,t,t);
        }
        if (this.stage === "hall" || this.stage === "aim") {
            drawArt("standard/target.png", 0, 0, 1, 1, this.aim[0] - t / 2, this.aim[1] - t / 2, t, t);
        }
        drawArt("v12/stairs-down.png",0,0,1,1,this.exit[0]-t,this.exit[1]-t,2*t,2*t);
    }
}

// Tutorial combat demonstrates the existing attracted-pickup behavior with coins.
export class TutorialCoin extends XpDrop {
    constructor(x,y,amount,inventory) { super(x,y,amount); this.inventory = inventory; }
    collect(player) {
        if (this.collected || Math.hypot(this.x-player.x-player.size/2,this.y-player.y-player.size/2) > gameSettings.get("Drops & objects.xpRadius")) return false;
        this.inventory.addGold(this.amount); this.collected = true; return true;
    }
    display() { drawArt("pickups/gold-coin.png",0,0,1,1,this.x-6,this.y-6,12,12); }
}
