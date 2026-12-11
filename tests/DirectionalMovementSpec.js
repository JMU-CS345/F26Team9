import { GameSettings } from "../src/config/gameSettings.js";
import { Entity } from "../src/entities/entity.js";
import { Player, PlayerStats, StatBars } from "../src/entities/player.js";
import { DeveloperMenu } from "../src/ui/developerMenu.js";
import { createPlayerSprites } from "../src/sketch.js";
import { tickBuffs } from "../src/combat/expandedEffects.js";
import { SpellCaster } from "../src/combat/spellCaster.js";
import { Inventory, ITEM_CATALOG } from "../src/ui/inventory.js";

/**
 * Jasmine tests for MageQuest's shared movement and facing logic.
 * These do not require a p5.js canvas or character artwork.
 */
describe("Entity movement and facing", function () {
    const directions = [
        { dx:  0, dy: -1, name: "north" },
        { dx:  1, dy: -1, name: "northeast" },
        { dx:  1, dy:  0, name: "east" },
        { dx:  1, dy:  1, name: "southeast" },
        { dx:  0, dy:  1, name: "south" },
        { dx: -1, dy:  1, name: "southwest" },
        { dx: -1, dy:  0, name: "west" },
        { dx: -1, dy: -1, name: "northwest" }
    ];

    for (const testCase of directions) {
        it("faces " + testCase.name + " for its movement vector", function () {
            const entity = new Entity(50, 50);
            entity.move(testCase.dx, testCase.dy, 200, 200);
            expect(entity.direction).toBe(testCase.name);
        });
    }

    it("moves the correct distance horizontally", function () {
        const entity = new Entity(50, 50, 32, 3);
        entity.move(1, 0, 200, 200);
        expect(entity.x).toBe(53);
        expect(entity.y).toBe(50);
    });

    it("normalizes diagonal movement", function () {
        const entity = new Entity(50, 50, 32, 3);
        entity.move(1, 1, 200, 200);
        const distance = Math.hypot(entity.x - 50, entity.y - 50);
        expect(distance).toBeCloseTo(3, 10);
        expect(entity.x - 50).toBeCloseTo(3 / Math.sqrt(2), 10);
        expect(entity.y - 50).toBeCloseTo(3 / Math.sqrt(2), 10);
    });

    it("normalizes arbitrary enemy movement vectors", function () {
        const entity = new Entity(50, 50, 32, 5);
        entity.move(3, 4, 200, 200);
        expect(entity.x).toBeCloseTo(53, 10);
        expect(entity.y).toBeCloseTo(54, 10);
    });

    it("chooses the nearest of eight directions for arbitrary vectors", function () {
        const entity = new Entity(50, 50);
        entity.move(10, 1, 200, 200);
        expect(entity.direction).toBe("east");
        entity.move(-1, -10, 200, 200);
        expect(entity.direction).toBe("north");
    });

    it("keeps its last facing direction when stationary", function () {
        const entity = new Entity(50, 50);
        entity.move(-1, -1, 200, 200);
        const previousX = entity.x;
        const previousY = entity.y;
        entity.move(0, 0, 200, 200);
        expect(entity.direction).toBe("northwest");
        expect(entity.x).toBe(previousX);
        expect(entity.y).toBe(previousY);
    });

    it("stays within all four canvas boundaries", function () {
        const entity = new Entity(0, 0, 32, 10);

        entity.move(-1, -1, 100, 80);
        expect(entity.x).toBe(0);
        expect(entity.y).toBe(0);
        expect(entity.direction).toBe("northwest");

        entity.x = 68;
        entity.y = 48;
        entity.move(1, 1, 100, 80);
        expect(entity.x).toBe(68);
        expect(entity.y).toBe(48);
        expect(entity.direction).toBe("southeast");
    });

    it("does not produce negative positions on a small canvas", function () {
        const entity = new Entity(0, 0, 32, 3);
        entity.move(1, 1, 20, 20);
        expect(entity.x).toBe(0);
        expect(entity.y).toBe(0);
    });

    it("allows an entity without sprites", function () {
        const entity = new Entity(50, 50);
        expect(entity.sprites).toEqual({});
        entity.move(0, -1, 200, 200);
        expect(entity.direction).toBe("north");
        expect(entity.sprites[entity.direction]).toBeUndefined();
    });

    it("selects a directional sprite through the facing property", function () {
        const northSprite = { width: 16, height: 24 };
        const entity = new Entity(50, 50, 32, 3, {
            north: northSprite
        });
        entity.move(0, -1, 200, 200);
        expect(entity.sprites[entity.direction]).toBe(northSprite);
    });
});

