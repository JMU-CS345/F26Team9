// Mana and damage are absolute values; durations and cooldowns use 60 FPS frames.
export const EXPANDED_SPELLS = {
    flamethrower: { name: "Flamethrower", school: "Fire", kind: "cone", rarity: 0, damage: .5, manaCost: 16, cooldown: 120, range: 75, angle: 70, duration: 60, interval: 15, art: "fireball", description: "Continuous short cone of fire." },
    fire_split: { name: "Fire Split", school: "Fire", kind: "spread", rarity: 0, damage: .65, manaCost: 15, cooldown: 90, range: 175, count: 5, angle: 55, speed: 7, art: "fireball", description: "Five small flames in a spread." },
    flame_jar: { name: "Flame Jar", school: "Fire", kind: "lob", rarity: 1, damage: 3, manaCost: 24, cooldown: 210, range: 125, radius: 65, duration: 36, arcHeight: 30, knockback: 28, art: "fireball", description: "Lob a burning jar that explodes and pushes enemies." },
    scorch: { name: "Scorch", school: "Fire", kind: "scorch", rarity: 3, damage: 2.5, manaCost: 65, cooldown: 2100, minimum: 3, fraction: .5, speed: 1.7, duration: 600, interval: 12, radius: 20, art: "fireball", description: "Summon pursuing flame orbs that rapidly burn enemies." },
    mind_wave: { name: "Mind Wave", school: "Mind", kind: "area", rarity: 0, damage: 2, manaCost: 18, cooldown: 150, radius: 75, knockback: 30, art: "mind", description: "Psychic shockwave pushes enemies away." },
    mind_crush: { name: "Mind Crush", school: "Mind", kind: "lob", rarity: 1, damage: 2.5, manaCost: 24, cooldown: 210, range: 125, radius: 65, duration: 36, arcHeight: 25, knockback: -35, art: "mind", description: "Launch a psychic field that pulls enemies inward." },
    mind_split: { name: "Mind Split", school: "Mind", kind: "spread", rarity: 0, damage: .8, manaCost: 18, cooldown: 90, range: 175, count: 5, angle: 55, speed: 9, art: "mind", description: "Five psychic shards in a spread." },
    mind_control: { name: "Mind Control", school: "Mind", kind: "control", rarity: 3, manaCost: 65, cooldown: 2400, count: 2, duration: 3600, dodge: .25, targeting: .35, art: "mind", description: "Convert two non-bat enemies into temporary allies." },
    earthquake: { name: "Earthquake", school: "Earth", kind: "lob", rarity: 1, damage: 3, manaCost: 24, cooldown: 210, range: 125, radius: 65, duration: 36, arcHeight: 25, stun: 30, art: "stone", description: "Lob a rock that shakes and damages nearby enemies." },
    ground_rupture: { name: "Ground Rupture", school: "Earth", kind: "area", rarity: 0, damage: 2, manaCost: 18, cooldown: 150, radius: 75, stun: 25, art: "stone", description: "Ground shockwave centered on the player." },
    stone_scatter: { name: "Stone Scatter", school: "Earth", kind: "spread", rarity: 0, damage: 1, manaCost: 18, cooldown: 105, range: 150, count: 5, angle: 55, speed: 5, art: "stone", description: "Five short-range stone pellets." },
    meteor_crush: { name: "Meteor Crush", school: "Earth", kind: "meteor", rarity: 3, damage: 12, manaCost: 65, cooldown: 2400, minimum: 3, fraction: .5, duration: 39, art: "stone", description: "Drop crushing boulders on half the enemies." },
    chain_lightning: { name: "Chain Lightning", kind: "chain", rarity: 1, damage: 2, manaCost: 24, cooldown: 240, range: 200, jumpRange: 150, count: 3, speed: 12, radius: 14, art: "electric", description: "Travel between up to three distinct enemies." },
    tornado: { name: "Tornado", kind: "tornado", rarity: 2, damage: .75, manaCost: 30, cooldown: 480, speed: 1.5, duration: 360, radius: 35, interval: 30, knockback: 20, art: "smoke", description: "Wandering tornado repeatedly throws enemies." },
    blink: { name: "Blink", kind: "blink", rarity: 0, manaCost: 15, cooldown: 240, range: 100, art: "smoke", description: "Teleport forward without crossing walls." },
    dash: { name: "Dash", kind: "dash", rarity: 0, manaCost: 10, cooldown: 150, range: 75, duration: 12, art: "smoke", description: "Dash rapidly forward along clear floor." },
    force_wall: { name: "Force Wall", kind: "wall", rarity: 1, manaCost: 20, cooldown: 480, duration: 240, range: 30, radius: 45, art: "barrier", description: "Stationary barrier that blocks hostile shots." },
    gravity_field: { name: "Gravity Field", kind: "buff", rarity: 2, manaCost: 35, cooldown: 900, duration: 240, radius: 65, art: "purple", description: "Continuously redirects approaching shots." },
    invisibility: { name: "Invisibility", kind: "buff", rarity: 2, manaCost: 30, cooldown: 900, duration: 300, opacity: .35, art: "smoke", description: "Become translucent and undetectable; no offensive spells." },
    fear: { name: "Fear", kind: "fear", rarity: 1, manaCost: 20, cooldown: 600, duration: 90, speed: 1.5, art: "purple", description: "Enemies flee and stop attacking briefly." },
    precision: { name: "Precision", kind: "buff", rarity: 0, manaCost: 18, cooldown: 960, duration: 600, strength: .3, angle: 15, art: "electric", description: "Temporarily increases aim assistance." },
    energy: { name: "Energy", kind: "buff", rarity: 1, manaCost: 20, cooldown: 1080, duration: 480, strength: .35, regen: .5, art: "electric", description: "Move and regenerate mana faster." },
    tank_form: { name: "Tank Form", kind: "buff", rarity: 1, manaCost: 25, cooldown: 900, duration: 480, reduction: .65, slow: .45, art: "barrier", description: "Take less damage but move more slowly." },
    time_warp: { name: "Time Warp", kind: "buff", rarity: 2, manaCost: 40, cooldown: 1500, duration: 300, slow: .6, art: "purple", description: "Slow enemies and hostile projectiles." },
    repulsion: { name: "Repulsion", kind: "repulsion", rarity: 2, manaCost: 25, cooldown: 720, art: "barrier", description: "Scatter visible hostile projectiles away." },
    amplify: { name: "Amplify", kind: "buff", rarity: 1, manaCost: 25, cooldown: 1080, duration: 600, strength: .5, art: "purple", description: "Increase projectile and area sizes temporarily." }
};

