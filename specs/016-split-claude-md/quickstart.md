# Quickstart: check the split

Run everything from Git Bash in the worktree `C:\src\MonteCarlo-140-split-claude-md` (never `C:\src\MonteCarlo`). The scripts live in the durable scratch folder `C:/src/MonteCarlo-140-scratch`, outside every repo, and are not committed; the shell tools keep no variables between calls, so the paths are written out in full (or a command starts with `S=C:/src/MonteCarlo-140-scratch;`). `C:/src/MonteCarlo-140-scratch/guide.md` is the guide snapshot taken right after T001's merge: `git show origin/master:CLAUDE.md > C:/src/MonteCarlo-140-scratch/guide.md`. Delete the folder when the worktree is removed.

## 0. The checkers fail when they should

Before trusting a pass, each checker is run once on a temporary copy with planted faults (tasks T004-T006):

- `compare.mjs`: one sentence deleted and another duplicated: missing 1, duplicated 1, non-zero exit;
- `refs.mjs`: one broken link and one broken pointer anchor: 2 failures, non-zero exit;
- `files.mjs`: one untracked stray file and one file with an LF-only line: 2 failures, non-zero exit.

## 1. Start-up context (SC-001)

`node C:/src/MonteCarlo-140-scratch/startup.mjs .` prints each file it counted with its bytes and the total:

- counted: `CLAUDE.md`; `CLAUDE.local.md` and `.claude/CLAUDE.md` if they exist; each `.claude/rules/**/*.md` whose frontmatter has no `paths:`; and every file reached by a bare `@path` import (outside code spans and fenced blocks) from any of those, recursively;
- expected: only `CLAUDE.md` is listed (no `.claude/rules/`, no local file, no imports), and the total is **at most 25,000** bytes (today's guide: 138,537). Record the number for the PR.

## 2. No sentence lost or doubled (SC-002)

`node C:/src/MonteCarlo-140-scratch/compare.mjs C:/src/MonteCarlo-140-scratch/guide.md . specs/016-split-claude-md/rewordings.md` prints:

- `missing`: guide units found fewer times in the index plus `areas/*.md` than in the guide, after trying every rewording; expected **0**;
- `duplicated`: guide units found more times than in the guide; expected **0**;
- `unused rewordings`: entries in `rewordings.md` that matched nothing; expected **0**;
- `added outside allowed sections`: units in the new files that are not guide units, outside the H1 titles, the "Rules from other areas" sections and the index's Map, Terms pointer line and "Where documentation goes"; expected **0**;
- `added headings` and `splitter mismatches`: listed for a human look (new headings are allowed; a mismatch is a guide unit whose pieces are all found but split differently).

Normalization, the same on both sides: CRLF to LF; inside the one fenced code block each non-empty trimmed line is a unit; elsewhere a heading is one unit (`#`s stripped); list markers (`- `, `* `, `1. `) and leading indentation stripped; a paragraph's lines joined, code spans protected, then split into sentences after `.`, `!` or `?` followed by whitespace; runs of whitespace collapsed to one space.

Spot check (User Story 1, scenarios 2 and 3): open the map, follow the Optimizer row to `areas/optimizer.md`, and check its "Rules from other areas" section and that its first sentence is the guide's Optimizer bullet's; open `areas/engine.md` and find the `SimulationParameters` pointer to `ParametersCopy` and `Scenario.Copy`.

## 3. Every reference resolves (SC-003)

`node C:/src/MonteCarlo-140-scratch/refs.mjs . .specify/memory/constitution.md .claude/skills/feature/SKILL.md .claude/agents/code-reviewer.md .claude/agents/code-structure-reviewer.md <any other pointing file T002 found>` checks, in `CLAUDE.md`, `areas/*.md` and the pointing files given:

- each relative Markdown link resolves from its file (a `#fragment` matches a heading's GitHub slug); external URLs are skipped;
- each pointer `` `anchor` in [file](file) `` has its anchor in that file; each `"Heading" in [file](file)` names a heading or bold lead-in there;
- each backticked `areas/*.md` or `CLAUDE.md` names an existing file;
- each map row's file exists, and each `areas/*.md` has a map row;
- each section a pointing file cites in `CLAUDE.md` (today "Standing procedure once a PR has been merged") is a heading or bold lead-in in the index;
- no bare `@` followed by a path character outside code spans and fences in the index or an area document.

Expected: 0 failures.

## 4. Nothing else changed (SC-004, FR-009)

- `dotnet test MonteCarlo.sln -c Release`: passes (if it fails with `MSB3021`/`MSB3027`, stop the stray `MonteCarloSimulation.Web` process first). Record the pass count.
- `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`: passes. Record the pass count.
- `node C:/src/MonteCarlo-140-scratch/files.mjs .`: every path in `git diff --name-only origin/master...HEAD`, `git diff --name-only`, `git diff --name-only --cached` and `git ls-files --others --exclude-standard` is `CLAUDE.md`, an `areas/*.md`, a pointing file or under `specs/016-split-claude-md/`; each new file starts without `EF BB BF` and has no LF without a CR before it; each changed file kept its first-bytes BOM state. Expected: 0 failures.
- No prices: `git grep -n -E 'Plus \(\$|Pro \(\$' -- CLAUDE.md areas` finds nothing (the tier line's two figures are gone), and `grep -n '\$[0-9]' specs/016-split-claude-md/rewordings.md` finds nothing. The other dollar figures in the area documents are model values (balances, thresholds) moved as written, not prices.
