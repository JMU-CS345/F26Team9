/**
 * Sound effects were gathered from openGameArt.org, while music was composed specifically for this game.
 */
const SOUND_FILES = {
    fireball: "fireball.wav",
    mind: "mind.wav",
    boulder: "boulder.ogg",
    heal: "heal.wav",
    pickup: "pickup.wav",
    footstep: "footstep.ogg",

};

export const sounds = {};   

/** Starts loading every sound. Call from preload(). */
export function loadSounds() {
    for (const [name, file] of Object.entries(SOUND_FILES)) {
        sounds[name] = loadSound("src/assets/sounds/" + file);
    }
}

/** Plays a one-shot effect. Safe to call before a sound has loaded. */
export function playSound(name, volume = 1) {
    const sound = sounds[name];
    if (sound && sound.isLoaded()) {
        sound.setVolume(volume);
        sound.play();
    }
}