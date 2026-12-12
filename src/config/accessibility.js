import { Camera } from "../rendering/camera.js";

/**
 * Accessibility options from the pause menu's Settings tab: screen shake,
 * the aim marker and key bindings. They are saved in their own localStorage
 * entry, apart from the sound, brightness and text size settings.
 */

const STORAGE_KEY = "mageQuestAccessibility";

/** Screen shake choices and how strongly each shakes the camera. */
export const SHAKE_LEVELS = [
    { name: "Full", scale: 1 },
    { name: "Reduced", scale: 0.35 },
    { name: "Off", scale: 0 }
];

/**
 * Aim marker choices. Yellow, cyan and white stay distinct for the common
 * colour vision deficiencies, and every marker has a dark outline and its own
 * shapes, so the marker never depends on colour alone.
 */
export const AIM_MARKERS = [
    { name: "Off", color: null },
    { name: "Yellow", color: [255, 216, 0] },
    { name: "Cyan", color: [0, 229, 255] },
    { name: "White", color: [255, 255, 255] }
];

/**
 * Remappable actions in the order the key bindings screen lists them. `key`
 * is the default key's lowercase p5 name and `code` its keyCode. The game code
 * still uses each default key as the action's name.
 */
export const ACTIONS = [
    { id: "moveUp", label: "Move up", key: "w", code: 87 },
    { id: "moveLeft", label: "Move left", key: "a", code: 65 },
    { id: "moveDown", label: "Move down", key: "s", code: 83 },
    { id: "moveRight", label: "Move right", key: "d", code: 68 },
    { id: "interact", label: "Interact / hold to aim", key: " ", code: 32 },
    { id: "slot1", label: "Hotbar slot 1", key: "g", code: 71 },
    { id: "slot2", label: "Hotbar slot 2", key: "h", code: 72 },
    { id: "slot3", label: "Hotbar slot 3", key: "j", code: 74 },
    { id: "slot4", label: "Hotbar slot 4", key: "k", code: 75 },
    { id: "slot5", label: "Hotbar slot 5", key: "l", code: 76 },
    { id: "emote", label: "Emote wheel (hold)", key: "q", code: 81 },
    { id: "inventory", label: "Inventory", key: "tab", code: 9 },
    { id: "map", label: "Expand map", key: "m", code: 77 },
    { id: "battlePass", label: "Battle Pass", key: "b", code: 66 },
    { id: "fish", label: "Fish at the pond", key: "f", code: 70 }
];

/** Keys that keep their own job: pause, the developer tools and skipping the tutorial. */
export const RESERVED_KEYS = ["escape", "p", "o", "x", "enter"];

const DEFAULT_BY_ID = Object.fromEntries(ACTIONS.map(a => [a.id, { key: a.key, code: a.code }]));

/** Display name of a key, such as "SPACE", "UP" or "G". */
export function keyLabel(key) {
    if (key == null || key === "") return "?";
    if (key === " ") return "SPACE";
    if (key.startsWith("arrow")) return key.slice(5).toUpperCase();
    return key.toUpperCase();
}

/** Which keys do which actions, swapping when a key is already taken. */
export class KeyBindings {
    constructor() {
        this.reset();
    }

    /** Puts every action back on its default key. */
    reset() {
        this.bound = {};
        for (const a of ACTIONS) this.bound[a.id] = { ...DEFAULT_BY_ID[a.id] };
    }

    /** @returns {{key: string, code: number}} The key bound to an action. */
    get(id) {
        return this.bound[id];
    }

    /** @returns {string} Display label of the key bound to an action. */
    label(id) {
        return keyLabel(this.bound[id]?.key);
    }

    /** @returns {boolean} Whether an action's key is held down right now. */
    isDown(id) {
        const code = this.bound[id]?.code;
        return typeof keyIsDown === "function" && code != null && keyIsDown(code);
    }

