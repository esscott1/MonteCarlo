---

description: "Tasks for graduated withdrawals (#146)"
---

# Tasks: Graduated withdrawals, the monthly withdrawal changing at later years (Plus)

**Input**: `specs/017-graduated-withdrawals/` (spec.md, plan.md, research.md R1-R8, data-model.md, contracts/, quickstart.md)

**Tests**: required (constitution III). Write each phase's tests first and see them fail before the code.

**Working rules** (CLAUDE.md):
- Work in `C:\src\MonteCarlo-146-graduated-withdrawals`.
- CRLF; keep each file's BOM state (new `.cs` files have none).
- Stage by explicit path. Commit after each phase as `#146 <what changed>`, ending with the `Co-Authored-By` line.
- Run Node tests from Git Bash.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup (baseline)

- [X] T001 Before any code change, record the baselines named in quickstart.md ("Before any code"), saving each result to the scratchpad `C:\Users\erics\AppData\Local\Temp\claude\s\886540339830\scratchpad\146-baseline\`, not the repo:
  - a seeded `MonteCarloEngine.Run` output hash (three seeds of the runner's default inputs);
  - the Optimal page's default `/api/optimal` result bytes;
  - the main set's `EngineFingerprint`;
  - the Optimal default run time (Release, fastest of 5).

  Produce the hashes with a scratch test file (for example `MonteCarloSimulation.Core.Tests/Baseline146.cs`) that is never staged or committed, and delete it after T038.

---

## Phase 2: Foundational (Core schedule, request rows, feature constant)

**Purpose**: the engine applies a schedule and the API accepts it. Every story depends on this.

- [X] T002 [P] Write failing tests in new `MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs`:
  - `RetirementTimeline.Build` sets `RetirementYear.WithdrawalChange` to null before the first change, and to the latest change's amount at or after each change's year. Use changes out of order (years 20 and 5).
  - Each year's `RunYearDetail.Withdrawal` equals the amount in force × `InflationFactor` × `Fraction` (deterministic `StdDev = 0`, plan starting July 1, 2026, so year 0 is partial; a change in year 15 applies from January 1, 2041).
  - `BridgeNeed` (through a `BridgeAware` run before 59½) sums the changed amounts.
  - With an empty list, a seeded run equals the same run before the change (the existing engine tests cover this; add one explicit check comparing against `parameters.Withdrawal`).
- [X] T003 [P] Add a case to `MonteCarloSimulation.Core.Tests/LeanRunTests.cs`: with two withdrawal changes, `RunSimulator.Survives` matches the full `Simulate` exactly (outcome and every final balance) for each order, conversion target and funding rule.
- [X] T004 Create `MonteCarloSimulation.Core/WithdrawalChange.cs`: `public sealed record WithdrawalChange(int Year, double Amount)` with `public const int MaxChanges = 5;`, plus doc comments ("Amount: annual, today's dollars"; "Year: model year, 0 = the plan's first calendar year").
- [X] T005 In `MonteCarloSimulation.Core/SimulationParameters.cs` add `public IReadOnlyList<WithdrawalChange> WithdrawalChanges { get; set; } = [];` and `internal double WithdrawalChangeScale { get; set; } = 1;`, with comments: the scale multiplies changed amounts and only the Optimizer's `PathSimulator` sets it.
- [X] T006 In `MonteCarloSimulation.Core/RetirementTimeline.cs` add `double? WithdrawalChange` to `RetirementYear`. In `Build`, set it per year to the `Amount` of the change with the largest `Year` ≤ the year's index, else null. It is computed once per build, with no allocation per simulated year.
- [X] T007 In `MonteCarloSimulation.Core/RunSimulator.cs`:
  - add `private static double PlannedWithdrawal(SimulationParameters p, RetirementYear y) => y.WithdrawalChange is double a ? a * p.WithdrawalChangeScale : p.Withdrawal;`;
  - use it for `spending` in `SimulateYear` (`PlannedWithdrawal(...) * year.InflationFactor * year.Fraction`, the same operand order as today) and in `BridgeNeed`.

  T002-T003 must now pass.
- [X] T008 [P] Copy `WithdrawalChanges` and `WithdrawalChangeScale` in `MonteCarloSimulation.Optimizer/ParametersCopy.cs`, and add the new property type's case to its test in `MonteCarloSimulation.Optimizer.Tests/OptimizerTests.cs`.
- [X] T009 [P] Copy `WithdrawalChanges` in `MonteCarloSimulation.StrategyLab/Scenario.cs` (`Scenario.Copy`), and add the new property type's case to its test in `MonteCarloSimulation.StrategyLab.Tests/StrategyLabTests.cs`.
- [X] T010 Create `MonteCarloSimulation.Web/WithdrawalChangeRequest.cs` following `MoneyArrivalRequest.cs`:
  - `int Year` and `double Amount` (annual);
  - `static IReadOnlyList<WithdrawalChange> ToChanges(List<WithdrawalChangeRequest>)`, sorted by year;
  - `static void Validate(rows, retirementDate, years, retirementValid, errors)` with exactly data-model.md's rules and keys:
    - "more than 5 rows" → `withdrawalChanges`: "At most 5 withdrawal changes.";
    - a null row → `withdrawalChanges[i]`;
    - "amount < 0" → `withdrawalChanges[i].amount`: "Must be non-negative.";
    - "year outside 1 to last year" → `withdrawalChanges[i].year`: "Must be between 1 and {last} years after the plan starts." (last = `MoneyArrival.LastYear`, checked only when the date and horizon are valid);
    - "year repeated" → `withdrawalChanges[i].year` on each repeat: "Each year can have only one withdrawal change.".
- [X] T011 In `MonteCarloSimulation.Web/RunRequest.cs` add `public List<WithdrawalChangeRequest> WithdrawalChanges { get; set; } = [];`, map it in `ToParameters()`, and call `WithdrawalChangeRequest.Validate` in `Validate`.
- [X] T012 [P] Add `public const string GraduatedWithdrawals = "graduated-withdrawals";` in `MonteCarloSimulation.Web/Features.cs` (in the features list it keeps), and add `"graduated-withdrawals"` to `Tiers:Plus:Features` and `Tiers:Pro:Features` in `MonteCarloSimulation.Web/appsettings.json`.
- [X] T013 Build and run `dotnet test MonteCarlo.sln`. Repeat T001's measurements: every hash, the Optimal default bytes and the fingerprint must match exactly, and the timing must be within noise. Commit `#146 Core: withdrawal changes, the amount in force each year`.

