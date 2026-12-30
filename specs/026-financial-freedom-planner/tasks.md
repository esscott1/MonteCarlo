# Tasks: Reword the site as the Financial Freedom Planner

**Input**: `specs/026-financial-freedom-planner/` (plan.md, research.md, quickstart.md, spec.md)

Wording only. Each English string is changed with its C# message, its test and its Spanish in the same step, so the page never shows the old and new words together.

## Phase 1: Baseline

- [ ] T001 Record the current English and Spanish text of every key in plan.md's table (`grep` the keys in `wwwroot/i18n/en.json` and `es.json`) so each change can be checked against the old wording.
- [ ] T002 Run `dotnet test MonteCarlo.sln -c Release`, the Node tests and `npm test` in `tests/browser/` on the untouched branch, to know the starting state.

## Phase 2: English source and the tests that pin it

- [ ] T010 [P] `wwwroot/i18n/en.json`: change every script string in plan.md's table (names, spending, confidence, life phases, retirement wording, the home page heading and paragraph, the two tile descriptions).
- [ ] T011 [P] HTML text: `splash.html` (title, heading), `optimal.html` (title, heading, survival legend, range labels, tab text), `index.html` (`runner.monthlyWithdrawal` label, `runner.tab.graduated` tab text). Do not touch HTML comments, ids, names or classes.
- [ ] T012 [P] C# messages (must match the `server.*` templates, plan.md table): `RunRequest.cs:88`, `OptimalRequest.cs:94-96`, `FreeTier.cs:84, 126-127`, `WithdrawalChangeRequest.cs:28, 43`.
- [ ] T013 Update the test assertions for the changed text: `PagesTests.cs:25-26, 81`, `OptimalEndpointTests.cs:409-410, 426`, `TierAccessTests.cs:1075-1076`, `OptimalGraduatedTests.cs:79`, `GraduatedWithdrawalsTests.cs:110`. None is removed.
- [ ] T014 Run `dotnet test MonteCarloSimulation.Web.Tests -c Release`; fix any failure caused by a missed string.

**Checkpoint**: the English page and the server agree.

## Phase 3: Spanish and the review sheet

- [ ] T020 `wwwroot/i18n/es.json`: a Spanish value for every key changed in T010–T012, with the five approved terms used exactly (Planificador de Libertad Financiera, Optimizador de gasto, Gasto mensual, Confianza, Etapas de la vida). Keep "retiro" where the key names an account's withdrawal.
- [ ] T021 `node tools/i18n/review-sheet.mjs`, then `node --test tools/i18n/i18n.test.mjs` until it passes.

## Phase 4: Documentation

- [ ] T030 [P] `README.md`: title (line 1) and the purpose paragraph (line 5), plus the Optimal page and survival range mentions in the visible sections.
- [ ] T031 [P] `.github/ISSUE_TEMPLATE/config.yml` (contact link name) and `feature-request.yml` (description).
- [ ] T032 [P] `CLAUDE.md`: product and page names and visible labels (Optimal page → Spending Optimizer; Retirement Portfolio Explorer → Financial Freedom Planner; Graduated Withdrawals → Life Phases; survival range → confidence range where it names the visible label). Internal names and code paths stay.

## Phase 5: Verification

- [ ] T040 `dotnet test MonteCarlo.sln -c Release`, then `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`.
- [ ] T041 `npm test` in `tests/browser/`. If a layout baseline moves because a label's box changed, review the diff, run `npm run test:update`, and review again before committing.
- [ ] T042 Run the text search in quickstart.md section 4. Expect only the excluded Gordon and Model Info lines.
- [ ] T043 Figures: the Optimal default result and the seeded engine tests pass unchanged (quickstart.md section 5).

## Phase 6: Commit and open the PR

- [ ] T050 Commit in logical steps, each staged by path: (1) English source and tests, (2) Spanish and review sheet, (3) docs, (4) baselines if any. Messages `#164 ...`.
- [ ] T051 Push, open the PR against `master` with the `pr-description` skill, ending `Closes #164`, and comment the PR link on the issue.
- [ ] T052 Wait for CI (`gh pr checks <pr> --watch`) and report the result. Never merge.

## Dependencies

- T001–T002 before anything else.
- T010–T013 can run in parallel where they touch different files (T010 and T011 are different files; T012 and T013 are different files).
- T014 needs T010–T013. T020 needs T010–T012. T021 needs T020.
- T040–T043 need every earlier phase.
- T050–T052 need T040–T043 to pass.
