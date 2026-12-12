/**
 * The player's health, mana, and experience. Model only: no drawing.
 * Every change goes through these methods, so values always stay in range.
 */
export class PlayerStats {
    // Mana regained per 60 FPS frame (about 3 per second).
    static MANA_REGEN = 0.05;

    // Experience needed to reach the next level is this times the current level.
    static XP_PER_LEVEL = 100;

    // How much max health and max mana grow with each level.
    static HEALTH_PER_LEVEL = 10;
    static MANA_PER_LEVEL = 10;

    // Starting stats for each wizard class, chosen from the class popup, and the
    // spell that class starts with in the first hotbar slot.
    static CLASSES = {
        Fire: { maxHealth: 100, maxMana: 30, attack: 50, defense: 10, spell: "fire_bolt" },
        Mind: { maxHealth: 70, maxMana: 50, attack: 70, defense: 7, spell: "mind_spike" },
        Earth: { maxHealth: 150, maxMana: 30, attack: 50, defense: 20, spell: "stone_shot" }
    };

    /**
     * @param {Object} start - Optional starting {maxHealth, maxMana, attack, defense}.
     */
    constructor(start = {}) {
        this.maxHealth = start.maxHealth ?? 100;
        this.health = this.maxHealth;
        this.maxMana = start.maxMana ?? 50;
        this.mana = this.maxMana;
        this.attack = start.attack ?? 0;
        this.defense = start.defense ?? 0;
        this.wizardClass = null;
        this.balance = null;
        this.upgradeHealth = 0;
        this.upgradeMana = 0;
        this.initialMaxHealth = this.maxHealth;
        this.initialMaxMana = this.maxMana;
        this.level = 1;
        this.experience = 0;
    }

    /**
     * Sets max health, max mana, attack, and defense from a wizard class, and
     * refills health and mana to the new maximums.
     * @param {string} wizardClass - "Fire", "Mind", or "Earth".
     */
    applyClass(wizardClass) {
        const base = PlayerStats.CLASSES[wizardClass];
        if (!base) throw new Error("Choose Fire, Mind, or Earth.");
        this.wizardClass = wizardClass;
        this.maxHealth = base.maxHealth;
        this.health = base.maxHealth;
        this.maxMana = base.maxMana;
        this.mana = base.maxMana;
        this.attack = base.attack;
        this.defense = base.defense;
        this.upgradeHealth = 0;
        this.upgradeMana = 0;
        this.initialMaxHealth = base.maxHealth;
        this.initialMaxMana = base.maxMana;
        this.syncBalance();
        this.health = this.maxHealth;
        const starting = this.balance?.get("Player.startingMana") ?? -1;
        this.mana = starting < 0 ? this.maxMana : Math.min(starting, this.maxMana);
    }

    /** Keep level growth while applying changes to the class's base stats. */
    syncBalance() {
        if (!this.balance) return;
        const health = (this.balance.get("Player.maxHealth") || this.initialMaxHealth)
            + this.upgradeHealth + (this.gearHealth??0)
            + (this.level - 1) * PlayerStats.HEALTH_PER_LEVEL;
        const mana = (this.balance.get("Player.maxMana") || this.initialMaxMana)
            + this.upgradeMana + (this.gearMana??0)
            + (this.level - 1) * PlayerStats.MANA_PER_LEVEL;
        if (health !== this.maxHealth) {
            this.health = Math.min(health, this.health * health / this.maxHealth);
            this.maxHealth = health;
        }
        if (mana !== this.maxMana) {
            this.mana = Math.min(mana, this.mana * mana / this.maxMana);
            this.maxMana = mana;
        }
    }

    /** @returns {number} Experience needed to finish the current level. */
    get experienceToNext() {
        return PlayerStats.XP_PER_LEVEL * this.level;
    }

    /** @returns {boolean} True while the player has health left. */
    isAlive() {
        return this.health > 0;
    }

    /**
     * Lowers health, never below zero.
     * @param {number} amount - Damage taken; zero or negative does nothing.
     */
    takeDamage(amount) {
        if (this.balance?.get("Player.invincible")) return;
        if (amount > 0) this.health = Math.max(0, this.health - amount);
    }

    /**
     * Raises health, never above the maximum.
     * @param {number} amount - Health restored; zero or negative does nothing.
     */
    heal(amount) {
        if (amount > 0) this.health = Math.min(this.maxHealth, this.health + amount);
    }

    /**
     * Uses mana if there is enough of it.
     * @param {number} amount - Mana to spend.
     * @returns {boolean} True if the mana was spent; false if there was not enough.
     */
    spendMana(amount) {
        if (this.balance?.get("Player.infiniteMana")) return true;
        if (amount > this.mana) return false;
        this.mana -= Math.max(0, amount);
        return true;
    }

    /**
     * Raises mana, never above the maximum.
     * @param {number} amount - Mana restored; zero or negative does nothing.
     */
    restoreMana(amount) {
        if (amount > 0) this.mana = Math.min(this.maxMana, this.mana + amount);
    }

    /**
     * Adds experience, levelling up as many times as it covers. Each level up
     * raises max health and mana, grants the extra health, and refills mana.
     * @param {number} amount - Experience gained; zero or negative does nothing.
     * @returns {number} How many levels were gained.
     */
    gainExperience(amount) {
        if (amount <= 0) return 0;
        this.experience += amount;
        let levels = 0;
        while (this.experience >= this.experienceToNext) {
            this.experience -= this.experienceToNext;
            this.level++;
            levels++;
            this.maxHealth += PlayerStats.HEALTH_PER_LEVEL;
            this.maxMana += PlayerStats.MANA_PER_LEVEL;
            this.heal(PlayerStats.HEALTH_PER_LEVEL);
            this.mana = this.maxMana;
        }
        return levels;
    }

    /**
     * Raises or lowers the level directly, never below 1, growing or shrinking max
     * health and mana the same way levelling up does. Gaining levels grants the
     * extra health and refills mana; losing them only caps both at the new maximums. For testing.
     * @param {number} amount - Levels to add; negative removes levels.
     * @returns {number} How many levels actually changed (negative if lowered).
     */
    changeLevel(amount) {
        const change = Math.max(1, this.level + amount) - this.level;
        this.level += change;
        this.maxHealth += change * PlayerStats.HEALTH_PER_LEVEL;
        this.maxMana += change * PlayerStats.MANA_PER_LEVEL;
        if (change > 0) {
            this.heal(change * PlayerStats.HEALTH_PER_LEVEL);
            this.mana = this.maxMana;
        } else {
            this.health = Math.min(this.health, this.maxHealth);
            this.mana = Math.min(this.mana, this.maxMana);
        }
        this.experience = Math.min(this.experience, this.experienceToNext - 1);
        return change;
    }

    /**
     * Regenerates mana over time.
     * @param {number} frameScale - Elapsed time in 60 FPS frames.
     */
    update(frameScale) {
        const rate = this.balance ? this.balance.get("Player.regen") / 60 : PlayerStats.MANA_REGEN;
        if (this.isAlive()) this.restoreMana(rate * frameScale * (1 + (this.gearManaRegen ?? 0)));
    }
}
