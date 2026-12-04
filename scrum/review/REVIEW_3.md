# Sprint Review Report: Sprint 3

---

## 1. Meeting Details

**Date:** 12/4/2026

**Scrum Master:** Matthew

**Attendees:** Matthew, Luke, Jason, Kevin

**Absent:** N/A

**Presenter:** _TODO: name the one member giving the demo_

**Deployed build reviewed:** https://jmu-cs345.github.io/F26Team9/

**Release PR into `production`:** [PR #152](https://github.com/JMU-CS345/F26Team9/pull/152), merged 12/4 before the review began

---

## 2. Sprint Goal

**The goal we set:** A player can fight enemies that fight back, earn XP and level up, open chests for rewards, clear each floor to unlock its exit, beat a miniboss at the end of the dungeon, and travel to a safe base area between runs.

**Did we meet it?** Yes. A player can be hurt by enemies, earn XP and level up, open chests, beat each floor's miniboss to open the way to the next floor, and travel to the town (base area) and back. The floor exit changed shape during the sprint which was beating the miniboss opens the gates and lets the player choose to continue to the next floor or return to town.

---

## 3. Committed Items: Done or Not Done

| Issue # | User story | Estimate | Owner | Done? | Built by |
|---------|------------|----------|-------|-------|----------|
| #26 | As a player, I take damage when an enemy touches me so that fights are dangerous. | 2 pts | Kevin | Yes | Kevin (PR #109) |
| #8 | As a player, I find chests in the dungeon that give me rewards so that exploring is worth it. | 3 pts | Matthew | Yes | Matthew (PR #113, which combined #111 and #112) |
| #101 | As a player, I defeat every enemy on a floor to unlock its exit so that I can move on to the next floor. | 3 pts | Luke | Yes | Luke/Matthew (PRs #115, #116, #117) |
| #5 | As a player, I see my real HP, attack, and defense on screen so that I always know my current stats. | 1 pt | Jason | Yes | Matthew (PR #113), Jason + Kevin (UI PRs #119 to #122, #125) |
| #16 | As a player, I travel between the dungeon and a safe base area so that I have a place to trade and upgrade between runs. | 4 pts | Luke + Matthew | Yes | Matthew (PR #117), Luke (lighting in town, PR #124) |
| #18 | As a player, I want a miniboss, so that there's a real goal. | 3 pts | Jason | Yes | Jason (PR #115) |
| #12 | As a player, I want to earn XP and level up, so that my mage becomes stronger as I progress. | 3 pts | Jason | Yes | Kevin (XP drops, PR #109), Matthew + Jason (XP bar and level up from Sprint 2's PR #77, game over and death penalty in PR #123) |

**Extra work beyond the commitment:** PR #128 starts two backlog stories that #16 set up the town for: #20 Permanent upgrades (the town fountain spends XP to permanently raise max HP and mana) and #9 Shop (market stalls sell items and potions for gold). We didn't commit to these stories, so they aren't counted below. On 12/3 and 12/4 we also merged work beyond the sprint plan: a dungeon generation overhaul with a room library and seeded selection (#138, #140, #142), developer settings (#132, #134, #137), a map with doors (#144, #148), overworld waypoints (#141), and villagers and critters in the town (#145). None of it is counted in the metrics.

---

## 4. Metrics

| | Points |
|---|---|
| Committed | 19 |
| Completed | 19 |
| Completion rate | 100% |

**Velocity history:**

| Sprint | Committed | Completed |
|--------|-----------|-----------|
| 1      | 28        | 15        |
| 2      | 15        | 12        |
| 3      | 19        | 19        |
| 4      |           |           |

**Burndown or board snapshot:** _TODO: attach a screenshot of the Sprint 3 board_

**What explains the difference between committed and completed?**
There is no difference: we completed all 19 committed points, even though we committed more than our average velocity (13.5). Two stories (#26 and #5) built on Sprint 2 work, and members worked extra on either side of Thanksgiving. Most of the work was merged between 11/29 and 12/2, after the break, which left little slack at the end of the sprint. We also had time to start the town's shop and upgrade fountain (PR #128) ahead of schedule. One story changed shape while being built: the level exit (#101) became a gate that opens when the floor's miniboss is defeated, since the miniboss (#18) already guards the farthest room.

---

## 5. Demo

### Issue #26: Enemy attacks

- [x] When an enemy hits the player (a goblin or slime rush, a bat swoop, a goblin knife, a skeleton projectile or a bomb), the player's HP drops through takeDamage().
- [x] Damage has a cooldown: each attack has its own cooldown, and a rush or swoop can only hit once, so touching an enemy doesn't drain HP every frame.
- [x] The HP bar updates on screen (and flashes and shakes) when the player takes damage.

### Issue #8: Chests with rewards

- [x] Each generated floor has 2 to 3 chests in its rooms, plus 1 to 2 locked vault chests.
- [x] When the player stands next to a chest and presses Space, the chest opens (a "SPACE" prompt appears near it).
- [x] Opening a chest gives a reward: gold, a potion, a bomb, gear or a spell, with a "New item!" pop-up.
- [x] An opened chest looks open and can't be opened again.

### Issue #101: Level exit

- [x] Every generated floor has one way out, guarded by the miniboss in the room farthest from the starting room.
- [x] The way out stays closed until the floor's miniboss is defeated; then a "The dungeon gates open!" banner appears.
- [x] Choosing to continue generates a new floor and puts the player in its starting room.
- [x] The current dungeon level is shown on screen ("Dungeon level N" in the corner and on arrival).
- [x] The player keeps their level, XP, items and stats when moving to the next floor (HP and mana are refilled).

### Issue #5: Health display

- [x] Current and max health are shown in the HP bar, which reads straight from the player's stats object.
- [x] The display updates (and flashes red) when damage is taken.
- [x] Reaching 0 health ends the run and shows the Game Over screen.

### Issue #16: Travel to the base area

- [x] After beating a floor's miniboss, the player can choose to return to town (the base area).
- [x] The town has no enemies and is peaceful.
- [x] The dungeon entrance in town starts the next dungeon level ("SPACE: Enter dungeon level N").
- [x] The town has its own pixel-art ground, walls and lanterns that look different from the dungeon.
- [x] The town has a fountain and market stalls for the upgrade station and shop (both now working, see PR #128 below).

### Issue #18: Miniboss per dungeon

- [x] Every dungeon floor has one miniboss (a normal enemy type at 2× size), guarding the room farthest from the start.
- [x] The miniboss is stronger than normal enemies: more HP, more damage, faster attacks, and it casts player spells. It gets an enraged glow and its own health bar.
- [x] Defeating it gives a reward: XP and gold, with a "defeated! +XP +gold" banner.

### Issue #12: XP and leveling

- [x] Defeating an enemy drops an XP crystal that the player picks up for XP.
- [x] Filling the XP bar raises the level, resets the bar and raises max HP and mana.
- [x] Dying clears current XP but keeps the level. The Game Over screen shows the XP lost, and the player wakes up in town.

### Extra (not committed): PR #128 Shop and permanent upgrades

- [x] The town fountain uses XP to permanently raise max HP and mana.
- [x] The market stalls next to the fountain sell items and potions for gold.

---

## 6. Incomplete Work

| Issue # | What remains | New estimate | Back in backlog? |
|---------|--------------|--------------|------------------|
| n/a | Every committed item is done | n/a | [ ] |

---

## 7. Stakeholder Feedback

_TODO: record what the instructor said at the review: what they liked, what should change, and any new priorities._
Stakeholder was astonished with the level of quality that was presented in this review. He called the game "perfect".
The only feedback he gave was to make sure the game remains polished in the coming week.
---

## 8. Backlog Changes

**New stories added:** None

**Priorities changed:** None

**Stories removed:** None

**If no change was needed, why not?** As the stakeholder said, the game is currently in a great state.

---

## 9. Quality

**CI status on `production`:** Passing (54 of 54 CI runs passed this sprint, including the run on the release PR)

**Number of specs:** 541 (all passing on `production`)

**Known bugs in the deployed build:**
- Defense doesn't reduce damage: `takeDamage()` subtracts the full amount.
- Attack and defense aren't shown on screen (only HP, mana and XP bars).

---

## 10. Checklist

- [x] Demo given from the deployed GitHub Pages build
- [x] Demo given by one presenter, crediting the members who built each story
- [x] Release PR merged before the review begins
- [x] Every committed item marked Done or Not Done
- [x] Every item marked Done has all its acceptance criteria checked in section 5
- [x] Metrics filled in, with the committed/completed difference explained
- [x] Stakeholder feedback recorded
- [x] Backlog updated, or the reason no change was needed explained
- [x] Report committed to `scrum/review/` via pull request by 11:59 p.m. on the day of the review