describe("Player keyboard input and Entity inheritance", function () {
    const codes = { a: 65, d: 68, w: 87, s: 83, space: 32 };
    let pressedKeys;
    let previousKeyIsDown;

    beforeEach(function () {
        pressedKeys = new Set();
        previousKeyIsDown = window.keyIsDown;
        window.keyIsDown = code => pressedKeys.has(code);
    });

    afterEach(function () {
        if (previousKeyIsDown === undefined) {
            delete window.keyIsDown;
        } else {
            window.keyIsDown = previousKeyIsDown;
        }
    });

    function holdKeys(...names) {
        pressedKeys.clear();
        for (const name of names) {
            pressedKeys.add(codes[name]);
        }
    }

    const inputs = [
        { keys: ["w"],      name: "north" },
        { keys: ["w", "d"], name: "northeast" },
        { keys: ["d"],      name: "east" },
        { keys: ["s", "d"], name: "southeast" },
        { keys: ["s"],      name: "south" },
        { keys: ["s", "a"], name: "southwest" },
        { keys: ["a"],      name: "west" },
        { keys: ["w", "a"], name: "northwest" }
    ];

    for (const testCase of inputs) {
        it("faces " + testCase.name + " for WASD keys", function () {
            const player = new Player(50, 50);
            holdKeys(...testCase.keys);
            player.handleInput(200, 200);
            expect(player.direction).toBe(testCase.name);
        });
    }

    it("inherits Entity movement and facing", function () {
        const player = new Player(50, 50);
        expect(player instanceof Entity).toBe(true);
        expect(player.speed).toBe(2);

        holdKeys("w");
        player.handleInput(200, 200);
        expect(player.y).toBeCloseTo(49.25, 8);
        expect(player.direction).toBe("north");
    });

    it("cancels A and D without movement", function () {
        const player = new Player(50, 50);
        holdKeys("a", "d");
        player.handleInput(200, 200);
        expect(player.x).toBe(50);
        expect(player.y).toBe(50);
        expect(player.direction).toBe("south");
    });

    it("cancels W and S without movement", function () {
        const player = new Player(50, 50);
        holdKeys("w", "s");
        player.handleInput(200, 200);
        expect(player.x).toBe(50);
        expect(player.y).toBe(50);
        expect(player.direction).toBe("south");
    });

    it("allows unopposed movement when one pair cancels", function () {
        const player = new Player(50, 50);
        holdKeys("a", "d", "w");
        player.handleInput(200, 200);
        expect(player.direction).toBe("north");
        expect(player.x).toBe(50);
        expect(player.y).toBeCloseTo(49.25, 8);
    });

    it("retains the previous direction when every key cancels", function () {
        const player = new Player(50, 50);
        holdKeys("d");
        player.handleInput(200, 200);
        const previousX = player.x;
        const previousY = player.y;

        holdKeys("w", "s", "a", "d");
        player.handleInput(200, 200);
        // Opposing keys cancel input, but existing velocity slows by friction.
        expect(player.x > previousX).toBe(true);
        expect(player.y).toBe(previousY);
        expect(player.direction).toBe("east");
    });

    it("normalizes diagonal player movement", function () {
        const player = new Player(50, 50);
        holdKeys("w", "d");
        player.handleInput(200, 200);
        // First update accelerates by 0.75 pixels/frame in total.
        expect(Math.hypot(player.x - 50, player.y - 50))
            .toBeCloseTo(0.75, 10);
    });

    it("coasts to a stop with normal friction while Space is held", function () {
        for (const friction of [0.05, 0.25, 0.75]) {
            const player = new Player(50, 50);
            const released = new Player(50, 50);
            player.friction = released.friction = friction;
            holdKeys("d");
            player.handleInput(200, 200);
            released.handleInput(200, 200);
            const x = player.x;
            holdKeys("space", "d");
            player.handleInput(200, 200);
            expect(player.x).toBeGreaterThan(x);
            expect(player.vx).toBeCloseTo(0.75 * (1 - friction), 10);
            holdKeys();
            released.handleInput(200, 200);
            expect(player.x).toBe(released.x);
            expect(player.vx).toBe(released.vx);
            holdKeys("space", "d");
            for (let i = 0; i < 100; i++) player.handleInput(200, 200);
            expect(player.y).toBe(50);
            expect(player.vx).toBe(0);
            expect(player.vy).toBe(0);
            expect(player.isMoving).toBe(false);
            expect(player.walkFrame).toBe(0);
        }
    });

    it("can aim independently while coasting and retain that facing", function () {
        const player = new Player(50, 50);
        holdKeys("d");
        player.handleInput(200, 200);
        holdKeys("space", "w");
        player.handleInput(200, 200);
        expect(player.vx).toBeGreaterThan(0);
        expect(player.vy).toBe(0);
        expect(player.direction).toBe("north");
        holdKeys("space");
        player.handleInput(200, 200);
        expect(player.direction).toBe("north");
    });

    it("still checks wall collisions while coasting with Space held", function () {
        const player = new Player(50, 50);
        const edge = player.getHitbox().x + player.getHitbox().w + 0.5;
        const wall = { x: edge, y: 0, w: 16, h: 200 };
        const walls = { hits: box => box.x + box.w > edge ? [wall] : [] };
        player.vx = 2;
        holdKeys("space", "w");
        player.handleInput(200, 200, walls);
        expect(player.x).toBeCloseTo(50.5, 10);
        expect(player.vx).toBe(0);
        expect(player.direction).toBe("north");
    });

    it("allows stationary aiming in all eight directions", function () {
        const player = new Player(50, 50);
        for (const testCase of inputs) {
            holdKeys("space", ...testCase.keys);
            player.handleInput(200, 200);
            expect(player.direction).toBe(testCase.name);
            expect(player.x).toBe(50);
            expect(player.y).toBe(50);
        }
    });

    it("preserves facing with no direction or opposing keys while standing still", function () {
        const player = new Player(50, 50);
        holdKeys("space", "w");
        player.handleInput(200, 200);
        holdKeys("space");
        player.handleInput(200, 200);
        expect(player.direction).toBe("north");
        holdKeys("space", "a", "d", "w", "s");
        player.handleInput(200, 200);
        expect(player.direction).toBe("north");
        expect(player.x).toBe(50);
        expect(player.y).toBe(50);
    });

    it("resumes normal movement when Space is released", function () {
        const player = new Player(50, 50);
        holdKeys("space", "d");
        player.handleInput(200, 200);
        holdKeys("d");
        player.handleInput(200, 200);
        expect(player.x).toBeCloseTo(50.75, 8);
        expect(player.isMoving).toBe(true);
    });

    it("can cast in the new facing direction without moving", function () {
        const player = new Player(50, 50);
        holdKeys("space", "w");
        player.handleInput(200, 200);
        const spells = new SpellCaster({ fireball: {} });
        expect(spells.cast("fire_bolt", player)).toBe(true);
        expect(spells.effects[0].dy).toBeLessThan(0);
        expect(player.x).toBe(50);
        expect(player.y).toBe(50);
    });

    it("allows future enemies to reuse Entity movement", function () {
        class Enemy extends Entity {
            chase(targetX, targetY, canvasWidth, canvasHeight) {
                this.move(targetX - this.x, targetY - this.y,
                          canvasWidth, canvasHeight);
            }
        }

        const enemy = new Enemy(50, 50, 32, 2);
        enemy.chase(50, 0, 200, 200);
        expect(enemy.direction).toBe("north");
        expect(enemy.y).toBe(48);
    });
});

