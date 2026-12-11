import { specialEnemyState, selectEnemyTarget, redirectShot, updateTrinity, drawEquipmentEffects } from "./combat/encounterMagic.js";
import { createSpellTestWorld, beginTestInventory, fillTestInventory, restoreTestInventory } from "./world/spellTest.js";
import { EXPANSION_ART, buff, tickBuffs, moveSafely, center, drawMagicSprite } from "./combat/expandedEffects.js";
import { spellSchool } from "./combat/expandedCatalog.js";
import { loadArt, drawArt } from "./rendering/spriteArt.js";
import { Player, PlayerStats, StatBars } from "./entities/player.js";
import { Enemy, ENEMY_TYPES, ENEMY_SPRITE_PATH, ENEMY_ITEM_PATH, createEnemySprites, createEnemyItemSprites, spawnEnemies } from "./entities/enemy.js";
import { Menu } from "./ui/menu.js";
import { Inventory, ITEM_CATALOG, MAX_ITEMS } from "./ui/inventory.js";
import { InventoryMenu } from "./ui/inventoryMenu.js";
import { loadItemIcons, drawItemIcon } from "./ui/itemIcons.js";
import { ItemToasts } from "./ui/itemToast.js";
import { EmoteWheel } from "./ui/emoteWheel.js";
import { drawCursor } from "./ui/cursor.js";
import { PerformanceMonitor } from "./ui/developerStats.js";
import { Projectile } from "./combat/spellEffects.js";
import { debugEnabled, safePlacement, killAllEnemies, teleportPlayerToBossRoom } from "./config/debugSettings.js";
import { ambientColor, tuneLight } from "./config/lightingSettings.js";
import { gameSettings } from "./config/gameSettings.js";
import { DeveloperMenu } from "./ui/developerMenu.js";
import { LightingRenderer } from "./lighting/lightingRenderer.js";
import { SpellCaster } from "./combat/spellCaster.js";
import { loadSpellImages } from "./combat/spellArt.js";
import { createPlayerSprites } from "./entities/playerSprites.js";
export { createPlayerSprites } from "./entities/playerSprites.js";
import { LightOrb } from "./lighting/lightOrb.js";
import { splitXpDrops } from "./world/xpDrop.js";
import { createRandom, generateTemplateWorld } from "./world/worldGenerator.js";
import { shuffleBossOrder, bossArenaForTier } from './world/floorBossRooms.js';
import { roomCountForLevel } from "./world/templateGenerator.js";
import { DungeonEntrance } from "./world/dungeonEntrance.js";
import { HallwayDoors } from "./world/hallwayDoors.js";
import { RoomEncounter, recoverEnemy, allocateRoomXp, roomAtPlayer, combatRoom } from "./world/roomEncounter.js";
import { WorldRenderer } from "./world/worldRenderer.js";
import { Camera } from "./rendering/camera.js";
import { Torch } from "./world/torch.js";
import { WallCollider } from "./world/wallCollider.js";
import { MIN_CHESTS, MAX_CHESTS, spawnChests } from "./world/chest.js";
import { createVaults } from "./world/vault.js";
import { applyGear, useItem, itemSetting } from "./combat/itemEffects.js";
import { Intro, loadIntroImages } from "./ui/intro.js";
import { chooseBossRoom, inRoom, playerAsTarget, minibossReward } from "./entities/miniboss.js";
import { spawnFloorBosses, BOSS_ART_PATHS, bossTestingRows } from "./entities/floorBoss.js";
import { Town } from "./world/town.js";
import { TownRenderer } from "./world/townRenderer.js";
import { FloorChoice } from "./ui/floorChoice.js";
import { GameOver } from "./ui/gameOver.js";
import { ClassChoice } from "./ui/classChoice.js";
import { DungeonMap } from "./ui/dungeonMap.js";
import { GameplayControls } from "./ui/gameplayControls.js";
import { pixelBox, UI, instructionBox } from "./ui/pixelUI.js";
import { Shop, merchantOffers, pickDeal } from "./ui/shop.js";
import { FishingGame, CASTS_PER_VISIT } from "./world/fishing.js";
import { Upgrades } from "./progression/upgrades.js";
import { SaveGame } from "./progression/saveGame.js";
import { CheckpointStorage } from "./progression/checkpointStorage.js";
import { BattlePass } from "./progression/battlePass.js";
import { installTextScale } from "./ui/textScale.js";
import { BattlePassScreen } from "./ui/battlePassScreen.js";
import { LoadingScreen } from "./ui/loadingScreen.js";
import { TownMap, TOWN_MAP_ICONS } from "./ui/townMap.js";
import { Villager, VILLAGER_SHEET_PATHS, createVillagerSprites, nearbyVillager } from "./entities/villager.js";
import { Critters, CRITTER_SHEET_PATHS } from "./world/critters.js";
import { SideQuests, QUEST_ART } from "./world/sideQuests.js";
import { SodaMachine, BubbleStorm, SODA_MACHINE_ART } from "./world/sodaMachine.js";
import { SodaAd } from "./ui/sodaAd.js";
import { ParodyAd } from "./ui/parodyAd.js";
import { SpecialRooms, V12_ART } from "./world/specialRooms.js";
import { HidingBarrels } from "./world/hidingBarrels.js";
import { loadSounds, playSound } from "./sounds/sounds.js";
import { rollFloorHazards } from "./world/floorHazards.js";
import { placeRiddleStatue } from "./world/riddleStatue.js";
import { createTutorialWorld, Tutorial, TutorialCoin } from "./world/tutorial.js";

// Objects used throughout the game.
let player;
let menu;
let developerMenu;
const performanceMonitor = new PerformanceMonitor();
let inventory;
let inventoryMenu;
let playerSpriteSheet;
const hatSheets={};
let enemySpriteSheet;
let enemyItemSprites = {};
let enemyProjectiles = [];
let enemyBombs = [];
function clearEnemyBombs(){for(const bomb of enemyBombs)bomb.dispose?.();enemyBombs=[];}
let xpDrops = [];
let enemySprites;
let enemies = [];
let lighting;
let spellImages;
let spellCaster;
let lightOrb;
let tileSheets;
let world;
let encounter = null;
let tutorial = null;
let spellTest = null;
let lastClearedRoom = null;
let dungeonEntrance = null;
// Where the dungeon map was last drawn, so a click on it can expand it. Null when hidden.
let minimapRect = null;
// When the mouse last moved, in millis(), so the emote wheel can follow it.
let mouseMovedAt = -Infinity;
let lastMouse = null;
let hallwayDoors = null;
let dungeonMap = null;
let gateLightState = "";
let generationMs = 0;
let worldRenderer;
let camera;
let torches = [];
let chests = [];
let vaults = [];
let interactPrompt = null;
let walls;
let statBars;
let hotkeyMessage = "";
let hotkeyMessageFrames = 0;
// Frames left to confirm skipping the tutorial with a second X press or click.
let skipTutorialFrames = 0;
const SKIP_CONFIRM_FRAMES = 180;
let heldSliderDirection = 0;
let heldSliderFrames = 0;
let selectedClass = null;
const classChoice = new ClassChoice();
const gameplayControls = new GameplayControls();
// Opening sequence shown before the class popup.
let intro;
let introImages;

// Dungeon level the player is on, shown in the HUD. Starts at 1.
let dungeonLevel = 1;
// Minibosses defeated so far. Each one makes the next boss a tier tougher.
let bossesDefeated = 0;
let bossOrder = shuffleBossOrder();
// This level's miniboss and the room it guards.
let boss = null;
let floorBosses = [];
let bossRoom = null;
// Spells the miniboss casts. Kept apart from the player's caster, because
// these effects hit the player instead of enemies.
let bossCaster;
let bossTarget;
// Counts down, in 60 FPS frames, once the miniboss falls: the gates open, the
// screen fades out, and the player walks through to the next level. 0 when idle.
let gateTimer = 0;
// Counts down while the next level fades in.
let arriveTimer = 0;
let gateMessage = "";
// Big line on the banner while the screen fades out between areas.
let gateTitle = "";
// Where the fade-out leads: "continue" (next dungeon level) or "town".
let gateDestination = FloorChoice.CONTINUE;
// The "continue or return to town?" panel, shown once a floor's miniboss falls. Null when closed.
let floorChoice = null;
// The "Game Over" screen, shown when the player's health runs out. Null while alive.
let gameOver = null;
// The town shop panel (merchant or wishing fountain) while open. Null when closed.
let shop = null;
// Pip the Peddler's half-price item, rerolled every time the player comes back to town.
let marketDeal = null;
// The pond fishing panel while open, and how many casts are left this town visit.
let fishing = null;
// Villagers' side quests: find something they lost out of the way, bring it back for gold.
let sideQuests;
const fishingCasts = { left: CASTS_PER_VISIT };
// Permanent upgrades, bought with XP and kept through death and between runs.
let upgrades;
let soundMap = {
    fire_bolt: "fireball",
    mind_spike: "mind",
    stone_shot: "boulder",
    heal_spell: "heal"
};
// The run's class, stats, and dungeon level, saved at checkpoints and resumed in town.
let saveGame;
let checkpointStorage;
let debugProgress = false;
// Season progress, kept across runs, and whether its screen was opened with B
// (so closing it returns to the game rather than the pause menu).
let battlePass;
let battlePassFromHotkey = false;
// The loading screen shown while travelling between places, or null.
let loadingScreen = null;

// The town hub: its layout, its art, and the files they load from.
let town;
let townRenderer;
let townAssets;
// The town minimap: the whole town with the fountain, market, dungeon stairs, and fun spots marked.
let townMap;
// Townsfolk who wander the town, chat, and react to the player's spells.
let villagers = [];
let villagerSheets = {};
// The market stall's shopkeeper, drawn from a villager's front-facing frame.
let shopkeeperSprite = null;
// Ducks on the pond, birds that scatter, and the market cat.
let critters;
// The soda machine in the library, the commercial it plays, and the bubbles afterward.
let sodaMachine = null;
let sodaAd = null;
let parodyAd = null;
let adIndex = 0;
let specialRooms = null;
// This floor's hazards: an Earthquake and/or a LavaRoom, or null.
let earthquake = null;
let lavaRoom = null;
// A statue that asks a riddle, answered with an emote; null on most floors.
let riddleStatue = null;
let lastSafePosition = null;
// Parody ads before the dungeon (after the tutorial, at the entrance, from the
// pause menu). Set to true to bring them back.
const SHOW_PARODY_ADS = false;

function showParodyAd(continuation = null) {
    // With the ads turned off, go straight on to whatever the ad was in front of.
    if (!SHOW_PARODY_ADS) { continuation?.(); return; }
    if (!parodyAd) { player.stop(); parodyAd = new ParodyAd(adIndex++, continuation); }
}
function finishParodyAd() {
    const continuation=parodyAd?.continuation;
    parodyAd=null;
    if (continuation) continuation();
}
const sodaBubbles = new BubbleStorm();
// Every barrel in town, which the player can hide in.
let hidingBarrels = new HidingBarrels();
let critterSheets = {};
// True while the player is in the town, false while they are in the dungeon.
// The game starts in the dungeon; the town is reached after clearing a floor.
let inTown = false;
const itemToasts = new ItemToasts();
const emoteWheel = new EmoteWheel();
gameSettings.define("Playtesting.wallCollisions", "Wall Collisions", 1, 0, 1, 1, {sessionOnly:true, hidden:true});
gameSettings.define("Dungeon.damageGrowth", "Enemy damage per floor (fraction)", 0.15, 0, 2, 0.05);



// Size of one world tile in world pixels; the tile art is 25 x 25.
const TILE_SIZE = 25;

// Screen pixels per world pixel. A whole number keeps the pixel art crisp.
const CAMERA_ZOOM = 3;

// Shown behind the world where there are no tiles.
const VOID_COLOR = [16, 14, 18];

// Color where no light reaches. The town is an evening village; the dungeon is nearly dark.
const TOWN_AMBIENT = [0.8, 0.74, 0.66];
const DUNGEON_AMBIENT = [0.16, 0.12, 0.095];

/** Loads character artwork before setup(). */
function preload() {
    playerSpriteSheet = loadImage("src/assets/player/mage-walk-8dir.png");
    for(const id of ["goblin_crown","bat_hat","skull_cap","slime_head"])hatSheets[id]=loadImage(`src/assets/player/mage-${id}.png`);
    enemySpriteSheet = loadImage(ENEMY_SPRITE_PATH);
    spellImages = loadSpellImages();
    loadSounds();
    tileSheets = {
        floor: loadImage("src/assets/tiles/floor-tiles.png"),
        wall: loadImage("src/assets/tiles/wall_tiles_final.png"),
        bossFloors: Array.from({length:11},(_,i)=>loadImage(`src/assets/bosses/floor-${i}.png`)),
        bossMotifs: Array.from({length:11},(_,i)=>loadImage(`src/assets/bosses/motif-${i}.png`))
    };
    loadItemIcons(ITEM_CATALOG);
    townAssets = {
        ground: loadImage("src/assets/town/town.png"),
        canopy: loadImage("src/assets/town/town_canopy.png"),
        posts: loadImage("src/assets/town/town_lanterns.png"),
        strands: loadImage("src/assets/town/town_strands.png"),
        collision: loadImage("src/assets/town/town_collision.png"),
        map: loadImage("src/assets/town/town_map.png"),
        data: loadJSON("src/assets/town/town.json")
    };
    for (const [type, path] of Object.entries(VILLAGER_SHEET_PATHS)) {
        villagerSheets[type] = loadImage(path);
    }
    for (const [kind, path] of Object.entries(CRITTER_SHEET_PATHS)) {
        critterSheets[kind] = loadImage(path);
    }
    introImages = loadIntroImages();
    for (const path of ["dungeon/torch.png", "dungeon/chest.png", "dungeon/chest-blue.png", "dungeon/chest-gold.png", "dungeon/pressure-plates.png",
        "dungeon/vault-gates.png", "dungeon/vault-key.png", "dungeon/vault-lock.png",
        "dungeon/vault-lever.png", "dungeon/vault-runes.png", "pickups/xp-crystal.png",
        "pickups/gold-coin.png", "effects/glint.png", "effects/fire-bomb-blast.png",
        "effects/shield-aura.png", "effects/speed-trail.png", "effects/potion-pulse.png",
        "effects/tutorial-forcefield.png",
        "effects/boss-aura.png", "effects/light-orb.png", "effects/light-orb-halo.png",
        "standard/alert.png", "standard/backpack.png", "standard/barrel-eyes.png",
        "standard/barrel-lid.png", "standard/bubble.png", "standard/check.png",
        "standard/coin-bag.png", "standard/crumb.png", "standard/cursor.png",
        "standard/door-leaf.png", "standard/door-post.png", "standard/door-trim.png",
        "standard/droplet.png", "standard/fountain.png", "standard/gem.png",
        "standard/heart.png", "standard/ice-block.png", "standard/keeper.png",
        "standard/lava.png", "standard/lightning.png", "standard/loading-rune.png",
        "standard/mage.png", "standard/market-awning.png", "standard/market-counter.png",
        "standard/market-posts.png", "standard/map-chest.png", "standard/map-camp.png",
        "standard/map-boss.png", "standard/map-exit.png", "standard/rock.png", "standard/shadow.png",
        "standard/shield-lock.png", "standard/spark.png", "standard/star.png",
        "standard/statue.png", "standard/target.png", "standard/town.png",
        "standard/warm-tile.png", "standard/warning-ring.png",
        ...EXPANSION_ART, ...Object.values(TOWN_MAP_ICONS), ...QUEST_ART, ...BOSS_ART_PATHS, ...V12_ART, SODA_MACHINE_ART]) loadArt(path);
}

