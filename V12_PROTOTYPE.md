# MageQuest v1.2 — local prototype for review

Baseline: uploaded main commit `ef73693`. This is AI-assisted/generated prototype code and assets. `CONSTITUTION.md` still prohibits code generation and limits PRs to 150 lines. It is **not an authorized course submission**. Obtain team/instructor approval before using this prototype in the class repository; disclose assistance in GitHub comments. No remote changes were made.

## Design decisions
- Adds three extra rooms to each generated floor, preserving the original room-count setting as the base count. The exit is attached directly to the miniboss arena through a short corridor and contains one unlabeled staircase to town. Both doors on this corridor remain locked until the boss encounter clears. Camp pot is single-use. Camp themes match the boss type.
- Proposed balance values from planning were adopted as initial tuning, not gameplay-balanced by live playtesting. The Rock class keeps the internal `Earth` ID for compatibility.
- Five full-page PNGs and a separate pixel cursor are used for the three advertisements and two nested popups. WASD moves the cursor and Space clicks; the generated middle-page wording is covered with corrected live Space instructions. Some decorative pointers remain embedded in the static art. Clicking close/confirm only advances the fictional gag or resumes play; no Venmo address was supplied and no payment/link is implemented.
- New sprites are crops from the generated concept art previously shown to the user, with background cleanup. They are provisional game assets, not newly verified directional atlases. Some existing procedural artwork and fallback effects remain. Visual animation completeness and every possible hitbox/configuration field are not fully implemented.
- No changes were published to GitHub. Existing town features remain in source.

## Verification
Run `node tests/V12Regression.mjs` and `node tests/DungeonStress.mjs 1000`. Browser testing and Vite build require the project dependencies and a permitted browser. Check actual gameplay and art alignment before adoption.

## Asset attribution
`src/assets/v12/`: OpenAI-generated concept artwork from the user's MageQuest v1.2 planning conversation, cropped and cleaned for this prototype. The existing repo does not have a separate asset license file for those generated works; review any team attribution/licensing requirements before use.

## v1.2 follow-up
- Map: both views share revealed rooms and corridors. Opening a visible door reveals the entire attached hallway and far doorway without revealing the far room. Unopened chests, available camp pots, discovered miniboss arenas, and the unlocked exit have sprite markers. Local minimap remains clipped to its viewport.
- First-floor retry restores exactly three health potions; if J is free they are assigned there. Later-floor deaths keep the original penalty.
- Settings: 50–150% canvas brightness, stored locally; controls reopen from Settings and return with Space or Tab. Developer light settings are unchanged.
- Interaction prompts use the supplied pixel-art frame, larger live text, and keyboard keycap.
- Focused Node regression and the original 1,000-seed stress test passed. Official Jasmine/browser verification did not complete (Chromium timed out); Vite is unavailable. Prior prototype limitations remain; no live FPS or visual gameplay measurements are claimed. No payment integration.

## v1.2 latest corrections
- Both maps now reveal a whole room when its actual doorway opens, separately from the physical visit state; the connected hallway and next closed door remain visible.
- The boss antechamber connects to the arena via a straight 8–12-tile approach corridor. The warning appears above the hotbar only while the player is in that corridor and the boss remains undefeated.
- XP locks onto the player when first acquired within range and line of sight, then follows indefinitely until pickup on that floor. Its speed grows by the new configurable acceleration (default 0.035 pixels/frame per frame); acquired crystals can pass through walls so they cannot be stranded behind gates. Existing floor transitions still clear drops.
- Interaction and status text uses the same dark stepped gold-outline panel style as inventory descriptions, with larger plain text and no separate keycap. Cooldown labels round to two decimals.
- The middle advertisement says “Click X to remove ads”; no parody label is rendered. The final popup shows Confirm and X only; the former Next time area is covered at render time using existing purple artwork and cannot be clicked. No charge, payment integration or external redirect exists. Existing source PNGs are unchanged; a decorative pointer from the original art may still be visible.
- Latest verification: 300 extended layouts, focused Node checks for the above behavior, 1,000 original stress seeds, syntax checks and patch replay. Browser and production build remain unverified unless separately reported.

## Room-clear XP follow-up
- Each enemy drop remembers its source room. All uncollected XP from a cleared room starts following the player regardless of distance or line of sight; other rooms retain normal acquisition rules. Existing acceleration and collection rules are unchanged.

### Five-slot hotbar and tactical bats (incremental update)
- Interprets two mana spells as the existing class attack on H plus Cure on G. J remains the three starting health potions; K and L are initially empty. The backpack remains four columns wide. Existing save bindings retain their keys.
- Player Cure default cooldown: 1,800 frames (30 seconds), with developer tuning up to 7,200 frames. Miniboss healing retains its previous cooldown. Existing explicit developer overrides remain respected.
- Ordinary bats use bounded tile A* to approach the opposite side of the player from nearby living enemies. They replan at most every 30 simulation frames and fall back to an ordinary swoop if a flank cannot be reached in the preparation window. Swoops apply directional knockback, and sonic projectiles apply knockback and one second of reduced movement control and sideways sway. New tuning entries are registered under Enemies.bat; no new artwork.
- Verified with `node tests/BatHotbarRegression.mjs` (all three classes, five-key navigation, persisted bindings, player/boss Cure separation, opposite-side swoop, sonic volley and hit, movement recovery and gate collision), the 300-layout V12 regression suite, the original 1,000-layout stress suite, and JavaScript syntax checks. Official Jasmine/browser playtesting not performed. Production build unavailable: Vite is not installed. Balance and pathfinding performance remain unverified in live gameplay.
- This remains an AI-assisted local prototype for review only; the team's signed constitution requires appropriate authorization before course-repository adoption.
