# MageQuest

A p5.js dungeon crawler. Run `npm ci` and `npm run dev` from the repository root. `npm run build` creates the relative-path production build, and `npm run preview` serves it.

## Source layout

- `src/sketch.js`: p5 lifecycle, game state, transitions and frame coordination.
- `src/entities/`: entity movement, player, enemies, boss and mage frame extraction.
- `src/combat/`: spell casting, spell artwork, projectiles and consumable effects.
- `src/world/`: generation, tile/collision model, navigation, town/dungeon rendering, props and vaults.
- `src/lighting/`: lighting renderer, shader sources and light orb.
- `src/ui/`: menus, inventory, HUD helpers, intro and selection screens.
- `src/rendering/`: camera and shared optional sprite drawing.
- `src/assets/`: original and approved new artwork, unchanged runtime asset paths.

## Tests

Serve the repository root via HTTP (for example `python -m http.server 8765`) and open `http://localhost:8765/tests/SpecRunner.html`. The runner loads Jasmine from a CDN. `SpecRunner.html` redirects to the same runner.

## Accessibility settings

The pause menu's **Settings** tab has three accessibility options, saved in
the `mageQuestAccessibility` localStorage entry (`src/config/accessibility.js`):

- **Screen Shake**: Full, Reduced or Off. Scales every camera shake.
- **Aim Marker**: Off (the default), Yellow, Cyan or White. Shows dots and a chevron in the
  direction the player faces, and corner brackets on the enemy that spells
  would aim at. Each marker uses shapes and a dark outline, so it does not
  rely on colour alone (`src/ui/aimMarker.js`).
- **Key Bindings**: remaps movement, interact/aim, the five hotbar slots, the
  emote wheel, inventory, map, Battle Pass and fishing
  (`src/ui/keyBindingsScreen.js`). A key that is already in use swaps with the
  action being changed. ESC, P, O, X and Enter are reserved. The hotbar,
  Controls tab, HUD hints and tutorial show the bound keys.

## Live developer controls

During gameplay, **P** opens or closes the developer sidebar; movement (WASD),
spells/items (HJKL) and interactions (Space) remain active. Arrow keys navigate
and adjust, Enter opens a category or action, and Right Shift goes back. **O**
independently toggles a compact FPS, average FPS, 5% low and graph panel. Normal modal screens
(class choice, inventory, settings, town shops, death and floor choice) retain priority.
The sidebar and monitor are suspended during a shop visit and resume afterward.
**Shortcuts** contains teleport to town and teleport to the miniboss room.

**Dungeon** includes room count, enemy multiplier, room camera focus, combat gates,
confinement, encounter simulation and map diagnostics. See [Dungeon redesign](DUNGEON_REDESIGN.md).

The main settings appear first in each category. Health/mana base overrides
of 0 use the class default; starting mana -1 means full. Permanent vitality
and wisdom ranks are added on top of the chosen base and level growth, and
inheritance gold still applies to new runs. Enemy physical size
changes may be deferred until there is room; new projectiles take a snapshot
of their settings. Boss multipliers preserve tier scaling. Brightness is a
multiplier, and speed/cooldown values use the existing 60 FPS simulation units.
Debug flags and current resources are temporary, not global balance defaults.

Developer adjustments automatically save browser overrides. Use **Save Settings > Download settings** to export a JSON file. **Save as global defaults** writes `src/config/gameDefaults.json`
when served by local Vite on loopback; on a static host it downloads that file.
Commit the file and merge/deploy it to share defaults with everyone. This does
not publish directly to GitHub. Existing browser overrides still take priority;
Reset to global defaults clears overrides. Import settings accepts a matching JSON
configuration. Do not put credentials or personal data in the configuration.

World generation retains its normal behavior. Debug removal gives no rewards
and does not kill the miniboss.
Freeze/disable attacks do not remove projectiles already in flight.

To add another ordinary enemy, register its type, artwork row and applicable
attack definitions in `src/entities/enemy.js`. The menu discovers the registered
settings automatically; new attack mechanics still need gameplay implementation.
For new spells, add numeric defaults and the corresponding spell factory in
`src/combat/spellCaster.js`, and use the existing item catalog for ownership.

### Verification notes

This overhaul was generated with AI assistance. The supplied constitution
states a 150-line PR limit and prohibits AI code generation; the requester
specified a 900-line limit for this work. Confirm applicable team/course
permissions and disclose assistance before submitting. The provided offline
checks do not replace a real browser/Jasmine run and production build.
