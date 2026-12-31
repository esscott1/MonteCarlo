# Tasks: Save my inputs to a file, and load them back

**Status**: Plan and tasks approved by the owner on 2026-12-31. Building starts once #166 has merged (T001).

**Input**: Design documents from `specs/029-save-load-inputs/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/inputs-file.md](contracts/inputs-file.md), [quickstart.md](quickstart.md)

**Tests**: the constitution asks for them. `W/` is `MonteCarloSimulation.Web/wwwroot/`; `B/` is `tests/browser/`. "The contract" is contracts/inputs-file.md. Copy visible text exactly from plan.md's Wording table and data-model.md's Kinds table. New files have no BOM; keep each changed file's CRLF line endings and BOM state.

## Phase 1: Setup

- [X] T001 Confirm #166 is on `origin/master`; if not, stop and ask the owner (research R1). Merge `origin/master` into the branch and check that `planThroughAge` and its helpers in `W/inputs.js` are as plan.md assumes.
- [X] T002 On the merged branch, run `dotnet test MonteCarlo.sln -c Release`, the Node tests (Git Bash) and `npm test` in `B/`; note the results as the starting point.

## Phase 2: Foundational

- [X] T003 [P] Write `tools/inputs-file/inputs-file.test.mjs`: the contract's two examples build and parse back unchanged; optional fields may be absent; unknown names are ignored; an out-of-range value parses. Add an example version 1 file of each page as pinned text.
- [X] T004 Create `W/inputs-file.js` (`window.InputsFile`): `build(page, day, inputs)`, `fileName(page, day)` and `parse(text)`, which returns the file or `notInputs`, `damaged` or `newer`, by data-model.md's checks in order. No DOM, no text.
- [X] T005 In `W/app.js`, move the Social Security start's "chosen by the visitor" flag to `dataset.chosen` on the field (research R3); nothing else changes.
- [X] T006 In `W/inputs.js`, add `readShared(form)` and `fillShared(form, shared, can)`: the contract's `shared` part, raw strings without thousands commas, filled in data-model.md's order. `fillShared` skips fields whose feature the visitor lacks and returns the kinds whose file value differs from the field's.

**Checkpoint**: the format is pinned, and both pages behave as before.

## Phase 3: User Story 1 - Save my inputs and load them again (P1)

**Goal**: Save, Upload and Undo on both pages.

**Independent test**: change every input, save, reload, upload, compare.

- [X] T007 [US1] In `B/support/fields.js`, export helpers that set every field of an inventory to its valid sample, rows at their most included, and read every field back.
- [X] T008 [US1] Create `B/flows/saved-inputs.spec.js`, as Plus and as Free, on both pages: set every inventory field, save with no run, reload, upload, and compare every field; no `/api/run` or `/api/optimal` request is made; the file's name and content match the contract. Payments not marked as the visitor's own quote are compared with the page's figure for the day.
- [X] T009 [US1] In the same file: an empty field and an out-of-range date come back with their message; a loaded Social Security start and job start stay when the birthdate or plan start then changes; the same file loads twice; results on screen stay.
- [X] T010 [US1] In the same file, Undo: every field and row returns, dates that followed others follow again; it goes after an edit, an added row, a removed row, a run and a second load; no confirmation is asked.
- [X] T011 [US1] In `W/index.html` and `W/optimal.html`, add the row above `#inputs-section`: Save inputs, Upload inputs, the hidden unnamed file input, the privacy line (the buttons' description) and an empty `role="status"` note. Load `inputs-file.js` and `saved-inputs.js` after `paywall.js` and before the page script. Style it in `W/styles.css` with the colour tokens.
- [X] T012 [US1] Create `W/saved-inputs.js` (`window.SavedInputs.init({ form, page, read, fill, busy })`): save, upload, the note, Undo and the busy state (research R5, R6). File names go in with `textContent`; the file input is cleared after each choice; files over 1 MB are refused unread. A file chosen just as a run starts is loaded when the run ends.
- [X] T013 [US1] In `W/app.js`, add the runner's `readOwn` and `fillOwn` (the contract's `runner` part, `rateSex` and own quotes included), the refresh in data-model.md's step 6, and `SavedInputs.init`; disable Upload while a run or Optimize works.
- [X] T014 [US1] In `W/optimal.js`, the same for the `optimizer` part. The mix saved is the visitor's own (`mixShown.user` while a chosen one shows); a load ends that state and Undo restores it. Disable Upload during a search.
- [X] T015 [US1] In `B/flows/saved-inputs.spec.js`: after a search that chose a mix and bought annuities, the file holds the visitor's mix and no annuity; Upload is disabled while Optimize or a search works.
- [X] T016 [US1] Add the US1 texts to `W/i18n/en.json` and `W/i18n/es.json`, and `saved-inputs.js` to `SCRIPTS` in `tools/i18n/i18n-lib.mjs`.

**Checkpoint**: usable on its own.

## Phase 4: User Story 2 - Refuse a file that can't be read (P1)

**Goal**: a clear message and an untouched form.

**Independent test**: try each bad file on an edited form.