describe("Two-frame walking animation", function () {
    it("begins on the standing frame", function () {
        const entity = new Entity(50, 50);
        expect(entity.walkFrame).toBe(0);
        expect(entity.isMoving).toBe(false);
    });

    it("switches to walking frame 1 after eight movement updates", function () {
        const entity = new Entity(50, 50);
        for (let i = 0; i < 7; i++) {
            entity.move(1, 0, 500, 500);
        }
        expect(entity.walkFrame).toBe(0);
        entity.move(1, 0, 500, 500);
        expect(entity.walkFrame).toBe(1);
        expect(entity.isMoving).toBe(true);
    });

    it("alternates back to frame 0 after another eight updates", function () {
        const entity = new Entity(50, 50);
        for (let i = 0; i < 16; i++) entity.move(1, 0, 500, 500);
        expect(entity.walkFrame).toBe(0);
    });

    it("resets to standing when no movement is requested", function () {
        const entity = new Entity(50, 50);
        for (let i = 0; i < 8; i++) entity.move(0, -1, 500, 500);
        expect(entity.walkFrame).toBe(1);
        entity.move(0, 0, 500, 500);
        expect(entity.walkFrame).toBe(0);
        expect(entity.isMoving).toBe(false);
        expect(entity.direction).toBe("north");
    });

    it("stops the animation when pushing against a wall", function () {
        const entity = new Entity(68, 50, 32, 3);
        entity.move(1, 0, 100, 100);
        expect(entity.isMoving).toBe(false);
        expect(entity.walkFrame).toBe(0);
        expect(entity.direction).toBe("east");
    });

    it("stop() freezes the entity without losing its facing direction", function () {
        const entity = new Entity(50, 50);
        for (let i = 0; i < 8; i++) entity.move(1, -1, 500, 500);
        const previousX = entity.x;
        const previousY = entity.y;
        entity.stop();
        expect(entity.x).toBe(previousX);
        expect(entity.y).toBe(previousY);
        expect(entity.direction).toBe("northeast");
        expect(entity.walkFrame).toBe(0);
    });

    it("chooses the two correct image objects for the active direction", function () {
        const standing = { width: 64, height: 64 };
        const walking = { width: 64, height: 64 };
        const entity = new Entity(50, 50, 32, 3, {
            north: [standing, walking]
        });
        entity.move(0, -1, 500, 500);
        expect(entity.getCurrentSprite()).toBe(standing);
        for (let i = 1; i < 8; i++) entity.move(0, -1, 500, 500);
        expect(entity.getCurrentSprite()).toBe(walking);
    });

    it("still supports a single image for entities without animation", function () {
        const image = { width: 16, height: 16 };
        const entity = new Entity(50, 50, 32, 3, { west: image });
        entity.move(-1, 0, 500, 500);
        expect(entity.getCurrentSprite()).toBe(image);
    });

    it("uses the first sprite if only one animation frame is available", function () {
        const first = { width: 16, height: 16 };
        const entity = new Entity(50, 50, 32, 3, { east: [first] });
        for (let i = 0; i < 8; i++) entity.move(1, 0, 500, 500);
        expect(entity.getCurrentSprite()).toBe(first);
    });
});


