# Tasks: Remove the annuity the Optimizer added, to re-run it from a clean start

**Input**: spec.md and plan.md in `specs/012-remove-bought-annuity/` (cut back to a Remove button on the Optimal page, 2026-12-18)

**Tests**: PagesTests and the i18n test where they can exist; the rest is the manual check in quickstart.md.

- [X] T001 Merge master into the branch (done in 5a8dc58)
- [ ] T002 Add the Remove button after `#annuity-status` in MonteCarloSimulation.Web/wwwroot/optimal.html (plan.md, Design 1)
- [ ] T003 Add `optimal.annuity.remove` and `optimal.annuity.removed` to MonteCarloSimulation.Web/wwwroot/i18n/en.json and es.json
- [ ] T004 In MonteCarloSimulation.Web/wwwroot/optimal.js: the `removed` flag, the Remove handler and showing it in `renderPurchaseNotes` (plan.md, Design 2 and 3)
- [ ] T005 Pin the button's markup (hidden by default, `type="button"`, its `data-i18n` key, inside the Annuity tab) in MonteCarloSimulation.Web.Tests/PagesTests.cs, without pinning its English text
- [ ] T006 Add one sentence on Remove to the Optimal page's "Re-running starts over" passage in CLAUDE.md
- [ ] T007 Run `node tools/i18n/review-sheet.mjs` and include docs/i18n-review.csv
- [ ] T008 Run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`; all pass
- [ ] T009 Do every step of quickstart.md in the browser
- [ ] T010 Commit "#134 The Optimal page can remove the annuity the Optimizer added", push, open the PR to master ending "Closes #134", and wait for CI