/** Initializes the canvas, player, all menus, and saved settings. */
function setup() {
    // Fill the browser window; windowResized() keeps it in sync.
    createCanvas(windowWidth, windowHeight);
    // The Text Size setting scales every textSize() call from here on.
    installTextScale(window);
    noCursor();
    noSmooth();
    // The browser may finish loading the font after p5 has started.
    if (typeof document !== "undefined" && document.fonts) {
        document.fonts.load('16px "Chakra Petch"').then(fonts => {
            if (fonts.length) textFont("Chakra Petch");
        }).catch(() => {});
    }

    player = new Player(0, 0, createPlayerSprites(playerSpriteSheet));
    player.hatSprites=Object.fromEntries(Object.entries(hatSheets).map(([id,sheet])=>[id,createPlayerSprites(sheet)]));
    // Optional attack art must not hold up the initial class-selection screen.
    loadImage(ENEMY_ITEM_PATH, sheet => {
        enemyItemSprites = createEnemyItemSprites(sheet);
    }, error => console.warn("Enemy attack sprites unavailable:", error));
    enemySprites = {};
    for (const type of ENEMY_TYPES) {
        enemySprites[type] = createEnemySprites(enemySpriteSheet, type);
    }
    camera = new Camera(CAMERA_ZOOM);
    camera.setView(width, height);
    worldRenderer = new WorldRenderer(tileSheets.floor, tileSheets.wall, TILE_SIZE);
    worldRenderer.bossFloors = tileSheets.bossFloors;
    worldRenderer.bossMotifs = tileSheets.bossMotifs;
    // Lighting is set up before the first area, because each area picks its own darkness.
    lighting = new LightingRenderer(width, height);
    town = new Town(townAssets.data, Town.cellsFromImage(townAssets.collision), TILE_SIZE);
    townRenderer = new TownRenderer(townAssets.ground, townAssets.canopy, townAssets.posts, townAssets.strands);
    townMap = new TownMap(town, townAssets.map);
    sodaMachine = town.sodaMachine ? new SodaMachine(town.sodaMachine) : null;
    hidingBarrels = new HidingBarrels(town.hidingSpots);
    const villagerSprites = Object.fromEntries(Object.entries(villagerSheets)
        .map(([type, sheet]) => [type, createVillagerSprites(sheet)]));
    villagers = town.villagers.map(spot => new Villager(spot, villagerSprites[spot.type]));
    shopkeeperSprite = villagerSprites.baker?.south?.[0] ?? null;
    critters = new Critters(town.critters, critterSheets);
    sideQuests = new SideQuests(town.questSpots);
    menu = new Menu();
    checkpointStorage = new CheckpointStorage();
    inventory = new Inventory(checkpointStorage);
    upgrades = new Upgrades(checkpointStorage);
    battlePass = new BattlePass(checkpointStorage);
    menu.battlePass = new BattlePassScreen(battlePass, {
        lookup: id => inventory.getItem(id), onClaim: grantBattlePassRewards,
        canReceive: hasRoomFor, wallet: inventory
    });
    saveGame = new SaveGame(checkpointStorage);
    classChoice.saved = saveGame.load();
    developerMenu = new DeveloperMenu(player, menu, localStorage, inventory, camera, gameSettings);
    developerMenu.addAction("Teleport to town", teleportToTown);
    developerMenu.onInventoryChange = markDebugProgress;
    window.addEventListener("blur", () => { developerMenu.heldKey = null; });
    document.addEventListener("visibilitychange", () => performanceMonitor.clear());
    inventoryMenu = new InventoryMenu(inventory, menu);
    createWorld();
    lightOrb = new LightOrb(player.x, player.y);
    spellCaster = new SpellCaster({
        ...spellImages,
        fireCompact: spellImages.fireball?.rows === 1,
        iceCompact: spellImages.iceball?.rows === 1
    });
    spellCaster.balance = gameSettings;
    spellCaster.walls = walls;
    bossCaster = new SpellCaster(spellCaster.art, gameSettings);
    bossCaster.walls = walls;
    bossTarget = playerAsTarget(player);
    statBars = new StatBars(player.stats);
    player.stats.balance = gameSettings;
    developerMenu.onApply = () => {
        player.stats.syncBalance(); applyGear(player, inventory); syncEnemies(); applyLightingSettings();
        player.visualScale = gameSettings.get("Player.visualScale");
        player.combatRadius = gameSettings.get("Player.combatRadius");
        const w=gameSettings.get("Player.hitboxWidth"), h=gameSettings.get("Player.hitboxHeight");
        const old=player.hitbox;
        player.hitbox={x:(32-w)/2,y:30-h,w,h};
        if (walls?.overlaps(player.getHitbox())) player.hitbox=old;
    };
    developerMenu.applySettings();
    addPlayerControls();
    addDebugControls();
    addDungeonControls();
    intro = new Intro(introImages);
    GameOver.loadFonts();
}

/**
 * Generates a new world, moves the player to the middle of the starting room,
 * and points the camera at them.
 */
function createWorld(skipEntrance = false, testArena = null) {
    tutorial = null;
    lastClearedRoom = null;
    player.magicBuffs = {};
    inTown = false;
    lastSafePosition = null;
    lighting.ambient = ambientColor(DUNGEON_AMBIENT, false);
    // A new seed every time, so each run gets a different layout.
    const seed = Date.now() >>> 0;
    const random = createRandom(seed);
    // 2-3 chests per level. One is locked in a vault; with three, two are.
    const chestCount = MIN_CHESTS + Math.floor(random() * (MAX_CHESTS - MIN_CHESTS + 1));
    const started=performance.now();
    const roomCount = roomCountForLevel(dungeonValue("roomCount",12), dungeonValue("roomGrowth",1.1), dungeonLevel);
    const bossTier = dungeonLevel;
    const bossArena = testArena ?? bossArenaForTier(bossOrder, bossTier);
    world = generateTemplateWorld(seed, { bossTier, bossArena, roomCount, chestCount, chestScale: dungeonValue("chestScale", 0.75), extended: true });
    if (!world) throw new Error("Could not generate a dungeon with the required boss route");
    generationMs=performance.now()-started;
    worldRenderer.build(world, 0, 0);
    walls = new WallCollider(world, TILE_SIZE);
    encounter = world.roomIds ? new RoomEncounter(world,TILE_SIZE,walls) : null;
    if (spellCaster) spellCaster.walls = walls;
    enemies = spawnEnemies(world, TILE_SIZE, enemySprites, random, gameSettings, dungeonValue("enemyMultiplier",1));
    if (world.roomIds) for (const room of world.rooms) allocateRoomXp(room,enemies);

    // The miniboss occupies its dedicated arena beyond the mandatory combat rooms.
    bossRoom = chooseBossRoom(world);
    boss = null;
    floorBosses = [];
    if (bossRoom) {
        enemies = enemies.filter(enemy =>
            !inRoom(bossRoom, enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, TILE_SIZE));
        floorBosses = spawnFloorBosses(world, bossRoom, TILE_SIZE, enemySprites, bossTier, random, gameSettings);
        boss = floorBosses[0];
        enemies.push(...floorBosses);
    }
    specialRooms = new SpecialRooms(world, TILE_SIZE, boss?.type ?? "goblin");
    // Some floors quake, and some have a room where the floor turns to lava.
    ({ earthquake, lavaRoom } = rollFloorHazards(world, TILE_SIZE, random,
        room => combatRoom(room) && room !== bossRoom && room.category !== "Miniboss"));
    // Spells still flying on the old level must not carry over.
    if (spellCaster) spellCaster.effects = [];
    if (bossCaster) {
        bossCaster.effects = [];
        bossCaster.walls = walls;
    }

    // Vault gates join the walls; plates, keys, and levers claim their tiles first.
    const usedTiles = new Set(enemies.map(enemy =>
        `${Math.floor((enemy.x+enemy.size/2)/TILE_SIZE)},${Math.floor((enemy.y+enemy.size/2)/TILE_SIZE)}`));
    vaults = createVaults(world, TILE_SIZE, walls, random, usedTiles);
    chests = [...vaults.map(vault => vault.chest),
        ...spawnChests(world, TILE_SIZE, random, Math.max(0, chestCount - vaults.length), usedTiles)];
    // Statues stand in rooms without a fight, so the player can think in peace.
    riddleStatue = placeRiddleStatue(world, TILE_SIZE, random,
        room => !combatRoom(room) && room !== bossRoom && !["Miniboss", "Boss entrance", "Dungeon exit"].includes(room.category),
        usedTiles);
    enemyProjectiles = [];
    clearEnemyBombs();
    xpDrops = [];

    // Each torch hangs just below the wall line of its tile, flickering out of sync.
    torches = world.torches.map(({ col, row }, i) =>
        new Torch((col + 0.5) * TILE_SIZE, (row + 0.5) * TILE_SIZE + 10, i * 37));

    if (world.start) {
        const [col, row] = world.start;
        player.x = (col + 0.5) * TILE_SIZE - player.size / 2;
        player.y = (row + 0.5) * TILE_SIZE - player.size / 2;
        player.stop();
        player.clearKnockback();
    }
    dungeonEntrance = new DungeonEntrance(world.rooms[0], TILE_SIZE, walls, player, !skipEntrance && dungeonValue("entranceEnabled", 1));
    hallwayDoors = new HallwayDoors(world, TILE_SIZE, walls);
    dungeonMap = new DungeonMap(world, TILE_SIZE);
    lighting.setWorld(world, TILE_SIZE, walls.gates);
    gateLightState = walls.gates.map(gate => gate.closed ? '1' : '0').join('');
    // The orb would otherwise fly in from where the player stood on the old level.
    if (lightOrb) lightOrb.snapTo(player, walls);

    interactPrompt = null;
    syncEnemies();
    camera.setBounds(worldWidth(), worldHeight());
    camera.snapTo(player.x + player.size / 2, player.y + player.size / 2);
}

function startTutorial() {
    world = createTutorialWorld();
    worldRenderer.build(world, 0, 0);
    walls = new WallCollider(world, TILE_SIZE);
    encounter = new RoomEncounter(world, TILE_SIZE, walls);
    tutorial = new Tutorial(world, TILE_SIZE, walls, enemySprites, inventory, player);
    enemies = tutorial.enemies;
    inTown = false;
    boss = bossRoom = specialRooms = dungeonEntrance = hallwayDoors = null;
    floorBosses = [];
    earthquake = lavaRoom = riddleStatue = null;
    vaults = []; chests = []; xpDrops = []; enemyBombs = []; enemyProjectiles = [];
    torches = world.torches.map(({col,row},i) => new Torch((col+.5)*TILE_SIZE,(row+.5)*TILE_SIZE+10,i*37));
    spellCaster.effects = []; spellCaster.cooldowns = {}; spellCaster.walls = walls;
    bossCaster.effects = []; bossCaster.walls = walls;
    player.x = tutorial.start[0] - player.size/2;
    player.y = tutorial.start[1] - player.size/2;
    player.stop(); player.clearKnockback();
    lastSafePosition = null;
    dungeonMap = new DungeonMap(world, TILE_SIZE);
    lighting.setWorld(world, TILE_SIZE, walls.gates);
    gateLightState = walls.gates.map(gate => gate.closed ? '1' : '0').join('');
    lightOrb.snapTo(player, walls);
    camera.setBounds(worldWidth(), worldHeight());
    camera.snapTo(...tutorial.start);
    interactPrompt = null;
}

function finishTutorial() {
    tutorial = null;
    player.stats.heal(player.stats.maxHealth);
    player.stats.restoreMana(player.stats.maxMana);
    inventory.restoreFirstFloorPotions();
    if(!inventory.has("heal_spell")) inventory.add("heal_spell");
    inventory.assign("heal_spell","g");
    spellCaster.cooldowns = {};
    statBars = new StatBars(player.stats);
    saveProgress();
    showParodyAd(enterDungeon);
}

function syncEnemies() {
    for (const enemy of enemies) {
        enemy.enhancedCombat = !enemy.isBoss;
        enemy.floorDamageScale = 1 + (dungeonLevel - 1) * gameSettings.get("Dungeon.damageGrowth");
        enemy.syncBalance(world, TILE_SIZE, walls, enemies, player);
    }
}

/**
 * Moves the player to the town's spawn point. The town has no enemies, chests,
 * vaults, or boss; its lanterns stand in for the dungeon's torches.
 */
function enterTown(save = true) {
    tutorial = null;
    inTown = true;
    if (save) saveProgress();
    lastSafePosition = null;
    specialRooms = null;
    earthquake = lavaRoom = riddleStatue = null;
    world = town;
    encounter = null;
    dungeonEntrance = null;
    hallwayDoors = null;
    dungeonMap = townMap;
    walls = town.collider;
    lighting.ambient = ambientColor(TOWN_AMBIENT, true);
    // The town has no floor/wall tiles, so lights are not blocked there.
    lighting.occlusion = null;
    enemies = [];
    vaults = [];
    chests = [];
    enemyProjectiles = [];
    clearEnemyBombs();
    xpDrops = [];
    boss = null;
    floorBosses = [];
    bossRoom = null;
    torches = town.lanterns;
    // Spells still flying in the dungeon must not carry over.
    if (spellCaster) {
        spellCaster.effects = [];
        spellCaster.walls = walls;
    }
    if (bossCaster) {
        bossCaster.effects = [];
        bossCaster.walls = walls;
    }

    // The spawn point is where the player's feet go.
    const [x, y] = town.spawn;
    player.x = x - (player.hitbox.x + player.hitbox.w / 2);
    player.y = y - (player.hitbox.y + player.hitbox.h / 2);
    player.stop();
    player.clearKnockback();
    if (lightOrb) lightOrb.snapTo(player, walls);

    camera.setBounds(worldWidth(), worldHeight());
    camera.snapTo(player.x + player.size / 2, player.y + player.size / 2);
    for (const villager of villagers) villager.reset();
    // New jobs around town each visit; an accepted job carries over.
    sideQuests.refresh(villagers);
    critters.reset();
    hidingBarrels.reset();
    // Every trip back to town brings a new deal at the market and rested fish.
    marketDeal = pickDeal(Math.random, marketDeal);
    fishingCasts.left = CASTS_PER_VISIT;
    fishing = null;
}

/**
 * Developer shortcut: jumps straight to the town from anywhere. The dungeon
 * level is unchanged, so the entrance leads back to the same level.
 */
function teleportToTown() {
    if (tutorial || selectedClass === null) { showMessage("Finish the tutorial first", 120); return; }
    if (spellTest) {exitSpellTest(); return;}
    if (developerMenu.isOpen) developerMenu.toggle();
    if (inTown) {
        showMessage("Already in town", 120);
        return;
    }
    // Anything mid-transition is cancelled.
    floorChoice = null;
    gateTimer = 0;
    player.speedBoostFrames = 0;
    player.shieldFrames = 0;
    enterTown();
    arriveTimer = ARRIVE_FRAMES;
    showMessage("Teleported to town. The dungeon entrance leads to level " + dungeonLevel + ".", 240);
}

/** Takes the stairs down to the current dungeon level, behind a loading screen. */
function enterDungeon() {
    if (inTown) saveProgress();
    startLoading("dungeon", loadDungeon);
}

/** Builds the current dungeon level and puts the player at its start. */
function loadDungeon() {
    sodaBubbles.clear();
    hidingBarrels.reset();
    createWorld();
    arriveTimer = ARRIVE_FRAMES;
    showMessage("Dungeon level " + dungeonLevel, 180);
}

// Gate tiles occlude light only when their state changes, not on every frame.
function refreshGateLighting() {
    if (!walls?.gates || !lighting || inTown) return;
    const state=walls.gates.map(gate=>gate.dynamic?`${gate.tiles[0].join(',')}:${Number(gate.closed)}`:gate.closed?'1':'0').join('|');
    if (state===gateLightState) return;
    gateLightState=state;
    lighting.updateGateTiles(world, walls.gates);
}