describe("Sprite sheet frame mapping", function () {
    it("extracts exactly two frames for all eight directions", function () {
        const calls = [];
        const sheet = {
            get: function (x, y, w, h) {
                calls.push([x, y, w, h]);
                return { x: x, y: y, width: w, height: h };
            }
        };
        const sprites = createPlayerSprites(sheet);
        const names = [
            "south", "southeast", "east", "northeast",
            "north", "northwest", "west", "southwest"
        ];
        expect(Object.keys(sprites).length).toBe(8);
        expect(calls.length).toBe(16);

        for (let col = 0; col < names.length; col++) {
            expect(sprites[names[col]].length).toBe(2);
            expect(sprites[names[col]][0].x).toBe(col * 64);
            expect(sprites[names[col]][0].y).toBe(0);
            expect(sprites[names[col]][1].x).toBe(col * 64);
            expect(sprites[names[col]][1].y).toBe(64);
            expect(sprites[names[col]][0].width).toBe(64);
            expect(sprites[names[col]][1].height).toBe(64);
        }
    });
});


describe("Smooth player movement", function () {
    it("begins slower than the maximum speed", function () {
        const player = new Player(100, 100);
        player.moveSmooth(1, 0, 500, 500);
        expect(player.vx).toBeCloseTo(0.75, 10);
        expect(player.x).toBeCloseTo(100.75, 10);
    });

    it("accelerates smoothly and reaches the base speed", function () {
        const player = new Player(100, 100);
        player.speed = 3; // Fixed so the expected values below stay exact.
        for (let i = 0; i < 8; i++) player.moveSmooth(1, 0, 500, 500);
        expect(player.vx).toBe(3);
        expect(player.vy).toBe(0);
    });

    it("never exceeds the base speed", function () {
        const player = new Player(100, 100);
        player.speed = 3; // Fixed so the expected values below stay exact.
        for (let i = 0; i < 40; i++) player.moveSmooth(1, 1, 600, 600);
        expect(Math.hypot(player.vx, player.vy)).toBeCloseTo(3, 10);
    });

    it("uses equal diagonal and straight-line acceleration", function () {
        const straight = new Player(100, 100);
        const diagonal = new Player(100, 100);
        straight.moveSmooth(1, 0, 500, 500);
        diagonal.moveSmooth(1, 1, 500, 500);
        expect(Math.hypot(diagonal.vx, diagonal.vy))
            .toBeCloseTo(straight.vx, 10);
    });

    it("applies friction and eventually comes to a complete stop", function () {
        const player = new Player(100, 100);
        player.speed = 3; // Fixed so the expected values below stay exact.
        for (let i = 0; i < 8; i++) player.moveSmooth(1, 0, 500, 500);
        const beforeRelease = player.x;
        player.moveSmooth(0, 0, 500, 500);
        expect(player.vx).toBeCloseTo(2.25, 10);
        expect(player.x > beforeRelease).toBe(true);
        for (let i = 0; i < 100; i++) player.moveSmooth(0, 0, 500, 500);
        expect(player.vx).toBe(0);
        expect(player.vy).toBe(0);
        expect(player.isMoving).toBe(false);
        expect(player.walkFrame).toBe(0);
    });

    it("keeps its facing direction while coasting", function () {
        const player = new Player(100, 100);
        for (let i = 0; i < 4; i++) player.moveSmooth(-1, -1, 500, 500);
        player.moveSmooth(0, 0, 500, 500);
        expect(player.direction).toBe("northwest");
    });

    it("cancels opposite keys while allowing existing momentum to slow", function () {
        const player = new Player(100, 100);
        player.moveSmooth(1, 0, 500, 500);
        const before = player.x;
        player.moveSmooth(0, 0, 500, 500);
        expect(player.x > before).toBe(true);
        expect(player.vx).toBeCloseTo(0.5625, 10);
    });

    it("takes time to reverse direction", function () {
        const player = new Player(100, 100);
        for (let i = 0; i < 5; i++) player.moveSmooth(1, 0, 500, 500);
        const initialVX = player.vx;
        player.moveSmooth(-1, 0, 500, 500);
        expect(player.vx < initialVX && player.vx > 0).toBe(true);
        for (let i = 0; i < 5; i++) player.moveSmooth(-1, 0, 500, 500);
        expect(player.vx < 0).toBe(true);
        expect(player.direction).toBe("west");
    });

    it("stops horizontal velocity against the right boundary", function () {
        const player = new Player(67, 40);
        player.moveSmooth(1, 0, 100, 100);
        expect(player.x).toBe(67.75);
        player.moveSmooth(1, 0, 100, 100);
        expect(player.x).toBe(68);
        expect(player.vx).toBe(0);
    });

    it("can still move vertically when horizontal motion is blocked", function () {
        const player = new Player(68, 40);
        player.moveSmooth(1, -1, 100, 100);
        expect(player.x).toBe(68);
        expect(player.vx).toBe(0);
        expect(player.y < 40).toBe(true);
    });

    it("respects a small canvas's boundaries", function () {
        const player = new Player(0, 0);
        player.moveSmooth(-1, -1, 20, 20);
        expect(player.x).toBe(0);
        expect(player.y).toBe(0);
        expect(player.vx).toBe(0);
        expect(player.vy).toBe(0);
    });

    it("updates speed and acceleration immediately", function () {
        const player = new Player(100, 100);
        player.speed = 5;
        player.acceleration = 1.5;
        player.moveSmooth(1, 0, 500, 500);
        expect(player.vx).toBeCloseTo(1.5, 10);
        for (let i = 0; i < 10; i++) player.moveSmooth(1, 0, 500, 500);
        expect(player.vx).toBe(5);
    });

    it("changing friction changes the coasting distance", function () {
        const grippy = new Player(100, 100);
        const slippery = new Player(100, 100);
        grippy.friction = 0.75;
        slippery.friction = 0.05;
        grippy.vx = 3;
        slippery.vx = 3;
        grippy.moveSmooth(0, 0, 500, 500);
        slippery.moveSmooth(0, 0, 500, 500);
        expect(grippy.vx < slippery.vx).toBe(true);
    });

    it("uses frame scale to keep acceleration time-based", function () {
        const oneFrame = new Player(100, 100);
        const halfFrames = new Player(100, 100);
        oneFrame.moveSmooth(1, 0, 500, 500, 1);
        halfFrames.moveSmooth(1, 0, 500, 500, 0.5);
        halfFrames.moveSmooth(1, 0, 500, 500, 0.5);
        expect(halfFrames.vx).toBeCloseTo(oneFrame.vx, 10);
    });

    it("clamps unusually large frame time values", function () {
        const player = new Player(100, 100);
        player.speed = 3; // Fixed so the expected values below stay exact.
        player.moveSmooth(1, 0, 500, 500, 999);
        expect(player.vx).toBeCloseTo(2.25, 10);
        expect(player.x).toBeCloseTo(106.75, 10);
    });

    it("stop clears momentum and freezes the animation", function () {
        const player = new Player(100, 100);
        for (let i = 0; i < 9; i++) player.moveSmooth(1, 0, 500, 500);
        const facing = player.direction;
        const x = player.x;
        player.stop();
        expect(player.vx).toBe(0);
        expect(player.vy).toBe(0);
        expect(player.walkFrame).toBe(0);
        expect(player.direction).toBe(facing);
        player.moveSmooth(0, 0, 500, 500);
        expect(player.x).toBe(x);
    });

    it("can adjust animation frame delay without changing movement", function () {
        const player = new Player(100, 100);
        player.animationDelay = 3;
        for (let i = 0; i < 3; i++) player.moveSmooth(1, 0, 500, 500);
        expect(player.walkFrame).toBe(1);
    });
});

