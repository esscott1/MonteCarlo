# Tasks: Play the game: start fresh, and launch from the planner pages

**Input**: Design documents from `/specs/040-game-start-fresh/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/game-launch.md, quickstart.md

**Tests**: Included; the constitution requires tests that pin new behaviour.

Paths: `wwwroot/` is `MonteCarloSimulation.Web/wwwroot/`.

## Phase 1: Setup

- [X] T001 Run `npm ci` in `tests/browser/`, then take a turn with `tools/machine-busy/machine-busy.ps1` and confirm the Node tests and the `play-*.spec.js` browser tests pass before any change

## Phase 2: Foundational

None. Stories 2 and 3 share the launch script, which story 2 builds.

## Phase 3: User Story 1 - Start fresh at any time (P1) 🎯 MVP

**Goal**: The plan can be cleared from the desk, the road and the bank.

**Independent test**: Set up a plan, start fresh at each step, reload, and find the empty bank.

- [X] T002 [US1] Write `tests/browser/flows/play-start-fresh.spec.js`: the button is hidden at an empty bank and shown at the desk, on the road (mid-trip and at the ending) and at the bank after a plan that couldn't be run; confirming clears `playPlan` and returns to the bank, and a reload and a return visit stay there; Thomas then starts at his first question with his default answers; declining keeps the question, and keeps a playing trip playing from the same place; a decision made on the road is gone; an `/api/run` and an `/api/game/drive` answer that arrive after confirming change nothing; after the annuity station is left, the button works as before; the button works by keyboard and focus lands on Go inside
- [X] T003 [US1] Add `#play-new-plan` beside `#play-note` in `wwwroot/play.html`, above the bank and the desk, and `#road-clear-plan` among the driving controls, and style its row in `wwwroot/styles.css`
- [X] T004 [US1] In `wwwroot/play.js`: show the button while a plan or interview is held; make `newPlan()` pause a playing trip, ask with `play.newPlan.ask`, resume when declined, and serve both buttons; make a file still being read when the plan is cleared be ignored
- [X] T005 [US1] Reword Start over to "Start this trip over" in `wwwroot/play.html` (both buttons) and have `play.startOver.ask` in `wwwroot/i18n/en.json` say the plan stays; add `play.newPlan.ask`; add the Spanish of all of them to `wwwroot/i18n/es.json`
- [X] T006 [US1] Update `tests/browser/flows/play-drive.spec.js` for the ending's button, which now asks

**Checkpoint**: The reported bug is fixed and could ship alone.

## Phase 4: User Story 2 - Play the Scenario runner's plan (P2)

**Goal**: One press on the Scenario runner drives the plan on the page, in a new tab.

**Independent test**: Enter a plan, press Play the game, and find the game driving exactly that plan.

- [X] T007 [P] [US2] Write `tools/game-launch/game-launch.test.mjs` for `open` and `take` against a stand-in window and storage: the launch is removed from the planner tab when opened, blocked or refused; `take` reads once, strips `#launch`, and reports a missing, damaged or other-version launch as missing
- [X] T008 [US2] Write `wwwroot/game-launch.js` with `open` and `take`, as in contracts/game-launch.md, and load it on `wwwroot/index.html`, `wwwroot/optimal.html` and `wwwroot/play.html` after `inputs-file.js`
- [X] T009 [US2] Write the runner half of `tests/browser/flows/play-launch.spec.js`: the launched game posts the same `/api/run` request as the game given that page's saved file, for a plan holding every input's sample from `tests/browser/fields/runner.js`; unsaved edits and a plan never run are included; the runner's results and inputs stay; a game open in another tab keeps its trip; a plan kept in the planner tab's own session isn't shown; an invalid input opens nothing; a blocked tab is reported; a reload drives the same plan; the button is disabled during a run; a Free visitor gets the preview; an annuity whose rate can't be loaded offers Try again in the game; the game's note names the Scenario runner; the button works by keyboard
- [X] T010 [US2] In `wwwroot/play.js`: call `GameLaunch.take()` before `restore()`; drive a launched full plan with `how` set to `runner` or `optimizer`; keep both values in `restore()`; word the notes, including the one for a launch that didn't arrive
- [X] T011 [US2] Add `#play-game`, its `game` badge and `#play-game-note` to `.withdrawal-focus` in `wwwroot/index.html`, and in `wwwroot/app.js` once `Paywall.ready` has resolved, so a Free visitor's locked inputs hold their Free values, check the form as Run does, open the game with the inputs Save inputs reads, and disable the button with `refreshUpload`
- [X] T012 [US2] Add the strings for the button, the blocked tab, where the plan came from and the plan that didn't arrive to `wwwroot/index.html`, `wwwroot/i18n/en.json` and `wwwroot/i18n/es.json`