/** @returns {number} World width in world pixels. */
function worldWidth() {
    return world.cols * TILE_SIZE;
}

/** @returns {number} World height in world pixels. */
function worldHeight() {
    return world.rows * TILE_SIZE;
}

/**
 * Shows a short message above the hotbar.
 * @param {string} message - Text to show.
 * @param {number} frames - How long, in frames.
 */
function showMessage(message, frames = 120) {
    hotkeyMessage = message;
    hotkeyMessageFrames = frames;
}

/** Adds XP pickups where an enemy was defeated. */
function dropXp(dead) {
    playSound("pickup");
    if (dead.rewarded) return;
    if (spellTest && spellTest.bossSlot === undefined) {dead.rewarded=true;return;}
    // The boss reward is delayed until every surviving reinforcement is defeated.
    if (dead.isBoss && enemies.some(e=>e!==dead && e.roomId===dead.roomId && e.isAlive())) return;
    dead.rewarded = true;
    if (dead.isBoss) {
        for(const member of floorBosses)member.rewarded=true;
        defeatBoss(dead);
        return;
    }
    const amount = Math.round((dead.xpAmount ?? 20) * dead.setting("xp", 20) / 20 * (1+(player.gearXp??0)+(player.xpRooms>0?itemSetting("xp_potion"):0)));
    if(!dead.tutorialDummy&&player.gearLeech)player.stats.heal(player.gearLeech);
    if (!tutorial && !dead.tutorialDummy) earnBattlePassXp(amount);
    const drops = splitXpDrops(dead.x + dead.size / 2, dead.y + dead.size / 2, amount, walls);
    for (const drop of drops) drop.roomId = dead.roomId;
    xpDrops.push(...drops);
    if (tutorial && !dead.tutorialDummy) {
        const coin = new TutorialCoin(dead.x+dead.size/2, dead.y+dead.size/2, 5, inventory);
        coin.roomId = dead.roomId;
        xpDrops.push(coin);
    }
}

// Frames the "gates open" banner shows before the player walks through,
// the last GATE_FADE_FRAMES of which fade to black; then the new level fades in.
const GATE_FRAMES = 210;
const GATE_FADE_FRAMES = 60;
const ARRIVE_FRAMES = 45;

/**
 * Rewards the player for a miniboss, which clears the floor, and asks whether
 * to go deeper or back to town.
 * @param {Miniboss} dead - The defeated boss.
 */
function defeatBoss(dead) {
    if (encounter?.clearIfEmpty(enemies)) {
        earthquake?.cancel();
        enemyProjectiles = [];
        clearEnemyBombs();
        // Do not mutate the caster being iterated by a spell update.
        bossCaster.effects = [];
        refreshGateLighting();
    }
    const reward = floorBosses.map(member=>minibossReward(member.tier,member)).reduce((sum,r)=>({xp:sum.xp+r.xp,gold:sum.gold+r.gold}),{xp:0,gold:0});
    // Given straight away, since the player leaves before pickups could be collected.
    player.stats.gainExperience(reward.xp);
    inventory.addGold(reward.gold);
    bossesDefeated++;
    earnBattlePassXp(reward.xp);
    const encounterName=floorBosses.length===2?(floorBosses[0].milestone==="frost"?"Twin Wardens":"Abyssal Twins"):dead.name;
    gateMessage = encounterName + " defeated!   +" + reward.xp + " XP   +" + reward.gold + " gold";
    specialRooms.unlocked = true;
    hallwayDoors.unlockExit();
    if(dead.tier===10)gateMessage="Dungeon conquered! "+gateMessage;
    showMessage(gateMessage + " — Exit unlocked!", 240);
}

/**
 * Closes the floor-cleared panel and starts the fade out to the chosen place.
 * @param {string} destination - FloorChoice.CONTINUE or FloorChoice.TOWN.
 */
function chooseAfterFloor(destination) {
    floorChoice = null;
    gateDestination = destination;
    gateTitle = destination === FloorChoice.TOWN ? "Heading back to town..." : "The dungeon gates open!";
    // A short beat with the banner, then the fade to black.
    gateTimer = GATE_FADE_FRAMES + 30;
}

/**
 * Counts down the gate sequence and moves the player on when it ends.
 * @param {number} frameScale - Elapsed time in 60 FPS frames.
 */
function updateGates(frameScale) {
    arriveTimer = Math.max(0, arriveTimer - frameScale);
    if (gateTimer <= 0) return;
    gateTimer = Math.max(0, gateTimer - frameScale);
    if (gateTimer === 0) {
        // Going deeper goes straight to the next floor, without an ad in between.
        if (gateDestination === FloorChoice.TOWN) startLoading("town", returnToTown);
        else startLoading("dungeon", goToNextLevel, { floor: dungeonLevel + 1 });
    }
}

/** @returns {boolean} True while the screen fades out, when the player can't act. */
function walkingThroughGates() {
    return gateTimer > 0 && gateTimer <= GATE_FADE_FRAMES;
}

/** Moves the player down to a new, harder dungeon level, keeping their stats and items. */
function goToNextLevel() {
    if (spellTest) { exitSpellTest(); return; }
    dungeonLevel++;
    player.stats.heal(player.stats.maxHealth);
    player.stats.restoreMana(player.stats.maxMana);
    createWorld();
    arriveTimer = ARRIVE_FRAMES;
    showMessage("Dungeon level " + dungeonLevel, 180);
}

/**
 * Brings the player back to town after a cleared floor, healed. The dungeon
 * entrance then leads to the next level down.
 */
function returnToTown() {
    if (spellTest) { exitSpellTest(); return; }
    dungeonLevel++;
    player.stats.heal(player.stats.maxHealth);
    player.stats.restoreMana(player.stats.maxMana);
    enterTown();
    arriveTimer = ARRIVE_FRAMES;
    showMessage("Back in town. The dungeon entrance leads to level " + dungeonLevel + ".", 240);
}

/**
 * Called when health hits zero. Immortal Rock can revive the player; otherwise
 * the Game Over screen offers to restore the last checkpoint.
 */
function playerDied() {
    if(!inTown&&inventory.isEquipped("immortal_rock")){
        inventory.consume("immortal_rock");encounter?.leave();
        const point=lastClearedRoom?[lastClearedRoom.x+lastClearedRoom.focus[0],lastClearedRoom.y+lastClearedRoom.focus[1]]:world.start;
        if(point){
            const x=(point[0]+.5)*TILE_SIZE-player.size/2,y=(point[1]+.5)*TILE_SIZE-player.size/2;
            const position=lastClearedRoom?safePlacement(world,walls,TILE_SIZE,lastClearedRoom,player.size,[],{x,y}):null;
            player.x=position?.x??x;player.y=position?.y??y;
        }
        player.stats.health=player.stats.maxHealth*itemSetting("immortal_rock");player.stop();player.clearKnockback();
        enemyProjectiles=[];enemyBombs=[];spellCaster.effects=[];bossCaster.effects=[];refreshGateLighting();camera.snapTo(...center(player));lightOrb.snapTo(player,walls);
        showMessage("Immortal Rock saved you",180);return;
    }
    player.magicBuffs={};player.xpRooms=player.fortuneRooms=0;
    // Anything mid-transition is cancelled; the player is going back to town instead.
    floorChoice = null;
    shop = null;
    fishing = null;
    gateTimer = 0;
    player.stop();
    player.speedBoostFrames = 0;
    player.shieldFrames = 0;
    player.clearKnockback();
    const diedOn = inTown ? 0 : dungeonLevel;
    const checkpoint = new SaveGame({ getItem: key => checkpointStorage.saved[key] ?? null }).load();
    gameOver = new GameOver(diedOn, { checkpoint: true, respawnLevel: checkpoint?.dungeonLevel ?? 1 });
}

/** Restore the previous checkpoint, without applying the old death penalty. */
function finishDeathScreen() {
    respawnAfterDeath();
}

function respawnAfterDeath() {
    const restart = gameOver.diedOn === 1;
    gameOver = null;
    checkpointStorage.restore();
    debugProgress = false;
    const saved = saveGame.load();
    if (saved) restoreCheckpoint(saved);
    else {
        // A missing checkpoint should never force class selection or an ad.
        player.stats.heal(player.stats.maxHealth);
        player.stats.restoreMana(player.stats.maxMana);
        dungeonLevel = 1;
        bossesDefeated = 0;
    }
    statBars = new StatBars(player.stats);
    if (restart) startLoading("dungeon", loadDungeon);
    else startLoading("town", () => {
        enterTown(false);
        showMessage("You wake up in town. The dungeon entrance leads to level " + dungeonLevel + ".", 240);
    }, { label: "WAKING UP IN" });
}

/** @returns {Chest|null} The closest unopened chest within reach of the player. */
function nearbyChest() {
    const room = world.roomIds ? roomAtPlayer(world, player, TILE_SIZE) : null;
    return chests.find(chest => !chest.opened && chest.isNear(player) &&
        (!world.roomIds || (room && world.roomIds.get(Math.floor(chest.x / TILE_SIZE),
            Math.floor(chest.y / TILE_SIZE)) === room.id))) || null;
}

/**
 * Space: opens a nearby chest, or uses a vault gate or lever.
 * @returns {boolean} True if something was used.
 */
function interact() {
    if (inTown) {
        if (hidingBarrels.isHidden) {
            hidingBarrels.popOut(player, villagers);
            showMessage("*POP!* Surprise!", 100);
            return true;
        }
        if (sideQuests.nearItem(player)) {
            showMessage(sideQuests.pickUp(player), 240);
            return true;
        }
        const shopId = town.shopAt(player);
        if (shopId) {
            openShop(shopId);
            return true;
        }
        if (sodaMachine?.isNear(player)) {
            player.stop();
            sodaAd = new SodaAd();
            return true;
        }
        const barrel = hidingBarrels.nearest(player);
        if (barrel >= 0 && hidingBarrels.hide(player, barrel)) {
            showMessage("You hide in the barrel. Nobody will ever know.", 120);
            return true;
        }
        if (critters.canFeed(player)) {
            showMessage(critters.feed(player) ? "You toss some bread. The ducks go wild!"
                : "The ducks are still busy with the last handful.", 120);
            return true;
        }
        const villager = nearbyVillager(villagers, player);
        if (villager) {
            const quest = sideQuests.talk(villager, player, inventory);
            if (quest) showMessage(quest.message, quest.gold ? 180 : 420);
            else villager.talkTo(player);
            return true;
        }
        if (!town.atEntrance(player)) return false;
        showParodyAd(enterDungeon);
        return true;
    }
    if (specialRooms?.heal(player)) { showMessage("Restored to full health!",180); return true; }
    if (riddleStatue?.talk(player)) return true;
    const chest = nearbyChest();
    if (chest) {
        const reward = chest.open(inventory,Math.random,dungeonLevel);
        playSound("pickup");
        if (reward.item) {
            // The item gets a pop-up saying what it does; gold just gets a line of text.
            itemToasts.push(reward.item);
            showMessage("Chest: " + reward.name + "!  (E to assign a hotkey)", 180);
        } else {
            showMessage("Chest: " + reward.name + "!", 180);
        }
        return true;
    }
    for (const vault of vaults) {
        const message = vault.interact(player);
        if (message) {
            showMessage(message, 180);
            return true;
        }
    }
    return false;
}

/**
 * Opens a town shop: the market stall sells items for gold, and the wishing
 * fountain sells permanent upgrades for XP.
 * @param {string} shopId - "merchant" or "shrine".
 */
function openShop(shopId) {
    player.stop();
    shop = shopId === "shrine"
        ? new Shop("Wishing Fountain", { name: "XP", unit: "XP",
            balance: () => Math.floor(player.stats.experience) },
            upgrades.offers(player.stats), null, { kind: "fountain" })
        : new Shop("Market Stall", { name: "Gold", balance: () => inventory.gold },
            merchantOffers(inventory, marketDeal),
            // A joke "microtransaction"
            { label: "+ Buy Gold: $1 each", url: "https://account.venmo.com/u/mcrouton" },
            { kind: "market", keeper: { name: "Pip the Peddler", sprite: shopkeeperSprite } });
    const deal = shopId !== "shrine" && marketDeal ? inventory.getItem(marketDeal) : null;
    if (deal) shop.speech = "Today's deal: " + deal.name + ", half price! Gone after your next run.";
}

/** " (Today's deal: X 50% off!)" for the market prompt, or nothing. */
function marketDealHint() {
    const item = marketDeal ? inventory.getItem(marketDeal) : null;
    return item ? "  (Today's deal: " + item.name + " 50% off!)" : "";
}

/** Opens the fishing panel at the pond's edge. */
function startFishing() {
    player.stop();
    fishing = new FishingGame(inventory, fishingCasts, {
        onCatch: result => { if (result.item) itemToasts.push(result.item); }
    });
}

/** Ends the soda commercial and lets the bubbles fly. */
function finishSoda() {
    sodaAd?.close();
    sodaAd = null;
    sodaBubbles.start();
    showMessage("*glug glug* ...ahh. Bubbles everywhere!", 180);
}

/** Picks the "Space: ..." hint shown near chests, gates, and levers. */
function updateInteractPrompt() {
    if (inTown) {
        if (hidingBarrels.isHidden) {
            interactPrompt = "SPACE: Pop out of the barrel";
            return;
        }
        const shopId = town.shopAt(player);
        const soda = !shopId && sodaMachine?.isNear(player);
        const villager = shopId || soda ? null : nearbyVillager(villagers, player);
        // Picking up a quest item comes first, as in interact(); a villager's job replaces "Talk to".
        const questPrompt = sideQuests.prompt(player, villager);
        interactPrompt = sideQuests.nearItem(player) ? questPrompt
            : shopId === "merchant" ? "SPACE: Browse the market stall" + marketDealHint()
            : shopId === "shrine" ? "SPACE: Wishing fountain (permanent upgrades)"
            : soda ? "SPACE: Grab a Peppsi"
            : hidingBarrels.nearest(player) >= 0 ? "SPACE: Hide in the barrel"
            : critters.canFeed(player) ? "SPACE: Feed the ducks    F: Go fishing (" + fishingCasts.left + " casts left)"
            : critters.canFish(player) ? "F: Go fishing (" + fishingCasts.left + " casts left)"
            : villager ? questPrompt ?? "SPACE: Talk to " + villager.name
            : town.atEntrance(player) ? "Entering dungeon level " + dungeonLevel : null;
        return;
    }
    interactPrompt = specialRooms?.warningAt(player) ?? (specialRooms?.canHeal(player) ? "SPACE: Eat from cooking pot"
        : riddleStatue?.prompt(player) ?? (nearbyChest() ? "SPACE: Open chest" : null));
    for (const vault of vaults) {
        if (interactPrompt) break;
        interactPrompt = vault.prompt(player);
    }
}