describe("Developer menu settings", function () {
    function mockStorage() {
        const data = {};
        return {
            getItem: key => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null,
            setItem: (key, value) => { data[key] = value; }
        };
    }

    function makeMenu(storage = mockStorage()) {
        const player = new Player(100, 100);
        const fontMenu = { getTextSize: () => 18 };
        return { player, storage, developer: new DeveloperMenu(player, fontMenu, storage) };
    }

    it("starts with sensible movement defaults", function () {
        const { player, developer } = makeMenu();
        expect(player.speed).toBe(2);
        expect(player.acceleration).toBe(0.75);
        expect(player.friction).toBe(0.25);
        expect(player.animationDelay).toBe(8);
        expect(developer.isOpen).toBe(false);
    });

    it("uses P-style toggle and arrow navigation", function () {
        const { player, developer } = makeMenu();
        developer.toggle();
        developer.handleInput("arrowdown");
        developer.handleInput("enter");
        expect(developer.isOpen).toBe(true);
        developer.handleInput("arrowdown"); // select Base Speed
        expect(developer.selectedSetting).toBe(1);
        developer.handleInput("arrowright");
        expect(player.speed).toBe(2.25);
        developer.handleInput("arrowleft");
        expect(player.speed).toBe(2);
        developer.toggle();
        expect(developer.isOpen).toBe(false);
    });

    it("makes friction adjustable and persistent", function () {
        const { player, storage, developer } = makeMenu();
        developer.toggle();
        developer.handleInput("arrowdown");
        developer.handleInput("enter");
        developer.handleInput("arrowright");
        expect(player.friction).toBe(0.3);
        developer.toggle();
        const second = new Player(100, 100);
        new DeveloperMenu(second, { getTextSize: () => 18 }, storage);
        expect(second.friction).toBe(0.3);
    });

    it("adjusts acceleration and animation delay independently", function () {
        const { player, developer } = makeMenu();
        developer.toggle();
        developer.handleInput("arrowdown");
        developer.handleInput("enter");
        developer.handleInput("arrowdown");
        developer.handleInput("arrowdown");
        developer.handleInput("arrowright");
        expect(player.acceleration).toBe(0.8);
        developer.handleInput("arrowdown");
        developer.handleInput("arrowleft");
        expect(player.animationDelay).toBe(7);
        expect(player.speed).toBe(2);
    });

    it("clamps adjustments to allowed bounds", function () {
        const { player, developer } = makeMenu();
        developer.toggle();
        developer.handleInput("arrowdown");
        developer.handleInput("enter");
        for (let i = 0; i < 100; i++) developer.handleInput("arrowleft");
        expect(player.friction).toBe(0.05);
        developer.handleInput("arrowdown");
        for (let i = 0; i < 100; i++) developer.handleInput("arrowright");
        expect(player.speed).toBe(8);
    });

    it("ignores invalid values from storage", function () {
        const storage = mockStorage();
        storage.setItem("mageQuestDeveloperSettings", JSON.stringify({
            friction: "oops", speed: 100, acceleration: null, animationDelay: -5
        }));
        const { player } = makeMenu(storage);
        expect(player.friction).toBe(0.25);
        expect(player.speed).toBe(8);
        expect(player.acceleration).toBe(0.75);
        expect(player.animationDelay).toBe(3);
    });

    it("uses a separate storage key from the regular menu", function () {
        const { storage, developer } = makeMenu();
        developer.toggle();
        developer.handleInput("arrowdown");
        developer.handleInput("enter");
        developer.handleInput("arrowright");
        expect(storage.getItem("mageQuestDeveloperSettings") !== null).toBe(true);
        expect(storage.getItem("mageQuestSettings")).toBe(null);
    });

    it("does not change movement settings when the menu is closed", function () {
        const { player, developer } = makeMenu();
        developer.handleInput("arrowright");
        expect(player.friction).toBe(0.25);
    });
});

