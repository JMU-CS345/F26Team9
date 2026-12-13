import { ENEMY_ITEM_PATH, ENEMY_SPRITE_PATH, createEnemyItemSprites, createEnemySprites } from "../entities/enemySprites.js";
import { ENEMY_TYPES } from "../entities/enemyRegistry.js";
import { loadSpellImages } from "../combat/spellArt.js";
import { loadSounds } from "../sounds/sounds.js";
import { loadItemIcons } from "../ui/itemIcons.js";
import { ITEM_CATALOG } from "../progression/itemCatalog.js";
import { Inventory } from "../progression/inventory.js";
import { VILLAGER_SHEET_PATHS, createVillagerSprites } from "../entities/villagerSprites.js";
import { Villager } from "../entities/villager.js";
import { CRITTER_SHEET_PATHS, Critters } from "../world/critters.js";
import { SideQuests, QUEST_ART } from "../world/sideQuests.js";
import { Intro, loadIntroImages } from "../ui/intro.js";
import { EXPANSION_ART } from "../combat/expandedEffects.js";
import { TOWN_MAP_ICONS, TownMap } from "../ui/townMap.js";
import { BOSS_ART_PATHS } from "../entities/floorBoss.js";
import { V12_ART } from "../world/specialRooms.js";
import { SODA_MACHINE_ART, SodaMachine } from "../world/sodaMachine.js";
import { loadArt } from "../rendering/spriteArt.js";
import { installTextScale } from "../ui/textScale.js";
import { Player } from "../entities/player.js";
import { StatBars } from "../ui/statBars.js";
import { createPlayerSprites } from "../entities/playerSprites.js";
import { Camera } from "../rendering/camera.js";
import { CAMERA_ZOOM, TILE_SIZE } from "./constants.js";
import { WorldRenderer } from "../world/worldRenderer.js";
import { LightingRenderer } from "../lighting/lightingRenderer.js";
import { Town } from "../world/town.js";
import { TownRenderer } from "../world/townRenderer.js";
import { HidingBarrels } from "../world/hidingBarrels.js";
import { Menu } from "../ui/menu.js";
import { CheckpointStorage } from "../progression/checkpointStorage.js";
import { Upgrades } from "../progression/upgrades.js";
import { BattlePass } from "../progression/battlePass.js";
import { createUtensilStalls, UTENSIL_STALLS } from "../progression/utensilStalls.js";
import { AntivirusStall, ANTIVIRUS_BOOTH } from "../progression/antivirusStall.js";
import { StockMarket, STOCKS, EXCHANGE_BOOTH } from "../progression/stockMarket.js";
import { BattlePassScreen } from "../ui/battlePassScreen.js";
import { grantBattlePassRewards, hasRoomFor } from "./battlePassRewards.js";
import { SaveGame } from "../progression/saveGame.js";
import { DeveloperMenu } from "../ui/developerMenu.js";
import { gameSettings } from "../config/gameSettings.js";
import { createWorld, syncEnemies, teleportToTown } from "./worldLifecycle.js";
import { markDebugProgress } from "./checkpoints.js";
import { InventoryMenu } from "../ui/inventoryMenu.js";
import { LightOrb } from "../lighting/lightOrb.js";
import { SpellCaster } from "../combat/spellCaster.js";
import { playerAsTarget } from "../entities/miniboss.js";
import { applyGear } from "../combat/itemEffects.js";
import { applyLightingSettings } from "./lighting.js";
import { addDebugControls, addDungeonControls, addPlayerControls } from "./developerControls.js";
import { GameOver } from "../ui/gameOver.js";
import { CREDITS_ART } from "../ui/credits.js";

