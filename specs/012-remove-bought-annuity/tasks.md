# Tasks: Remove the annuity the Optimizer added, to re-run it from a clean start

**Input**: Design documents from `specs/012-remove-bought-annuity/` (spec.md, plan.md, research.md, data-model.md, contracts/bought-annuity.md, quickstart.md)

**Tests**: required.
- A Node test of `bought-annuity.js`, written first, covers the arithmetic and bookkeeping (the spec's testing note).
- `PagesTests` checks the script order, the markup and the pages' calls into the module.
- The i18n test checks the strings.
- The existing tests, passing unchanged, check FR-013.
- The rest is a manual browser check (quickstart.md).

**Format**: `[ID] [P?] [Story] Description`. Files are UTF-8 with CRLF and no BOM (new `.js`/`.mjs` files have no BOM). Stage by path and end each commit message with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Phase 1: Setup

- [X] T001 Merge `origin/master` (PR #133, the sortable results table) into `feature/134-remove-bought-annuity` as `#134 Merge master` and push (5a8dc58)

## Phase 2: Foundational (blocks every story)

**Purpose**: the DOM-free bookkeeping every story uses, and the pages loading it.

- [ ] T002 [P] Write the Node test tools/bought-annuity/bought-annuity.test.mjs. Load MonteCarloSimulation.Web/wwwroot/bought-annuity.js with `vm` into `{ window: {} }`, as tools/run-sort/run-sort.test.mjs does. It checks:
  - **`FIELDS`** has the five balance fields in the contract's order, mapped to `fromTaxDeferred`, `fromBrokerageBasis`, `fromBrokerageGain`, `fromRothBasis` and `fromRothGain`.
  - **`took`**:
    - zeros for `null`, `{ amount: 0 }` and a missing amount;
    - everything from Tax Deferred for `{ amount: 1_000_000 }` with no source;
    - a Tax Deferred source;
    - an after-tax source whose Brokerage basis and gain hold the sale's tax (`brokerageSaleTax` is never added: `took(d).initialBrokerageBasis + took(d).initialBrokerageUnrealizedGain === source.fromBrokerageBasis + source.fromBrokerageGain`);
    - Roth gain only;
    - Brokerage gain but no basis.
  - **`addBack`**:
    - `NaN` (a blank field) and 0 both give the amount;
    - cents rounding (`addBack(0.1, 0.2) === 0.3`, `addBack(1234.565, 0)`);
    - for finite values on rounding edges, `addBack(v, t) === Math.round((v + t) * 100) / 100`, the request identity FR-005 relies on;
    - `addBack(addBack(v, t), 0) === addBack(v, t)`.
  - **`giveBack`**:
    - adds only to fields that took more than 0;
    - leaves a `NaN` field with nothing taken as `NaN`;
    - copies other properties;
    - doesn't mutate its input.
  - **`total`**: sums non-null marks and gives `none()` for `[]` and `[null, null]`.
  - **`forget`**: zeroes only the listed fields and returns a copy.
  - **`byAccount`**:
    - Tax Deferred alone;
    - Brokerage basis + gain summed;
    - Roth;
    - amounts at 0.5 or less dropped;
    - the order Tax Deferred, Brokerage, Roth.
  - **`cleanStart`**:
    - no marks gives a deep-equal copy, and the input is unchanged;
    - one own row and two marked rows (a plan-start mark with $1,000,000 from Tax Deferred, and an arrival mark with nothing) gives the own row only and Tax Deferred plus 1,000,000;
    - an after-tax mark adds to Brokerage basis and gain and Roth basis and gain;
    - fields other than balances and `annuities` are untouched;
    - a request without `annuities` keeps none;
    - building it twice from the same form gives the same request (SC-003's second request).
  - **`fromResult`**:
    - a plan-start purchase plus two purchases after money arrives gives three marks: the first with `took(purchase)`, the others `none()`;
    - purchases after money arrives only;
    - a purchase with `amount: 0` gives no plan-start mark;
    - no purchases gives `[]`.
  - **`fromHandoff`**:
    - without `boughtFrom` (an older hand-off), all `null`, one per annuity;
    - with it, the entry without `paidWith` gets `boughtFrom` and entries with `paidWith` get `none()`;
    - a `boughtFrom` with a missing or non-numeric field reads 0;
    - an empty or missing `annuities` gives `[]`.
- [ ] T003 [P] Create MonteCarloSimulation.Web/wwwroot/bought-annuity.js (no BOM, CRLF). It is a plain IIFE assigning `window.BoughtAnnuity` with `FIELDS`, `ACCOUNTS`, `none`, `took`, `cents`, `addBack`, `giveBack`, `total`, `forget`, `byAccount`, `cleanStart`, `fromResult` and `fromHandoff`, exactly per specs/012-remove-bought-annuity/contracts/bought-annuity.md. Pure functions only: no `document`, no `I18n`, no `t(`, no text. Comment each function in the codebase's style.
- [ ] T004 In MonteCarloSimulation.Web/wwwroot/inputs.js replace the body of `PURCHASE_FIELDS` and `purchaseTaken`: the export `PURCHASE_FIELDS` becomes `BoughtAnnuity.FIELDS`, and `purchaseTaken(decision, field)` returns `BoughtAnnuity.took(decision)[field] ?? 0`. Keep both exports and their comments, so callers in optimal.js and app.js are unchanged and give the same values.
- [ ] T005 Load `<script src="bought-annuity.js"></script>` right before `<script src="inputs.js"></script>`:
  - in MonteCarloSimulation.Web/wwwroot/optimal.html, after i18n.js;
  - in MonteCarloSimulation.Web/wwwroot/index.html, after quota.js.
- [ ] T006 In MonteCarloSimulation.Web.Tests/PagesTests.cs add the test `BoughtAnnuity_KeepsThePurchaseBookkeeping_WithNoPageOrText`:
  - `/bought-annuity.js` is served, contains `window.BoughtAnnuity`, and has no `document`, no `I18n` and no `\bt\(` (`Assert.DoesNotMatch`);
  - on `/index.html` and `/optimal.html` it loads after i18n.js and before inputs.js;
  - `/inputs.js` contains `BoughtAnnuity.took(` and `BoughtAnnuity.FIELDS`.

  Use single-line substrings only (CI reads LF), and pin no English text.

**Checkpoint**: `node --test tools/bought-annuity/bought-annuity.test.mjs` and `dotnet test MonteCarlo.sln -c Release` pass. Commit `#134 bought-annuity.js: what a purchase took, given back and left out, with Node tests`

## Phase 3: User Story 1 - Clear the Optimizer's annuity on the Optimal page (P1) 🎯 MVP

**Goal**: one action on the Optimal page puts every balance back to what the visitor entered, clears the notes and the Annuity tab, and marks the card.

**Independent Test**: quickstart.md steps 1, 2, 6-11.

- [ ] T007 [US1] In MonteCarloSimulation.Web/wwwroot/optimal.html (contract "Markup hooks"):
  - add `<button type="button" class="secondary-button span-all" id="remove-bought" data-i18n="optimal.annuity.remove" hidden>Remove the Optimizer's annuity</button>` right after `#annuity-status`, with no `data-requires`;
  - give `#annuity-status` `tabindex="-1"`;
  - make each of `#td-purchase-note`, `#brokerage-purchase-note` and `#roth-purchase-note` `<p class="subgroup-hint purchase-note" id="…" hidden><span class="purchase-note-text"></span> <button type="button" class="link-button purchase-note-remove" data-focus="initialTaxableBalance|brokerage|roth" data-i18n="optimal.annuity.remove">Remove the Optimizer's annuity</button></p>`.
- [ ] T008 [US1] In MonteCarloSimulation.Web/wwwroot/optimal.js:
  - add `let purchaseRemoved = false` and `let running = false` beside `bought`, with comments;
  - in the submit handler, set `running = true` and call `renderPurchaseNotes()` at its start, beside `optimalSubmit.disabled = true` (before the `await`), and set `running = false` and call `renderPurchaseNotes()` in `finally`;
  - in `applyPurchase`, set `purchaseRemoved = false` before `renderPurchaseNotes()`;
  - add `removePurchase(from)` and `initRemovePurchase()` per plan §2. `initRemovePurchase` is a delegated click on `optimalForm` for `#remove-bought` and `.purchase-note-remove`. `removePurchase`:
    1. returns unless `purchaseShown() && !running`, where the new helper `purchaseShown()` is `bought?.decision?.amount > 0 || (bought?.arrivals.length ?? 0) > 0` (a decision with amount 0 shows no purchase: US1.5);
    2. calls `BoughtAnnuity.addBack(parseNumber(value), taken(field))` for each `Inputs.PURCHASE_FIELDS` field with `taken(field) > 0`, writes the result with `formatWithCommas`, and dispatches a bubbling `input`;
    3. calls `Inputs.refreshAccountTotals(optimalForm)`;
    4. resets the Annuity tab's fields: amount and payment `'0'`, `boughtCola` unticked, `annuityTaxDeferred.checked = annuityTaxDeferred.defaultChecked`;
    5. sets `bought = null` and `purchaseRemoved = true`, then calls `renderPurchaseNotes()` and `render()`;
    6. focuses `#annuity-status` from the tab's button, or for a note the field named by `data-focus`: for `brokerage`/`roth`, the first visible (`offsetParent !== null`) of the basis field and `brokerageTotal`/`rothTotal`.
  - Call `initRemovePurchase()` with the other inits at the bottom. Leave `readRequest` and the money-arriving rows untouched.
- [ ] T009 [US1] In MonteCarloSimulation.Web/wwwroot/optimal.js:
  - `renderPurchaseNotes()`: when `purchaseRemoved`, hide `#annuity-not-yet`, `#annuity-off` and `#bought-arrivals`, and show `#annuity-status` with `t('optimal.annuity.removed')`. In every case set `#remove-bought`'s `hidden = !(purchaseShown() && !running)`.
  - `renderBalanceNotes()`: write each note's text into its `.purchase-note-text` (not the note's `textContent`), and hide each `.purchase-note-remove` while `running`.
  - `renderCard()`: add `<p><em>${t('optimal.purchaseRemoved')}</em></p>` after the purchase lines while `purchaseRemoved`.
- [ ] T010 [P] [US1] Add the text:
  - the Spanish for the static key `optimal.annuity.remove` to MonteCarloSimulation.Web/wwwroot/i18n/es.json (static keys stay out of en.json);
  - `optimal.annuity.removed` and `optimal.purchaseRemoved` (English per plan §4) to MonteCarloSimulation.Web/wwwroot/i18n/en.json, with their Spanish in es.json.
- [ ] T011 [US1] In MonteCarloSimulation.Web.Tests/PagesTests.cs add the test `OptimalPage_OffersToRemoveTheOptimizersAnnuity`, on the Annuity panel of `/optimal.html`:
  - `<button type="button" class="secondary-button span-all" id="remove-bought" data-i18n="optimal.annuity.remove" hidden>`;
  - `id="annuity-status" tabindex="-1" hidden`;
  - in the Your Money panel, three `class="link-button purchase-note-remove"` buttons with `data-i18n="optimal.annuity.remove"`, each inside its note;
  - `/optimal.js` contains `BoughtAnnuity.addBack(`, `purchaseRemoved` and `'optimal.annuity.removed'`.

  The existing `data-requires` list for the panel must stay `annuity, annuity-gender, annuity-gender`.

**Checkpoint**: tests pass, and quickstart steps 1-2 work in a browser. Commit `#134 The Optimal page removes the Optimizer's annuity from the inputs`

## Phase 4: User Story 2 - Re-running the Optimal page always starts from the user's own inputs (P1)

**Goal**: the next Find optimal sends the entered balances whether or not Remove was pressed, and the notes warn before an edit double counts.

**Independent Test**: quickstart.md steps 3-5.

- [ ] T012 [US2] In MonteCarloSimulation.Web/wwwroot/optimal.js `renderBalanceNotes()`, append ` ${t('optimal.purchaseNoteEdit')}` to each of the three notes' text (FR-006). `readRequest` stays as it is: its `cents(parseNumber(…) + taken(…))` is what keeps the request identical after Remove (Node test, T002).
- [ ] T013 [P] [US2] Add `optimal.purchaseNoteEdit` (English per plan §4) to MonteCarloSimulation.Web/wwwroot/i18n/en.json, with its Spanish in MonteCarloSimulation.Web/wwwroot/i18n/es.json.
- [ ] T014 [US2] Extend `OptimalPage_OffersToRemoveTheOptimizersAnnuity` in MonteCarloSimulation.Web.Tests/PagesTests.cs:
  - `/optimal.js` still contains `cents(parseNumber(data.get('initialTaxableBalance')) + taken('initialTaxableBalance'))` (the identity's other half);
  - `/optimal.js` contains `'optimal.purchaseNoteEdit'`.

**Checkpoint**: tests pass, and quickstart steps 3-5 hold (the same request body with and without Remove; 1,000,000 never sent twice). Commit `#134 The balance notes say an edit counts as what's left, and point to Remove`

## Phase 5: User Story 3 - Remove an Optimize annuity on the Scenario runner and get its money back (P1)

**Goal**: rows Optimize adds are marked, a visitor's edit makes a row theirs, removing a marked row gives its money back, and so does losing `annuity`; Gordon's fills count as full balances.

**Independent Test**: quickstart.md steps 12-16, 22, 25 (step 24, Gordon, after Phase 6).

- [ ] T015 [US3] In MonteCarloSimulation.Web/wwwroot/index.html `#annuity-row-template`, add `<p class="annuity-optimizer-mark subgroup-hint span-all" aria-live="polite" hidden></p>` right after `<legend class="annuity-row-head">…</legend>`.
- [ ] T016 [US3] In MonteCarloSimulation.Web/wwwroot/app.js, near `annuityRows`, add (plan §3):
  - `const optimizerMarks = new WeakMap()`, `rowMarks()`, `markRows(rows, marks)` and `releaseOptimizerMark(row)`;
  - `renderOptimizerMark(row)`: the line is `t('runner.annuity.optimizerMark')`, plus `t('runner.annuity.optimizerGivesBack', { amounts })` when `BoughtAnnuity.byAccount(took)` isn't empty. Each part comes from a lookup object of quoted literal keys (`taxDeferred: 'runner.annuity.backTo.taxDeferred'`, …) with `{ amount: formatCurrency(amount) }`, and the parts are joined with `t('runner.annuity.optimizerAnd')`. The line is hidden when the row isn't marked;
  - `giveBackToBalances(took)`: read the five fields with `parseNumber`, apply `BoughtAnnuity.giveBack`, write back only the changed fields (`formatWithCommas`, a bubbling `input`), then call `updateBalanceTotals()` and `Inputs.refreshAccountTotals(form)`;
  - in `initAnnuity`'s `i18n:change` listener, re-render every row's mark.
- [ ] T017 [US3] In MonteCarloSimulation.Web/wwwroot/app.js `initAnnuity`:
  - add `input` and `change` listeners on `#annuity-rows` that call `releaseOptimizerMark(e.target.closest('.annuity-row'))` only when `e.isTrusted`;
  - in the click branch for `.annuity-rate-use`, release the row's mark before `useAnnuityRate`.

  Add a comment listing what doesn't count: paywall locks, `fillAnnuityRow`, dates moved by `updateAnnuityRow`, the COLA re-pricing's and Use this rate's synthetic `input`, and rate refreshes (research §4).
- [ ] T018 [US3] In MonteCarloSimulation.Web/wwwroot/app.js `initAnnuity`:
  - the `.annuity-remove` branch reads `optimizerMarks.get(row)` before `row.remove()` and `renumberAnnuities()`, then calls `giveBackToBalances(mark.took)` when there was a mark (focus to Add annuity, as today);
  - `dropWhenLocked` calls `giveBackToBalances(BoughtAnnuity.total(rowMarks()))` before `clearAnnuities()` when the visitor lacks `annuity` (FR-012).
- [ ] T019 [US3] In MonteCarloSimulation.Web/wwwroot/app.js:
  - `addHandoffAnnuities(annuities)` returns the array of rows it added (its callers otherwise unchanged);
  - `applyOptimized` calls `markRows(addHandoffAnnuities(annuities), BoughtAnnuity.fromResult(optimum))`.

  Update the two functions' comments.
- [ ] T020 [US3] Add Gordon's fills (FR-017):
  - in MonteCarloSimulation.Web/wwwroot/app.js, add the global `optimizerBalancesFilled(fields)`: for each marked row, `optimizerMarks.set(row, { took: BoughtAnnuity.forget(mark.took, fields) })`, then `renderOptimizerMark(row)`. The marks stay;
  - in MonteCarloSimulation.Web/wwwroot/gordon.js `page.apply`:
    - `setTaxDeferred` calls `optimizerBalancesFilled(['initialTaxableBalance'])` when `setMoney` returned an element;
    - `setRoth` and `setBrokerage` call it with the account's basis and gain field names when `setAccount` returned an element.

  `gordon-script.js` is unchanged.
- [ ] T021 [P] [US3] Add `runner.annuity.optimizerMark`, `runner.annuity.optimizerGivesBack`, `runner.annuity.optimizerAnd`, `runner.annuity.backTo.taxDeferred`, `runner.annuity.backTo.brokerage` and `runner.annuity.backTo.roth` (English per plan §4) to MonteCarloSimulation.Web/wwwroot/i18n/en.json, with their Spanish in MonteCarloSimulation.Web/wwwroot/i18n/es.json, keeping `{amounts}`/`{amount}`.
- [ ] T022 [US3] In MonteCarloSimulation.Web.Tests/PagesTests.cs add the test `ScenarioRunner_MarksTheOptimizersRows_AndGivesTheirMoneyBack`:
  - the row template contains `<p class="annuity-optimizer-mark subgroup-hint span-all" aria-live="polite" hidden></p>`;
  - `/app.js` contains `const optimizerMarks = new WeakMap()`, `BoughtAnnuity.giveBack(`, `BoughtAnnuity.fromResult(`, `BoughtAnnuity.total(`, `e.isTrusted` and `function optimizerBalancesFilled(`;
  - `/gordon.js` contains `optimizerBalancesFilled(`;
  - `/scenario-link.js` contains neither `BoughtAnnuity` nor `optimizerMarks` (links carry no marks).

**Checkpoint**: tests pass, and quickstart steps 12-16 and 22 work. Commit `#134 The runner marks the Optimizer's rows, and removing one gives its money back`

## Phase 6: User Story 4 - The runner's Optimize starts over each time (P2)

**Goal**: Optimize leaves out the marked rows and adds back what they took, and its result replaces them; failures leave the form alone.

**Independent Test**: quickstart.md steps 17-21 and 24.

- [ ] T023 [US4] In MonteCarloSimulation.Web/wwwroot/app.js `initOptimize`'s click handler, replace `const request = runRequest()` with:
  - `const marks = rowMarks()`;
  - `const leftOut = annuityRows().filter((row, i) => marks[i])`;
  - `const request = BoughtAnnuity.cleanStart(runRequest(), marks)`.

  Then call `applyOptimized(optimum, request, leftOut)`. The error, refusal, failure and stop paths stay before any form change (FR-010).
- [ ] T024 [US4] In MonteCarloSimulation.Web/wwwroot/app.js `applyOptimized(optimum, request, leftOut = [])`:
  1. Remove each row of `leftOut` still in `#annuity-rows` (`row.isConnected`) and call `renumberAnnuities()`.
  2. Set the five balances to `Math.max(0, request[field] − Inputs.purchaseTaken(purchase, field))`, rounded to the cent, when there's a purchase **or** `leftOut` isn't empty. The balances are then those sent less what it bought (US4.6).
  3. Then add and mark the new rows (T019).
  4. Call `updateBalanceTotals()` and `Inputs.refreshAccountTotals(form)` whenever the balances were written.

  Update the function's and `initOptimize`'s header comments.
- [ ] T025 [US4] Extend `ScenarioRunner_MarksTheOptimizersRows_AndGivesTheirMoneyBack` in MonteCarloSimulation.Web.Tests/PagesTests.cs: `/app.js` contains `BoughtAnnuity.cleanStart(runRequest(), marks)`, and its `fetch('/api/run/optimize'` call is still made (the request has no new fields).

**Checkpoint**: tests pass, and quickstart steps 17-21 hold (the second request carries the entered balances and no marked rows; the form is the same after two runs). Commit `#134 The runner's Optimize starts from the visitor's own inputs each time`

## Phase 7: User Story 5 - Rows from Run in Scenario runner behave the same (P3)

**Goal**: the hand-off says what each balance gave, so its rows are marked and give back; an older hand-off opens as today.

**Independent Test**: quickstart.md step 23.

- [ ] T026 [US5] In MonteCarloSimulation.Web/wwwroot/optimal.js `simulatorHandoff`, add `boughtFrom: BoughtAnnuity.took(bought),` (the function's local `bought`, the plan-start decision or `null`), always written. Extend the comment above `annuities` to say what it is and that it's missing in older hand-offs. `version` stays 3.
- [ ] T027 [US5] In MonteCarloSimulation.Web/wwwroot/app.js `applySimulatorHandoff`, replace `addHandoffAnnuities(h.annuities)` with `markRows(addHandoffAnnuities(h.annuities), BoughtAnnuity.fromHandoff(h))`, after `clearAnnuities()`. A hand-off without `boughtFrom` gives no marks, and nothing is given back when the hand-off replaces the form. Update the function's comment.
- [ ] T028 [US5] In MonteCarloSimulation.Web.Tests/PagesTests.cs add the test `TheHandOff_SaysWhatEachBalanceGave_SoItsRowsAreMarked`: `/optimal.js` contains `boughtFrom: BoughtAnnuity.took(bought),`, `/app.js` contains `BoughtAnnuity.fromHandoff(h)`, and `/optimal.js` still contains `version: 3,`.

**Checkpoint**: tests pass, and quickstart step 23 works, the older hand-off included. Commit `#134 Run in Scenario runner hands over what each balance gave, so its rows are marked`

## Phase 8: Polish & cross-cutting

- [ ] T029 [P] Update CLAUDE.md (FR-016), keeping CRLF:
  - **The Optimal page**, beside "**Re-running starts over:**":
    - Remove the Optimizer's annuity (`#remove-bought` and the notes' `.purchase-note-remove`; `removePurchase`, `purchaseRemoved`, `running`);
    - the notes' edit sentence;
    - the card's line;
    - that Find optimal's request is the same with or without Remove.
  - **The runner's Optimize passage**:
    - `BoughtAnnuity.cleanStart` and the form changing only on a result;
    - marked rows (`optimizerMarks`, `.annuity-optimizer-mark`, released by a trusted edit or Use this rate);
    - Remove giving back;
    - losing `annuity` giving back.
  - **The Annuity tab passage**: Remove on a marked row.
  - **Run in Scenario runner**: the optional `boughtFrom` on version 3.
  - **Gordon's page layer**: `optimizerBalancesFilled`.
  - **A new entry for `bought-annuity.js`** beside the Shared inputs code: `window.BoughtAnnuity`, no DOM, before inputs.js, not in the i18n `SCRIPTS` since it has no `t()`, `tools/bought-annuity/bought-annuity.test.mjs`, and `inputs.js`'s `PURCHASE_FIELDS`/`purchaseTaken` delegating to it.

  Also grep CLAUDE.md for `arrivalTaken`, `arrival-purchase-note`, `arrivalRowsChanged`, `paidWith: arrivalN` (outside the "older hand-off … mapped by `ScenarioLink.mapArrivalPurchase`" sentence) and "paid with that row", and correct any description of a purchase after money arrives lowering its row or being paid with it (research §11 found none left).
- [ ] T030 [P] Update README.md (FR-016), in the Optimizer paragraph on buying annuities and the **Optimize** paragraph:
  - on the Optimal page, Remove the Optimizer's annuity puts your balances back, and Find optimal always starts from the balances you entered;
  - on the Scenario runner, the rows Optimize (or Run in Scenario runner) adds are marked "Added by the Optimizer", removing one gives its money back, and Optimize again starts over instead of stacking purchases.

  Check the README has no stale description of purchases after money arrives.
- [ ] T031 Check the spacing of `.annuity-optimizer-mark`, `#remove-bought` and `.purchase-note-remove` on both pages at desktop and 375 px. Only if needed, add rules to MonteCarloSimulation.Web/wwwroot/styles.css using the existing tokens (no new colours).
- [ ] T032 Run `node tools/i18n/review-sheet.mjs` to regenerate docs/i18n-review.csv (the committed exception to `docs/`), and stage it by path.
- [ ] T033 Run both suites; all must pass:
  - `dotnet test MonteCarlo.sln -c Release`;
  - from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`.

  Then confirm FR-013: `git diff origin/master --stat` shows no `.cs` file outside MonteCarloSimulation.Web.Tests and no change to scenario-link.js, paywall.js or gordon-script.js.
- [ ] T034 Do the browser check through the local web app: every step of specs/012-remove-bought-annuity/quickstart.md, as Plus (Free for steps 9, 11 and 22), in English with the language steps in Spanish, at desktop and 375 px. Kill a stray `MonteCarloSimulation.Web` first, never write the access code to a file, record the results for the PR, and stop the server you started.
- [ ] T035 Commit (stage by path), push with `timeout 90 git push` (retry on failure), then open the PR to `master`:
  - first check none exists for the branch (`gh pr list --head feature/134-remove-bought-annuity --state all`);
  - title `#134 Remove the annuity the Optimizer added`;
  - the body ends with `Closes #134`, holds the browser check's results and reports no prices;
  - wait for CI (`ci.yml`) to pass, and fix any failure.

  Never merge: the owner does.

## Dependencies

- T001 is done.
- Phase 2: T002 and T003 together (test and module). T004 and T005 need T003. T006 follows T004-T005. Phase 2 blocks every story.
- Phase 3: T007 → T008 → T009 (same files, in order). T010 alongside. T011 after T009.
- Phase 4 needs Phase 3 (T009's `.purchase-note-text`). T012 → T014. T013 alongside.
- Phase 5 needs Phase 2 only, so it can run beside Phases 3-4. In app.js, T016 → T017 → T018 → T019 → T020. T015 and T021 alongside. T022 last.
- Phase 6 needs Phase 5 (marks exist): T023 → T024 → T025.
- Phase 7 needs Phase 5 (`markRows`, `addHandoffAnnuities` returning rows) and T003. T026 (optimal.js) can be done any time after Phase 3. T027 → T028.
- Phase 8 last: T029-T031 in any order, then T032 → T033 → T034 → T035.

## Parallel examples

- T002 (Node test) with T003 (module): different files, written against the same contract.
- T010, T013 and T021 (i18n) can each go beside their phase's script work, but they share en.json/es.json, so not with each other.
- Phase 3 (optimal.html/optimal.js) beside Phase 5 (index.html/app.js/gordon.js) once Phase 2 is in.
- T029 (CLAUDE.md) with T030 (README.md).

## Implementation strategy

- **MVP** is Phases 2-3: the module and the Optimal page's Remove, the issue's own request.
- Phase 4 makes the double-count trap visible.
- Phases 5-6 fix the runner, where removing today loses money and a second Optimize stacks purchases.
- Phase 7 makes the hand-off's rows match.
- Each phase ends with a commit and its quickstart steps.
- The PR opens only after both suites and the whole browser check pass.