const item = (id, name, type, rarity, description, value, family) => ({ id, name, type, rarity, description, value, family });
export const EXPANDED_ITEMS = [
    item("focus_potion", "Focus Potion", "potion", 0, "Stronger aim assist for 20 seconds.", .4),
    item("xp_potion", "XP Potion", "potion", 1, "+50% XP for the next three combat rooms.", .5),
    item("fortune_potion", "Fortune Potion", "potion", 1, "+50% gold for the next three combat rooms.", .5),
    item("arcane_ring", "Arcane Ring", "gear", 1, "15% lower mana costs.", .15),
    item("enchanted_hourglass", "Enchanted Hourglass", "gear", 2, "15% shorter cooldowns.", .15),
    item("vampiric_ring", "Vampiric Ring", "gear", 2, "Restore 2 HP per defeated enemy.", 2),
    item("ancient_tome", "Ancient Tome", "gear", 1, "+25% XP earned.", .25),
    item("golden_rune", "Golden Rune", "gear", 1, "+25% gold earned.", .25),
    item("eagle_eye", "Eagle Eye", "gear", 1, "+20% viewing distance.", .2),
    item("enchanted_lantern", "Enchanted Lantern", "gear", 0, "+30% light radius.", .3),
    item("precision_lens", "Precision Lens", "gear", 0, "Slightly improves aim assist.", .1),
    item("golden_carrot", "Golden Carrot", "gear", 2, "Dotted aiming guide, stops at walls.", 1),
    ...[15,30,50].map((v,i)=>item(`heart_pendant_${i+1}`,`Heart Pendant ${i+1}`,"gear",[0,2,3][i],`+${v} maximum HP.`,v,"pendant")),
    ...[20,40,65].map((v,i)=>item(`mana_amulet_${i+1}`,`Mana Amulet ${i+1}`,"gear",[0,2,3][i],`+${v} maximum MP.`,v,"amulet")),
    ...[.1,.2,.3].map((v,i)=>item(`protective_ward_${i+1}`,`Protective Ward ${i+1}`,"gear",[0,2,3][i],`${Math.round(v*100)}% less damage.`,v,"ward")),
    item("cursed_hourglass", "Cursed Hourglass", "gear", 1, "Enemies attack 10% less frequently.", .1),
    item("heavy_rune", "Heavy Rune", "gear", 1, "Enemies move 10% slower.", .1),
    item("confusion_idol", "Confusion Idol", "gear", 2, "Enemies occasionally attack one another.", .1),
    item("immortal_rock", "Immortal Rock", "gear", 3, "One-use resurrection in a cleared room.", .5),
    item("trinity_orb", "Trinity Orb", "gear", 3, "Three orbiting elemental orbs attack nearby enemies.", 1.5),
    item("goblin_crown", "Goblin Crown", "gear", 3, "Goblins kneel except in boss rooms.", 1,"hat"),
    item("bat_hat", "Bat Hat", "gear", 3, "Bats ignore you except in boss rooms.", 1,"hat"),
    item("skull_cap", "Skull Cap", "gear", 3, "Skeletons turn to stone except in boss rooms.", 1,"hat"),
    item("slime_head", "Slime Head", "gear", 3, "Slimes ignore you except in boss rooms.", 1,"hat"),
    item("spell_of_knowledge", "Spell of Knowledge", "tool", 1, "Reveal the current floor map in gray.", 1)
];

export const STARTING_SCHOOLS = { fire_bolt: "Fire", mind_spike: "Mind", stone_shot: "Earth" };
export const spellSchool = id => STARTING_SCHOOLS[id] ?? EXPANDED_SPELLS[id]?.school;
export const RETIRED_ITEMS = ["arcane_staff", "ice_shard"];
