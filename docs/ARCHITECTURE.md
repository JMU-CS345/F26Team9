# MageQuest architecture

The game uses ordinary ES modules and p5 global mode. Start with `src/sketch.js`: it creates a single game session and registers p5 callbacks. The initial side-effect imports preserve the exact legacy developer-setting registration order. They are not a runtime dependency registry.

## Ownership and lifecycle

`runtime/session.js` creates the session. The runtime receives that session explicitly; there is no exported mutable action registry or global runtime state object. The session groups related state:

- `area`: the active dungeon, tutorial, town visit or developer arena. Owns the world, collider, enemies, projectiles, bombs, doors, hazards, map and chest collections.
- `player`: the existing player model and its statistics.
- `progress`: inventory, upgrades, pass, class, dungeon level, checkpoint and save models.
- `hub`: town assets/models and visit-specific services such as fishing casts, market deals and side quests. An accepted side quest ends unfinished when the player heads from town into the dungeon (`loadDungeon`); developer arenas leave it alone.
- `combat`: the player and boss casters and boss target adapter; lifecycle rebinds their colliders.
- `render` and `assets`: renderer instances, camera, lighting and loaded art.
- `ui` and `transition`: menus, overlays, HUD and timed travel.
- `spellTest`: a temporary snapshot containing the parked area and normal progression while a developer arena runs.

`worldLifecycle.js` creates/activates areas and coordinates travel, class selection and death. `checkpoints.js` is the persistence boundary; the existing storage keys and save schema remain unchanged. `playtesting.js` starts developer encounters and `playtestState.js` parks/restores normal state. Never dispose parked world objects. Do not replace shared inventory/player model identities behind menus. The settings and sound/art caches remain application-scoped as in the original game.

## Frame and input

`startup.js` loads artwork and sets up p5, services and callbacks. `frame.js` coordinates intro/ad/loading early returns, pause, gates, simulation, world rendering and HUD in the legacy order. `simulation.js` advances gameplay; `worldRendering.js` draws the scene; `hud.js` draws interface and overlays. `common.js` contains shared viewport, pause and lifecycle helpers. `input.js` owns keyboard and mouse dispatch; modal precedence is intentionally explicit and differs for keyboard and mouse. `interactions.js` owns contextual actions, prompts, shops and fishing. `transitions.js` handles loading/ad continuations. Reward-related operations live in `combatRewards.js` and `battlePassRewards.js`; developer actions are in `developerControls.js`.

## Domain modules

- `progression/inventory.js`, `itemCatalog.js`, `merchant.js`: inventory state, item definitions, pricing and purchases. `ui/inventory.js` and `ui/shop.js` retain compatibility exports; UI-specific offer descriptions remain in the UI.
- `entities/playerStats.js` and `ui/statBars.js`: player model calculations and HUD display; `entities/player.js` retains compatible exports.
- `entities/enemyActor.js`, `enemyRegistry.js`, `enemySpawn.js`, `enemySprites.js`: enemy behavior, definitions, creation, and sprite slicing. `entities/enemy.js` remains the compatibility entry point.
- `entities/villagerDialogue.js`, `villagerSprites.js`: dialogue data and sprite slicing; villager behavior stays in its class.
- `combat/aiming.js`, `projectile.js`, `instantEffects.js`, `rendering/spriteSheet.js`, `lighting/lightMath.js`: focused helpers and effect classes; `combat/spellEffects.js` preserves prior exports.

Add a spell or enemy to the existing domain catalog/registry; add a UI behavior to the corresponding screen; add cross-system coordination to a specific runtime operation. Prefer direct named imports from owners in new runtime code. Keep compatibility exports for existing modules/tests; do not reorder registration imports without checking the settings list. Do not add a service locator, ECS, event bus, or framework merely to avoid imports. Runtime orchestration modules may call each other; no top-level runtime call relies on a circular import being initialized.

## Tests and review

From the repository root, run `node tests/ArchitectureGuardRegression.mjs`, `node tests/ArchitectureDefectRegression.mjs`, and the other `tests/*Regression.mjs` scripts plus `tests/DungeonStress.mjs`. CI runs these, the browser Jasmine runner and Vite build. For browser testing, install dependencies with `npm ci`, run `npm run build`, then `npm run dev`. Verify actual visuals, sound, class selection, travel, saves, death, all menus and developer arenas before merging.

This restructuring intentionally preserves existing balancing, art, controls and storage format. Approved exceptions correct rejected-cast audio, fishing receipts, and playtest isolation. The full-health potion guard already existed and is now tested. See PR review for remaining verification limits and required team authorization.
