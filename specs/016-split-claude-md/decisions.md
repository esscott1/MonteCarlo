# Decisions: Split CLAUDE.md into a short index plus per-area docs

**Issue**: #140

**Written by**: the decision reviewer (agent 4), 2026-12-25, after `/speckit-analyze` on spec.md, plan.md and tasks.md as of `66314ee`.

Sources: analyze's open decisions, the plan's "Choices the owner may want to weigh in on", and the candidates the Architect agreed with. Coding waits for #138 and #139 to merge (T001); a second analyze runs after T002, before T003, and may update this list.

## A: needs the owner before coding

None. Every open choice has a sensible default within the approved spec, and none touches scope, security, money or a constitution choice without a default.

## B: default taken; the owner answers only to override

1. **Where the area documents live.** Default: a new root folder, `areas/`. Reason: visible on GitHub next to the code, not confused with the local `docs/`, and loaded by no Claude Code mechanism (research.md R1, R2).
2. **Auto-loading area documents.** Default: none for now, no path-scoped `.claude/rules/` files. Reason: they trigger only on Read/Write/Edit, and one bad frontmatter line silently loads a whole document at every start (research.md R1).
3. **The engine's documentation.** Default: three documents (`engine.md`, `engine-model.md`, `engine-cash-flows.md`). Reason: the engine text is the largest; split along the guide's own headings, no engine read is much over 20 KB (research.md R3).
4. **The number of area documents.** Default: ten, the issue's seven areas plus the engine split and `agent-pipeline.md`. Reason: the agent pipeline and Translations text is its own area, which the index's Spec Kit section already points to (research.md R3).
5. **The intentional quirks.** Default: they move to `areas/engine.md`, and the code reviewer agent is told they are there. Reason: they describe engine behaviour; keeping them in the index costs start-up bytes on every task.
6. **The test-project paragraph.** Default: it stays in the index, inside Commands. Reason: it says which tests guard what for every task and keeps "Commands stays whole" a simple rule; the size limit allows it (research.md R4).
7. **The build and check scripts.** Default: kept out of the repo, in the durable scratch folder `C:/src/MonteCarlo-140-scratch`, deleted when the worktree is removed. Reason: they serve only this move, and a lasting check is out of scope.
8. **Rewording R16** (#138's "Committed files (this one, ...)" sentence). Default: written now as a placeholder that T002 confirms, adjusts or drops against the merged text. Reason: the sentence is on #138's branch, not yet on `master`.
9. **Pointer P6's scope.** Default: widened to "JavaScript copies of Core rules" (the COLA constants, the last arrival year, 59½, the Social Security shape). Reason: each is a page-side copy that must change with Core, so one pointer covers them all.
10. **The constitution's version.** Default: a PATCH bump from `master`'s version at coding time (for example 3.0.0 to 3.0.1 if #138 lands as planned), Last Amended the date of the edit. Reason: the change rewords how it refers to `CLAUDE.md` and adds, removes or redefines no principle (spec, Clarifications).

## C: for later

1. Path-scoped `.claude/rules/` stubs pointing to the area documents, if agents are seen missing them.
2. A CI check that keeps the index under its size limit and its map links resolving.
3. Moving the open branches that edit the old `CLAUDE.md` (PRs #123, #22, #25) onto the area documents when they rebase; the PR description names them, no action in this feature.
4. The prices still in the README, `appsettings.json` and tests.
5. `@`-importing the constitution into the index, so its principles load at start-up (it would add its bytes to the start-up context).
6. "`docs/` stays local" is inexact: four `docs/` files are already tracked besides `docs/i18n-review.csv`; a later wording fix to the guide and the constitution.
7. If #138's decision-list template lands first, the coding-start analyze may reshape this file to it.