/** Gold, keys held, and any running lever timer, under the stat bars. */
function drawTreasureStatus() {
    push();
    noStroke();
    textAlign(LEFT, TOP);
    textSize(13);
    if (!drawArt("pickups/gold-coin.png", 0, 0, 1, 1, 20, 162, 10, 10)) {
        fill(235, 190, 60);
        rect(20, 162, 10, 10, 2);
        fill(255, 244, 161);
        rect(23, 165, 4, 4);
    }
    fill(235);
    let line = "Gold: " + inventory.gold;
    const keys = vaults.filter(vault => vault.hasKey).length;
    if (keys) line += "    Vault key x" + keys;
    const opened = chests.filter(chest => chest.opened).length;
    if (!inTown && !tutorial) line += "    Chests: " + opened + " / " + chests.length;
    text(line, 38, 160);
    for (const vault of vaults) {
        if (vault.lockType === "lever" && vault.timer > 0 && !vault.solved) {
            fill(255, 170, 90);
            text("Vault gate closes in " + Math.ceil(vault.timer / 60) + "s!", 20, 180);
        }
    }
    if (player.shieldFrames > 0 || player.speedBoostFrames > 0) {
        const effects = [];
        if (player.shieldFrames > 0) effects.push("Shield " + Math.ceil(player.shieldFrames / 60) + "s");
        if (player.speedBoostFrames > 0) effects.push("Speed " + Math.ceil(player.speedBoostFrames / 60) + "s");
        fill(150, 220, 255);
        text(effects.join("    "), 20, 198);
    }
    // The side quest in progress, under everything else.
    const quest = sideQuests?.trackerText();
    if (quest) {
        fill(255, 215, 120);
        stroke(20, 16, 24, 200);
        strokeWeight(3);
        textSize(13);
        text(quest, 20, player.shieldFrames > 0 || player.speedBoostFrames > 0 ? 216 : 198);
    }
    pop();
}

/** The current dungeon level, in the top-right corner. */
function drawDungeonLevel() {
    push();
    noStroke();
    fill(235);
    textAlign(RIGHT, TOP);
    textSize(16);
    text(tutorial ? "Tutorial" : inTown ? "Town" : "Dungeon level " + dungeonLevel, gameplayWidth() - 20, 20);
    pop();
}

/** The miniboss's name and health across the top while the player is in its room. */
function drawBossBar() {
    if (!floorBosses.some(b=>b.isAlive()) || !bossRoom) return;
    if (!inRoom(bossRoom, player.x + player.size / 2, player.y + player.size / 2, TILE_SIZE)) return;
    const barWidth = Math.min(420, gameplayWidth() - 40);
    const x = (gameplayWidth() - barWidth) / 2;
    push();
    for(const [index,boss] of floorBosses.entries()){
    const y = 50+index*38;
    noStroke();
    fill(235);
    textAlign(CENTER, BOTTOM);
    textSize(15);
    text(boss.name + (boss.milestone==="architect"?" — Stage "+["I","II","III"][boss.stage-1]:"  (Tier " + boss.tier + ")" + (boss.enraged ? "  - Enraged!" : "")), gameplayWidth() / 2, y - 4);
    fill(20, 18, 26, 220);
    rect(x, y, barWidth, 14, 4);
    fill(boss.enraged ? 230 : 190, 45, 55);
    rect(x + 2, y + 2, (barWidth - 4) * boss.health / boss.maxHealth, 10, 3);
    }
    pop();
}

/**
 * The "dungeon gates open" banner after a miniboss falls, the fade to black as
 * the player walks through, and the fade in on the next level.
 */
function drawGateOverlay() {
    let dark = 0;
    if (gateTimer > 0) dark = 1 - Math.min(1, gateTimer / GATE_FADE_FRAMES);
    else if (arriveTimer > 0) dark = arriveTimer / ARRIVE_FRAMES;
    push();
    noStroke();
    if (dark > 0) {
        fill(0, 0, 0, 255 * dark);
        rect(0, 0, gameplayWidth(), height);
    }
    if (gateTimer > 0) {
        // Fade the banner in over its first half second.
        const alpha = 255 * Math.min(1, (GATE_FRAMES - gateTimer) / 30);
        const y = height * 0.3;
        fill(20, 18, 26, 0.8 * alpha);
        rect(gameplayWidth() / 2 - 260, y - 42, 520, 84, 8);
        textAlign(CENTER, CENTER);
        fill(255, 215, 120, alpha);
        textSize(26);
        text(gateTitle, gameplayWidth() / 2, y - 12);
        fill(235, 235, 235, alpha);
        textSize(14);
        text(gateMessage, gameplayWidth() / 2, y + 20);
    }
    pop();
}

/** Draws the assigned hotkeys during gameplay. */
function drawHotbar() {
    push();
    const slotWidth = 70;
    const gap = 7;
    const count = inventory.keys.length;
    const startX = gameplayWidth() / 2 - (count * slotWidth + (count - 1) * gap) / 2;
    const y = height - 66;
    for (let i = 0; i < count; i++) {
        const key = inventory.keys[i];
        const item = inventory.getAssigned(key);
        const x = startX + i * (slotWidth + gap);
        pixelBox(x, y, slotWidth, 56, false, 4);
        fill(255);
        noStroke();
        textAlign(CENTER, CENTER);
        textSize(11);
        text(key.toUpperCase(), x + 9, y + 10);
        if (item) {
            drawItemIcon(item, x + 19, y + 12, 32);
            fill(255);
            textSize(10);
            // Consumable quantities sit beside the item name.
            const quantity = item.type === "potion" || item.type === "tool"
                ? " x" + inventory.getQuantity(item.id) : "";
            text(item.shortName + quantity, x + slotWidth / 2, y + 49);
            if (spellCaster.knows(item.id)) {
                const tuning = spellCaster.tuning(item.id, player);
                if (gameSettings.get("HUD.manaLabels")) {
                    fill(player.stats.mana >= tuning.manaCost ? color(155, 210, 255) : color(255, 125, 125));
                    text(tuning.manaCost + " MP", x + slotWidth / 2, y - 10);
                }
                if (gameSettings.get("HUD.cooldownBars")) {
                    const remaining = spellCaster.cooldownRemaining(item.id);
                    const total = spellCaster.cooldownTotals[item.id] || tuning.cooldown;
                    const fraction = total > 0 ? Math.min(1, remaining / total) : 0;
                    fill(35, 30, 45); rect(x + 4, y + 3, slotWidth - 8, 4);
                    fill(255, 205, 110); rect(x + 4, y + 3, (slotWidth - 8) * fraction, 4);
                }
            }
        } else {
            fill(155);
            textSize(15);
            text("-", x + slotWidth / 2, y + 37);
        }
    }
    pop();
}

/** Runtime controls are not exported as shared balancing defaults. */
function addPlayerControls() {
    const stats = player.stats;
    const adjust = (value, delta, max) => Math.max(0, Math.min(max, value + delta));
    developerMenu.addPage("Player", [
        { label: "Current health", priority: 1, value: () => `${Math.ceil(stats.health)}/${stats.maxHealth}`,
            change: dir => { stats.health = adjust(stats.health, dir * 5, stats.maxHealth); } },
        { label: "Current mana", priority: 3, value: () => `${Math.floor(stats.mana)}/${stats.maxMana}`,
            change: dir => { stats.mana = adjust(stats.mana, dir * 5, stats.maxMana); } },
        { label: "Level", priority: 6, value: () => stats.level, change: dir => stats.changeLevel(dir), noRepeat: true },
        { label: "Gold", priority: 7, value: () => inventory.gold, change: dir => inventory.setGold(inventory.gold + dir * 25) },
        { label: "Current XP", priority: 8, value: () => `${Math.floor(stats.experience)}/${stats.experienceToNext}`,
            change: dir => { stats.experience = adjust(stats.experience, dir * 10, stats.experienceToNext - 1); } },
        { label: "Reset spell cooldowns", priority: 9, action: () => { spellCaster.cooldowns = {}; } }
    ]);
}

function addDungeonControls() {
    const currentRoom = () => encounter ? roomAtPlayer(world, player, TILE_SIZE) : null;
    developerMenu.addPage("Dungeon", [
        { label: "Dungeon seed", value: () => inTown ? "Town" : world.seed ?? "Legacy" },
        { label: "Current room", value: () => currentRoom()?.templateId ?? (inTown ? "Town" : "Hallway") },
        { label: "Encounter state", value: () => currentRoom()?.state ?? "None" },
        { label: "Enemies remaining", value: () => encounter?.targets(enemies).length ?? 0 },
        { label: "Map size (tiles)", value: () => `${world.cols} x ${world.rows}` },
        { label: "Generation time", value: () => inTown ? "N/A" : `${generationMs.toFixed(0)} ms` },
        { label: "Hostile objects", value: () => enemyProjectiles.length + enemyBombs.length },
        { label: "Dungeon cache", value: () => `${(worldRenderer.cacheBytes / 1048576).toFixed(1)} MiB` }
    ]);
    let mapWorld = null, mapRevision = -1, floorRuns = [];
    developerMenu.setPageHeader("Dungeon", ({ x, y, width, height }) => {
        fill(20, 24, 32);
        stroke(88, 96, 116);
        strokeWeight(1);
        rect(x - 5, y, width, height, 4);
        noStroke();
        fill(255);
        textAlign(LEFT, CENTER);
        textSize(12);
        text("Floor overview", x + 6, y + 12);
        if (inTown || !world?.floor) {
            fill(180);
            textAlign(CENTER, CENTER);
            text("Town / no dungeon floor", x - 5 + width / 2, y + height / 2 + 8);
            return;
        }
        const pad = 8;
        const innerW = width - pad * 2, innerH = height - 26 - pad;
        // Fit the entire floor, even when a large map needs subpixel tiles.
        const scale = Math.min(innerW / world.cols, innerH / world.rows);
        const mapW = world.cols * scale, mapH = world.rows * scale;
        const mapX = x - 5 + (width - mapW) / 2;
        const mapY = y + 26 + (innerH - mapH) / 2;
        noStroke();
        fill(10, 12, 18);
        rect(mapX, mapY, mapW, mapH);
        // Cache contiguous floor runs; the preview need not scan every tile every frame.
        if (mapWorld !== world || mapRevision !== world.floor.revision) {
            mapWorld = world;
            mapRevision = world.floor.revision;
            floorRuns = [];
            for (let row = 0; row < world.rows; row++) {
                let col = 0;
                while (col < world.cols) {
                    if (!world.isFloor(col, row)) { col++; continue; }
                    const start = col;
                    while (col < world.cols && world.isFloor(col, row)) col++;
                    floorRuns.push([start, row, col - start]);
                }
            }
        }
        fill(194, 184, 160);
        for (const [col, row, length] of floorRuns) {
            rect(mapX + col * scale, mapY + row * scale, length * scale, scale);
        }
        const active = currentRoom();
        if (active) {
            noFill();
            stroke(255, 210, 90);
            strokeWeight(Math.max(1, scale * 0.75));
            rect(mapX + active.x * scale, mapY + active.y * scale, active.w * scale, active.h * scale);
        }
        const px = (player.x + player.size / 2) / TILE_SIZE;
        const py = (player.y + player.size / 2) / TILE_SIZE;
        noStroke();
        fill(90, 220, 255);
        const dot = Math.max(3, Math.min(6, scale * 2));
        rect(mapX + px * scale - dot / 2, mapY + py * scale - dot / 2, dot, dot, 1);
        const labelRoom = (room, label, color) => {
            if (!room) return;
            const [fx, fy] = room.focus ?? [room.w / 2 - 0.5, room.h / 2 - 0.5];
            textAlign(CENTER, CENTER);
            textSize(8);
            stroke(15, 17, 23);
            strokeWeight(2);
            fill(color);
            const half = textWidth(label) / 2 + 2;
            const labelX = Math.max(x - 5 + half, Math.min(x - 5 + width - half,
                mapX + (room.x + fx + 0.5) * scale));
            text(label, labelX, mapY + (room.y + fy + 0.5) * scale);
        };
        labelRoom(world.rooms[0], "START", "#a5efa9");
        labelRoom(bossRoom, "BOSS", "#ff9696");
        for (const room of world.rooms) {
            if (room.category === "Treasure / utility" || (!world.roomIds && chests.some(chest =>
                chest.x / TILE_SIZE >= room.x && chest.x / TILE_SIZE < room.x + room.w &&
                chest.y / TILE_SIZE >= room.y && chest.y / TILE_SIZE < room.y + room.h))) {
                labelRoom(room, "CHEST", "#ffe099");
            }
        }
        if (!world.roomIds) for (const vault of world.vaults) labelRoom(vault, "CHEST", "#ffe099");
    }, 282);
}

function addDebugControls() {
    const toggle = (key, label) => ({label, value: () => gameSettings.get(key) ? "On" : "Off", noRepeat: true,
        change: () => {
            const next=1-gameSettings.get(key);
            if(key==="Playtesting.wallCollisions" && next && walls.overlaps(player.getHitbox())) {
                if(lastSafePosition) {player.x=lastSafePosition.x; player.y=lastSafePosition.y; player.stop();}
                if(walls.overlaps(player.getHitbox())) {showMessage("Move onto clear floor first",120); return;}
            }
            gameSettings.set(key,next); developerMenu.saveSettings();
        }});
    developerMenu.addPage("Playtesting", [...(developerMenu.pages.get("Playtesting") || []),
        toggle("Player.invincible", "Infinite Health"), toggle("Player.infiniteMana", "Infinite Mana"),
        toggle("Dungeon.sealDoors", "Lock Room Gates"), toggle("Playtesting.wallCollisions", "Wall Collisions")]);
    const activeDungeon = () => !inTown && !gateTimer && !floorChoice && !gameOver;
    const living = () => enemies.filter(enemy => enemy.isAlive());
    developerMenu.addPage("Enemies", [
        { label: "Kill All Enemies (includes boss)", confirm: true, priority: 0, action: () => {
            if (!activeDungeon()) { showMessage("Only available in an active dungeon", 120); return; }
            enemyProjectiles = [];
            clearEnemyBombs();
            bossCaster.effects = [];
            if (!markDebugProgress()) return;
            const count = killAllEnemies(enemies, encounter, dropXp);
            earthquake?.cancel();
            refreshGateLighting();
            showMessage(`Removed ${count} enemies`, 120);
        } }
    ]);
    developerMenu.addAction("Teleport to miniboss room", () => {
        if (activeDungeon()) teleportToBossRoom();
    }, true);
    developerMenu.addAction("Teleport to riddle statue", () => {
        if (activeDungeon()) teleportToRiddleStatue();
    }, true);
    developerMenu.addPage("Playtesting.Boss Testing", bossTestingRows(startBossTest));
    developerMenu.addAction("Spell Test", startSpellTest, true);
    developerMenu.addAction("Reset Spell Test", () => { if (spellTest) startSpellTest(); });
    developerMenu.addAction("Exit Spell Test", exitSpellTest, true);
    developerMenu.addPage("Enemies.Spawn enemy", ENEMY_TYPES.map(type => ({ label: type, action: () => {
        if (!activeDungeon()) { showMessage("Spawn only in an active dungeon", 120); return; }
        const col = Math.floor((player.x + player.size / 2) / TILE_SIZE);
        const row = Math.floor((player.y + player.size / 2) / TILE_SIZE);
        const room = encounter ? roomAtPlayer(world, player, TILE_SIZE) :
            world.rooms.find(room => col >= room.x && col < room.x + room.w && row >= room.y && row < room.y + room.h);
        if (!room) { showMessage("Move into a room to spawn an enemy", 120); return; }
        if (encounter && !combatRoom(room)) { showMessage("Spawn in a combat room", 120); return; }
        const size = gameSettings.get("Enemies." + type + ".size");
        const position = safePlacement(world, walls, TILE_SIZE, room, size, [...living(), player], player);
        if (!position) { showMessage("No safe spawn position", 120); return; }
        if (!markDebugProgress()) return;
        const enemy = new Enemy(position.x + (size - 25) / 2, position.y + (size - 25) / 2,
            enemySprites[type] || {}, { type, health: 2, balance: gameSettings });
        if (encounter) {
            enemy.roomId = room.id;
            if (room.state === "cleared") room.state = "unvisited";
        }
        enemies.push(enemy);
        enemy.syncBalance(world, TILE_SIZE, walls, enemies, player);
        showMessage("Spawned " + type, 120);
    } })));
}