    /**
     * Binds an action to a key. If another action already uses that key, the
     * two actions swap keys, so no key ever does two things.
     * @returns {string|null} Why the key was refused, or null when bound.
     */
    set(id, key, code) {
        if (!this.bound[id]) return "Unknown action";
        key = String(key ?? "").toLowerCase();
        if (!key || !Number.isInteger(code)) return "That key cannot be used";
        if (RESERVED_KEYS.includes(key)) return keyLabel(key) + " is reserved";
        const other = Object.keys(this.bound).find(o => o !== id && this.bound[o].key === key);
        if (other) this.bound[other] = { ...this.bound[id] };
        this.bound[id] = { key, code };
        return null;
    }

    /**
     * Turns the key the player pressed into the default key of the action it
     * is bound to, so the rest of the game can keep checking for "g", " " and
     * so on. Default keys whose action moved elsewhere return null, so they
     * stop doing that action; any other key comes back unchanged.
     * @param {string} key - Lowercase p5 key name.
     * @returns {string|null}
     */
    translate(key) {
        for (const a of ACTIONS) if (this.bound[a.id].key === key) return a.key;
        if (ACTIONS.some(a => a.key === key)) return null;
        return key;
    }

    /** @returns {string} Display label for a hotbar slot id such as "g". */
    slotLabel(slot) {
        const action = ACTIONS.find(a => a.id.startsWith("slot") && a.key === slot);
        return action ? this.label(action.id) : keyLabel(slot);
    }

    toJSON() {
        return this.bound;
    }

    /** Restores saved bindings, ignoring anything invalid or duplicated. */
    load(data) {
        this.reset();
        if (!data || typeof data !== "object") return;
        const used = new Set();
        const next = {};
        for (const a of ACTIONS) {
            const entry = data[a.id];
            if (!entry || typeof entry.key !== "string" || !Number.isInteger(entry.code)
                || RESERVED_KEYS.includes(entry.key) || used.has(entry.key)) { this.reset(); return; }
            used.add(entry.key);
            next[a.id] = { key: entry.key, code: entry.code };
        }
        this.bound = next;
    }
}

/** The game's accessibility settings, loaded once and shared. */
class AccessibilitySettings {
    constructor(storage) {
        this.storage = storage;
        this.shakeIndex = 0;
        this.aimMarkerIndex = 0;
        this.keys = new KeyBindings();
        this.load();
        this.apply();
    }

    get shakeLevel() { return SHAKE_LEVELS[this.shakeIndex]; }
    get aimMarker() { return AIM_MARKERS[this.aimMarkerIndex]; }

    /** Moves a choice by one step, without wrapping. */
    stepShake(direction) {
        this.shakeIndex = Math.max(0, Math.min(SHAKE_LEVELS.length - 1, this.shakeIndex + direction));
        this.apply();
        this.save();
    }

    stepAimMarker(direction) {
        this.aimMarkerIndex = Math.max(0, Math.min(AIM_MARKERS.length - 1, this.aimMarkerIndex + direction));
        this.save();
    }

    setShake(index) { this.shakeIndex = 0; this.stepShake(index); }
    setAimMarker(index) { this.aimMarkerIndex = 0; this.stepAimMarker(index); }

    /** Applies the screen shake strength to the camera. */
    apply() {
        Camera.SHAKE_SCALE = this.shakeLevel.scale;
    }

    save() {
        try {
            this.storage?.setItem(STORAGE_KEY, JSON.stringify({
                shake: this.shakeIndex, aimMarker: this.aimMarkerIndex, keys: this.keys.toJSON()
            }));
        } catch (error) {
            console.warn("Could not save accessibility settings:", error);
        }
    }

    load() {
        try {
            const saved = this.storage?.getItem(STORAGE_KEY);
            if (!saved) return;
            const data = JSON.parse(saved);
            if (Number.isInteger(data.shake)) this.shakeIndex = Math.max(0, Math.min(SHAKE_LEVELS.length - 1, data.shake));
            if (Number.isInteger(data.aimMarker)) this.aimMarkerIndex = Math.max(0, Math.min(AIM_MARKERS.length - 1, data.aimMarker));
            this.keys.load(data.keys);
        } catch (error) {
            console.warn("Could not load accessibility settings:", error);
        }
    }
}

function browserStorage() {
    try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

export const accessibility = new AccessibilitySettings(browserStorage());
export const keyBindings = accessibility.keys;
