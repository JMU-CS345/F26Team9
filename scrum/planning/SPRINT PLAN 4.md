# Sprint Planning Report: Sprint 4

---

## 1. Meeting Details

**Date:** 12/7/2026

**Scrum Master:** Jason

**Attendees:** Jason, Matthew, Luke, and Kevin

**Absent:** N/A

---

## 2. Sprint Goal

A new player can start Mage Quest, learn the controls in a tutorial in the first dungeon, pick a difficulty, explore a cleaner town with music and sound effects, and fight through the dungeons to a final boss that ends the game with a victory screen.

At the final presentation we will show this: options for a new game on a chosen difficulty, follow the tutorial prompts in the first dungeon, walk through the remapped town with music playing, and beat the final boss to reach the victory screen.

---

## 3. Capacity and Velocity

**Sprint dates:** 12/7 to the final presentation on Wednesday 12/16. This is our last sprint, so the presentation takes the place of the sprint review. We plan a code freeze on Monday 12/14 so the release PR into `production` can be merged and tested before we present.

**Velocity last sprint (points completed):** 19

**Average velocity so far:** 15.3 (Sprint 1: 15, Sprint 2: 12, Sprint 3: 19)

**Known absences or reduced availability this sprint:** None planned, but this sprint overlaps with the end of the semester, so members have other final projects and exams. The time before the code freeze is about one week instead of two.

**Points committed this sprint:** 16 (about 7 hours per member)

**Why this commitment is realistic:**
We are committing 16 points, which is just above our average velocity (15.3) and below last sprint's 19. We chose not to match last sprint for three reasons:
- We have less time. Sprint 3 ran two calendar weeks; this sprint has one working week before the code freeze on 12/14.
- The stakeholder asked us to keep the game polished. Leaving slack lets us fix bugs found while playtesting instead of merging new features at the last minute.
- Our Sprint 3 retro showed that 27 of 28 code PRs were merged in the last four days. A smaller commitment makes it easier to merge early (see section 8).