/** Place the player inside the arena and activate its normal encounter gates. */
/** Developer shortcut: stands the player just in front of this floor's riddle statue. */
function teleportToRiddleStatue() {
    if (!riddleStatue) {
        showMessage("No riddle statue on this floor. Raise Dungeon > Riddles > statue chance, then start a new floor.", 240);
        return;
    }
    if (developerMenu.isOpen) developerMenu.toggle();
    const box = player.getHitbox();
    // Feet just below the statue's base, inside its talking range.
    player.x += riddleStatue.x - (box.x + box.w / 2);
    player.y += riddleStatue.y + 14 - (box.y + box.h / 2);
    player.stop();
    player.clearKnockback();
    earthquake?.cancel();
    lastSafePosition = { x: player.x, y: player.y };
    lightOrb.snapTo(player, walls);
    camera.snapTo(player.x + player.size / 2, player.y + player.size / 2);
    showMessage("Teleported to the riddle statue", 120);
}

function teleportToBossRoom() {
    if (!teleportPlayerToBossRoom(world, walls, TILE_SIZE, encounter, bossRoom, floorBosses.find(b=>b.isAlive()),
        player, enemies, Boolean(dungeonValue("sealDoors", 1)))) {
        showMessage("No safe boss teleport position", 120);
        return false;
    }
    for(const b of floorBosses)b.resetAttack();
    earthquake?.cancel();
    enemyProjectiles = [];
    clearEnemyBombs();
    bossCaster.effects = [];
    spellCaster.effects = [];
    refreshGateLighting();
    camera.snapTo(player.x + player.size / 2, player.y + player.size / 2);
    lightOrb.snapTo(player, walls);
    updateInteractPrompt();
    return true;
}

function captureTestState(fill) {
    spellTest={ inventory:beginTestInventory(inventory, fill), stats:{...player.stats}, x:player.x,y:player.y,
            magicBuffs:player.magicBuffs,xpRooms:player.xpRooms,fortuneRooms:player.fortuneRooms,trinity:player.trinity, speedBoostFrames:player.speedBoostFrames,shieldFrames:player.shieldFrames,
            world,walls,encounter,dungeonEntrance,hallwayDoors,dungeonMap,boss,floorBosses,bossRoom,specialRooms,earthquake,lavaRoom,riddleStatue,inTown,
            enemies,enemyProjectiles,enemyBombs,xpDrops,torches,chests,vaults,lastSafePosition,lastClearedRoom,
            effects:spellCaster.effects,cooldowns:spellCaster.cooldowns,cooldownTotals:spellCaster.cooldownTotals,
            bossEffects:bossCaster.effects,bossCooldowns:bossCaster.cooldowns,dungeonLevel,bossesDefeated,bossOrder,debugProgress,
            ranks:{...upgrades.ranks},pass:{xp:battlePass.xp,premium:battlePass.premium,
                claimedFree:[...battlePass.claimedFree],claimedPremium:[...battlePass.claimedPremium]},
            values:{...checkpointStorage.values} };
}

function startSpellTest() {
    if (tutorial || gameOver || floorChoice || gateTimer || shop || fishing || sodaAd || parodyAd || selectedClass === null) {
        showMessage("Finish the current transition before testing spells",120); return;
    }
    emoteWheel.cancel();
    if (spellTest?.bossSlot !== undefined) exitSpellTest();
    if (!spellTest) {
        captureTestState(true);
    } else fillTestInventory(inventory);
    world=createSpellTestWorld();worldRenderer.build(world,0,0);walls=new WallCollider(world,TILE_SIZE);
    encounter=new RoomEncounter(world,TILE_SIZE,walls);
    inTown=false;dungeonEntrance=hallwayDoors=boss=bossRoom=specialRooms=earthquake=lavaRoom=riddleStatue=null;
    floorBosses=[];
    enemies=[];enemyProjectiles=[];enemyBombs=[];xpDrops=[];chests=[];vaults=[];
    for(let i=0;i<8;i++){
        const type=ENEMY_TYPES[i%ENEMY_TYPES.length], col=5+(i%4)*5,row=6+Math.floor(i/4)*4;
        const e=new Enemy((col+.5)*TILE_SIZE-12.5,(row+.5)*TILE_SIZE-12.5,enemySprites[type],{type,balance:gameSettings});
        e.roomId=0;enemies.push(e);
    }
    torches=world.torches.map(({col,row},i)=>new Torch((col+.5)*TILE_SIZE,(row+.5)*TILE_SIZE+10,i*37));
    player.x=(world.start[0]+.5)*TILE_SIZE-player.size/2;player.y=(world.start[1]+.5)*TILE_SIZE-player.size/2;
    player.stop();player.clearKnockback();player.magicBuffs={};player.xpRooms=player.fortuneRooms=0;player.trinity=null;player.speedBoostFrames=player.shieldFrames=0;
    applyGear(player,inventory);player.stats.heal(player.stats.maxHealth);player.stats.restoreMana(player.stats.maxMana);
    spellCaster.effects=[];spellCaster.cooldowns={};spellCaster.cooldownTotals={};spellCaster.walls=walls;
    bossCaster.effects=[];bossCaster.cooldowns={};bossCaster.walls=walls;
    dungeonMap=new DungeonMap(world,TILE_SIZE);lastSafePosition=null;lastClearedRoom=null;
    lighting.ambient=ambientColor(DUNGEON_AMBIENT,false);lighting.setWorld(world,TILE_SIZE,walls.gates);
    gateLightState="";lightOrb.snapTo(player,walls);syncEnemies();
    camera.setBounds(worldWidth(),worldHeight());camera.snapTo(...center(player));
    statBars=new StatBars(player.stats);arriveTimer=0;interactPrompt=null;
    showMessage("Spell Test: all spells and items available",180);
}

function exitSpellTest() {
    if(!spellTest)return;
    const old=spellTest;spellTest=null;
    clearEnemyBombs();
    floorChoice = null; gateTimer = 0;
    emoteWheel.cancel();
    checkpointStorage.values = old.values;
    restoreTestInventory(inventory,old.inventory);Object.assign(player.stats,old.stats);
    upgrades.ranks = old.ranks; Object.assign(battlePass,old.pass);
    bossOrder = old.bossOrder; debugProgress = old.debugProgress;
    player.x=old.x;player.y=old.y;player.magicBuffs=old.magicBuffs;player.xpRooms=old.xpRooms;player.fortuneRooms=old.fortuneRooms;player.trinity=old.trinity;
    player.speedBoostFrames=old.speedBoostFrames;player.shieldFrames=old.shieldFrames;player.stop();player.clearKnockback();
    ({world,walls,encounter,dungeonEntrance,hallwayDoors,dungeonMap,boss,floorBosses,bossRoom,specialRooms,earthquake,lavaRoom,riddleStatue,inTown,
        enemies,enemyProjectiles,enemyBombs,xpDrops,torches,chests,vaults,lastSafePosition,lastClearedRoom,dungeonLevel,bossesDefeated}=old);
    spellCaster.effects=old.effects;spellCaster.cooldowns=old.cooldowns;spellCaster.cooldownTotals=old.cooldownTotals;spellCaster.walls=walls;
    bossCaster.effects=old.bossEffects;bossCaster.cooldowns=old.bossCooldowns;bossCaster.walls=walls;
    if(!inTown){worldRenderer.build(world,0,0);lighting.setWorld(world,TILE_SIZE,walls.gates);}else lighting.occlusion=null;
    gateLightState="";applyGear(player,inventory);applyLightingSettings();lightOrb.snapTo(player,walls);
    camera.setBounds(worldWidth(),worldHeight());camera.snapTo(...center(player));statBars=new StatBars(player.stats);
    showMessage("Playtest exited. Normal progression restored.",180);
}

/** Developer-only fresh encounter, keeping the selected floor and boss tier in sync. */
function startBossTest(slot) {
    const tier=slot<=8?slot:slot<=10?5:10;
    if (tutorial || selectedClass === null || gameOver || floorChoice || gateTimer || shop || fishing || sodaAd || parodyAd || loadingScreen) {
        showMessage("Finish the current transition before testing a boss", 120);
        return;
    }
    if (spellTest) exitSpellTest();
    captureTestState(false);
    enemyBombs = []; // Do not dispose bombs belonging to the paused normal world.
    spellTest.bossSlot = slot;
    dungeonLevel = tier;
    bossesDefeated = tier - 1;
    player.stats.heal(player.stats.maxHealth);
    player.stats.restoreMana(player.stats.maxMana);
    spellCaster.cooldowns = {};
    bossCaster.cooldowns = {};
    player.speedBoostFrames = 0;
    player.shieldFrames = 0;
    createWorld(true, Math.min(slot,11));
    if(slot>=12){boss.stage=slot-10;boss.health=boss.maxHealth*(slot===12?.69:.34);}
    arriveTimer = 0;
    if (teleportToBossRoom()) showMessage("Boss Testing: " + boss.name, 180);
}

/** Draw debug geometry in world coordinates, without changing collisions. */
function drawDebugGeometry() {
    const playerBox = debugEnabled("playerHitbox"), enemyBoxes = debugEnabled("enemyHitboxes");
    const shots = debugEnabled("projectileHitboxes"), ranges = debugEnabled("attackRanges");
    if (!playerBox && !enemyBoxes && !shots && !ranges) return;
    push();
    noFill();
    strokeWeight(1 / camera.zoom);
    const box = entity => { const b = entity.getHitbox(); rect(b.x, b.y, b.w, b.h); };
    if (playerBox) { stroke(100, 255, 180); box(player); }
    if (enemyBoxes) { stroke(255, 100, 100); for (const enemy of enemies) if (enemy.isAlive()) box(enemy); }
    if (shots) {
        stroke(255, 200, 80);
        for (const shot of enemyProjectiles) circle(shot.x, shot.y, shot.radius * 2);
        for (const bomb of enemyBombs) circle(bomb.x, bomb.y, bomb.radius * 2);
        for (const caster of [spellCaster, bossCaster]) for (const effect of caster.effects) {
            if (effect instanceof Projectile && !effect.exploding) circle(effect.x, effect.y, Math.max(1, effect.style.collisionRadius * 2 || 0));
        }
    }
    if (ranges) {
        stroke(175, 125, 255, 150);
        for (const enemy of enemies) if (enemy.isAlive()) {
            const kinds = { skeleton: ["sword"], goblin: ["knife", "rush"], slime: ["slime"], bat: ["swoop"] };
            for (const kind of kinds[enemy.type] || []) {
                const range = enemy.setting(kind + ".range", 0);
                if (range > 0) circle(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, range * 2);
            }
            if (enemy.isBoss) circle(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2, enemy.setting("spellRange", 240) * 2);
        }
    }
    pop();
}

// Resource-changing debug actions are sandboxed by discarding their run progress
// at the next checkpoint. Ordinary balance preferences remain separate.
function markDebugProgress() {
    if (spellTest) return true;
    if (tutorial || selectedClass === null) {
        showMessage("Finish the tutorial before changing debug inventory or enemies", 180);
        return false;
    }
    if (!debugProgress) showMessage("Debug changes will not be saved", 240);
    debugProgress = true;
    return true;
}

/**
 * Saves the run at a checkpoint. Does nothing before a class is chosen or
 * during the tutorial, so a new game is saved only once the tutorial ends.
 */
function saveProgress() {
    if (selectedClass === null || tutorial || spellTest) return;
    if (debugProgress) {
        // Discard debug-granted resources before the next real checkpoint.
        checkpointStorage.restore();
        const saved = saveGame.load();
        if (saved) restoreCheckpoint(saved);
        debugProgress = false;
        showMessage("Debug progress discarded; previous checkpoint restored", 240);
        return;
    }
    inventory.save(); upgrades.save(); battlePass.save();
    saveGame.save({ stats: player.stats, dungeonLevel, bossesDefeated, bossOrder });
    if (!checkpointStorage.commit()) showMessage("Could not save progress to this browser", 240);
}

/** Restore model contents in place, keeping references used by menus and shops. */
function restoreCheckpoint(saved) {
    Object.assign(inventory, new Inventory(checkpointStorage));
    Object.assign(upgrades, new Upgrades(checkpointStorage));
    Object.assign(battlePass, new BattlePass(checkpointStorage));
    selectedClass = saved.wizardClass;
    SaveGame.restoreStats(player.stats, saved);
    inventory.school = selectedClass;
    player.magicBuffs = {};
    player.xpRooms = player.fortuneRooms = 0;
    player.trinity = null;
    player.speedBoostFrames = player.shieldFrames = 0;
    spellCaster.effects = []; spellCaster.cooldowns = {}; spellCaster.cooldownTotals = {};
    bossCaster.effects = []; bossCaster.cooldowns = {}; bossCaster.cooldownTotals = {};
    applyGear(player, inventory);
    player.stats.heal(player.stats.maxHealth);
    player.stats.restoreMana(player.stats.maxMana);
    dungeonLevel = saved.dungeonLevel;
    bossesDefeated = saved.bossesDefeated;
    if (saved.bossOrder) bossOrder = saved.bossOrder;
}

/** Resumes a saved game in town, with full health and mana. */
function continueGame(saved) {
    checkpointStorage.restore();
    restoreCheckpoint(saved);
    statBars = new StatBars(player.stats);
    startLoading("town", () => {
        enterTown(false);
        showMessage("Welcome back! The dungeon entrance leads to level " + dungeonLevel + ".", 240);
    }, { label: "WELCOME BACK TO" });
}

/** Applies the class and sets up the new player's starting kit. */
function chooseClass(name) {
    // A new game replaces any saved one.
    checkpointStorage.restore();
    saveGame.clear();
    checkpointStorage.commit();
    debugProgress = false;
    dungeonLevel = 1; bossesDefeated = 0; bossOrder = shuffleBossOrder();
    classChoice.saved = null;
    selectedClass = name;
    inventory.startNewGame(PlayerStats.CLASSES[selectedClass].spell);
    applyGear(player, inventory);
    player.stats.applyClass(selectedClass);
    // Permanent upgrades from earlier runs apply from the start of this one.
    upgrades.applyToRun(player.stats, inventory);
    const startingMana = gameSettings.get("Player.startingMana");
    if (startingMana >= 0) player.stats.mana = Math.min(startingMana, player.stats.maxMana);
    statBars = new StatBars(player.stats);
    startTutorial();
}

/** Clicks work for the intro, Game Over and floor choice, not class selection. */
function mousePressed() {
    if (loadingScreen) {
        loadingScreen.skip();
        return false;
    }
    if (parodyAd) {
        if (parodyAd.clickAt(mouseX, mouseY)) finishParodyAd();
        return false;
    }
    if (!intro.done) {
        intro.handleKey();
        return;
    }
    if (gameOver) {
        if (gameOver.handleClick()) finishDeathScreen();
        return;
    }
    if (shop) {
        if (shop.handleClick(mouseX, mouseY, width, height) === "close") shop = null;
        return;
    }
    if (fishing) {
        if (fishing.handleClick()) fishing = null;
        return;
    }
    if (sodaAd) {
        if (sodaAd.handleClick()) finishSoda();
        return;
    }
    if (floorChoice) {
        const index = floorChoice.optionAt(mouseX, mouseY, width, height);
        if (index >= 0) chooseAfterFloor(floorChoice.options[index].id);
        return;
    }
    // A click closes the controls screen, like Space does.
    if (gameplayControls.isOpen) {
        gameplayControls.handleKey(" ");
        return;
    }
    if (selectedClass === null) {
        const choice = classChoice.handleClick(mouseX, mouseY);
        if (choice === ClassChoice.CONTINUE) continueGame(classChoice.saved);
        else if (choice) chooseClass(choice);
        return;
    }
    if (inventoryMenu.isOpen) {
        if (inventoryMenu.press(mouseX, mouseY, tutorial?.inventoryGuide ?? null) === "close") toggleGameMenu("tab");
        return;
    }
    if (menu.isOpen && menu.store.isOpen) {
        menu.store.handleClick(mouseX, mouseY);
        return;
    }
    if (menu.isOpen && menu.battlePass.isOpen) {
        menu.battlePass.handleClick(mouseX, mouseY);
        if (!menu.battlePass.isOpen) closedBattlePass();
        return;
    }
    if (menu.isOpen) {
        runMenuAction(menu.handleClick(mouseX, mouseY));
        return;
    }
    if (developerVisible() && developerMenu.handleClick(mouseX, mouseY, gameplayWidth())) return;
    if (dungeonEntrance?.active) return;
    // With the emote wheel open, a click plays the emote under the mouse.
    if (emoteWheel.isOpen) {
        emoteWheel.pointAt(mouseX - gameplayWidth() / 2, mouseY - height / 2);
        playedEmote(emoteWheel.release());
        return;
    }
    if (minimapRect && mouseX >= minimapRect.x && mouseX <= minimapRect.x + minimapRect.size
        && mouseY >= minimapRect.y && mouseY <= minimapRect.y + minimapRect.size) {
        toggleMap();
        return;
    }
    if (tutorial && !menu.isOpen && !inventoryMenu.isOpen && !gameplayControls.isOpen) {
        const b = skipTutorialButton();
        if (mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h) pressSkipTutorial();
    }
}

