import { PerformanceMonitor } from "../ui/developerStats.js";
import { ClassChoice } from "../ui/classChoice.js";
import { GameplayControls } from "../ui/gameplayControls.js";
import { shuffleBossOrder } from "../world/floorBossRooms.js";
import { FloorChoice } from "../ui/floorChoice.js";
import { CASTS_PER_VISIT } from "../world/fishing.js";
import { BubbleStorm } from "../world/sodaMachine.js";
import { HidingBarrels } from "../world/hidingBarrels.js";
import { ItemToasts } from "../ui/itemToast.js";
import { EmoteWheel } from "../ui/emoteWheel.js";
import { gameSettings } from "../config/gameSettings.js";

gameSettings.define("Playtesting.wallCollisions", "Wall Collisions", 1, 0, 1, 1, {sessionOnly:true, hidden:true});
gameSettings.define("Dungeon.damageGrowth", "Enemy damage per floor (fraction)", 0.15, 0, 2, 0.05);

/** State belonging to one dungeon, tutorial, town visit or playtest. */
export function createActiveArea() {
    return {
        enemyProjectiles: [],
        enemyBombs: [],
        xpDrops: [],
        enemies: [],
        world: undefined,
        encounter: null,
        tutorial: null,
        lastClearedRoom: null,
        dungeonEntrance: null,
        hallwayDoors: null,
        dungeonMap: null,
        gateLightState: "",
        generationMs: 0,
        torches: [],
        chests: [],
        vaults: [],
        walls: undefined,
        boss: null,
        floorBosses: [],
        bossRoom: null,
        specialRooms: null,
        earthquake: null,
        lavaRoom: null,
        riddleStatue: null,
        lastSafePosition: null,
        inTown: false
    };
}

/** Creates one game session; only the composition root keeps a reference. */
export function createSession() {
    return {
        area: createActiveArea(),
        player: undefined,
        spellTest: null,
        assets: {
            playerSpriteSheet: undefined,
            hatSheets: {},
            enemySpriteSheet: undefined,
            enemyItemSprites: {},
            enemySprites: undefined,
            spellImages: undefined,
            tileSheets: undefined,
            introImages: undefined,
            townAssets: undefined,
            villagerSheets: {},
            shopkeeperSprite: null,
            // Sterling's, Forsythe's and the antivirus salesman's portraits in their shops, by shop ID.
            stallKeeperSprites: {},
            critterSheets: {}
        },
        ui: {
            menu: undefined,
            developerMenu: undefined,
            performanceMonitor: new PerformanceMonitor(),
            inventoryMenu: undefined,
            minimapRect: null,
            // The town shop the player stood at last frame, so a utensil keeper heckles once per visit.
            lastTownShop: null,
            // When the antivirus salesman last shouted a pop-up warning, in ms, or 0 once the player walked away.
            antivirusPopupAt: 0,
            // The market stall keepers' calls to the player: see pitchMerchants in interactions.js.
            merchantCalls: null,
            mouseMovedAt: -Infinity,
            lastMouse: null,
            interactPrompt: null,
            statBars: undefined,
            hotkeyMessage: "",
            hotkeyMessageFrames: 0,
            // What a villager just said about a side quest. It stays up long enough to read,
            // and the "Talk to" prompt of the villager the player stands by can't hide it.
            dialogueMessage: "",
            dialogueFrames: 0,
            // True when interactPrompt is only about the nearby villager.
            villagerPrompt: false,
            skipTutorialFrames: 0,
            heldSliderDirection: 0,
            heldSliderFrames: 0,
            classChoice: new ClassChoice(),
            gameplayControls: new GameplayControls(),
            intro: undefined,
            floorChoice: null,
            gameOver: null,
            // The end credits, shown once the final boss falls; null otherwise.
            credits: null,
            shop: null,
            fishing: null,
            battlePassFromHotkey: false,
            loadingScreen: null,
            sodaAd: null,
            parodyAd: null,
            adIndex: 0,
            itemToasts: new ItemToasts(),
            emoteWheel: new EmoteWheel(),
            pointerInWindow: false
        },
        progress: {
            inventory: undefined,
            selectedClass: null,
            dungeonLevel: 1,
            bossesDefeated: 0,
            bossOrder: shuffleBossOrder(),
            upgrades: undefined,
            saveGame: undefined,
            checkpointStorage: undefined,
            debugProgress: false,
            battlePass: undefined,
            utensilStalls: undefined,
            antivirusStall: undefined,
            stockMarket: undefined
        },
        render: {
            lighting: undefined,
            lightOrb: undefined,
            worldRenderer: undefined,
            camera: undefined,
            townRenderer: undefined
        },
        transition: {
            gateTimer: 0,
            arriveTimer: 0,
            gateMessage: "",
            gateTitle: "",
            gateDestination: FloorChoice.CONTINUE
        },
        hub: {
            marketDeal: null,
            fishingCasts: { left: CASTS_PER_VISIT },
            town: undefined,
            townMap: undefined,
            villagers: [],
            critters: undefined,
            sideQuests: undefined,
            sodaMachine: null,
            sodaBubbles: new BubbleStorm(),
            hidingBarrels: new HidingBarrels()
        },
        combat: {
            spellCaster: undefined,
            bossCaster: undefined,
            bossTarget: undefined
        }
    };
}