Two stories build on work that is already done, which makes 16 points safer: the final boss (#19) reuses the four floor bosses and boss attack patterns from Sprint 3, and the menu already has a Sound setting that music (#135) can plug into. If we fall behind, we drop the in-game difficulty choice from #23 last and keep the tuning, then cut sound effects from #135 and keep the music. Without those pieces the plan is about 13 points.

---

## 4. Committed Backlog Items

| Issue # | User story | Estimate | Owner | Ready? |
|---------|------------|----------|-------|--------|
| #19 | As a player, I want a final boss at the end of the last dungeon, so that the game has an ending I can beat. | 5 pts (8h) | Kevin | [x] |
| #24 | As a new player, I want a short tutorial in the first dungeon, so that I learn the controls while playing. | 3 pts (6h) | Kevin + Matthew | [x] |
| #23 | As a player, I want to choose a difficulty when I start a game, so that the challenge matches my skill. | 3 pts (6.5h) | Luke | [x] |
| #135 | As a player, I want background music and sound effects for my actions, so that the game feels alive. | 3 pts (6h) | Jason | [x] |
| #169 | As a player, I want a less cluttered town with fewer things to bump into, so that I can get around the overworld easily. | 2 pts (4.5h) | Matthew | [x] |

**Total points:** 16 (about 31 hours of tasks)

**Acceptance criteria:**

**#19 Final boss and victory**
- The game has a fixed number of dungeon levels. After the last one, the player reaches the final boss.
- The final boss is stronger than every floor boss (more HP and damage) and has its own attack patterns, health bar and name banner.
- Defeating the final boss shows a victory screen with the player's level and run stats, and a button to return to the title screen.
- Dying to the final boss works like any other death (Game Over screen, wake up in town).

**#24 Tutorial in the first dungeon**
- Tutorial prompts appear in the first dungeon of a new game.
- Prompts cover moving, casting a spell, opening a chest, and leaving the floor after the miniboss.
- Each prompt goes away once the player does what it asks.
- The tutorial can be skipped, and it does not show again after it is finished or skipped.

**#23 Difficulty setting**
- At least two difficulty options (Easy, Normal, Hard) can be chosen when starting a new game.
- The choice changes enemy and boss health and damage.
- The difficulty is saved with the run and shown in the pause menu.
- Player defense reduces the damage taken in `takeDamage()` (a known bug from the Sprint 3 review), so balance testing uses the real damage numbers.
- Each difficulty has been playtested from the first dungeon to the final boss, and the numbers are adjusted so Normal can be beaten.

**#135 Music and sound effects**
- Background music plays on the title screen, in town and in the dungeon, with a different track for boss fights.
- Sound effects play for casting spells, hitting and defeating enemies, taking damage, opening chests and leveling up.
- The Sound slider in the menu controls the volume of all music and sound effects, and 0 mutes them.
- Audio starts only after the player's first key press or click, so browsers don't block it.

**#169 Remapping the overworld**
- The town is laid out again with wider paths between the dungeon entrance, the fountain and the market stalls.
- Fewer decorations block the player's path, and every remaining one has a collision box that matches its sprite.
- The player can walk from the town spawn to the dungeon entrance, fountain and shop without getting stuck or extra laggy.
- Villagers, critters and overworld waypoints still work in the new layout.

**Notes:** #135 and #169 were added to the board as short task notes. At planning we rewrote them as user stories with acceptance criteria and estimates so they meet our Definition of Ready.
---

## 5. Task Breakdown

### Issue #19: Final boss and victory (8h)
- [ ] Set the number of dungeon levels in a run and send the player to the final boss room after the last one. (Kevin, 1.5h)
- [ ] Create a FinalBoss based on the floor boss code, with higher stats and a mix of the four bosses' attack patterns. (Kevin, 2.5h)
- [ ] Draw or reuse 8-bit art for the final boss and its arena. (Matthew, 1h)
- [ ] Build the victory screen with run stats and a return-to-title button. (Kevin, 1h)
- [ ] Review: run the branch, beat the final boss, and say in the review what was tested. (Luke, 1h)

### Issue #24: Tutorial in the first dungeon (6h)
- [ ] Write the tutorial steps and their prompt text (move, cast, chest, leave the floor). (Matthew, 0.5h)
- [ ] Build a tutorial manager that shows one prompt at a time and moves on when the player does the action. (Kevin, 1.5h)
- [ ] Draw the prompt boxes in the pixel UI style. (Matthew, 1h)
- [ ] Add a skip option and save that the tutorial is finished. (Matthew, 1h)
- [ ] Review: run the branch as a new player and skip once, and say in the review what was tested. (Jason, 1h)

### Issue #23: Difficulty setting and balance testing (6.5h)
- [ ] Add a difficulty choice (Easy, Normal, Hard) when starting a new game, and save it with the run. (Luke, 1h)
- [ ] Apply difficulty multipliers to enemy, miniboss, floor boss and final boss health and damage. (Luke, 1h)
- [ ] Fix `takeDamage()` so player defense reduces damage. (Luke, 0.5h)
- [ ] Playtest each difficulty from the first dungeon to the final boss, record the results in the issue, and tune the numbers. (Luke, 2h)
- [ ] Review: run the branch on two difficulties and say in the review what was tested. (Kevin, 1h)

### Issue #135: Music and sound effects (6h)
- [ ] Find or make royalty-free 8-bit music tracks (title, town, dungeon, boss) and sound effects, and list their licenses in the README. (Jason, 1.5h)
- [ ] Build a sound manager that loads the files, switches tracks when the scene changes, and starts after the first input. (Jason, 1.5h)
- [ ] Play sound effects on spells, enemy hits and deaths, player damage, chests and level ups. (Jason, 1h)
- [ ] Connect the menu's Sound slider to the sound manager's volume, and write Jasmine specs for volume and muting. (Jason, 1h)
- [ ] Review: run the branch with sound on, change the volume, and say in the review what was tested. (Matthew, 1h)

### Issue #169: Remapping the overworld (4.5h)
- [ ] Sketch a new town layout with wider paths and fewer props. (Matthew, 0.5h)
- [ ] Move or remove town props and fix collision boxes that don't match their sprites. (Matthew, 1.5h)
- [ ] Move villager, critter and waypoint spawn points to fit the new layout. (Matthew, 0.5h)
- [ ] Update the town specs for the new layout. (Matthew, 1h)
- [ ] Review: run the branch and walk to every town station, and say in the review what was tested. (Luke, 1h)

### Release and presentation (not counted in points)
- [ ] Mid-sprint walkthrough on Thursday 12/10: everyone pulls main and plays the deployed build. (All, 0.5h)
- [ ] Code freeze and release PR into `production` on Monday 12/14. (Matthew)
- [ ] Full playthrough of the `production` build and presentation rehearsal on Tuesday 12/15. (All, 1h)

---

## 6. Work Distribution

| Member | Stories owned | Points |
|--------|---------------|--------|
| Kevin Scafe | #19 Final boss and victory; #24 Tutorial (shared) | 5 + 1.5 |
| Matthew Creighton | #169 Remapping the overworld; #24 Tutorial (shared) | 2 + 1.5 |
| Jason Waddell | #135 Music and sound effects | 3 |
| Luke Bonnell | #23 Difficulty setting and balance testing | 3 |

*If the work is not balanced, explain why:*

Points are uneven, but hours are closer: Kevin has about 9.5 hours, Matthew 8, Luke 7.5 and Jason 6.5. Kevin has the most points because the final boss is the biggest story and builds on the floor bosses he worked on in Sprint 3.

---

## 7. Stories Split or Deferred

*Changed:*
#23 Difficulty setting now also covers the balance testing for the whole game, since difficulty multipliers can't be tuned without playing every dungeon and boss. The "defense doesn't reduce damage" bug from the Sprint 3 review is fixed inside this story because it changes all damage numbers.

*Deferred (still in the backlog):*
- **#15 Seed for level generation:** Sprint 3 already added seeded room selection (#140), so only the seed entry field and on-screen seed are left. It isn't part of the sprint goal and would add a new menu step right before the presentation.
- **#46 Tilemap rendering:** this is already built (tile layer, wall collider and renderers in `src/world/`). We will check its acceptance criteria and close it instead of committing it again.
- **Attack and defense on screen** (known bug from the Sprint 3 review): left in the backlog. If there is time after the code freeze plan is met, it goes in as a small fix.

---

## 8. Retrospective Follow-Through

| Action item | How it shows up in this sprint |
|-------------|--------------------------------|
| Follow the new review rule: request a reviewer on GitHub for every PR, and check this at the mid-sprint walkthrough. (Matthew) | Every story's review task names its reviewer ahead of time (section 5), so the PR author requests that person on GitHub when opening it. At the walkthrough on Thu 12/10, Matthew checks every open and merged PR for a reviewer request and for any PR waiting over 24 hours. |
| Merge early: each member merges at least one PR before the mid-sprint walkthrough, and no PR is over about 500 changed lines unless the team agrees. (Luke) | Each story is split into tasks that can be merged on their own (for example the difficulty choice, then multipliers, then tuning). Each member's first PR is due by Thu 12/10. Luke counts merged PRs at the walkthrough, and the goal is at least half by then. |
| A reviewer runs the branch before approving and says in one line what they tested. (Jason) | Every review task in section 5 says "run the branch" and what to try. Jason checks at the walkthrough that approvals include a "Tested:" line and that no PR over 200 lines was approved within 5 minutes. |

---

## 9. Risks and Dependencies

*Dependencies:*
- #19 builds on the floor bosses and boss attacks from Sprint 3 (`floorBoss.js`, `bossAttacks.js`).
- #23 applies multipliers to every enemy type, including the final boss, so the final boss's stats (#19) should be merged before the last round of balance testing.
- #24 shows prompts for the chest and floor exit from Sprint 3. It also has to start after the difficulty choice from #23 on a new game.
- #135 uses the Sound slider in `menu.js`, and adds a boss music track that #19 switches to.
- #169 changes the town layout that #24's ending and #135's town music play in. #169 should be merged early so the others test in the new town.

*Risks:*
- End of the semester: other finals may take time away. The code freeze on 12/14 leaves two days of slack before the presentation.
- Balance testing needs all the content merged. If #19 is late, Luke tunes the floors and floor bosses first and the final boss last.
- Audio files: we need music and sound effects we are allowed to use. Jason lists each file's license, and if none fit, we use generated 8-bit sounds.
- Last-minute merges could break the build right before the presentation. Nothing is merged to `production` after the code freeze except bug fixes the team agrees on.

---

## 10. Checklist

- [x] Sprint goal written
- [x] Every committed story meets the Definition of Ready
- [x] Every story has an owner
- [x] Board updated: committed stories in the sprint, tasks created
- [x] Commitment compared to velocity
- [x] Report committed to `scrum/planning/` via pull request