/** The mouse wheel scrolls the developer sidebar when the mouse is over it. */
function mouseWheel(event) {
    if (menu.isOpen && menu.battlePass.isOpen) {
        menu.battlePass.scroll(event.deltaY, event.deltaX, mouseX, mouseY, event.shiftKey);
        return false;
    }
    if (inventoryMenu?.isOpen) {
        inventoryMenu.scroll(event.deltaY);
        return false;
    }
    if (developerVisible() && mouseX >= gameplayWidth()) {
        developerMenu.handleWheel(event.deltaY);
        return false;
    }
}

/** Expands or shrinks the dungeon map, from M or a click on it. */
function toggleMap() {
    if (!dungeonMap || menu.isOpen || inventoryMenu.isOpen) return;
    if (tutorial?.stage === "map") { dungeonMap.expanded = true; tutorial.mapOpened(); }
    else dungeonMap.expanded = !dungeonMap.expanded;
}

/** Drags a pause menu slider while the button is held. */
function mouseDragged() {
    if (inventoryMenu?.isOpen) inventoryMenu.dragTo(mouseX, mouseY, tutorial?.inventoryGuide ?? null);
    else if (menu.battlePass?.isOpen) menu.battlePass.drag(mouseX, mouseY);
    else menu.dragSlider(mouseX);
}

function mouseReleased() {
    if (inventoryMenu?.isOpen) inventoryMenu.release(mouseX, mouseY, tutorial?.inventoryGuide ?? null);
    menu.battlePass?.release();
    menu.releaseSlider();
}

/**
 * @returns {string|null} Why the pause menu's travel row (Teleport to Town, or
 * Return to Dungeon while in town) can't be used now, or null if it can.
 */
function travelBlocked() {
    if (tutorial) return "Skip the tutorial first";
    if (spellTest) return "Leave Spell Test first";
    if (inTown && hidingBarrels.isHidden) return "Leave the barrel first";
    return null;
}

/**
 * The pause menu's travel row: from the dungeon it teleports to town; from
 * town it goes back down to the level the dungeon entrance leads to, the same
 * way as walking into the entrance.
 */
function travelFromMenu() {
    if (inTown) showParodyAd(enterDungeon);
    else if (spellTest) teleportToTown();
    else startLoading("town", teleportToTown);
}

/** Screen rectangle of the Skip Tutorial button, in the bottom-right corner. */
function skipTutorialButton() {
    const w = 190, h = 40;
    return { x: gameplayWidth() - w - 20, y: height - h - 20, w, h };
}

/** The first X press or click asks for confirmation; a second one within 3 seconds skips. */
function pressSkipTutorial() {
    if (!tutorial || inventoryMenu.isOpen || menu.isOpen) return;
    if (skipTutorialFrames > 0) {
        skipTutorialFrames = 0;
        emoteWheel.cancel();
        finishTutorial();
    } else skipTutorialFrames = SKIP_CONFIRM_FRAMES;
}

function drawSkipTutorialButton() {
    const b = skipTutorialButton();
    const confirming = skipTutorialFrames > 0;
    const hover = mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h;
    pixelBox(b.x, b.y, b.w, b.h, confirming || hover, 5, UI.panel);
    push();
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(confirming ? 13 : 15);
    fill(confirming ? "#ffd27a" : 255);
    text(confirming ? "Press X again to skip" : "Skip Tutorial  [X]", b.x + b.w / 2, b.y + b.h / 2 - 1);
    pop();
}

/** The developer panel is suspended behind blocking menus. */
function developerVisible() {
    return developerMenu.isOpen && !menu.isOpen && !inventoryMenu.isOpen
        && selectedClass !== null && !gameplayControls.isOpen && !gameOver && !floorChoice && !shop && !fishing && !sodaAd;
}

function gameplayWidth() {
    return developerVisible() ? Math.max(1, Math.floor(width * 2 / 3)) : width;
}

function syncViewport() {
    const w = gameplayWidth();
    if (camera.viewWidth === w && camera.viewHeight === height) return;
    camera.setView(w, height);
    lighting.resize(w, height);
}

/** Repeat held slider keys after an initial delay; never auto-repeat test stats. */
function updateHeldSlider() {
    if (developerVisible()) developerMenu.updateRepeat(millis(), code => keyIsDown(code));
    else developerMenu.heldKey = null;
    const active = menu.isOpen && menu.tab === "Settings" && !gameplayControls.isOpen && !menu.store.isOpen && !menu.battlePass.isOpen ? menu : null;
    const adjustable = Boolean(active);
    const left = keyIsDown(65);
    const right = keyIsDown(68);
    const direction = adjustable && left !== right ? (left ? -1 : 1) : 0;
    if (direction !== heldSliderDirection) {
        heldSliderDirection = direction;
        heldSliderFrames = 0;
    }
    if (!direction) return;
    heldSliderFrames++;
    // The first step already happens in keyPressed; avoid repeating a quick tap.
    if (heldSliderFrames >= 16 && (heldSliderFrames - 16) % 6 === 0) {
        active.changeSetting(direction);
    }
}

/**
 * Draws the gold MAGEQUEST lettering from the title screen in the HUD corner.
 * Falls back to plain text if the image has not loaded.
 * @param {number} x - Left edge of the letters.
 * @param {number} y - Top of the letters.
 * @param {number} letterHeight - How tall the capital letters should be.
 */
function drawGameLogo(x, y, letterHeight) {
    const logo = introImages && introImages.title;
    if (!logo || logo.width <= 1) {
        text("MageQuest", x, y);
        return;
    }
    // title.png has a 40 px glow margin around letters about 210 px tall.
    const scale = letterHeight / 210;
    push();
    smooth();
    image(logo, x - 40 * scale, y - 40 * scale, logo.width * scale, logo.height * scale);
    pop();
}

function dungeonValue(key,fallback) {
    return gameSettings.get("Dungeon." + key) ?? fallback;
}

/** Names the player's location in the browser tab: town is the overworld, the dungeon is combat. */
function updateTabTitle() {
    let title = "MageQuest";
    if (selectedClass !== null) {
        title += tutorial ? ": Tutorial" : inTown ? ": Exploring the overworld" : ": In-combat";
    }
    // Only touch the DOM when the location changes, not every frame.
    if (document.title !== title) document.title = title;
}

/** Main game loop; all menus freeze movement and momentum. */
/** Draws one frame, then the game's own pointer on top when a menu wants it. */
function draw() {
    trackMouse();
    drawFrame();
    if (pointerInWindow && showsCursor()) {
        push();
        resetMatrix();
        drawCursor(mouseX, mouseY);
        pop();
    }
}

// The pointer stays hidden until the mouse first moves over the page, and
// whenever it leaves the window.
let pointerInWindow = false;
if (typeof document !== "undefined") {
    document.addEventListener("mousemove", () => { pointerInWindow = true; });
    document.documentElement.addEventListener("mouseleave", () => { pointerInWindow = false; });
}

/**
 * Whether to show the pointer: during the intro and on menus and screens,
 * never while playing. The parody ad draws its own.
 */
function showsCursor() {
    if (!intro.done) return true;
    // The ad draws the same pointer itself, inside the ad.
    if (parodyAd) return false;
    if (selectedClass === null || gameplayControls.isOpen || menu.isOpen || inventoryMenu.isOpen
        || gameOver || floorChoice || shop || fishing || sodaAd) return true;
    // The pointer shows anywhere while the developer menu is open.
    return developerVisible();
}

/** Notes when the mouse moves, for the emote wheel. */
function trackMouse() {
    if (lastMouse && (lastMouse.x !== mouseX || lastMouse.y !== mouseY)) mouseMovedAt = millis();
    lastMouse = { x: mouseX, y: mouseY };
}

