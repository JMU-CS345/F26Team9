# Sprint Retrospective Report: Sprint 3

---

## 1. Meeting Details

**Date:** 12/4/2026

**Facilitator:** Jason Waddell

**Attendees:** Kevin Scafe, Matthew Creighton, Luke Bonnell

**Absent:** N/A

---

## 2. Last Sprint's Action Items

| Action item | Owner | Done? | Did it help? |
|-------------|-------|-------|--------------|
| Make the 24-hour review a constitution rule. Whoever opens a PR requests a reviewer on GitHub and posts the link in the team chat. (Measure: zero PRs wait more than 24 hours for their first review.) | Matthew Creighton | No. The Sprint 2 retro listed the change as PR #53, but #53 is an old Sprint 1 PR that was closed without merging. The rule was only merged on 12/3, in [PR #130](https://github.com/JMU-CS345/F26Team9/pull/130), and none of this sprint's PRs had a reviewer requested on GitHub, even after that. | No. The measure failed: PR #103 waited 28 hours for its first review, and PRs #111 and #112 sat for 8 days over Thanksgiving with no review at all before being closed and folded into #113. Most other PRs were reviewed quickly, but only because people were online at the same time, not because of the rule. |
| On day 3 of Sprint 3, hold a 10-minute integration walkthrough: everyone pulls main and plays the deployed build, and each person shows what they merged. | Jason Waddell | Yes. Held on Mon 11/30, our first day back after Thanksgiving. | Partly. It got everyone looking at the same build. But only 2 code PRs (#109 and #113) had been merged by then. 13 more were merged in the three days after, so most of the integration problems showed up after the walkthrough (Kevin had to restore the UI integration (#125) and reorganize the code (#127) on 12/2). |

---

## 3. The Sprint in Numbers

**Points committed / completed:** 19 / 19

**PRs merged:** 38 (including the release PR #152 into `production`)

**CI runs failed / total:** 0 / 54

**Stories carried over:** 0

---

## 4. Observations

### What went well

- **(Jason)** We completed every story we committed to, 19 of 19 points, for the first time. That's also our highest velocity so far (Sprint 1: 15, Sprint 2: 12, Sprint 3: 19), even though we committed above our average of 13.5.
- **(Matthew)** Our test suite grew from 5 specs at the Sprint 2 review to 541, with new spec files for chests, minibosses, the town, vaults, villagers and the game-over screen. All 54 CI runs passed.
- **(Kevin)** Performance got much better. PR #126 removed most of the screen lag and replaced the placeholder drawings with pixel-art sprites.
- **(Luke)** Reviews were quick once we were all working again. Three big story PRs were each reviewed within a day: #113 in about 14 hours, #115 in 19 and #117 in 17.

### What did not go well

- **(Matthew)** Work stalled over Thanksgiving. Nothing was merged between 11/21 and 11/30, and PRs #111 and #112 waited 8 days without a review. I ended up closing both and combining them into #113, a 2,453-line PR that was much harder to review.
- **(Luke)** Almost everything was merged at the very end. 27 of our 28 code PRs were merged between 11/30 and 12/4, 24 of them from 12/2 to 12/4 alone. That left Kevin cleaning up integration problems right before the review (#125, #127).
- **(Kevin)** Some reviews were just a click. #127 (a 500-line reorganization) was approved 93 seconds after it was opened, and the four UI PRs #119 to #122 were each approved about a minute after opening. It kept happening after we added the review rule on 12/3: #137 (+546 lines) was approved 63 seconds after opening, and #140 (+784 lines) after 84 seconds. Every story's plan ended with "review code and test in the deployed build," and that can't happen in a minute.
- **(Jason)** Who owned a story and who built it didn't always match, so story owners couldn't always explain their own stories. We are continuing to work on being more communicative.

### What puzzled us or what we want to try

- **(Jason)** The level exit (#101) changed while it was being built, meaning the floor now opens when the miniboss falls, not when every enemy is defeated. We never updated the story's criteria.
- **(Kevin)** Should large cleanups like #126 (+744 lines) and #127 be split into smaller PRs, or planned as their own task, instead of landing at the end of the sprint?

---

## 5. Root Cause

**Problem:** Almost all of the sprint's code was merged in its last four days (27 of 28 code PRs between 11/30 and 12/4), in big PRs that got quick approvals, which caused some integration concerns right before the review.

**Why?** Work done before Thanksgiving didn't get merged. #111 and #112 were opened on 11/21 and sat unreviewed for 8 days, so the work piled up into one large PR (#113), and everything that depended on it (the miniboss, the floor exit, the town) was built on top of it after the break.

**Why?** Nobody knew those PRs were waiting. None of this sprint's PRs had a reviewer requested on GitHub, so a PR only gets reviewed if someone happens to check while it's open.

**Why?** The fix we agreed on in the Sprint 2 retro (request a reviewer, review within 24 hours) never became a rule. It was supposed to go into the constitution through a pull request, but that PR was never made, and nobody checked it was done during the sprint. The change was finally merged on 12/3, in [PR #130](https://github.com/JMU-CS345/F26Team9/pull/130).

**Root cause:** Our review process still depends on someone happening to notice a PR, and our action items aren't checked partway through the sprint. This is the third sprint in a row with PRs waiting more than a day.

---

## 6. Action Items for Next Sprint

| Action item | Owner | How we will know it worked |
|-------------|-------|----------------------------|
| Follow the new review rule (merged in [PR #130](https://github.com/JMU-CS345/F26Team9/pull/130)): request a reviewer on GitHub for every PR. Check this action item at the mid-sprint walkthrough instead of waiting for the retro. | Matthew Creighton | At the Sprint 4 retro, every PR's timeline shows a reviewer request, and none waited more than 24 hours for a first review. |
| Merge early: each member merges at least one PR toward their story before the mid-sprint walkthrough, and no PR is larger than about 500 changed lines unless the team agrees first. | Luke Bonnell | At the Sprint 4 retro, at least half of the sprint's code PRs were merged before the walkthrough (this sprint: 2 of 15). |
| A reviewer runs the branch before approving, and the approval says in one line what they tested. | Jason Waddell | At the Sprint 4 retro, every approved code PR has a review comment saying what was tested, and no PR over 200 lines was approved within 5 minutes of being opened. |

These three items will be added to the Sprint 4 planning report.

---

## 7. Constitution Changes

**Proposed change:** Replace the Code Review section's turnaround rule with: *"Whoever opens a pull request requests a reviewer on GitHub and posts the link in the team chat. The reviewer gives a first review within 24 hours. If they can't, they say so in the chat so another member can take it. Before approving, the reviewer runs the branch and says in the review what they tested."* Also correct the Sprint 3 dates in the sprint table (11/19 to 12/4, review and retro on 12/4).

**Pull request:** [PR #130](https://github.com/JMU-CS345/F26Team9/pull/130)

**If no change is needed, why not?** N/A. The current rule ("within 24 hours whenever possible, 48 hours at the latest") didn't stop #111 and #112 from waiting 8 days, and it says nothing about requesting a reviewer or testing before approving.

---

## 8. Checklist

- [x] Every member contributed observations
- [x] Last sprint's action items reviewed
- [x] A root cause identified
- [x] Action items have owners and success measures
- [x] Action items added to the board or next planning report
- [x] Constitution change proposed through a pull request, or the reason none is needed explained
- [x] Report committed to `scrum/retrospective/` via pull request by 11:59 p.m. on the day of the retrospective
