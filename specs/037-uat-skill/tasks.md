# Tasks: The /uat skill, its two tester agents and the UAT personas

**Input**: Design documents from `/specs/037-uat-skill/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: included. The constitution (III) requires new behaviour to come with a test, and the spec asks for the persona check (FR-007).

**Paths**: Work in the worktree `C:\src\MonteCarlo-194-uat-skill`. `MAIN` = `C:\src\MonteCarlo`, the shared main folder, where the drafts are untracked: **read only** until the pull request has merged. No application code, workflow or `.mcp.json` changes. Node commands run from Git Bash.

## Phase 1: Setup

- [X] T001 Record the counts on `origin/master`, for T011: the number of tests `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` runs, and the total `npx playwright test --list` reports in `tests/browser/` (`npm ci` there first if the packages are missing)

## Phase 2: Foundational

None: the stories share no code.

## Phase 3: User Story 1 - Acceptance testing from any worktree (P1)

**Goal**: the skill, both agents and the persona folder are in the branch, as drafted.

**Independent Test**: `git ls-files .claude/skills/uat .claude/agents/game-uat.md .claude/agents/tester.md tests/uat` lists 18 files, each the same as its draft.

- [X] T002 [P] [US1] Copy `MAIN/.claude/skills/uat/SKILL.md` to `.claude/skills/uat/SKILL.md`
- [X] T003 [P] [US1] Copy `MAIN/.claude/agents/game-uat.md` and `MAIN/.claude/agents/tester.md` to `.claude/agents/`
- [X] T004 [P] [US1] Copy `MAIN/tests/uat/personas/` (the README, `01` to `11`, `x1` to `x3`: 15 files) to `tests/uat/personas/`
- [X] T005 [US1] Compare each of the 18 copies with its draft (`git diff --no-index --ignore-cr-at-eol`, quickstart step 1): no difference. Check `.gitignore` ignores none of them (`git status --short` shows all 18) and that no `docs/uat/` file is among them
- [X] T006 [US1] Search the 18 files for anything that mustn't be committed (FR-010): an access code, a secret, a real person's details, a price. The personas' balances and spending are a made-up household's figures, which is what a saved inputs file holds

**Checkpoint**: the files are staged by path and match the drafts.

## Phase 4: User Story 2 - The personas keep opening as intended (P1)

**Goal**: a check on every pull request fails, naming the file, when a persona or refused file stops behaving as intended.

**Independent Test**: `node --test "tools/uat-personas/*.test.mjs"` passes; with one persona cut short it fails naming that file.

- [X] T007 [US2] Write `tools/uat-personas/uat-personas.test.mjs` to [contracts/persona-check.md](contracts/persona-check.md): load `MonteCarloSimulation.Web/wwwroot/inputs-file.js` in a `node:vm` context as `tools/inputs-file/inputs-file.test.mjs` does; one test per persona (`01` to `10` open with `file.page` `runner`, `11` with `optimizer`); one per refused file (`x1` `notInputs`, `x2` `damaged`, `x3` `newer`); one that the folder's `.json` files are exactly `01-` to `11-` and `x1-` to `x3-`; one that the README table's first column and the folder's files agree both ways. Each failure's message names the file. A header comment says what it checks and that `ci.yml` runs it. No BOM
- [X] T008 [US2] Run it: every test passes, in under 5 seconds (SC-005). Then prove it fails as it should, restoring the folder after each (`git checkout -- tests/uat/personas` once the files are committed, or copy again from `MAIN`): cut `04-comfortable-couple.json` short; set `x3-newer-version.json`'s version to 3; delete `09-all-stocks.json`; remove a row from the README's table. Each run names the file (SC-003)

**Checkpoint**: the check passes on the drafts and fails, by name, on each of the four breaks.

## Phase 5: User Story 3 - The existing checks are undisturbed (P2)

**Goal**: nothing else runs or reads `tests/uat/`, and every test set passes.

**Independent Test**: the counts of T001 against the branch's.

- [X] T009 [US3] Run `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"`: all pass, and the count is T001's plus the persona check's tests only
- [X] T010 [US3] In `tests/browser/`, `npx playwright test --list`: the same total as T001. Search `tests/browser/` and the .NET test projects for `tests/uat` or `uat/personas`: no match
- [X] T011 [US3] Run the full set before the PR: `dotnet test MonteCarlo.sln`, the Node tests (T009) and `npm test` in `tests/browser/`. Report each group's result

**Checkpoint**: three test sets pass; the only new tests are the persona check's.

## Phase 6: User Story 4 - Someone new can find the tooling (P3)

**Goal**: `CLAUDE.md` and the README say the tooling exists and point to it.

**Independent Test**: from either document alone, say how to start each of the three runs and where the report goes.

- [X] T012 [P] [US4] `CLAUDE.md`: where it describes the tests, add the acceptance-testing paragraph: `/uat game`, `/uat pages` (or `tests`) and `/uat all`, and that `/uat` alone asks; the `game-uat` agent (plays "Play the game" with the personas; bugs, player feedback, parity gaps) and the `tester` agent (every automated test, then the pages by hand); both change nothing and file nothing; they need a browser tool in the session (the Playwright MCP server, each machine's own) and the Plus code from the owner; `tests/uat/personas/` and its check `tools/uat-personas/uat-personas.test.mjs`; reports go to `docs/uat/`, which stays local. In the Saved inputs paragraph, after "A new or changed input needs a new file version", add that the personas then gain the input. Keep the file's CRLF
- [X] T013 [P] [US4] `README.md`: a short mention beside its notes on skills, naming `/uat`, the two agents and the personas, and linking `.claude/skills/uat/SKILL.md`. Keep the file's line endings and BOM state
- [X] T014 [US4] Consistency pass (story 4, scenario 3): the words, the agents' names, the folders, the ports (5091 by hand, 5291 for the browser suite) and the "issue #n"/"PR #n" rule agree across the skill, both agents, the persona README, `CLAUDE.md` and the README; the constitution needs no change. Edit a draft only if they contradict, and list each such edit for the PR description (FR-002)

**Checkpoint**: both documents answer the independent test.

## Phase 7: Polish

- [X] T015 Walk [quickstart.md](quickstart.md) steps 1, 2, 3, 5 and 6; step 4 (the skill by hand) is the owner's to try in a session started in the worktree
- [X] T016 Just before the PR: compare the drafts in `MAIN` with the committed copies again (T005's command). Show the owner any difference; none is resolved without them
- [ ] T017 After the owner says the PR merged, and with their OK (FR-012): compare `MAIN`'s 18 untracked drafts with `origin/master`'s copies, list them, remove them from `MAIN`, then fast-forward `master` there. Not part of the branch

## Dependencies

- T002 to T004 are independent of each other; T005 and T006 need all three.
- T007 needs T004 (the files it reads); T008 needs T007.
- T009 and T010 need T001 and T007; T011 needs everything before Phase 6 (and is run again if T012 to T014 change a draft).
- T012 and T013 are independent; T014 needs both and T002 to T004.
- T016 is last before the PR; T017 is after the merge.

## Requirement coverage

| Requirement | Tasks |
|---|---|
| FR-001, FR-002 | T002 to T005, T014, T016 |
| FR-003, FR-004, FR-005 | T002, T003 (the drafts' own text), T014, T015 |
| FR-006, FR-007 | T007, T008 |
| FR-008 | T001, T009, T010 |
| FR-009 | T012, T013, T014 |
| FR-010 | T006 |
| FR-011 | T011, and the PR check at gate 4 |
| FR-012 | T017 |