function drawFrame() {
    // The opening sequence plays first; the game starts once it fades out.
    if (!intro.done) {
        intro.update(deltaTime);
        intro.display();
        return;
    }

    updateTabTitle();
    if (performanceMonitor.isOpen) performanceMonitor.record(deltaTime, performance.now());
    if (parodyAd) { parodyAd.update(deltaTime > 0 ? Math.min(deltaTime/(1000/60),3) : 1); parodyAd.display(); return; }
    if (loadingScreen) {
        syncViewport();
        if (loadingScreen.update(deltaTime)) {
            loadingScreen = null;
            arriveTimer = ARRIVE_FRAMES;
        } else if (!loadingScreen.needsSnapshot()) {
            loadingScreen.display();
            menu.displayBrightness();
            return;
        }
        // Otherwise the new area is drawn once below, paused, for the screen's background.
    }
    const paused = loadingScreen !== null || selectedClass === null || gameplayControls.isOpen
        || menu.isOpen || inventoryMenu.isOpen
        || floorChoice !== null || gameOver !== null || shop !== null || fishing !== null || sodaAd !== null;
    syncViewport();
    if (!paused) updateGates(deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1);
    if (parodyAd) { parodyAd.display(); return; }
    const frameScale = deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1;
    if (!paused && dungeonEntrance?.active && !walkingThroughGates()) {
        dungeonEntrance.update(player, frameScale, dungeonValue("entranceSpeed", 1.8), dungeonValue("entranceGateTime", 0.6));
        refreshGateLighting();
        if (dungeonEntrance.gate.closed) lightOrb.snapTo(player, walls);
        else lightOrb.update(player, frameScale, walls);
        camera.followRoom(player.x+player.size/2,player.y+player.size/2,null,0,frameScale);
    } else if (!paused && !walkingThroughGates()) {
        // Gear bonuses follow equipped items and live developer settings.
        applyGear(player, inventory);
        camera.setZoom(gameSettings.get("Movement & camera.zoom")/(1+(player.gearView??0)));
        // Movement and spells are limited to the world, not the screen.
        hallwayDoors?.update(player, frameScale, dungeonValue("doorDistance",45), dungeonValue("doorSpeed",0.22));
        // In a barrel, movement keys only wiggle the lid.
        if (inTown && hidingBarrels.isHidden) player.stop();
        else if (emoteWheel.isOpen) {
            // While Q is held, WASD picks an emote instead of walking.
            emoteWheel.steer({ w: keyIsDown(87), a: keyIsDown(65), s: keyIsDown(83), d: keyIsDown(68) });
            if (millis() - mouseMovedAt < 50) emoteWheel.pointAt(mouseX - gameplayWidth() / 2, mouseY - height / 2);
            player.stop();
        } else {
            const previous = {x: player.x, y: player.y};
            player.handleInput(worldWidth(), worldHeight(), tutorial || gameSettings.get("Playtesting.wallCollisions") ? walls : null);
            tutorial?.constrainMovement(previous);
        }
        if (inTown && town.atEntrance(player) && !hidingBarrels.isHidden) { showParodyAd(enterDungeon); return; }
        if(!walls.overlaps(player.getHitbox())) lastSafePosition={x:player.x,y:player.y};
        const destination = specialRooms?.exitAt(player);
        if (destination && !gateTimer) { chooseAfterFloor(destination); return; }

        // Same 60 FPS frame units the player uses, so spells keep pace with movement.
        const previousRoom = encounter?.activeRoom;
        if (encounter) {
            world.confineEnemies=Boolean(tutorial || dungeonValue("confineEnemies",1));
            encounter.enter(player,Boolean(tutorial || dungeonValue("sealDoors",1)));
        }
        if (encounter && previousRoom !== encounter.activeRoom) {
            if (previousRoom===bossRoom) for(const b of floorBosses)b.resetAttack();
            if (encounter.activeRoom) lightOrb.snapTo(player,walls);
            enemyProjectiles = [];
            clearEnemyBombs();
            bossCaster.effects = [];
        }
        const activeEnemies = encounter ? encounter.targets(enemies) : enemies;
        const freeze = debugEnabled("freeze"), disableAttacks = debugEnabled("disableAttacks");
        if (!freeze && encounter && !dungeonValue("activeOnly",1)) {
            for (const enemy of enemies) {
                if (!enemy.isAlive() || enemy.tutorialDummy || activeEnemies.includes(enemy) || tutorial) continue;
                // Debug mode simulates wandering, never attacks from another room.
                enemy.updateWander(world,TILE_SIZE,walls,enemies,frameScale);
            }
        }
        const hostileFrames=frameScale*(1-(buff(player,"time_warp")?.slow??0));
        for (const enemy of activeEnemies) {
            if (enemy.isAlive() && enemy.pendingSize != null && frameCount % 15 === 0) {
                enemy.tryResize(enemy.pendingSize, world, TILE_SIZE, walls, activeEnemies, player);
            }
            enemy.hitFlash = Math.max(0, enemy.hitFlash - frameScale);
            if (freeze || enemy.tutorialDummy) continue;
            if(!tutorial && specialEnemyState(enemy,player,world,walls,activeEnemies,hostileFrames,encounter?.activeRoom===bossRoom,enemyProjectiles))continue;
            if (disableAttacks) {
                if (enemy.isBoss) enemy.resetAttack();
                enemy.swoopFrames = 0; enemy.rushFrames = 0;
                enemy.updateWander(world, TILE_SIZE, walls, activeEnemies, frameScale);
                continue;
            }
            if (enemy.isBoss) {
                enemy.updatePattern(player,world,walls,TILE_SIZE,activeEnemies,enemies,enemyProjectiles,enemyBombs,enemySprites,hostileFrames);
                // Do not teleport the boss during legitimate stationary windups.
                if(encounter && enemy.state==='MOVE') recoverEnemy(enemy,encounter.activeRoom,world,walls,player,activeEnemies,TILE_SIZE,frameScale);
                continue;
            }
            enemy.enhancedCombat = true;
            const target=selectEnemyTarget(enemy,player,activeEnemies,hostileFrames);
            if(!target)continue;
            const moveFrames=hostileFrames*(enemy.friendly?1:1-(player.gearEnemySpeed??0));
            const attackFrames=hostileFrames*(enemy.friendly?1:1-(player.gearEnemyAttack??0));
            const swooping=target===player&&enemy.updateBatSwoop(target,world,TILE_SIZE,walls,activeEnemies,moveFrames,enemyProjectiles);
            const rushing=target===player&&enemy.updateGoblinRush(target,world,TILE_SIZE,walls,activeEnemies,enemyBombs,moveFrames);
            if(target!==player){enemy.rushFrames=enemy.swoopFrames=0;enemy.wantRush=false;}
            const landed=swooping||rushing?false:enemy.updateCombatMovement(target,world,TILE_SIZE,walls,activeEnemies,moveFrames);
            enemy.updateSlimeAttack(target,enemyProjectiles,landed);
            enemy.updateSkeletonAttack(target,enemyProjectiles,attackFrames);
            enemy.updateGoblinAttack(target,enemyProjectiles,attackFrames);
            if (encounter) recoverEnemy(enemy,encounter.activeRoom,world,walls,player,activeEnemies,TILE_SIZE,frameScale);
        }
        for(const shot of enemyProjectiles){
            redirectShot(shot,player,spellCaster.effects,hostileFrames,camera.viewBounds);
            shot.update(shot.friendly?frameScale:hostileFrames,walls,world,TILE_SIZE,player,activeEnemies,dropXp);
        }
        player.repelShots=false;
        if(!tutorial&&!inTown)updateTrinity(player,inventory,spellCaster,activeEnemies,frameScale,walls);
        enemyProjectiles = enemyProjectiles.filter(shot => !shot.done);
        for (const bomb of enemyBombs) bomb.update(hostileFrames, player, walls, world, TILE_SIZE);
        enemyBombs = enemyBombs.filter(bomb => !bomb.done);
        // In town, spells land on the villagers instead (they react but never get hurt).
        spellCaster.update(frameScale, worldWidth(), worldHeight(), inTown ? villagers : activeEnemies, dropXp);
        if (inTown) {
            for (const villager of villagers) {
                villager.noticeEffects(spellCaster.effects);
                // Villagers walk right past a player hiding in a barrel.
                villager.update(frameScale, walls, hidingBarrels.isHidden ? null : player, worldWidth(), worldHeight());
            }
            critters.update(frameScale, player, walls);
            sideQuests.update(frameScale);
            sodaBubbles.update(frameScale, player.x + player.size / 2, player.y + player.size / 2);
            const wiggling = [65, 68, 83, 87].some(code => keyIsDown(code));
            hidingBarrels.update(frameScale, wiggling, villagers);
        }
        bossCaster.update(hostileFrames, worldWidth(), worldHeight(), [bossTarget]);
        if (earthquake) {
            const quakeMessage = earthquake.update(frameScale, { player, enemies: activeEnemies, world, tileSize: TILE_SIZE, camera, room: encounter?.activeRoom });
            if (quakeMessage) showMessage(quakeMessage, 150);
            // Falling rocks can finish enemies off; they still drop their XP.
            for (const enemy of activeEnemies) if (!enemy.isAlive() && !enemy.rewarded) dropXp(enemy);
        }
        riddleStatue?.update(frameScale);
        if (lavaRoom) {
            const lavaMessage = lavaRoom.update(frameScale, encounter?.activeRoom === lavaRoom.room, player, TILE_SIZE);
            if (lavaMessage) showMessage(lavaMessage, 180);
        }
        const completedRoom=encounter?.activeRoom;
        if(completedRoom&&!enemies.some(e=>e.roomId===completedRoom.id&&e.isAlive()&&!e.friendly)){
            for(const e of enemies)if(e.roomId===completedRoom.id&&e.friendly&&e.isAlive()){e.friendly=false;e.takeDamage(e.health);dropXp(e);}
        }
        if (encounter?.clearIfEmpty(enemies)) {
            earthquake?.cancel();
            if(completedRoom&&!tutorial){lastClearedRoom=completedRoom;player.xpRooms=Math.max(0,(player.xpRooms??0)-1);player.fortuneRooms=Math.max(0,(player.fortuneRooms??0)-1);}
            enemyProjectiles = [];
            clearEnemyBombs();
            bossCaster.effects = [];
            if (completedRoom?.category==="Miniboss") {
                const defeated = floorBosses.find(b => !b.isAlive() && !b.rewarded);
                if (defeated) dropXp(defeated);
            }
        }
        for (const drop of xpDrops) drop.update(player, frameScale, walls, world.rooms);
        xpDrops = xpDrops.filter(drop => !drop.collected);
        for (const chest of chests) chest.update(frameScale);
        itemToasts.update(frameScale);
        emoteWheel.update(frameScale);
        for (const vault of vaults) {
            const message = vault.update(player, frameScale);
            if (message) showMessage(message, 180);
        }
        updateInteractPrompt();
        tickBuffs(player,frameScale);
        player.updateBuffs(frameScale);
        lightOrb.update(player, frameScale, walls);
        for (const torch of torches) torch.update(frameScale);
        player.stats.update(frameScale);
        statBars.update(frameScale);
        const room=encounter ? roomAtPlayer(world,player,TILE_SIZE) : null;
        const focus=room ? [(room.x+room.focus[0]+0.5)*TILE_SIZE,(room.y+room.focus[1]+0.5)*TILE_SIZE] : null;
        camera.followRoom(player.x+player.size/2,player.y+player.size/2,focus,dungeonValue("roomFocus",0.3),frameScale,dungeonValue("cameraEase",0.08));
        if (!player.stats.isAlive()) {
            if (spellTest) {
                if (spellTest.bossSlot !== undefined) startBossTest(spellTest.bossSlot);
                else startSpellTest();
            }
            else if (tutorial) {
                // Practice is repeatable without triggering the real floor-death flow.
                player.stats.heal(player.stats.maxHealth);
                player.stats.restoreMana(player.stats.maxMana);
                enemyProjectiles = []; enemyBombs = [];
            } else playerDied();
        }
    } else {
        player.stop();
        // Menus and cutscenes close the wheel rather than leave it hanging.
        emoteWheel.cancel();
    }
    // Catch a Q release that keyReleased missed, e.g. when the window lost focus.
    if (emoteWheel.isOpen && !keyIsDown(81)) playedEmote(emoteWheel.release());

    if (tutorial && tutorial.update(inventoryMenu.isOpen, paused ? 0 : frameScale)) {
        finishTutorial(); return;
    }
    if (!paused) dungeonMap?.update(player, hallwayDoors, vaults);
    if (gameOver) gameOver.update(deltaTime > 0 ? Math.min(deltaTime / (1000 / 60), 3) : 1);
    updateHeldSlider();

    syncViewport();
    background(...VOID_COLOR);
    drawingContext.save();
    drawingContext.beginPath();
    drawingContext.rect(0, 0, gameplayWidth(), height);
    drawingContext.clip();

    const view = camera.viewBounds;
    const visible = (x, y, w, h) => Camera.visible(view, x, y, w, h);

    // The world and player are drawn through the camera, in world pixels.
    push();
    camera.apply();
    if (inTown) {
        townRenderer.display(camera);
        sodaMachine?.display();
        critters.displayWater(visible);
    } else { worldRenderer.display(view); specialRooms?.display(visible); lavaRoom?.display(TILE_SIZE, visible); }
    refreshGateLighting();
    for (const vault of vaults) vault.display();
    if (dungeonEntrance && visible(dungeonEntrance.center - 3*TILE_SIZE, dungeonEntrance.top, 6*TILE_SIZE, 4*TILE_SIZE)) dungeonEntrance.display();
    hallwayDoors?.display(view);
    if (encounter) encounter.displayGates();
    tutorial?.display();
    for (const chest of chests) if (visible(chest.x - chest.size / 2, chest.y - chest.size / 2, chest.size, chest.size)) chest.display();
    riddleStatue?.display();
    for (const bomb of enemyBombs) {
        const r = bomb.fireRadius;
        if (bomb.fireFrames > 0 && visible(bomb.x - r, bomb.y - r, r * 2, r * 2)) bomb.displayFire();
    }
    for (const enemy of enemies) if (enemy.isAlive() && visible(enemy.x - 40, enemy.y - 40, enemy.size + 80, enemy.size + 80)) enemy.display(enemyItemSprites);
    for (const shot of enemyProjectiles) {
        const r = Math.max(12, shot.size * Math.SQRT1_2);
        if (visible(shot.x - r, shot.y - r, r * 2, r * 2)) shot.display(enemyItemSprites);
    }
    for (const bomb of enemyBombs) {
        const r = Math.max(bomb.radius, bomb.size / 2);
        const dx=Math.cos(bomb.angle??0)*(bomb.length??0),dy=Math.sin(bomb.angle??0)*(bomb.length??0);
        if (visible(bomb.x+Math.min(0,dx)-r,bomb.y+Math.min(0,dy)-r,Math.abs(dx)+r*2,Math.abs(dy)+r*2)) bomb.display(enemyItemSprites);
    }
    // Villagers, critters, and lantern posts further up the screen than the player are drawn behind them.
    const playerFeet = player.getHitbox().y + player.hitbox.h / 2;
    const townFolk = inTown ? [
        ...villagers.filter(v => visible(v.x - 12, v.y - 12, v.size + 24, v.size + 24))
            .map(v => ({ sortY: v.feet[1], display: () => v.display() })),
        ...critters.groundDrawables(visible),
        ...sideQuests.drawables(visible),
        ...town.lanterns.filter(l => l.isPost && visible(l.x - 10, l.y - 11, 21, 37))
            .map(l => ({ sortY: l.footY, display: () => townRenderer.displayLanternPost(l) }))
    ].sort((a, b) => a.sortY - b.sortY) : [];
    for (const folk of townFolk) if (folk.sortY <= playerFeet) folk.display();
    if (!(inTown && hidingBarrels.isHidden)) player.display();
    if (inTown) hidingBarrels.display();
    for (const folk of townFolk) if (folk.sortY > playerFeet) folk.display();
    // Torches, drops, and sparkles are drawn before lighting, so they fade into the
    // dark like everything else instead of showing through walls in unlit rooms.
    for (const torch of torches) if (visible(torch.x - 3, torch.y - 10, 6, 10)) torch.display();
    for (const drop of xpDrops) if (visible(drop.x - drop.size / 2, drop.y - drop.size / 2, drop.size, drop.size)) drop.display();
    for (const vault of vaults) vault.displayOverlay();
    for (const chest of chests) if (!chest.rich && visible(chest.x - chest.size / 2 - 8, chest.y - chest.size / 2 - 24, chest.size + 16, chest.size + 24)) chest.displayOverlay();
    // Light strands and tree tops cover the player, so they can walk under them.
    if (inTown) {
        townRenderer.displayStrands(camera);
        townRenderer.displayCanopy(camera, player);
        critters.displaySky(visible);
    }
    pop();

    const lights = getLights();
    lighting.display(lights, millis() / 1000, camera.scroll, camera.zoom);

    // Spells and the orb are light sources, so draw them after lighting where
    // darkness cannot dim them.
    push();
    camera.apply();
    spellCaster.display(view);
    if(!inTown)drawEquipmentEffects(player,inventory,walls);
    bossCaster.display(view);
    if (earthquake?.sealedRoom({room: encounter?.activeRoom, player, world, tileSize: TILE_SIZE})) earthquake.display();
    riddleStatue?.displayGlow();
    if (encounter?.activeRoom===bossRoom) for(const b of floorBosses)if(b.isAlive())b.displayWarnings();
    lightOrb.display();
    sodaBubbles.display();
    if(encounter) encounter.displayDebug(dungeonValue("showRooms",0),dungeonValue("showMarkers",0),dungeonValue("showCorridors",0));
    drawDebugGeometry();
    pop();
    if (inTown) for (const villager of villagers) villager.displaySpeech(camera);
    riddleStatue?.displaySpeech(camera, player);
    if (!(inTown && hidingBarrels.isHidden)) {
        const [headX, headY] = camera.toScreen(player.x + player.size / 2, player.y + 1);
        emoteWheel.displayBubble(headX, headY);
    }
    if (debugEnabled("lightRadii")) {
        push(); noFill(); stroke(255, 220, 120, 140);
        for (const light of lights) circle(light.x, light.y, light.radius * 2);
        pop();
    }

    drawingContext.restore();

    if (loadingScreen) {
        loadingScreen.capture(gameplayWidth(), height);
        loadingScreen.display();
        menu.displayBrightness();
        return;
    }

    // The startup popup takes precedence over the gameplay HUD.
    if (gameplayControls.isOpen) {
        gameplayControls.display(player, inventory);
        menu.displayBrightness();
        return;
    }

    if (selectedClass === null) {
        classChoice.display(inventory);
        menu.displayBrightness();
        return;
    }

    // The HUD and menus below are drawn in screen pixels, outside the camera.

    // Light text so the HUD stays readable over the dark ambient lighting.
    push();
    fill(235);
    noStroke();
    textAlign(LEFT, TOP);
    textSize(menu.getTextSize());
    drawGameLogo(20, 20, menu.getTextSize());
    textSize(13);
    text("ESC: Menu    B: Battle Pass    P: Dev    O: FPS    TAB: Inventory    SPACE: Open / Use    Q: Emote", 20, 55);
    pop();

    drawDungeonLevel();
    drawBossBar();
    statBars.display(20, 80);
    statBars.displayHurtFlash(gameplayWidth());
    drawTreasureStatus();

    drawHotbar();
    const mapTop = performanceMonitor.isOpen ? 75 + performanceMonitor.panelHeight(height) + 8 : 75;
    const mapSize = dungeonMap && (tutorial || dungeonValue("minimapVisible", 1))
        ? dungeonMap.panelSize(gameplayWidth(), height, mapTop, dungeonValue("minimapSmall",180), dungeonValue("minimapLarge",340)) : 0;
    minimapRect = !paused && mapSize >= 60 ? { x: gameplayWidth() - mapSize - 12, y: mapTop, size: mapSize } : null;
    townMap.questMarker = inTown ? sideQuests.mapMarker() : null;
    if (!paused && mapSize >= 60) dungeonMap.display(player,hallwayDoors,vaults,gameplayWidth(),mapTop,mapSize,dungeonValue("minimapDoors",1),chests,specialRooms);
    itemToasts.display(mapSize >= 60 ? mapTop + mapSize + 8 : mapTop, gameplayWidth());
    const menuOpen = menu.isOpen || inventoryMenu.isOpen || shop !== null || fishing !== null || sodaAd !== null;
    const hudMessage = tutorial?.message || interactPrompt || (hotkeyMessageFrames > 0 ? hotkeyMessage : null);
    if (hudMessage && !menuOpen && !gameOver && !floorChoice) {
        instructionBox(hudMessage, gameplayWidth()/2, height-92, gameplayWidth()-24,
            Math.max(18, menu.getTextSize()+2));
    }
    if (hotkeyMessageFrames > 0) hotkeyMessageFrames = Math.max(0, hotkeyMessageFrames-frameScale);
    if (skipTutorialFrames > 0) skipTutorialFrames = Math.max(0, skipTutorialFrames-frameScale);
    if (tutorial && !menuOpen && !gameOver) drawSkipTutorialButton();

    if (!menuOpen && !gameOver && !floorChoice) emoteWheel.displayWheel(gameplayWidth() / 2, height / 2);

    drawGateOverlay();
    if (floorChoice) floorChoice.display();
    if (shop) shop.display(menu.getTextSize());
    if (fishing) {
        fishing.update(frameScale);
        fishing.display();
    }
    if (sodaAd) {
        if (sodaAd.update(frameScale)) finishSoda();
        else sodaAd.display();
    }
    if (gameOver) gameOver.display();

    // Render only the currently open overlay; brightness affects them all.
    updatePauseMenuInfo();
    menu.display();
    if (developerVisible()) developerMenu.display(gameplayWidth());
    inventoryMenu.display(tutorial?.inventoryGuide ?? null);
    if (performanceMonitor.isOpen && !paused && !floorChoice && !gameOver) {
        performanceMonitor.sample(performance.now());
        performanceMonitor.display(gameplayWidth(), height);
    } else if (paused && performanceMonitor.isOpen) performanceMonitor.clear();
    menu.displayBrightness();
}

/**
 * Lists the lights for the current frame: the light orb, every active spell, and
 * the torches that light up part of the screen. The shader takes a limited number
 * of lights, so torches come last and the closest ones are listed first.
 * Lights are kept in world pixels and converted to the screen for the lighting pass.
 * @returns {Object[]} Lights as {x, y, radius, color: [r, g, b]} in screen pixels.
 */