/** Loads character artwork before setup(). */
export function preload(game) {
    game.assets.playerSpriteSheet = loadImage("src/assets/player/mage-walk-8dir.png");
    for(const id of ["goblin_crown","bat_hat","skull_cap","slime_head"])game.assets.hatSheets[id]=loadImage(`src/assets/player/mage-${id}.png`);
    game.assets.enemySpriteSheet = loadImage(ENEMY_SPRITE_PATH);
    game.assets.spellImages = loadSpellImages();
    loadSounds();
    game.assets.tileSheets = {
        floor: loadImage("src/assets/tiles/floor-tiles.png"),
        wall: loadImage("src/assets/tiles/wall_tiles_final.png"),
        bossFloors: Array.from({length:11},(_,i)=>loadImage(`src/assets/bosses/floor-${i}.png`)),
        bossMotifs: Array.from({length:11},(_,i)=>loadImage(`src/assets/bosses/motif-${i}.png`))
    };
    // The spoon and fork are not in the catalog (see utensilStalls.js), so their icons are loaded on their own.
    loadItemIcons([...ITEM_CATALOG, ...Object.values(UTENSIL_STALLS).map(stall => stall.item)]);
    // The stock exchange's own icons; the other tickers reuse item icons already loaded.
    loadItemIcons(STOCKS.filter(stock => stock.icon.startsWith("stock_")).map(stock => ({ id: stock.icon })));
    game.assets.townAssets = {
        ground: loadImage("src/assets/town/town.png"),
        canopy: loadImage("src/assets/town/town_canopy.png"),
        posts: loadImage("src/assets/town/town_lanterns.png"),
        strands: loadImage("src/assets/town/town_strands.png"),
        collision: loadImage("src/assets/town/town_collision.png"),
        map: loadImage("src/assets/town/town_map.png"),
        data: loadJSON("src/assets/town/town.json")
    };
    for (const [type, path] of Object.entries(VILLAGER_SHEET_PATHS)) {
        // A missing sheet must not stall preload (a blank "Loading..." page):
        // warn, and that villager borrows the farmer's look in setup().
        game.assets.villagerSheets[type] = loadImage(path, undefined, () => {
            console.warn("Villager sprite sheet unavailable:", path);
            game.assets.villagerSheets[type] = null;
        });
    }
    for (const [kind, path] of Object.entries(CRITTER_SHEET_PATHS)) {
        game.assets.critterSheets[kind] = loadImage(path);
    }
    game.assets.introImages = loadIntroImages();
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
        ...EXPANSION_ART, ...Object.values(TOWN_MAP_ICONS), ...QUEST_ART, ...BOSS_ART_PATHS, ...V12_ART, SODA_MACHINE_ART, ...Object.values(CREDITS_ART)]) loadArt(path);
}