/** Jasmine unit tests for player stats and the stat bars that show them. */
describe("Player stats", function () {
    describe("PlayerStats", function () {
        it("starts with full health and mana at level 1", function () {
            const stats = new PlayerStats();
            expect(stats.health).toBe(stats.maxHealth);
            expect(stats.mana).toBe(stats.maxMana);
            expect(stats.level).toBe(1);
            expect(stats.experience).toBe(0);
        });

        it("lowers health when taking damage, never below zero", function () {
            const stats = new PlayerStats({ maxHealth: 100 });
            stats.takeDamage(30);
            expect(stats.health).toBe(70);
            stats.takeDamage(500);
            expect(stats.health).toBe(0);
            expect(stats.isAlive()).toBe(false);
        });

        it("ignores negative damage and heals no higher than the maximum", function () {
            const stats = new PlayerStats({ maxHealth: 100 });
            stats.takeDamage(-20);
            expect(stats.health).toBe(100);
            stats.takeDamage(50);
            stats.heal(80);
            expect(stats.health).toBe(100);
        });

        it("spends mana only when there is enough", function () {
            const stats = new PlayerStats({ maxMana: 20 });
            expect(stats.spendMana(15)).toBe(true);
            expect(stats.mana).toBe(5);
            expect(stats.spendMana(10)).toBe(false);
            expect(stats.mana).toBe(5);
        });

        it("regenerates mana over time up to the maximum", function () {
            const stats = new PlayerStats({ maxMana: 20 });
            stats.spendMana(20);
            stats.update(60);
            expect(stats.mana).toBeCloseTo(PlayerStats.MANA_REGEN * 60);
            stats.update(100000);
            expect(stats.mana).toBe(20);
        });

        it("levels up when experience fills the bar, carrying the rest over", function () {
            const stats = new PlayerStats({ maxHealth: 100, maxMana: 50 });
            stats.takeDamage(55);
            stats.spendMana(20);
            expect(stats.gainExperience(130)).toBe(1);
            expect(stats.level).toBe(2);
            expect(stats.experience).toBe(30);
            expect(stats.maxHealth).toBe(110);
            expect(stats.health).toBe(55);
            expect(stats.maxMana).toBe(60);
            expect(stats.mana).toBe(60);
        });

        it("can gain several levels at once", function () {
            const stats = new PlayerStats();
            stats.takeDamage(55);
            // 100 for level 2, then 200 for level 3.
            expect(stats.gainExperience(310)).toBe(2);
            expect(stats.level).toBe(3);
            expect(stats.experience).toBe(10);
            expect(stats.maxHealth).toBe(120);
            expect(stats.health).toBe(65);
        });

        it("stays at full health when levelling up without damage", function () {
            const stats = new PlayerStats();
            stats.gainExperience(100);
            expect(stats.health).toBe(110);
            expect(stats.maxHealth).toBe(110);
        });

        it("changes level directly, never going below 1", function () {
            const stats = new PlayerStats({ maxHealth: 100, maxMana: 50 });
            stats.takeDamage(40);
            expect(stats.changeLevel(5)).toBe(5);
            expect(stats.level).toBe(6);
            expect(stats.maxHealth).toBe(150);
            expect(stats.health).toBe(110);
            expect(stats.maxMana).toBe(100);
            expect(stats.changeLevel(-10)).toBe(-5);
            expect(stats.level).toBe(1);
            expect(stats.maxHealth).toBe(100);
            expect(stats.health).toBe(100);
            expect(stats.maxMana).toBe(50);
        });

        it("takes its starting stats from the chosen wizard class", function () {
            const stats = new PlayerStats();
            stats.applyClass("Earth");
            expect(stats.wizardClass).toBe("Earth");
            expect(stats.maxHealth).toBe(150);
            expect(stats.health).toBe(150);
            expect(stats.maxMana).toBe(30);
            expect(stats.mana).toBe(30);
            expect(stats.attack).toBe(50);
            expect(stats.defense).toBe(20);
        });

        it("keeps the bars in step with the class stats", function () {
            const stats = new PlayerStats();
            stats.applyClass("Mind");
            const bars = new StatBars(stats);
            stats.takeDamage(35);
            expect(bars.fraction("health")).toBe(0.5);
            expect(bars.valueText("health")).toBe("35 / 70");
            expect(bars.valueText("mana")).toBe("50 / 50");
        });

        it("rejects an unknown class", function () {
            expect(() => new PlayerStats().applyClass("Water")).toThrow();
        });
    });

    describe("StatBars", function () {
        it("shows how full each bar is", function () {
            const stats = new PlayerStats({ maxHealth: 100, maxMana: 50 });
            const bars = new StatBars(stats);
            stats.takeDamage(25);
            stats.spendMana(10);
            stats.gainExperience(50);
            expect(bars.fraction("health")).toBe(0.75);
            expect(bars.fraction("mana")).toBe(0.8);
            expect(bars.fraction("experience")).toBe(0.5);
            expect(bars.valueText("health")).toBe("75 / 100");
            expect(bars.valueText("experience")).toBe("Lv 1   50 / 100");
        });

        it("leaves a trail after a hit that drains toward the new health", function () {
            const stats = new PlayerStats({ maxHealth: 100 });
            const bars = new StatBars(stats);
            stats.takeDamage(50);
            bars.update(1);
            expect(bars.trails.health).toBeGreaterThan(0.5);
            for (let i = 0; i < 300; i++) bars.update(1);
            expect(bars.trails.health).toBeCloseTo(0.5, 2);
        });

        it("flashes when health drops, then fades", function () {
            const stats = new PlayerStats();
            const bars = new StatBars(stats);
            bars.update(1);
            expect(bars.hurt).toBe(0);
            stats.takeDamage(10);
            bars.update(1);
            expect(bars.hurt).toBe(1);
            for (let i = 0; i < StatBars.HURT_TIME; i++) bars.update(1);
            expect(bars.hurt).toBe(0);
        });

        it("does not flash or leave a trail when healing", function () {
            const stats = new PlayerStats();
            stats.takeDamage(50);
            const bars = new StatBars(stats);
            stats.heal(30);
            bars.update(1);
            expect(bars.hurt).toBe(0);
            expect(bars.trails.health).toBe(0.8);
        });

        it("does not show a level up as lost experience", function () {
            const stats = new PlayerStats();
            stats.gainExperience(90);
            const bars = new StatBars(stats);
            stats.gainExperience(20);
            bars.update(1);
            expect(bars.trails.experience).toBe(bars.fraction("experience"));
        });
    });

    describe("in the game", function () {
        const art = { fireball: {}, iceball: {}, sparkle: {} };

        it("lowers the player's health when the player takes damage", function () {
            const player = new Player(0, 0);
            player.takeDamage(20);
            expect(player.stats.health).toBe(player.stats.maxHealth - 20);
        });

        it("spends mana to cast a spell and refuses when there is not enough", function () {
            const player = new Player(0, 0);
            const spells = new SpellCaster(art);
            const before = player.stats.mana;
            expect(spells.cast("fire_bolt", player)).toBe(true);
            expect(player.stats.mana).toBeLessThan(before);

            player.stats.spendMana(player.stats.mana);
            expect(spells.cast("ice_shard", player)).toBe(false);
            expect(spells.effects.length).toBe(1);
        });

        it("restores health with the heal spell", function () {
            const player = new Player(0, 0);
            player.takeDamage(50);
            const spells = new SpellCaster(art);
            expect(spells.cast("heal_spell", player)).toBeTrue();
            expect(player.stats.health).toBe(player.stats.maxHealth - 50);
            for (let i = 0; i < 480; i++) {
                spells.update(1, 1000, 1000);
                tickBuffs(player, 1);
            }
            expect(player.stats.health).toBeCloseTo(player.stats.maxHealth - 20, 5);
        });

        it("does not expose the old health, mana and level test controls", function () {
            const storage = { getItem: () => null, setItem() {} };
            const player = new Player(0, 0);
            const menu = new DeveloperMenu(player, {}, storage);
            expect(menu.categories.map(category => category.label)).toEqual(["Movement & camera"]);
            expect(menu.rowCount).toBe(5);
        });
    });
});