**Checkpoint**: the engine runs a schedule, and nothing without one has changed.

---

## Phase 3: User Story 1 - Spend less later in retirement (Priority: P1) 🎯 MVP

**Goal**: a Plus visitor adds one row on a new tab, and the run uses it from that year.

**Independent Test**: $7,500 with $6,500 in year 15. The year table plans the lower amount from 2041 (plan starting in 2026), More detail lists it, and survival is no lower than without the row.

- [X] T014 [P] [US1] Add a Core test in `MonteCarloSimulation.Core.Tests/WithdrawalChangeTests.cs` (SC-001, SC-002) using `RunSimulator.Survives` on the same 200 seeded paths (`SeededReturns`) for the owner's example household:
  - with order `TaxOptimized` and conversions off, every path that survives without a lower year-15 row also survives with it;
  - with the app's `Automatic` choice, the surviving count with the row is ≥ the count without;
  - a higher row gives ≤.
- [X] T015 [P] [US1] Add a Web test in new `MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs` (a Plus visitor via `PlusAppFactory`): `/api/run` with one row returns 200, echoes `parameters.withdrawalChanges`, and each run's year from the row's year on reports the changed amount inflated.
- [X] T016 [P] [US1] Update `MonteCarloSimulation.Web.Tests/PagesTests.cs`:
  - the runner has seven tabs (Demographics, Asset Classes, Your Money, Other Income, Employment, Graduated Withdrawals, Annuity), and the Optimal page still six;
  - the new tab carries a display-only `graduated-withdrawals` badge;
  - the panel has a visible badge spot that stays when enabled;
  - `#graduated-add` has `data-requires="graduated-withdrawals"`.
