# Tasks: Graduated withdrawals on the Optimizer, as monthly changes

**Input**: Design documents from `specs/022-optimizer-graduated-withdrawals/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/optimal-request.md, quickstart.md

**Tests**: required by the constitution (III). Test tasks come before the code they pin.

**Rules for every task**: CRLF in the working copy, no BOM on new `.cs` files, preserve each file's BOM; no LINQ, iterators or capturing lambdas inside a simulated year; every new visible string has an `en.json` key and its Spanish in `es.json`.

## Phase 1: Setup

- [ ] T001 Record the "before" figures for the byte-for-byte checks (R8): from Git Bash on this branch before any code change, run `dotnet test MonteCarlo.sln -c Release` (all pass) and note the Optimal default result's recommended `SpendAtMidpoint` and the Strategy Lab's `EngineFingerprint` for the main set (the hex string a `--quick --set main` run prints in its output folder name, or `EngineFingerprint.For` called from a scratch test) in a scratch note outside the repo.

## Phase 2: Foundational (blocks every story)

- [ ] T002 [P] Core tests first, in `MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs`: with `WithdrawalChangesAreOffsets = true`, `Withdrawal = 96,000` and changes `(8, −12,000)`, `(18, −24,000)`, a seeded `RunSimulator.Simulate` run spends, in each year, `max(0, 96,000 + offset in force) × InflationFactor × Fraction` (0 offset before year 8); with an offset of `−120,000` the year spends exactly 0; with the switch false the same changes are totals and the run equals today's (`amount × WithdrawalChangeScale`).
- [ ] T003 [P] Core test in `MonteCarloSimulation.Core.Tests/LeanRunTests.cs`: with offsets on and two changes (one taking spending to 0), `RunSimulator.Survives` matches `Simulate` exactly (outcome and every final balance) for each order, conversion target and conversion-tax funding rule.
- [ ] T004 Add `internal bool WithdrawalChangesAreOffsets { get; set; }` to `MonteCarloSimulation.Core/SimulationParameters.cs`, below `WithdrawalChangeScale`, with a comment: "True (only the Optimizer sets it, through WithdrawalOffsets.Apply): each change's Amount is the cumulative offset from Withdrawal, and the year spends max(0, Withdrawal + Amount)." In `MonteCarloSimulation.Core/RunSimulator.cs`, change `PlannedWithdrawal` to `year.WithdrawalChange is double amount ? (parameters.WithdrawalChangesAreOffsets ? Math.Max(0, parameters.Withdrawal + amount) : amount * parameters.WithdrawalChangeScale) : parameters.Withdrawal`, and update its comment. T002-T003 now pass.
- [ ] T005 [P] Optimizer tests first, in a new `MonteCarloSimulation.Optimizer.Tests/WithdrawalOffsetsTests.cs`: `WithdrawalOffsets.Apply` on changes `(18, −12,000)`, `(8, −12,000)`, `(23, +18,000)` gives `WithdrawalChanges` `(8, −12,000)`, `(18, −24,000)`, `(23, −6,000)` in that order and sets the switch; with no changes it leaves the template untouched; `ParametersCopy.Of` keeps `WithdrawalChangesAreOffsets` (true stays true).
- [ ] T006 Create `MonteCarloSimulation.Optimizer/WithdrawalOffsets.cs`: `public static class WithdrawalOffsets` with `public static void Apply(SimulationParameters template, IReadOnlyList<WithdrawalChange> changes)`: when `changes.Count == 0`, return; else sort by `Year`, accumulate `Amount`, set `template.WithdrawalChanges` to the cumulative list and `template.WithdrawalChangesAreOffsets = true`. Doc comment: changes are annual signed deltas from the page; they build on each other in year order (data-model.md). Copy `WithdrawalChangesAreOffsets = p.WithdrawalChangesAreOffsets` in `MonteCarloSimulation.Optimizer/ParametersCopy.cs`. Add a sentence to `PathSimulator.SetWithdrawal`'s comment: with offsets the scale is unused, each changed year spending the spend tried plus its offset. T005 passes.
- [ ] T007 [P] Web validation tests first, in a new `MonteCarloSimulation.Web.Tests/OptimalGraduatedTests.cs`: `OptimalRequest.Validate` accepts `withdrawalChanges` with negative and positive amounts; refuses 6 rows (`withdrawalChanges`), year 0 or past `MoneyArrival.LastYear` and a repeated year (`withdrawalChanges[i].year`); `RunRequest.Validate` still refuses a negative amount (`withdrawalChanges[i].amount`).
- [ ] T008 In `MonteCarloSimulation.Web/WithdrawalChangeRequest.cs`, add `bool allowNegative = false` to `Validate`; the `Amount < 0` check runs only when it's false (and a null row's message stays as today). In `MonteCarloSimulation.Web/OptimalRequest.cs`: add `public List<WithdrawalChangeRequest> WithdrawalChanges { get; set; } = [];` with a comment ("The Graduated Withdrawals tab (Plus): 0-5 changes, each an annual signed delta from its year, building on each other: WithdrawalOffsets"); call `WithdrawalChangeRequest.Validate(WithdrawalChanges, RetirementDate, Years, retirementValid && Years is > 0 and <= 100, errors, allowNegative: true)` in `Validate`; in `ToInputs`, build the template into a local, call `WithdrawalOffsets.Apply(template, WithdrawalChangeRequest.ToChanges(WithdrawalChanges))` only when `WithdrawalChanges.Count > 0`, then return the inputs. T007 passes.
- [ ] T009 [P] Node tests first, `tools/graduated-plan/graduated-plan.test.mjs` (load the script as the other `tools/*` tests load theirs): `running` sorts by year and accumulates (`−1000@8, −1000@18, +1500@23` → `−1000, −2000, −500`); `amounts(8800, …)` gives `7800, 6800, 8300` and `firstZeroYear` null; `amounts(4000, [−5000@5])` gives `0` and `firstZeroYear` 5; `totals(8800, …)` gives `[{year 8, amount 93600}, {year 18, amount 81600}, {year 23, amount 99600}]`; `totals` rounds each monthly total to whole dollars before × 12 (`amounts(8800, [−1000.40@8])` keeps cents, `totals` gives 93600); no changes → empty results.
- [ ] T010 Create `MonteCarloSimulation.Web/wwwroot/graduated-plan.js`: `window.GraduatedPlan = { running, amounts, totals }` per data-model.md ("`monthly = max(0, startMonthly + running)`", "`firstZeroYear` the first year where `startMonthly + running < 0`, or null", "`amount = monthly × 12`", the monthly rounded to whole dollars first), changes as `{ year, monthly }`, no DOM, no `t()`, exported for Node the same way `run-sort.js` is. T009 passes.

**Checkpoint**: the engine, Optimizer and API take changes; nothing visible yet.

## Phase 3: User Story 1 - Find the starting spend with planned savings later (P1) 🎯 MVP

**Goal**: a Plus visitor enters changes on the Optimizer's new tab and gets a starting spend with every change kept at its exact dollars.

**Independent test**: optimize with −$1,000 (year 8) and −$1,000 (year 18); the plan's years spend start, start − $1,000, start − $2,000; the start is ≥ the start without changes.

- [ ] T011 [P] [US1] Optimizer tests in `MonteCarloSimulation.Optimizer.Tests/WithdrawalOffsetsTests.cs`: on the Optimal defaults (`OptimalDefaults` inputs or the test file's own), `SpendingOptimizer.Optimize` with savings `(8, −12,000)`, `(18, −12,000)` applied by `WithdrawalOffsets.Apply` gives a recommended `SpendAtMidpoint` ≥ the same inputs without them, less the $100 precision; with a cost `(10, +18,000)` ≤, plus it (SC-002); running the recommended plan once through `PathSimulator.RunViaEngine` (or the engine with the recommended age, order and target) at `SpendAtMidpoint` shows each year's planned spending = `max(0, start + offset)` × inflation × fraction.
- [ ] T012 [P] [US1] Web API tests in `MonteCarloSimulation.Web.Tests/OptimalGraduatedTests.cs` (Plus via `PlusAppFactory`, `TestSpiaRates.Use` if purchases run): `POST /api/optimal` with two negative changes streams start, progress, result, done; its result's spend is ≥ the same request without changes; a request without `withdrawalChanges` gives exactly the bytes of one with `[]`.
- [ ] T013 [US1] Add the tab to `MonteCarloSimulation.Web/wwwroot/optimal.html` between Employment and Annuity: `<button type="button" role="tab" id="tab-graduated" aria-controls="panel-graduated" aria-selected="false" tabindex="-1"><span data-i18n="runner.tab.graduated">Graduated Withdrawals</span> <span class="paid-badge tab-badge" data-feature="graduated-withdrawals" data-display-only hidden></span></button>`, and `#panel-graduated` (`tab-panel field-grid one-column`) with a heading and its badge (`optimal.graduated.heading` "Withdrawal changes"), an intro (`optimal.graduated.intro`: "The Optimizer finds what you can spend at the start. Each change adds to or subtracts from it from January 1 of its year, on top of the changes before it, in today's dollars."), `#graduated-rows`, `#graduated-none` (`optimal.graduated.none`), `#graduated-add` (`data-requires="graduated-withdrawals"`, `runner.graduated.add`), and `<template id="graduated-row-template">`: a `fieldset.subgroup.graduated-row` with legend title + Remove (`runner.graduated.remove`), `graduatedChange` (`type="text" inputmode="decimal" class="money-input" pattern="-?[0-9,]*\.?[0-9]*" value="-1,000" data-size-as="-10,000" required data-requires="graduated-withdrawals"`, label `optimal.graduated.change` "Monthly change", title `optimal.graduated.changeTitle`), `graduatedDate` and `graduatedYear` as on `index.html`'s template (same keys), and `p.graduated-when`, `p.graduated-running`, `p.graduated-result` (`subgroup-hint`, `aria-live="polite"`). Load `graduated-plan.js` before `optimal.js`.
- [ ] T014 [US1] In `MonteCarloSimulation.Web/wwwroot/optimal.js`, add the tab's rows (following `app.js`'s Graduated Withdrawals code, without changing `app.js`): `MAX_WITHDRAWAL_CHANGES = 5`, `addChangeRow(values)` (clone the template, `I18n.applyStatic`, a new row's change −1,000 and year latest + 5 capped at `Inputs.lastArrivalYear`, `Inputs.initMoneyInput`, `renumberChanges`, `Paywall.applyLocks`, `Inputs.sizeInputs`, `Inputs.refreshDateFields(form, { quiet: true })`), Remove, renumbering (names `graduatedChange<i>`, `graduatedDate<i>`, `graduatedYear<i>`; title `runner.graduated.rowTitle`; `#graduated-none` and `#graduated-add` shown/hidden at 0 and 5), and `readChanges()` → `[{ year, amount: monthly × 12 }]`. In `readRequest`, add `withdrawalChanges: Paywall.can('graduated-withdrawals') ? readChanges() : []`. Check that `Inputs.formatMoneyInputLive` keeps a typed leading minus; if it doesn't, fix it in `inputs.js` without changing what it does to unsigned input.

**Checkpoint**: US1 works end to end (MVP).

## Phase 4: User Story 2 - Hand the plan to the Scenario runner (P1)

**Goal**: Run in Scenario runner fills the runner's rows with monthly totals.

**Independent test**: hand a two-change result over; the runner shows the start and both totals with their years, and runs them.

- [ ] T015 [US2] In `optimal.js`'s `simulatorHandoff`, add `withdrawalChanges: GraduatedPlan.totals(Math.round(r.spendAtMidpoint / 12), changes)` where `changes` are `lastRequest.withdrawalChanges` as `{ year, monthly: amount / 12 }`, left out when empty; document it in the hand-off comment ("the runner's rows, monthly totals × 12; missing means none").
- [ ] T016 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js`'s `applySimulatorHandoff`, replace `clearWithdrawalChanges()` and its comment with: when `#graduated-add` isn't `.locked`, `setWithdrawalChanges(h.withdrawalChanges ?? [])`, else `clearWithdrawalChanges()` ("The Optimal page's plan: its changes as the runner's monthly totals; missing in older hand-offs, meaning none"). Nothing else in `app.js` changes.
- [ ] T017 [P] [US2] In `MonteCarloSimulation.Web.Tests/PagesTests.cs`, pin that `app.js` fills the runner's rows from `h.withdrawalChanges` and that `optimal.js`'s hand-off sends `withdrawalChanges` from `GraduatedPlan.totals`.

## Phase 5: User Story 3 - Enter and check the changes (P2)

**Goal**: rows by year or date, with the age, running change and, after a result, the amount.

**Independent test**: add, edit, remove rows; check each row's lines before and after a result, and that edits hide the old amounts.

- [ ] T018 [US3] In `optimal.js`, keep each row's year and date in step and checked, as `app.js` does (copy its behaviour, `app.js` untouched): a typed whole year sets the date (`Inputs.setDate`, January 1 of the plan start's year + N), a plausible date sets the year unless the years field has focus, a date left on another day moves to January 1 on focusout, a moved plan start keeps dates and recounts years; each year's custom validity is `inputs.graduated.yearRange` (1 to `Inputs.lastArrivalYear(form)`) or `inputs.graduated.duplicate`, rerun on horizon and plan-start changes. The age line is `runner.graduated.age` (whole years on that January 1 from the birthdate; nothing without one).
- [ ] T019 [US3] In `optimal.js`, the running line under each row: `optimal.graduated.running` ("Start {change} a month", e.g. "Start − $2,000 a month", or "Same as the start" `optimal.graduated.runningZero` at 0) from `GraduatedPlan.running`, updated on every input in the rows.
- [ ] T020 [US3] In `optimal.js`, after a result (`render` with a recommendation), each row's `.graduated-result` shows `optimal.graduated.result` ("{amount} a month with the start found") from `GraduatedPlan.amounts(Math.round(r.spendAtMidpoint / 12), lastRequest's changes)`, matched by year; as soon as the rows differ from `lastRequest.withdrawalChanges` (any input, add or remove), every `.graduated-result` is emptied until the next result. A teaser (Free) shows none.

## Phase 6: User Story 4 - The card shows the whole plan (P2)

**Goal**: the card lists each change's amount, year and age, and flags a plan that reaches $0.

**Independent test**: optimize with two changes and read the card; add a large saving and see the $0 line and the message.

- [ ] T021 [US4] In `optimal.js`'s `renderCard`, under the spend line, one `<p>` per change from `GraduatedPlan.amounts`: `optimal.graduated.cardLine` ("{amount} a month from {calendarYear} (year {year}, age {age})", the age as T018's, left out of the sentence without a birthdate via `optimal.graduated.cardLineNoAge`); and when `firstZeroYear` isn't null, `<p><em>` `optimal.graduated.belowZero` ("From {calendarYear}, your changes add up to more than the starting spend, so those years spend $0.")`</em></p>`. No changes: the card is exactly as today.

## Phase 7: User Story 5 - Free visitors (P3)

**Goal**: Free sees the tab locked with the badge; the server refuses Free changes.

**Independent test**: as Free, the tab is locked; a request with changes is a 403 keyed `withdrawalChanges[0]`.

- [ ] T022 [P] [US5] Web tests in `MonteCarloSimulation.Web.Tests/OptimalGraduatedTests.cs`: a Free visitor's `/api/optimal` with one change is a 403 validation problem with `withdrawalChanges[0]` = "Graduated withdrawals are a Plus feature."; with `[]` it streams as today.
- [ ] T023 [US5] In `MonteCarloSimulation.Web/FreeTier.cs`, add `LockedWithdrawalChanges(IReadOnlyList<WithdrawalChangeRequest> rows, Access access)` and make the `RunRequest` overload call it. In `MonteCarloSimulation.Web/Program.cs`'s `/api/optimal`, add `foreach (var (key, message) in FreeTier.LockedWithdrawalChanges(request.WithdrawalChanges, access)) locked[key] = message;` after `LockedOptimizeMix`. T022 passes.
- [ ] T024 [US5] In `optimal.js`, clear the rows when the visitor's tier loses `graduated-withdrawals` (on `paywall:change` and `Paywall.ready`), as `app.js`'s `dropWhenLocked` does.

## Phase 8: Polish & cross-cutting

- [ ] T025 [P] Add every new key (`optimal.graduated.heading`, `.intro`, `.none`, `.change`, `.changeTitle`, `.running`, `.runningZero`, `.result`, `.cardLine`, `.cardLineNoAge`, `.belowZero`) to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` (script keys) with Spanish in `es.json`; run `node tools/i18n/review-sheet.mjs` to regenerate `docs/i18n-review.csv`; add `graduated-plan.js` nowhere in the i18n test's `SCRIPTS` (it calls no `t()`).
- [ ] T026 [P] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs`: the Optimal page has seven tabs (`tab-demographics`, `tab-assets`, `tab-money`, `tab-income`, `tab-employment`, `tab-graduated`, `tab-annuity`), its Graduated Withdrawals tab badge is display-only, its panel holds `graduated-add` and the row template's `graduatedChange`, `graduatedDate`, `graduatedYear` with the signed pattern, and `graduated-plan.js` loads before `optimal.js`. Check every other `PagesTests` assumption about "six tabs on the Optimal page".
- [ ] T027 Byte-for-byte checks (R8, SC-005): rerun `dotnet test MonteCarlo.sln -c Release`; confirm the Optimal default result's `SpendAtMidpoint` and the `EngineFingerprint` equal T001's.
- [ ] T028 Run time (R7, SC-004): with the local web app in Release as a Plus visitor, time `/api/optimal` on the page's defaults with and without changes `(8, −12,000)`, `(18, −12,000)`, fastest of 12 each, alternating; record both in CLAUDE.md and confirm ≤ 5% apart.
- [ ] T029 Update `CLAUDE.md`: the Optimizer section (changes as offsets, `WithdrawalOffsets.Apply`, the starting spend), the Optimal page's tab list (seven tabs, the Graduated Withdrawals tab's rows, lines and card), the hand-off's `withdrawalChanges`, the engine's withdrawal-changes paragraph (`WithdrawalChangesAreOffsets`, `max(0, Withdrawal + offset)`), `PagesTests`' tab counts, and `graduated-plan.js` among the shared scripts.
- [ ] T030 Run the full suites from Git Bash: `dotnet test MonteCarlo.sln` and `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; all pass.
- [ ] T031 Browser check (quickstart.md, steps 1-9) for the owner at gate 4.

## Dependencies

- Phase 2 blocks every story. Within it: T002-T003 → T004; T005 → T006 (needs T004); T007 → T008 (needs T006); T009 → T010.
- US1 (T011-T014) needs Phase 2. US2, US3, US4 need T013-T014. US5's server part (T022-T023) needs only Phase 2; T024 needs T014.
- Polish needs the stories it describes; T027-T030 run last.

## Parallel examples

- Phase 2: T002, T003, T005, T007 and T009 are test files that can be written together; T010 alongside T004.
- US1: T011 and T012 together, then T013 → T014.
- After US1: US3 (T018-T020), US4 (T021) and US5 (T022-T024) touch different parts of `optimal.js` or other files and can proceed in any order; US2 (T015-T017) is independent of them.

## Implementation strategy

MVP is Phase 2 + US1: the Optimizer honours exact-dollar changes from the new tab. Then US2 (hand-off) and US4 (card), which make the answer usable, then US3's row lines and US5's Free handling, then polish.