describe("Mage frame margin cleanup", function () {
    it("clears only the detached right-margin pixels in the cached frames", function () {
        const sheet = { get: () => ({
            pixels: new Uint8ClampedArray(64 * 64 * 4).fill(255),
            loadPixels() {}, updatePixels() {}
        }) };
        const frames = createPlayerSprites(sheet);
        const pixels = frames.east[0].pixels;
        expect(pixels[51 * 4 + 3]).toBe(255);
        expect(pixels[52 * 4 + 3]).toBe(0);
        expect(pixels[(63 * 64 + 63) * 4 + 3]).toBe(0);
    });
});

describe("Live developer sidebar", function () {
    function makeSidebar() {
        const player = new Player(100, 100);
        const storage = { getItem: () => null, setItem() {} };
        const dev = new DeveloperMenu(player, { getTextSize: () => 18 }, storage);
        dev.toggle();
        return { dev, player };
    }

    it("does not consume gameplay keys as setting changes", function () {
        const { dev, player } = makeSidebar();
        dev.handleInput("arrowdown");
        dev.handleInput("enter");
        for (const key of ["w", "a", "s", "d", "h", "j", "k", "l", " "]) dev.handleInput(key);
        expect(player.friction).toBe(0.25);
        expect(dev.selectedSetting).toBe(0);
        player.moveSmooth(1, 0, 500, 500);
        expect(player.x).toBeGreaterThan(100);
    });

    it("retains the selected category after P closes and reopens it", function () {
        const { dev } = makeSidebar();
        dev.handleInput("arrowdown");
        dev.handleInput("enter");
        dev.handleInput("arrowdown");
        dev.toggle();
        dev.toggle();
        expect(dev.category.label).toBe("Movement & camera");
        expect(dev.selectedSetting).toBe(1);
        dev.handleInput("escape");
        expect(dev.category.label).toBe("Movement & camera");
        dev.handleInput("shiftright");
        expect(dev.category).toBeNull();
    });

    it("uses elapsed time for repeat and drops released keys", function () {
        const { dev, player } = makeSidebar();
        dev.handleInput("arrowdown");
        dev.handleInput("enter");
        dev.handleInput("arrowright");
        dev.beginRepeat("arrowright", 0);
        dev.updateRepeat(149, () => true);
        expect(player.friction).toBe(0.3);
        dev.updateRepeat(150, () => true);
        expect(player.friction).toBe(0.35);
        dev.updateRepeat(1000, () => false);
        expect(player.friction).toBe(0.35);
        expect(dev.heldKey).toBeNull();
    });
});


describe("Developer menu playtesting shortcuts", function () {
    it("runs a registered shortcut only with Enter, not movement or slider keys", function () {
        const storage = { getItem: () => null, setItem: () => {} };
        const dev = new DeveloperMenu({ stats: null }, { getTextSize: () => 18 }, storage,
            null, null, new GameSettings({}));
        let calls = 0;
        dev.addAction("Teleport to town", () => calls++);
        dev.toggle();
        dev.categoryIndex = dev.categories.findIndex(category => category.label === "Playtesting");
        dev.handleInput("enter");
        dev.handleInput("d");
        dev.handleInput("arrowright");
        expect(calls).toBe(0);
        dev.handleInput("enter");
        expect(calls).toBe(1);
    });
});