- [X] T017 [US1] In `MonteCarloSimulation.Web/wwwroot/index.html` add, between Employment and Annuity:
  - the `tab-graduated` button, with its text in a `data-i18n="runner.tab.graduated"` span plus `<span class="paid-badge tab-badge" data-feature="graduated-withdrawals" data-display-only hidden></span>`;
  - `panel-graduated` with:
    - a heading carrying a visible `paid-badge` spot;
    - a short explanation (`runner.graduated.intro`: the Monthly Withdrawal is the starting amount, and each change applies from January 1 of its year in today's dollars);
    - `#graduated-none`, `#graduated-rows` and `#graduated-add` (`data-requires="graduated-withdrawals"`);
    - `<template id="graduated-row-template">`: a `fieldset.graduated-row` with a legend, a Monthly amount money field, a Year of retirement number field (min 1) and a Remove button.

  Use `data-i18n` keys throughout and no width styles.
- [X] T018 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js` (research R6):
  - `initGraduatedWithdrawals()`, `addWithdrawalChangeRow(values)`, `renumberWithdrawalChanges()` (names `graduatedAmount{i}`/`graduatedYear{i}`, legends "Change {n}"), `readWithdrawalChanges()` (annual = monthly × 12), `setWithdrawalChanges(rows)` and `clearWithdrawalChanges()`;
  - money formatting and `Inputs.sizeInputs` for new rows;
  - add `withdrawalChanges: Paywall.can('graduated-withdrawals') ? readWithdrawalChanges() : []` to the submit payload (next to `withdrawal`, about `app.js:1433`);
  - call init at startup.
- [X] T019 [US1] In `MonteCarloSimulation.Web/wwwroot/app.js`, add a More detail line `graduatedLine(parameters)` from the echoed `parameters.withdrawalChanges`, sorted by year: each change's monthly amount in today's dollars, its year and its calendar year. Leave it out when there are none.
- [X] T020 [US1] Run the tests (T014-T016 pass) and commit `#146 Graduated Withdrawals tab: one change applies from its year`.

**Checkpoint**: US1 works for a Plus visitor.

---

## Phase 4: User Story 2 - Several changes over the plan (Priority: P1)

**Goal**: up to 5 rows in any order, checked before running.

**Independent Test**: years 5 and 20 entered in reverse order apply in their own years. A repeated year, year 0, a year past the horizon and an empty field each stop the run on the tab.

- [X] T021 [P] [US2] Add Web tests in `MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs`, each 400 keyed exactly as data-model.md:
  - six rows → `withdrawalChanges`;
  - a negative amount → `withdrawalChanges[i].amount`;
  - year 0 and a year past `MoneyArrival.LastYear` → `withdrawalChanges[i].year`;
  - a repeated year → both rows' `.year`.

  Two valid rows out of order → 200, applied by year.
- [X] T022 [US2] In `MonteCarloSimulation.Web/wwwroot/app.js`:
  - `#graduated-add` hides at `WithdrawalChange` max 5 and `#graduated-none` shows at 0;
  - Remove renumbers;
  - `updateWithdrawalChangeValidity()` sets custom validity per row: year required, 1 to `Inputs`' last-year helper (as the money rows use for `inputs.arrivalYearsMax`), no repeated year (each repeat), amount required and ≥ 0. Keys: `inputs.graduated.yearRange`, `.duplicate`, `.required`.
  - It runs on row input and on horizon or plan-start changes, so an invalid row opens the tab through `initTabs`.
- [X] T023 [US2] Run the tests and commit `#146 Several withdrawal changes, checked before running`.

---

## Phase 5: User Story 3 - Free visitors see it as a Plus feature (Priority: P2)

**Goal**: locked and badged for Free; the server refuses Free rows.

**Independent Test**: as Free, the tab is badged and Add disabled, and a request with a row is a 403 on each runner endpoint.

- [X] T024 [P] [US3] Add Web tests in `MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs`: a Free visitor's request with a row is a 403 validation problem keyed `withdrawalChanges[0]` on `/api/run`, `/api/run/optimize` and `/api/run/optimize-social-security`. The same request without rows is not refused for that reason.
- [X] T025 [US3] Add `FreeTier.LockedWithdrawalChanges(RunRequest, Access)` in `MonteCarloSimulation.Web/FreeTier.cs`, next to `LockedAnnuity`: for each row, `withdrawalChanges[i]` → "Graduated withdrawals are a Plus feature." when `!access.Can(Features.GraduatedWithdrawals)`. Call it after `LockedAnnuity` at the three call sites in `MonteCarloSimulation.Web/Program.cs`.
- [X] T026 [US3] In `MonteCarloSimulation.Web/wwwroot/app.js`, clear the rows when the visitor loses the feature (`paywall:change`), the same way as `dropWhenLocked` for annuities (`app.js:274`), and keep `#graduated-add` locked through `data-requires`.
- [X] T027 [US3] Run the tests and commit `#146 Graduated withdrawals are a Plus feature, refused for Free by the server`.

---

## Phase 6: User Story 5 - Optimize keeps the plan's shape (Priority: P2)

**Goal**: Optimize scales the starting amount and every row by one factor.

**Independent Test**: with rows, Optimize changes every amount by the same factor (within $1) and keeps the years; the following run lands near 80-85%.

- [X] T028 [P] [US5] Add tests in new `MonteCarloSimulation.Optimizer.Tests/GraduatedOptimizeTests.cs`:
  - for a template with `Withdrawal = W0` and two changes, `PathSimulator.Probe(a, path)` equals (survival and after-tax money, exactly) a direct `RunSimulator.Survives` with `Withdrawal = a` and each change's amount × (a ÷ W0), with scale 1, on several paths;
  - with `W0 = 0`, probes leave the changes as entered;
  - `SpendingOptimizer.Optimize` on a template with changes completes, and a lower later change gives a `SpendAtMidpoint` ≥ the same template without it;
  - the default Optimal result is unchanged (T013's check covers bytes).
- [X] T029 [US5] In `MonteCarloSimulation.Optimizer/PathSimulator.cs`, store the template's `Withdrawal` as `_baseWithdrawal` in the constructor (before any probe). `Probe` and `SurvivesViaEngine` set `_parameters.WithdrawalChangeScale = _baseWithdrawal > 0 ? annualWithdrawal / _baseWithdrawal : 1` next to setting `Withdrawal`. Add a comment that this is how Optimize scales a graduated plan (research R3).
- [X] T030 [P] [US5] Add a Web test in `MonteCarloSimulation.Web.Tests/GraduatedWithdrawalsTests.cs`: a Plus `/api/run/optimize` with rows streams start, progress, result and done. `/api/run/optimize-social-security` with rows answers 200.
- [X] T031 [US5] In `MonteCarloSimulation.Web/wwwroot/app.js`, in Optimize's hand-off (`kind: 'optimized'`, about `app.js:1858`):
  - when the optimized request had rows and a starting monthly amount above 0, compute `factor = new monthly ÷ that monthly`, set each row's monthly amount to `Math.round(row × factor)` keeping its year, and add `handoff.scaledPercent`, shown by the note as `runner.handoff.scaled` ("Your withdrawal changes were scaled by the same amount ({percent})");
  - with a starting amount of 0 and rows, keep the rows and use `runner.handoff.startOnly`.
- [X] T032 [US5] Run the tests and commit `#146 Optimize scales a graduated plan by one factor`.

---

## Phase 7: User Story 4 - Shared links keep the rows (Priority: P3)

**Goal**: version 4 links carry the rows; old links still open.

**Independent Test**: share two rows and reopen: the same rows. A pinned v3 link opens with none.

- [X] T033 [P] [US4] In `tools/scenario-link/scenario-link.test.mjs`:
  - keep the v1/v2/v3 pins and add a pinned version 4 link with two rows;
  - a round trip of rows;
  - v1-v3 decoding to `withdrawalChanges: []`;
  - `featuresNeeded` including `graduated-withdrawals` only with rows.
- [X] T034 [US4] In `MonteCarloSimulation.Web/wwwroot/scenario-link.js`, add version 4 (contracts/scenario-link-v4.md): `WITHDRAWAL_CHANGE_FIELDS` (monthly whole dollars, year), the count and then the rows after the job. `encode` writes 4, `decode` reads 1-4 (earlier versions give none), and `featuresNeeded` adds `graduated-withdrawals`.
- [X] T035 [US4] In `MonteCarloSimulation.Web/wwwroot/app.js`, `applyScenarioRequest` and `applySimulatorHandoff` call `setWithdrawalChanges(request.withdrawalChanges ?? [])`, skipping it when the inputs are locked (a Free visitor's run gets no rows). Run the Node tests and commit `#146 Shared links carry withdrawal changes (version 4)`.

---

## Phase 8: Polish & cross-cutting

- [X] T036 Add every new key used above (`runner.tab.graduated`, `runner.graduated.*`, `inputs.graduated.*`, the More detail line, `runner.handoff.scaled`/`.startOnly`, `server.*` templates for the new server messages, and `field.*` names for `withdrawalChanges`) to `MonteCarloSimulation.Web/wwwroot/i18n/en.json` and `es.json`. Run `node tools/i18n/review-sheet.mjs` to update `docs/i18n-review.csv`.
- [X] T037 Update `CLAUDE.md` in the same terms as the code:
  - the runner's tab list (seven tabs, Graduated Withdrawals before Annuity);
  - the engine (`WithdrawalChanges`, `RetirementYear.WithdrawalChange`, `PlannedWithdrawal`, the scale);
  - Optimize scaling;
  - shared links v4;
  - the `graduated-withdrawals` feature in Paid tiers' list;
  - `ParametersCopy`/`Scenario.Copy`;
  - `PagesTests` seven runner tabs.

  Check the README's feature list ("Free, Plus and Pro") and add the feature there if features are listed.

  If #140 (PR #143, splitting CLAUDE.md into area documents) merges first, put these edits in the matching area documents instead.
- [X] T038 Run, from Git Bash, `dotnet test MonteCarlo.sln` and `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"`; all must pass. Repeat T013's baseline comparison.
- [X] T039 Do the browser check in quickstart.md (steps 1-7), with a throwaway Plus code in `Tiers__Plus__AccessCode` only. Stop only processes started for it, by id. Fix anything found and rerun T038.
- [X] T040 Commit `#146 Translations and CLAUDE.md for graduated withdrawals`, push, and stop for the owner's gate 4 review.

---

## Dependencies & Execution Order

- Phase 1 (T001) before any code.
- Phase 2 blocks all stories.
- US1 (Phase 3) creates the tab that US2, US3, US5 and US4 extend, so run it first.
- After US1, the order is US2, US3, US5, US4. They touch `app.js` in different functions; run them in order to avoid conflicts.
- Polish last.

### Parallel opportunities

- T002/T003 (tests) together. T008/T009/T012 together after T005.
- In each story, its test tasks marked [P] run beside each other before the code.

## Implementation Strategy

MVP = Phases 1-3: one row on a Plus tab, run by the engine, bit-identical without rows. Then several rows, the Free lock, Optimize and links, each a commit. Push only at T040.