**Checkpoint**: Stories 1 and 2 work without story 3.

## Phase 5: User Story 3 - Play the Spending Optimizer's plan (P3)

**Goal**: One press drives the recommended plan, or Thomas asks the two questions.

**Independent test**: Press with a current recommendation, with an out-of-date one and with none.

- [X] T013 [P] [US3] Add `recommended` to `tools/game-launch/game-launch.test.mjs`: spend and benefit rounded as the hand-off rounds them, a chosen and a kept mix, no purchase, one on the plan start date, ones after money arrives, a COLA, both kinds of money, and a result `InputsFile.build` accepts
- [X] T014 [US3] Add `recommended` to `wwwroot/game-launch.js`
- [X] T015 [US3] Add the Optimizer half to `tests/browser/flows/play-launch.spec.js`: with a recommendation that buys annuities and chooses a mix, the game posts the same `/api/run` request as Run in Scenario runner does; after an edit, and with no result, Thomas asks exactly `socialSecurity` start and spend with the page's current inputs; changed and changed back uses the recommendation; a Free visitor gets the two questions; an invalid input opens nothing; the button is disabled while searching; the game's note names the Spending Optimizer; the button works by keyboard
- [X] T016 [US3] Add `#play-game`, its badge and `#play-game-note` to `.submit-row` in `wwwroot/optimal.html`, and in `wwwroot/optimal.js` send the recommendation when `readRequest()` equals `lastRequest` and the result is complete, otherwise the page's own inputs
- [X] T017 [US3] In `wwwroot/play.js`, start Thomas from a launched Optimizer file with a note that names the page instead of a file, kept across a reload

## Phase 6: Polish

- [X] T018 [P] Extend `MonteCarloSimulation.Web.Tests/PagesTests.cs`: the new elements, and `game-launch.js` loaded after `inputs-file.js` on the three pages
- [X] T019 Run `node tools/i18n/review-sheet.mjs` and commit `docs/i18n-review.csv`; run `npm run test:update` in `tests/browser/` only if the new buttons move a baseline, and review the diff
- [X] T020 [P] Update `CLAUDE.md` (Play the game, the launch, the new script and tests) and `README.md`
- [ ] T021 Take a turn, then run every test in quickstart.md, one suite at a time, and its steps by hand, noting what was and wasn't checked in Firefox and Safari
  - Automated, done: 367 Node tests and 493 browser tests pass. In the full .NET run 1,698 of 1,700 passed; the two others, `/api/optimal` streaming tests, failed at about 100 seconds on a slow machine and passed when run again.
  - Not done: the steps by hand, Firefox and Safari included. The browser tests cover steps 1 to 6 and the Free half of 9 in Chromium, and step 7 with a stand-in for the blocked tab, not a real pop-up blocker. Starting fresh in Spanish was not tried in a browser.

## Dependencies

- T001 first. Story 1 (T002-T006) depends on nothing else.
- Story 2: T007 and T008, then T010-T012, with T009 passing at the end.
- Story 3 needs T008 and T010.
- Polish comes last; T019 follows every text change.
- `play.js`, `en.json` and `es.json` are edited in every story, so the stories run in order rather than side by side.

## Parallel opportunities

T007 can be written beside T009, and T013 beside T015. T018 and T020 touch different files. Test suites never run side by side on this machine.

## Implementation strategy

Story 1 fixes the reported bug and is the MVP. Stories 2 and 3 follow in the same pull request, a commit or more each.