- [X] T017 [P] [US2] In `tools/inputs-file/inputs-file.test.mjs`, cover every row of data-model.md's checks: not JSON, an image's bytes, an empty file, another format, cut short, version 2, version 0 and `"1"`, an unknown page, each required field missing, wrong types, each unknown choice, a 101-character string (and that the writer cuts one), 0 and 4 money-arriving rows, 4 annuities, 6 life phases, a DIA without a start, an own quote without a payment.
- [X] T018 [US2] Make those pass in `W/inputs-file.js`; add the three messages to `W/saved-inputs.js`, `W/i18n/en.json` and `W/i18n/es.json`.
- [X] T019 [US2] In `B/flows/saved-inputs.spec.js`, on both pages: an image, an unrelated JSON file, a cut file, a version 2 file and a file over 1 MB each show their message with every field unchanged; a good file then loads and clears it; a file named or filled with HTML shows as plain text.

## Phase 5: User Story 3 - Use one page's file on the other (P2)

**Goal**: shared inputs carry over; the rest is named.

**Independent test**: load each page's file on the other.

- [X] T020 [US3] In `B/flows/saved-inputs.spec.js`, both ways: every shared field matches, the page's own fields keep their values, and the note names exactly the kinds data-model.md lists, annuities and life phases only when the file has some. Saving afterwards gives a file of the page it was saved on, with none of the other page's part.
- [X] T021 [US3] In `W/saved-inputs.js`, fill only `shared` from the other page's file and write the "Not used on this page" sentence, its list joined in the page's language (`Intl.ListFormat`); add its text and the kinds' names to `W/i18n/en.json` and `W/i18n/es.json`.

## Phase 6: User Story 4 - A Free visitor loads a file with Plus inputs (P2)

**Goal**: Free values stay, and what was skipped is named.

**Independent test**: save as Plus with everything used, load as Free, read the note, run.

- [X] T022 [US4] In `B/flows/saved-inputs.spec.js`, on both pages: a Plus file with every Plus kind changed loads on Free with locked fields at their Free values, no paid rows, each account's total equal to basis plus gain, and every skipped kind named; the run then isn't a 403. A file saved on Free loads on Free with no such sentence, an empty total included. A Plus file from the other page, loaded on Free, shows both sentences with no kind in both.
- [X] T023 [US4] In `W/inputs.js`, `W/app.js` and `W/optimal.js`, finish the skipped kinds (rows, COLA, gender, markets, the account split against the Free shares); write the "Left at their Free values" sentence in `W/saved-inputs.js` with its text in `W/i18n/en.json` and `W/i18n/es.json`. End Undo on `paywall:change`.

## Phase 7: Polish

- [X] T024 [P] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, pin on both pages: the two buttons, the unnamed file input, the privacy line tied to the buttons, and the scripts' order.
- [X] T025 In `B/flows/saved-inputs.spec.js`: a file saved in Spanish loads in English; the note changes language with the page; both buttons and Undo work by keyboard; saving and loading make no request other than `/api/spia-rate`.
- [X] T026 In `B/flows/layout.spec.js`, measure the new row as its own section at each size; run `npm run test:update` and check that only new baseline files appear in `B/baselines/layout/`.
- [X] T027 Regenerate `docs/i18n-review.csv` with `node tools/i18n/review-sheet.mjs`.
- [X] T028 [P] Document the feature and the format in `README.md` (linking the contract) and `CLAUDE.md`, including that a new or changed input needs a new file version.
- [X] T029 Run all three test suites, then quickstart.md's checks by hand, Firefox and keyboard included; record the results here.

## Dependencies & Execution Order

- T001 and T002 first. T003 before T004; T004 to T006 before any story.
- US1 comes before the rest: US2, US3 and US4 all add to `W/saved-inputs.js`. After it they are independent, but share files, so take them in order.
- Within US1: T007, then the tests T008 to T010, then T011 to T014, then T015. T016 goes with T011 and T012.

**Parallel**: T003 with T005; T017 with any US3 work; T024 with T028.

## Implementation Strategy

US1 with US2 is the smallest set worth shipping, since loading a bad file must be safe. US3 and US4 go in the same PR; US4 matters before release because a Free visitor can open any file.

## Results

Run on 2026-12-31, after merging `origin/master` with PR #176 (issue #166).

| Suite | Before | After |
|---|---|---|
| .NET, Release | 1,010 passed | 1,012 passed |
| Node | 168 passed | 187 passed |
| Browser, Chromium | 299 passed | 335 passed |
| `flows/saved-inputs.spec.js` in Firefox | - | 31 passed |

- Five new layout baselines (`*-saved-inputs.json`); no existing one changed.
- quickstart.md's checks were run as browser tests rather than by hand, the keyboard and Firefox included; the row was looked at in the tests' screenshots, in English and Spanish, as Free and as Plus, at the desktop and narrow sizes.
- Different from T012: `SavedInputs.init` takes `keep` (what Undo needs beyond the file) and returns `busy(on)` instead of taking `busy`. A file chosen while a run works waits until it ends.
