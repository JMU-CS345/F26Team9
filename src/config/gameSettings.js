import officialDefaults from "./gameDefaults.json" with { type: "json" };

// Gameplay modules register the parameters they actually use. The shared file
// stores team-approved overrides; code defaults remain the fallback.
export class GameSettings {
    constructor(defaults = officialDefaults) {
        this.defaults = defaults;
        this.definitions = new Map();
        this.overrides = {};
        this.storageKey = "mageQuestBalance_v1";
    }

    define(key, label, initial, min, max, step, options = {}) {
        this.definitions.set(key, { key, label, initial, min, max, step, ...options });
        const definition = this.definitions.get(key);
        definition.integer = options.integer ?? [min, max, step, initial].every(Number.isInteger);
        definition.toggle = definition.integer && min === 0 && max === 1;
        definition.adjustmentStep = definition.integer ? step : Number((step / 10).toFixed(5));
        // Normalize the code default too, so a save/import round trip of an
        // unrounded value (such as 1/3) does not turn into a spurious override.
        definition.defaultValue = options.sessionOnly ? initial
            : this.normalize(key, this.defaults[key]) ?? this.normalize(key, initial) ?? initial;
    }

    normalize(key, value) {
        const definition = this.definitions.get(key);
        if (!definition || typeof value !== "number" || !Number.isFinite(value)) return undefined;
        const bounded = Math.max(definition.min, Math.min(definition.max, value));
        if (definition.integer) return Math.round(bounded);
        return Number(bounded.toFixed(5));
    }

    defaultValue(key) {
        const definition = this.definitions.get(key);
        if (!definition) return undefined;
        return definition.defaultValue;
    }

    get(key) {
        return this.overrides[key] ?? this.defaultValue(key);
    }

    set(key, value) {
        const normalized = this.normalize(key, value);
        if (normalized === undefined) return false;
        if (normalized === this.defaultValue(key)) delete this.overrides[key];
        else this.overrides[key] = normalized;
        return true;
    }

    reset(key) {
        for (const name of Object.keys(this.overrides)) {
            if (!key || name === key || name.startsWith(key + ".")) delete this.overrides[name];
        }
    }

    snapshot() {
        const values = {};
        for (const [key, definition] of this.definitions) {
            if (!definition.sessionOnly) values[key] = this.get(key);
        }
        return values;
    }

    // The shared file is sparse. Keep existing key order and only append new overrides.
    repositoryDefaults() {
        const values = {};
        const keys = new Set([...Object.keys(this.defaults), ...this.definitions.keys()]);
        for (const key of keys) {
            const def = this.definitions.get(key);
            if (!def) { values[key] = this.defaults[key]; continue; }
            if (def.sessionOnly) continue;
            const value = this.get(key);
            const initial = this.normalize(key, def.initial) ?? def.initial;
            if (Object.hasOwn(this.defaults, key) || value !== initial) values[key] = value;
        }
        return values;
    }

    // Validate the whole file before replacing any active configuration.
    import(values) {
        if (!values || typeof values !== "object" || Array.isArray(values)) return false;
        const next = {};
        for (const [key, value] of Object.entries(values)) {
            const definition = this.definitions.get(key);
            if (!definition || definition.sessionOnly) continue;
            const valid = this.normalize(key, value);
            if (valid === undefined) return false;
            if (valid !== this.defaultValue(key)) next[key] = valid;
        }
        for (const [key, definition] of this.definitions) {
            if (definition.sessionOnly && this.overrides[key] !== undefined) next[key] = this.overrides[key];
        }
        this.overrides = next;
        return true;
    }

    load(storage) {
        try {
            const saved = storage.getItem(this.storageKey);
            if (saved) return this.import(JSON.parse(saved));
            // Migrate the old five movement/camera settings.
            const legacy = JSON.parse(storage.getItem("mageQuestDeveloperSettings") || "{}");
            for (const key of ["friction", "speed", "acceleration", "animationDelay", "zoom"]) {
                if (legacy && typeof legacy[key] === "number") {
                    const path = "Movement & camera." + key;
                    const def = this.definitions.get(path);
                    if (def) this.set(path, def.min + Math.round((legacy[key] - def.min) / def.step) * def.step);
                }
            }
            return true;
        } catch { return false; }
    }

    save(storage) {
        try {
            const values = {};
            for (const [key, value] of Object.entries(this.overrides)) {
                if (!this.definitions.get(key)?.sessionOnly) values[key] = value;
            }
            storage.setItem(this.storageKey, JSON.stringify(values));
            return true;
        } catch { return false; }
    }
}

export const gameSettings = new GameSettings();

export function downloadDefaults(values) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(values, null, 2) + "\n"], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "gameDefaults.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveGlobalDefaults(values) {
    try {
        const response = await fetch("./__magequest_defaults", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values)
        });
        if (response.ok && (await response.json()).saved === true) return "Saved shared defaults; commit the JSON file.";
    } catch { /* Static hosts do not have the development endpoint. */ }
    downloadDefaults(values);
    return "Downloaded defaults; replace src/config/gameDefaults.json.";
}
