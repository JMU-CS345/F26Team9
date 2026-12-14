/**
 * Sound effects were gathered from openGameArt.org, while music was composed specifically for this game.
 *
 * Everything plays through p5.sound, so the Sound slider in the pause menu
 * (setMasterVolume) scales effects and music together.
 */
const SOUND_PATH = "src/assets/sounds/";

const SOUND_FILES = {
    fireball: "fireball.wav",
    mind: "mind.wav",
    boulder: "boulder.ogg",
    heal: "heal.wav",
    pickup: "pickup.wav",
    footstep: "footstep.ogg"
};

// How each effect is played. Every play is a little different so repeated
// effects sound natural instead of like the same clip on a loop:
//   volume       - base loudness (the files vary a lot; this evens them out)
//   pitch        - random pitch change per play, e.g. 0.07 is up to +/-7%
//   volumeJitter - random loudness change per play
//   voices       - copies that may ring at once; spamming fades out the oldest
//   spam         - how much quieter each rapid repeat gets (floored at half)
//   combo        - quick repeats climb a musical scale (coin pickups)
//   alternatePan - alternates left and right (footsteps)
const EFFECTS = {
    fireball: { volume: 0.45, pitch: 0.07, volumeJitter: 0.08, voices: 3, spam: 0.12 },
    mind:     { volume: 0.5,  pitch: 0.06, volumeJitter: 0.08, voices: 3, spam: 0.12 },
    boulder:  { volume: 0.4,  pitch: 0.1,  volumeJitter: 0.1,  voices: 3, spam: 0.12 },
    heal:     { volume: 1,    pitch: 0.03, volumeJitter: 0.05, voices: 2, spam: 0.15 },
    pickup:   { volume: 0.35, pitch: 0.02, volumeJitter: 0.05, voices: 4, spam: 0.03, combo: true },
    footstep: { volume: 0.12, pitch: 0.12, volumeJitter: 0.25, voices: 2, spam: 0, alternatePan: 0.12 }
};

// The same effect never restarts faster than this.
const MIN_REPEAT_MS = 45;
// Plays closer together than this count as a burst (spam damping, combos).
const BURST_WINDOW_MS = 400;
const COMBO_WINDOW_MS = 700;
// Semitones for each step of a pickup combo: a major scale up one octave.
const COMBO_STEPS = [0, 2, 4, 5, 7, 9, 11, 12];
// Old copies cut off by the voice limit fade out over this long, without a click.
const VOICE_FADE_SECONDS = 0.06;

// Music tracks, each as OGG with an MP3 fallback (p5 picks the first one the
// browser can play). The files are already levelled to the same loudness.
const MUSIC_FILES = {
    town: "town_theme",
    dungeon: "dungeon_theme",
    boss: "boss_theme"
};
const MUSIC_VOLUME = 0.35;
const MUSIC_FADE_SECONDS = 1.5;
// How fast the music dims, pauses and comes back for menus and ads.
const LEVEL_FADE_SECONDS = 0.4;

export const sounds = {};
export const music = {};

const effectState = {};
let wantedTrack = null;
let playingTrack = null;
// 1 = full volume, below 1 = dimmed, 0 = paused (see setMusicLevel).
let musicLevel = 1;
const stopTimers = {};

/** Starts loading every sound effect. Call from preload(). */
export function loadSounds() {
    for (const [name, file] of Object.entries(SOUND_FILES)) {
        sounds[name] = loadSound(SOUND_PATH + file);
    }
}

/**
 * Starts loading the music. Call from setup(), not preload(): the tracks are
 * large, so the game starts right away and each track begins once it arrives.
 */
export function loadMusic() {
    if (typeof loadSound !== "function") return;
    for (const [name, file] of Object.entries(MUSIC_FILES)) {
        music[name] = loadSound([SOUND_PATH + file + ".ogg", SOUND_PATH + file + ".mp3"], () => {
            // If this track was asked for while it loaded, start it now.
            if (wantedTrack === name && playingTrack !== name) {
                playingTrack = null;
                playMusic(name);
            }
        }, error => console.warn("Music unavailable:", file, error));
    }
    unlockAudioOnInput();
}

/** Browsers keep audio off until the player presses a key or clicks. */
function unlockAudioOnInput() {
    if (typeof document === "undefined" || typeof userStartAudio !== "function") return;
    const unlock = () => {
        if (typeof getAudioContext === "function" && getAudioContext().state === "running") return;
        userStartAudio();
    };
    for (const type of ["keydown", "pointerdown", "touchstart"]) document.addEventListener(type, unlock);
}

/**
 * Plays a one-shot effect. Safe to call before a sound has loaded.
 * @param {string} name - Key of SOUND_FILES.
 * @param {number|{volume?: number, pan?: number}} options - A volume (0-1),
 *   or a volume and a stereo pan from -1 (left) to 1 (right).
 */
