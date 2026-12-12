// What each villager says. "talk" lines cycle when the player presses Space;
// the rest are picked at random when the matching thing happens.
export const VILLAGER_LINES = {
    farmer: {
        talk: ["Crops are coming in nicely this year.",
            "Something's been digging under my fence at night. Something big.",
            "Mind the river. The current's stronger than it looks.",
            "Going down the stairs? Bring me back a turnip if you find one."],
        fire_bolt: ["My overalls are ON FIRE!", "Not the hat! NOT THE HAT!"],
        ice_shard: ["F-f-frost already? The c-crops...", "Brrrr!"],
        mind_spike: ["Why are the chickens talking to me?", "I can taste colors..."],
        stone_shot: ["Ow! Rocks belong in the field!", "Oof!"],
        lightning: ["Bzzt! My hair!", "So THAT'S what lightning feels like."],
        fire_bomb: ["My eyebrows!", "Was that a bomb?!"],
        heal_spell: ["My back hasn't felt this good in years!"],
        potion: ["What's in those bottles, anyway?"],
        hit: ["Hey!"],
        fed_up: ["Leave me be, you menace!"]
    },
    baker: {
        talk: ["Fresh bread! Well... fresh this morning.",
            "The merchant by the fountain overcharges. Don't tell him I said so.",
            "Toss your experience into the fountain. Folks say it makes you stronger.",
            "Come back in one piece and I'll bake you something."],
        fire_bolt: ["I said CRISPY, not ME!", "Fire! Somebody get a bucket!"],
        ice_shard: ["Keep my d-dough cold, not ME!"],
        mind_spike: ["Did the bread just wink at me?"],
        stone_shot: ["Ow! That's harder than my day-old rolls!"],
        lightning: ["Eek! My whisk is magnetized!"],
        fire_bomb: ["Did the oven explode again?!"],
        heal_spell: ["Oh my, I feel wonderful!"],
        potion: ["Careful, those things stain aprons."],
        hit: ["Watch it!"],
        fed_up: ["Help! The mage has gone mad!"]
    },
    guard: {
        talk: ["The dungeon stairs are north. Nobody comes back the same.",
            "Stay out of trouble, mage.",
            "Keep your spells pointed at monsters, not citizens.",
            "Each floor goes deeper. Each floor gets meaner."],
        fire_bolt: ["Hot! Hot! The armor makes it worse!"],
        ice_shard: ["F-frozen to my p-post..."],
        mind_spike: ["Halt! Who goes... wait, where am I?"],
        stone_shot: ["Assaulting an officer? Bold."],
        lightning: ["Metal armor! Why did it have to be METAL?!"],
        fire_bomb: ["Explosives in town?!"],
        heal_spell: ["...Thanks. I'm still watching you."],
        potion: ["No drinking on duty. Your duty, I mean."],
        hit: ["Oi!"],
        fed_up: ["HALT! That's enough, mage!"],
        caught: ["Consider this a warning. Next time it's the stocks."]
    },
    elder: {
        talk: ["In my day, we fought slimes with a stick. Uphill.",
            "The fountain grants power to those who offer their experience.",
            "The dungeon changes every time you enter it. Trust nothing.",
            "Rest, young one. The town will be here when you return."],
        fire_bolt: ["Warm! Finally, my old bones are warm!", "Ah, my beard!"],
        ice_shard: ["Brrr... reminds me of the long winter."],
        mind_spike: ["I remember everything... and nothing."],
        stone_shot: ["Ow! Have you no respect for your elders?"],
        lightning: ["Ah! That cleared up my arthritis!"],
        fire_bomb: ["Eh? What? Speak up!"],
        heal_spell: ["I feel sixty again!"],
        potion: ["Back in my day, potions tasted like dirt."],
        hit: ["Hmph!"],
        fed_up: ["Hooligan! I'm telling your mother!"]
    }
};