function applyLightingSettings() {
    lighting.ambient = ambientColor(inTown ? TOWN_AMBIENT : DUNGEON_AMBIENT, inTown);
    lighting.setResolution(gameSettings.get("Lighting.resolution"));
    lighting.maxLights = gameSettings.get("Lighting.maxLights");
    lighting.maxProjectileLights = gameSettings.get("Lighting.maxProjectileLights");
    lighting.highQualityBlur = Boolean(gameSettings.get("Lighting.highQualityBlur"));
    lighting.shadowsEnabled = Boolean(gameSettings.get("Lighting.shadows"));
    lighting.particlesEnabled = Boolean(gameSettings.get("Lighting.particles"));
}

function getLights() {
    const toScreen = light => {
        const [x, y] = camera.toScreen(light.x, light.y);
        return { ...light, x, y, radius: light.radius * camera.zoom };
    };
    const centerX = camera.viewWidth / 2;
    const distanceToCenter = light => (light.x - centerX) ** 2 + (light.y - height / 2) ** 2;

    const torchBrightness = gameSettings.get("Lighting.torchBrightness");
    const torchRadius = gameSettings.get("Lighting.torchRadius");
    const allTorches = torches.flatMap(torch => torch.getLights())
        .map(light => toScreen(tuneLight(light, torchBrightness, torchRadius)));
    const torchLights = allTorches.filter(light => lighting.mayReachView(light, camera.zoom))
        .sort((a, b) => distanceToCenter(a) - distanceToCenter(b));

    const orbLights = lightOrb.getLights().map(light => tuneLight(light,
        gameSettings.get("Lighting.orbBrightness"), gameSettings.get("Lighting.orbRadius")*(1+(player.gearLight??0))));
    return [...orbLights, ...spellCaster.getLights(), ...bossCaster.getLights(),
        ...floorBosses.flatMap(b=>b.getLights()),
        ...(inTown ? villagers.flatMap(villager => villager.getLights()) : []),
        ...(inTown ? sideQuests.getLights() : [])].map(toScreen)
        .concat(torchLights);
}

/**
 * Toggles one menu and closes the others, preserving their saved values.
 * @param {string} which - "q" or "tab".
 */
function toggleGameMenu(which) {
    const targets = { escape: menu, tab: inventoryMenu };
    if (which === "tab" && menu.isOpen) {
        menu.toggle();
        player.stop();
        return;
    }
    if (which === "tab" && tutorial && ["move", "attack"].includes(tutorial.stage)) return;
    if (inventoryMenu.isOpen && tutorial?.inventoryGuide && !tutorial.equipped) return;
    const target = targets[which];
    const shouldOpen = !target.isOpen;
    for (const other of Object.values(targets)) {
        if (other.isOpen) other.toggle();
    }
    if (shouldOpen) target.toggle();
    heldSliderDirection = 0;
    heldSliderFrames = 0;
    player.stop();
}

/**
 * Handles global menu keys, Space to open chests and use vault locks, and G/H/J/K/L
 * to cast spells or use potions, bombs, and gear during gameplay.
 * @param {KeyboardEvent} event - p5 keyboard event.
 */
function keyPressed(event) {
    if (event && event.key === "Tab") event.preventDefault();
    // Any key skips the intro to its title, then starts the game.
    if (!intro.done) {
        if (!event || !event.repeat) intro.handleKey();
        return false;
    }

    const pressedKey = key.toLowerCase();
    if (loadingScreen) {
        if (!event?.repeat) loadingScreen.skip();
        return false;
    }
    if (parodyAd) { if ((pressedKey === " " || event?.code === "Space") && !event?.repeat && parodyAd.click()) finishParodyAd(); return false; }
    // The Game Over screen takes every key until the player heads back to town.
    if (gameOver) {
        if ((!event || !event.repeat) && gameOver.handleKey(pressedKey)) finishDeathScreen();
        return false;
    }
    const controlKey = event && event.code === "Space" ? " " : pressedKey;
    if (gameplayControls.handleKey(controlKey, Boolean(event && event.repeat))) return false;
    if (selectedClass === null) {
        if (!event || !event.repeat) {
            const choice = classChoice.handleKey(event && event.code === "Space" ? " " : pressedKey);
            if (choice === ClassChoice.CONTINUE) continueGame(classChoice.saved);
            else if (choice) chooseClass(choice);
        }
        return false;
    }

    if (dungeonEntrance?.active) return false;

    // The soda commercial takes every key until it is skipped or ends.
    if (sodaAd) {
        if ((!event || !event.repeat) && sodaAd.handleKey(pressedKey)) finishSoda();
        return false;
    }

    // An open shop takes every key until the player leaves it.
    if (shop) {
        if ((!event || !event.repeat) && shop.handleKey(pressedKey)) shop = null;
        return false;
    }
    // So does the fishing panel.
    if (fishing) {
        if ((!event || !event.repeat) && fishing.handleKey(controlKey)) fishing = null;
        return false;
    }

    // The floor-cleared panel takes every key until a choice is made.
    if (floorChoice) {
        if (!event || !event.repeat) {
            const chosen = floorChoice.handleKey(pressedKey);
            if (chosen) chooseAfterFloor(chosen);
        }
        return false;
    }
    if (pressedKey === "m") {
        if (!event?.repeat) toggleMap();
        return false;
    }
    if (pressedKey === "o") {
        if (!event || !event.repeat) performanceMonitor.toggle();
        return false;
    }
    if (pressedKey === "p") {
        if (!event || !event.repeat) developerMenu.toggle();
        return false;
    }
    // The Premium Store (from Settings) takes every key until TAB/ESC backs out.
    if (menu.isOpen && menu.store.isOpen) {
        if (!event || !event.repeat) menu.store.handleKey(controlKey);
        return false;
    }
    // The Battle Pass takes every key until ESC/TAB/B backs out.
    if (menu.isOpen && menu.battlePass.isOpen) {
        if (!event || !event.repeat) {
            menu.battlePass.handleKey(controlKey);
            if (!menu.battlePass.isOpen) closedBattlePass();
        }
        return false;
    }
    // B opens the Battle Pass straight from the game.
    if (pressedKey === "b" && !menu.isOpen && !inventoryMenu.isOpen && !emoteWheel.isOpen) {
        if (!event?.repeat) openBattlePass(true);
        return false;
    }
    if (["escape", "tab"].includes(pressedKey)) {
        if (!event || !event.repeat) toggleGameMenu(pressedKey);
        return false;
    }

    const activeMenu = inventoryMenu.isOpen ? inventoryMenu
        : menu.isOpen ? menu : null;

    if (activeMenu) {
        // SPACE (or Enter) chooses the highlighted card or row in the pause menu.
        if (activeMenu === menu && (controlKey === " " || controlKey === "enter")) {
            if (!event?.repeat) runMenuAction(menu.activeAction());
            return false;
        }
        if (inventoryMenu.isOpen && (pressedKey === " " || (event && event.code === "Space"))) {
            if (!event || !event.repeat) inventoryMenu.handleSpace(tutorial?.inventoryGuide ?? null);
            return false;
        }
        // OS key repeat must not compete with our controlled A/D hold logic.
        if (event && event.repeat && ["w", "s", "a", "d", "y"].includes(pressedKey)) {
            return false;
        }
        if (["w", "s"].includes(pressedKey)) heldSliderFrames = 0;
        if (activeMenu === inventoryMenu) inventoryMenu.handleInput(pressedKey, tutorial?.inventoryGuide ?? null);
        else activeMenu.handleInput(pressedKey);
        return false;
    }

    const devKey = event?.code === "ShiftRight" ? "shiftright" : pressedKey;
    if (developerVisible() && ["arrowup", "arrowdown", "arrowleft", "arrowright", "enter", "shiftright"].includes(devKey)) {
        if (!event || !event.repeat) {
            developerMenu.handleInput(devKey);
            developerMenu.beginRepeat(devKey, millis());
        }
        return false;
    }

    // Inside a barrel, only Space (to pop out) does anything.
    if (inTown && hidingBarrels.isHidden && pressedKey !== " " && !(event && event.code === "Space")) {
        return false;
    }

    // X (twice) skips the rest of the tutorial.
    if (pressedKey === "x" && tutorial) {
        if (!event?.repeat) pressSkipTutorial();
        return false;
    }

    // Hold Q to open the emote wheel; releasing Q plays the chosen emote.
    if (pressedKey === "q") {
        if (!event?.repeat && !emoteWheel.isOpen) emoteWheel.open();
        return false;
    }
    // While the wheel is up, the other keys wait so WASD only picks an emote.
    if (emoteWheel.isOpen) return false;

    // F at the pond's edge starts fishing.
    if (pressedKey === "f" && inTown && !menu.isOpen && !inventoryMenu.isOpen && critters.canFish(player)) {
        if (!event?.repeat) startFishing();
        return false;
    }

    // Space opens chests and works vault gates and levers.
    if (pressedKey === " " || (event && event.code === "Space")) {
        if (selectedClass !== null && (!event || !event.repeat)) interact();
        return false;
    }

    if (inventory.keys.includes(pressedKey)) {
        if (!event || !event.repeat) {
            if (tutorial && !tutorial.canCast(pressedKey, keyIsDown(32))) return false;
            applyGear(player, inventory);
            const item = inventory.getAssigned(pressedKey);
            if (item && spellCaster.knows(item.id)) {
                playSound(soundMap[item.id]);
                if (!spellTest && (item.retired || (spellSchool(item.id) && spellSchool(item.id)!==selectedClass))) {
                    showMessage("This spell is not available to your class",100);return false;
                }
                if (!spellCaster.cast(item.id, player, null, encounter ? encounter.targets(enemies) : enemies)) {
                    hotkeyMessage = spellCaster.cooldownRemaining(item.id) > 0
                        ? item.name + " is recharging"
                        : "Not enough mana for " + item.name;
                    hotkeyMessageFrames = 40;
                }
                return false;
            }
            if (!item) {
                showMessage(pressedKey.toUpperCase() + ": No item assigned (press TAB)", 100);
                return false;
            }
            const result = useItem(item.id, {
                player, inventory, enemies: inTown ? villagers : encounter ? encounter.targets(enemies) : enemies,
                walls, dungeonMap, effects: spellCaster.effects, onDefeat: dropXp
            });
            // Fire bombs in town catch villagers, not enemies.
            if (inTown) result.message = result.message.replace("enemies", "villagers").replace("enemy", "villager");
            if (result.used && item.id === "healing_potion") {
                tutorial?.potionUsed();
                playSound("heal");
            }
            showMessage(result.message, 100);
        }
        return false;
    }
}

/**
 * Resizes the canvas to match the browser window.
 * Called automatically whenever the window is resized.
 */
function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
    syncViewport();
}

// p5.js global mode finds these callbacks on window. Functions in a module are
// not global, so expose them explicitly.
Object.assign(window, { preload, setup, draw, keyPressed, keyReleased, mousePressed, mouseDragged, mouseReleased, mouseWheel, windowResized });

/**
 * Called when the player shows an emote: a statue nearby takes it as the
 * answer to its riddle, rewarding a right answer with gold and a potion.
 * @param {Object|null} emote - The emote played, or null if none was picked.
 */
function playedEmote(emote) {
    const correct = riddleStatue?.hearEmote(emote, player);
    if (correct === true) {
        const gold = gameSettings.get("Dungeon.Riddles.rewardGold") ?? 60;
        inventory.addGold(gold);
        const potions = ITEM_CATALOG.filter(item => item.type === "potion" && !item.retired);
        const potion = potions[Math.floor(Math.random() * potions.length)];
        if (potion && inventory.add(potion.id)) itemToasts.push(potion);
        showMessage("Riddle solved!  +" + gold + " gold" + (potion ? "  +" + potion.name : ""), 200);
        earnBattlePassXp(50);
    } else if (correct === false) showMessage("The statue cracks and falls silent.", 150);
}

/** Letting go of Q closes the emote wheel and plays the highlighted emote. */
function keyReleased() {
    if (key.toLowerCase() === "q" && emoteWheel.isOpen) playedEmote(emoteWheel.release());
    return false;
}

/**
 * Shows the loading screen, which runs the travel (building the new area)
 * while it is up, then fades into the game.
 * @param {string} kind - "dungeon" or "town", for the screen's look.
 * @param {Function} action - Moves the player to the new place.
 * @param {Object} options - floor (defaults to the current level) and label.
 */
function startLoading(kind, action, { floor = dungeonLevel, label = null } = {}) {
    if (loadingScreen) return;
    loadingScreen = new LoadingScreen({ kind, floor, label, action, mage: playerSpriteSheet });
}

/**
 * Opens the Battle Pass screen, which sits on the pause menu so the game is paused.
 * @param {boolean} fromHotkey - Opened with B; closing it goes back to the game.
 */
function openBattlePass(fromHotkey) {
    if (!menu.isOpen) toggleGameMenu("escape");
    battlePassFromHotkey = fromHotkey;
    menu.battlePass.open();
}

/** After the Battle Pass closes, leaves the pause menu too if it was opened with B. */
function closedBattlePass() {
    if (battlePassFromHotkey && menu.isOpen) toggleGameMenu("escape");
    battlePassFromHotkey = false;
}

/** Adds Battle Pass XP and announces any tier reached. */
function earnBattlePassXp(amount) {
    if (spellTest || !battlePass) return;
    const reached = battlePass.addXp(amount);
    if (!reached.length) return;
    const tier = reached[reached.length - 1];
    showMessage("BATTLE PASS TIER " + tier + " REACHED!  Press B to claim your rewards", 200);
}

/** Whether a Battle Pass reward fits: item stacks stop at MAX_ITEMS. */
function hasRoomFor(reward) {
    return reward.kind !== "item" || inventory.getQuantity(reward.id) + reward.amount <= MAX_ITEMS;
}

/** Gives the player rewards claimed from the Battle Pass. */
function grantBattlePassRewards(rewards) {
    for (const reward of rewards) {
        if (reward.kind === "gold") inventory.addGold(reward.amount);
        else if (reward.kind === "xp") player.stats.gainExperience(reward.amount);
        else if (reward.kind === "item" && inventory.add(reward.id, reward.amount)) {
            const item = inventory.getItem(reward.id);
            if (item) itemToasts.push(item);
        }
    }
}

/**
 * Acts on a choice made in the pause menu, by key or by click.
 * @param {string|null} action - From Menu.activeAction() or Menu.handleClick().
 */
function runMenuAction(action) {
    if (action === "travel" && !travelBlocked()) {
        toggleGameMenu("escape");
        travelFromMenu();
    }
    else if (action === "battlepass") openBattlePass(false);
    else if (action === "store") menu.store.open();
    else if (action === "controls") menu.showTab("Controls");
    else if (action === "resetProgress") {
        if (spellTest) { showMessage("Exit playtesting before resetting progress", 180); return; }
        if (!window.confirm("Reset all saved game progress? Items, gold, upgrades and Battle Pass progress will be permanently deleted.")) return;
        if (checkpointStorage.reset()) window.location.reload();
        else showMessage("Could not reset saved progress", 240);
    }
    else if (action === "close") toggleGameMenu("escape");
}

/** Gives the pause menu what its cards and tabs show about the player. */
function updatePauseMenuInfo() {
    menu.inTown = inTown;
    menu.teleportBlocked = travelBlocked();
    menu.dungeonLevel = dungeonLevel;
    menu.playerLevel = player?.stats?.level ?? 1;
    menu.gold = inventory?.gold ?? 0;
    menu.stats = selectedClass === null ? null : player.stats;
    menu.bossesDefeated = bossesDefeated;
    menu.hover(mouseX, mouseY);
}
