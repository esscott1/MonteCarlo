# Implementation Plan: The /uat skill, its two tester agents and the UAT personas

**Branch**: `feature/194-uat-skill` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/037-uat-skill/spec.md`

## Summary

Bring the owner's drafted acceptance-testing tooling onto `master`: the `/uat` skill, the `game-uat` and `tester` agents and the persona folder, copied unchanged from the shared main folder. Add one Node test, with the repository's other script tests, that opens every persona with the app's own saved inputs reader and checks the folder against its README, and describe the tooling in `CLAUDE.md` and the README. No application code, page, workflow or shared tool configuration changes.

## Technical Context

**Language/Version**: Markdown (the skill, the agents, the docs), JSON (the personas), JavaScript ES modules on Node's built-in test runner (the persona check), as the other `tools/*/*.test.mjs` tests

**Primary Dependencies**: None added. The check loads `MonteCarloSimulation.Web/wwwroot/inputs-file.js` in a `node:vm` context, as `tools/inputs-file/inputs-file.test.mjs` does

**Storage**: Files in the repository only

**Testing**: `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"` (the `scripts` group of `.github/workflows/tests.yml`), which picks the new test up by its path; the .NET and browser groups run unchanged

**Target Platform**: The owner's Windows machine and the Linux CI runners

**Project Type**: Repository tooling and documentation

**Performance Goals**: The persona check adds under 5 seconds to the script tests (SC-005); it reads 15 small files

**Constraints**: The committed files are the drafts, unchanged apart from line endings git normalizes; the originals in `C:\src\MonteCarlo` are not touched before the merge; nothing under `tests/uat/` is run or read by the browser suite; no `.mcp.json` change; no access code in any committed file

**Scale/Scope**: 18 copied files, 1 new test file, 2 edited documents

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Verdict |
|---|---|
| I. The goal decides | Not touched: no model choice changes. |
| II. One engine | Not touched: no financial math. The check reuses the app's own `InputsFile.parse` and copies none of its rules. |
| III. Tested before it ships | The new behaviour (the personas stay openable) comes with a test that pins it. The agents are told, in their own text, that browser checks live in `tests/browser/flows/` and that they write no one-off scripts. All three test sets run before the PR. |
| IV. English and Spanish | Not touched: no visible string. |
| V. Paid features in one place | Not touched. The agents enter a Plus code on `/access.html` like any visitor; the code is given in the session and never written to a file. |
| Records | No secrets, personal data or prices: the personas are made-up households, and a task searches the committed files. `docs/uat/` reports stay local. |
| Workflow | Feature branch, own worktree, a PR the owner merges. `CLAUDE.md` gains the tooling's description; the constitution needs no amendment, since no rule changes. |

No violations. Re-checked after Phase 1: unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/037-uat-skill/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── persona-check.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
.claude/
├── skills/uat/SKILL.md            # copied from the draft
└── agents/
    ├── game-uat.md                # copied from the draft
    └── tester.md                  # copied from the draft

tests/uat/personas/                # copied from the drafts
├── README.md
├── 01-page-defaults.json … 11-optimizer-file.json
└── x1-not-an-inputs-file.json, x2-damaged.json, x3-newer-version.json

tools/uat-personas/
└── uat-personas.test.mjs          # new: the persona check

CLAUDE.md                          # edited: the tooling's description
README.md                          # edited: a short mention, pointing to the skill
```

**Structure Decision**: The copied files keep the paths the drafts already use, which the skill, the agents and the README refer to. The check goes under `tools/`, where every other script test of a `wwwroot` module lives, so the `scripts` group's existing glob and its "a group that finds no tests fails" listing cover it with no workflow change. Nothing is added under `tests/browser/`.

## Approach

1. **Copy, then prove the copy.** Copy the 18 files from `C:\src\MonteCarlo` into the worktree and compare each with its original (`git diff --no-index`, line endings ignored). The originals are only read.
2. **The persona check** ([contracts/persona-check.md](contracts/persona-check.md)): one test per file, so a failure names the file; plus the README's table against the folder both ways, and the expected set itself (eleven personas, three refused files), so a deleted file fails too.
3. **Undisturbed checks.** Record the script tests' and the browser suite's test counts on `master` and on the branch; the only difference allowed is the persona check's own tests (SC-004).
4. **Docs.** `CLAUDE.md`: a short paragraph where it describes the tests, and the Saved inputs rule ("a new or changed input needs a new file version") gains the personas. README: a mention beside the other skills, linking the skill file.
5. **Consistency pass** (story 4, scenario 3): the words, agent names, folders and ports in the skill, the agents, the persona README, `CLAUDE.md` and the README agree. A draft is edited only if this or a check needs it, and each such edit is listed for the PR description (FR-002).
6. **Before the PR:** compare the drafts with the committed copies once more, in case a draft changed meanwhile, and show the owner any difference. After the merge, with the owner's OK, remove the main folder's untracked originals (FR-012); that step is outside this branch.

## Complexity Tracking

No violations to justify.