/** Initializes the canvas, player, all menus, and saved settings. */
export function setup(game) {
    // Fill the browser window; windowResized() keeps it in sync.
    createCanvas(windowWidth, windowHeight);
    // The Text Size setting scales every textSize() call from here on.
    installTextScale(window);
    noCursor();
    noSmooth();
    let town = loadSound("src/assets/sounds/town_theme.wav", track => track.setVolume(0.4));
    let dungeon = loadSound("src/assets/sounds/dungeon_theme.wav", track => track.setVolume(0.4));
    let boss = loadSound("src/assets/sounds/boss_name.wav", track => track.setVolume(0.4));
    // The browser may finish loading the font after p5 has started.
    if (typeof document !== "undefined" && document.fonts) {
        document.fonts.load('16px "Chakra Petch"').then(fonts => {
            if (fonts.length) textFont("Chakra Petch");
        }).catch(() => {});
    }

    game.player = new Player(0, 0, createPlayerSprites(game.assets.playerSpriteSheet));
    game.player.hatSprites=Object.fromEntries(Object.entries(game.assets.hatSheets).map(([id,sheet])=>[id,createPlayerSprites(sheet)]));
    // Optional attack art must not hold up the initial class-selection screen.
    loadImage(ENEMY_ITEM_PATH, sheet => {
        game.assets.enemyItemSprites = createEnemyItemSprites(sheet);
    }, error => console.warn("Enemy attack sprites unavailable:", error));
    game.assets.enemySprites = {};
    for (const type of ENEMY_TYPES) {
        game.assets.enemySprites[type] = createEnemySprites(game.assets.enemySpriteSheet, type);
    }
    game.render.camera = new Camera(CAMERA_ZOOM);
    game.render.camera.setView(width, height);
    game.render.worldRenderer = new WorldRenderer(game.assets.tileSheets.floor, game.assets.tileSheets.wall, TILE_SIZE);
    game.render.worldRenderer.bossFloors = game.assets.tileSheets.bossFloors;
    game.render.worldRenderer.bossMotifs = game.assets.tileSheets.bossMotifs;
    // Lighting is set up before the first area, because each area picks its own darkness.
    game.render.lighting = new LightingRenderer(width, height);
    game.hub.town = new Town(game.assets.townAssets.data, Town.cellsFromImage(game.assets.townAssets.collision), TILE_SIZE);
    game.render.townRenderer = new TownRenderer(game.assets.townAssets.ground, game.assets.townAssets.canopy, game.assets.townAssets.posts, game.assets.townAssets.strands);
    game.hub.townMap = new TownMap(game.hub.town, game.assets.townAssets.map);
    game.hub.sodaMachine = game.hub.town.sodaMachine ? new SodaMachine(game.hub.town.sodaMachine) : null;
    game.hub.hidingBarrels = new HidingBarrels(game.hub.town.hidingSpots);
    const villagerSprites = Object.fromEntries(Object.entries(game.assets.villagerSheets)
        .filter(([, sheet]) => sheet && sheet.width > 1)
        .map(([type, sheet]) => [type, createVillagerSprites(sheet)]));
    for (const type of Object.keys(VILLAGER_SHEET_PATHS)) villagerSprites[type] ??= villagerSprites.farmer;
    game.hub.villagers = game.hub.town.villagers.map(spot => new Villager(spot, villagerSprites[spot.type]));
    game.assets.shopkeeperSprite = villagerSprites.baker?.south?.[0] ?? null;
    for (const [id, stall] of Object.entries(UTENSIL_STALLS)) {
        game.assets.stallKeeperSprites[id] = villagerSprites[stall.keeper.type]?.south?.[0] ?? null;
    }
    game.assets.stallKeeperSprites.antivirus = villagerSprites[ANTIVIRUS_BOOTH.keeper.type]?.south?.[0] ?? null;
    game.assets.stallKeeperSprites.exchange = villagerSprites[EXCHANGE_BOOTH.keeper.type]?.south?.[0] ?? null;
    game.hub.critters = new Critters(game.hub.town.critters, game.assets.critterSheets);
    game.hub.sideQuests = new SideQuests(game.hub.town.questSpots);
    game.ui.menu = new Menu();
    game.progress.checkpointStorage = new CheckpointStorage();
    game.progress.inventory = new Inventory(game.progress.checkpointStorage);
    game.progress.upgrades = new Upgrades(game.progress.checkpointStorage);
    game.progress.battlePass = new BattlePass(game.progress.checkpointStorage);
    game.progress.utensilStalls = createUtensilStalls(game.progress.checkpointStorage);
    game.progress.antivirusStall = new AntivirusStall(game.progress.checkpointStorage);
    game.progress.stockMarket = new StockMarket(game.progress.checkpointStorage);
    game.ui.menu.battlePass = new BattlePassScreen(game.progress.battlePass, {
        lookup: id => game.progress.inventory.getItem(id), onClaim: grantBattlePassRewards.bind(null, game),
        canReceive: hasRoomFor.bind(null, game), wallet: game.progress.inventory
    });
    game.progress.saveGame = new SaveGame(game.progress.checkpointStorage);
    game.ui.classChoice.saved = game.progress.saveGame.load();
    game.ui.developerMenu = new DeveloperMenu(game.player, game.ui.menu, localStorage, game.progress.inventory, game.render.camera, gameSettings);
    game.ui.developerMenu.addAction("Teleport to town", teleportToTown.bind(null, game));
    game.ui.developerMenu.onInventoryChange = markDebugProgress.bind(null, game);
    window.addEventListener("blur", () => { game.ui.developerMenu.heldKey = null; });
    document.addEventListener("visibilitychange", () => game.ui.performanceMonitor.clear());
    game.ui.inventoryMenu = new InventoryMenu(game.progress.inventory, game.ui.menu);
    createWorld(game);
    game.render.lightOrb = new LightOrb(game.player.x, game.player.y);
    game.combat.spellCaster = new SpellCaster({
        ...game.assets.spellImages,
        fireCompact: game.assets.spellImages.fireball?.rows === 1,
        iceCompact: game.assets.spellImages.iceball?.rows === 1
    });
    game.combat.spellCaster.balance = gameSettings;
    game.combat.spellCaster.walls = game.area.walls;
    game.combat.bossCaster = new SpellCaster(game.combat.spellCaster.art, gameSettings);
    game.combat.bossCaster.walls = game.area.walls;
    game.combat.bossTarget = playerAsTarget(game.player);
    game.ui.statBars = new StatBars(game.player.stats);
    game.player.stats.balance = gameSettings;
    game.ui.developerMenu.onApply = () => {
        game.player.stats.syncBalance(); applyGear(game.player, game.progress.inventory); syncEnemies(game); applyLightingSettings(game);
        game.player.visualScale = gameSettings.get("Player.visualScale");
        game.player.combatRadius = gameSettings.get("Player.combatRadius");
        const w=gameSettings.get("Player.hitboxWidth"), h=gameSettings.get("Player.hitboxHeight");
        const old=game.player.hitbox;
        game.player.hitbox={x:(32-w)/2,y:30-h,w,h};
        if (game.area.walls?.overlaps(game.player.getHitbox())) game.player.hitbox=old;
    };
    game.ui.developerMenu.applySettings();
    addPlayerControls(game);
    addDebugControls(game);
    addDungeonControls(game);
    game.ui.intro = new Intro(game.assets.introImages);
    GameOver.loadFonts();
}
