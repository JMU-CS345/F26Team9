import { SpriteSheet } from "./spellEffects.js";

/** Loads a spell sheet once, using its legacy grid only if the compact file fails. */
function loadSpellImage(spellImages, key, path, cols, rows, legacy = null) {
    loadImage("src/assets/" + path, img => {
        spellImages[key] = new SpriteSheet(img, cols, rows);
    }, () => {
        if (legacy) {
            loadImage("src/assets/" + legacy, img => {
                spellImages[key] = new SpriteSheet(img, 4, 10);
            }, () => console.warn("Spell artwork unavailable:", legacy));
        } else {
            console.warn("Spell artwork unavailable:", path);
        }
    });
}

/** Load all spell artwork before setup. Returns a map filled by p5 preload callbacks. */
export function loadSpellImages() {
    const spellImages = {};
    loadSpellImage(spellImages, "fireball", "effects/fireball-pixel.png", 14, 1, "player/fireball.png");
    loadSpellImage(spellImages, "iceball", "effects/fireball-blue-pixel.png", 14, 1, "player/fireball_blue.png");
    loadSpellImage(spellImages, "mind", "effects/mind-projectile.png", 12, 1);
    loadSpellImage(spellImages, "stone", "effects/stone-projectile.png", 14, 1);
    loadSpellImage(spellImages, "fireTrail", "effects/fire-trail.png", 2, 1);
    loadSpellImage(spellImages, "iceTrail", "effects/ice-trail.png", 2, 1);
    loadSpellImage(spellImages, "mindTrail", "effects/mind-trail.png", 2, 1);
    loadSpellImage(spellImages, "stoneTrail", "effects/stone-debris.png", 2, 1);
    loadSpellImage(spellImages, "sparkle", "player/flash01.png", 5, 2);
    loadSpellImage(spellImages, "healing", "player/flash03.png", 5, 2);
    return spellImages;
}
