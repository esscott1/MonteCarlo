# Research: The /uat skill, its two tester agents and the UAT personas

No unknowns remained after clarification. These are the choices the plan rests on, each checked against the repository on 2027-01-01.

## Where the persona check lives

- **Decision**: `tools/uat-personas/uat-personas.test.mjs`.
- **Rationale**: The `scripts` group of `.github/workflows/tests.yml` runs `node --test ".github/scripts/*.test.mjs" "tools/*/*.test.mjs"`, and lists both globs first so a missing set fails. A test at that path runs on every pull request and deploy with no workflow change. `tools/inputs-file/inputs-file.test.mjs` already loads `wwwroot/inputs-file.js` in a `node:vm` context; the check does the same.
- **Alternatives considered**: A test beside the personas in `tests/uat/` (needs a new glob in `tests.yml`, and the spec wants nothing under `tests/uat/` run by accident); a browser test in `tests/browser/flows/` (slower, and the browser suite is meant to stay exactly as it is); more cases in `inputs-file.test.mjs` (mixes the format's own examples with the personas, and a persona failure would read as a format failure).

## Do the drafts already pass?

- **Decision**: Yes; no persona needs a fix.
- **Rationale**: Run against the drafts with the worktree's `inputs-file.js`: `01` to `10` open as Scenario runner files, `11` as a Spending Optimizer file, `x1` is `notInputs`, `x2` `damaged`, `x3` `newer`.
- **Alternatives considered**: None.

## Do the existing checks see `tests/uat/`?

- **Decision**: No, and nothing needs excluding.
- **Rationale**: The script tests' globs reach only `.github/scripts/` and one level under `tools/`. The browser suite's `testDir` is `flows` inside `tests/browser/`. `dotnet test` reads no JSON outside its projects. The persona check is the only reader, on purpose.
- **Alternatives considered**: An ignore entry or a guard test for the browser suite: nothing to guard against today; the before-and-after test counts (SC-004) show it.

## Line endings

- **Decision**: Copy the drafts as they are (LF in the working copy) and let git store them as it stores every text file here.
- **Rationale**: `core.autocrlf=true`: the repository holds LF, a fresh checkout on Windows gets CRLF, on Linux LF. `InputsFile.parse` trims and parses JSON, so either ending opens the same, and `x2-damaged` stays cut short either way. The comparison with the drafts ignores line endings.
- **Alternatives considered**: A `.gitattributes` rule for the personas: not needed, and it would be the repository's first.

## The browser tool

- **Decision**: No change to the tracked `.mcp.json` (the owner's answer).
- **Rationale**: The skill names the one line that adds the Playwright MCP server and stops without it; `tester` can still run the automated tests.
- **Alternatives considered**: A Playwright entry in `.mcp.json`: every session in the repository would start a browser server, whether or not it tests anything.

## What `CLAUDE.md` and the README say

- **Decision**: `CLAUDE.md` describes the tooling where it describes the tests, and ties the personas to the saved inputs file version in the Saved inputs paragraph. The README gets a short mention beside its existing notes on skills, linking `.claude/skills/uat/SKILL.md`.
- **Rationale**: Each fact has one home (the skill and the agents), and the guidance points to it, so the three can't drift far.
- **Alternatives considered**: Repeating the agents' rules in `CLAUDE.md`: two copies to keep in step.
