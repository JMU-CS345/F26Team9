// The existing progression models write to a working copy during play. Only
// a town transition commits that copy to browser storage, in one operation.
export const CHECKPOINT_KEY = "mageQuestCheckpoint_v1";
const KEYS = ["mageQuestSave_v1", "mageQuestInventory_v3", "mageQuestUpgrades_v1", "mageQuestBattlePass_v1", "mageQuestSpoon_v1", "mageQuestFork_v1", "mageQuestAntivirus_v1", "mageQuestStocks_v1"];

export class CheckpointStorage {
    constructor(storage = localStorage) {
        this.storage = storage;
        this.saved = {};
        try {
            const raw = storage.getItem(CHECKPOINT_KEY);
            if (raw !== null) {
                const data = JSON.parse(raw);
                if (data && data.version === 1 && data.values && typeof data.values === "object") {
                    for (const key of KEYS) {
                        if (typeof data.values[key] === "string") this.saved[key] = data.values[key];
                    }
                }
            } else {
                // Older versions saved each model separately. Import that state once.
                for (const key of KEYS) {
                    const value = storage.getItem(key);
                    if (value !== null) this.saved[key] = value;
                }
            }
        } catch (error) {
            console.warn("Could not read checkpoint:", error);
        }
        this.restore();
    }

    getItem(key) { return this.values[key] ?? null; }
    setItem(key, value) { if (KEYS.includes(key)) this.values[key] = String(value); }
    removeItem(key) { delete this.values[key]; }

    // Copy the strings, rather than sharing mutable inventory or stats objects.
    restore() { this.values = { ...this.saved }; }

    commit() {
        const values = { ...this.values };
        try {
            this.storage.setItem(CHECKPOINT_KEY, JSON.stringify({ version: 1, values }));
            this.saved = values;
            return true;
        } catch (error) {
            console.warn("Could not save checkpoint:", error);
            // On the first run, keep a session-only checkpoint so death is recoverable.
            if (!this.saved[KEYS[0]]) this.saved = values;
            return false;
        }
    }

    reset() {
        try {
            // Remove old saves first, so a reload cannot migrate them again.
            for (const key of KEYS) this.storage.removeItem(key);
            this.storage.removeItem(CHECKPOINT_KEY);
            this.saved = {};
            this.restore();
            return true;
        } catch (error) {
            console.warn("Could not reset progress:", error);
            return false;
        }
    }
}