export function playSound(name, options = {}) {
    const sound = sounds[name];
    if (!sound || !sound.isLoaded()) return;
    const { volume = 1, pan = 0 } = typeof options === "number" ? { volume: options } : options;
    const fx = EFFECTS[name] ?? {};
    const state = effectState[name] ??= { voices: [], last: -Infinity, burst: 0, combo: 0, side: 1 };
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const gap = now - state.last;
    if (gap < MIN_REPEAT_MS) return;
    state.last = now;
    state.burst = gap < BURST_WINDOW_MS ? state.burst + 1 : 0;

    let rate = 1 + jitter(fx.pitch ?? 0);
    if (fx.combo) {
        state.combo = gap < COMBO_WINDOW_MS ? Math.min(state.combo + 1, COMBO_STEPS.length - 1) : 0;
        rate *= 2 ** (COMBO_STEPS[state.combo] / 12);
    }
    let gain = volume * (fx.volume ?? 1) * (1 + jitter(fx.volumeJitter ?? 0));
    gain *= Math.max(0.5, 1 - (fx.spam ?? 0) * state.burst);
    let side = pan;
    if (fx.alternatePan) {
        state.side = -state.side;
        side += state.side * fx.alternatePan;
    }
    if (startVoice(sound, state, fx.voices ?? 3, rate, gain, Math.max(-1, Math.min(1, side)))) return;
    // Fallback when the Web Audio graph is not available (e.g. tests).
    sound.setVolume(gain);
    sound.play();
}

/** Stereo pan for a sound cast toward the player's facing direction. */
export function panToward(direction) {
    if (typeof direction !== "string") return 0;
    if (direction.includes("east")) return 0.25;
    if (direction.includes("west")) return -0.25;
    return 0;
}

function jitter(amount) {
    return (Math.random() * 2 - 1) * amount;
}

/**
 * Plays the sound's buffer on its own voice, so overlapping copies each keep
 * their own pitch, volume and pan. Returns false if it cannot.
 */
function startVoice(sound, state, maxVoices, rate, gain, pan) {
    const master = globalThis.p5?.soundOut?.input;
    const context = typeof getAudioContext === "function" ? getAudioContext() : null;
    if (!sound.buffer || !master || !context) return false;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = sound.buffer;
    source.playbackRate.value = rate;
    const amp = context.createGain();
    amp.gain.setValueAtTime(gain, now);
    source.connect(amp);
    // Through the master bus, so the Sound slider applies.
    const destination = master.input ?? master;
    if (context.createStereoPanner) {
        const panner = context.createStereoPanner();
        panner.pan.value = pan;
        amp.connect(panner);
        panner.connect(destination);
    } else {
        amp.connect(destination);
    }
    const voice = { source, amp };
    source.onended = () => {
        state.voices = state.voices.filter(other => other !== voice);
        amp.disconnect();
    };
    source.start(now);
    state.voices.push(voice);
    while (state.voices.length > maxVoices) {
        const oldest = state.voices.shift();
        oldest.amp.gain.cancelScheduledValues(now);
        oldest.amp.gain.setValueAtTime(oldest.amp.gain.value, now);
        oldest.amp.gain.linearRampToValueAtTime(0, now + VOICE_FADE_SECONDS);
        oldest.source.stop(now + VOICE_FADE_SECONDS + 0.01);
    }
    return true;
}

/**
 * Crossfades to a music track by name ("town", "dungeon" or "boss"). The
 * track loops continuously until another one is asked for. Cheap to call
 * every frame: it only acts on a change.
 */
export function playMusic(name) {
    wantedTrack = name;
    if (playingTrack === name) return;
    const previous = music[playingTrack];
    if (previous) fadeOut(playingTrack, previous);
    playingTrack = null;
    const track = music[name];
    // Not loaded yet: the load callback starts it.
    if (!track || !track.isLoaded()) return;
    playingTrack = name;
    clearTimeout(stopTimers[name]);
    // While the music is paused (an ad is showing), it starts once that ends.
    if (musicLevel === 0) return;
    if (!track.isPlaying()) {
        track.setVolume(0);
        // loop() resumes a paused track from where it was, and repeats forever.
        track.loop();
    }
    track.setVolume(MUSIC_VOLUME * musicLevel, MUSIC_FADE_SECONDS);
}

/**
 * Dims or pauses the music without changing the track: 1 is full volume, a
 * fraction dims it (menus and popups), and 0 fades it out and pauses it (ads),
 * so it carries on from the same spot afterwards. Cheap to call every frame.
 */
export function setMusicLevel(level) {
    if (level === musicLevel) return;
    musicLevel = level;
    const name = playingTrack;
    const track = music[name];
    if (!track) return;
    clearTimeout(stopTimers[name]);
    if (level === 0) {
        track.setVolume(0, LEVEL_FADE_SECONDS);
        stopTimers[name] = setTimeout(() => {
            if (musicLevel === 0 && track.isPlaying()) track.pause();
        }, LEVEL_FADE_SECONDS * 1000 + 50);
        return;
    }
    if (!track.isPlaying()) {
        track.setVolume(0);
        track.loop();
    }
    track.setVolume(MUSIC_VOLUME * level, LEVEL_FADE_SECONDS);
}

/**
 * Fades a track out, then pauses it (rather than stopping it), so returning
 * to that area picks the loop up where it left off instead of restarting it.
 */
function fadeOut(name, track) {
    track.setVolume(0, MUSIC_FADE_SECONDS);
    clearTimeout(stopTimers[name]);
    stopTimers[name] = setTimeout(() => {
        if (playingTrack !== name && track.isPlaying()) track.pause();
    }, MUSIC_FADE_SECONDS * 1000 + 50);
}

/** Sets the overall volume, 0 to 1, for effects and music alike. */
export function setMasterVolume(volume) {
    if (typeof outputVolume === "function") outputVolume(volume);
}
