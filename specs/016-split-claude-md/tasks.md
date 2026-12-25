---
description: "Tasks: Split CLAUDE.md into a short index plus per-area docs"
---

# Tasks: Split CLAUDE.md into a short index plus per-area docs

**Input**: `specs/016-split-claude-md/` — spec.md (approved, minimal scope), plan.md (read all of it before starting: "Content assignment", "Layout of each area document", "The index", "Pointers", "Rewordings", "Pointing files", "Verification"), research.md, quickstart.md

**Prerequisites**: work in the worktree `C:\src\MonteCarlo-140-split-claude-md` on branch `feature/140-split-claude-md` (draft PR #143), never in `C:\src\MonteCarlo`. Coding starts only after PR #142 (#138, delegated gates) and PR #141 (#139, more tab columns) have merged; T001 checks. The orchestrator reruns the decision reviewer's analyze after T001's merge; apply any fixes it hands you to these spec files before T003.

**Tests**: no new tests (docs only; no test reads `CLAUDE.md`). The move is checked by four scratchpad scripts (SC-001 to SC-004, quickstart.md), and both existing suites run to show nothing else changed. The scripts and the generator live in your scratchpad (`$S` below) and are never committed.

**Scope guard**: everything under the spec's "Out of scope" stays out. Move text as written: no rewording beyond FR-004's allowed edits, no correcting stale facts, no README, Spec Kit skill, script, template, workflow or app change except a pointing file's references to `CLAUDE.md`.

**Files**: UTF-8 with CRLF line endings in the working copy; keep each file's BOM state. As of `cfd1ed0` none of the touched files has a BOM: `CLAUDE.md`, `.specify/memory/constitution.md`, `.claude/skills/feature/SKILL.md`, `.claude/agents/code-reviewer.md`, `.claude/agents/code-structure-reviewer.md`, and the spec folder's files; T002 re-checks after the merge. Every new file (`areas/*.md`, `specs/016-split-claude-md/rewordings.md`) is UTF-8 without a BOM, CRLF. No prices or dollar costs in anything committed, `rewordings.md` included (the tier line's two price figures are deleted and never quoted). Stage by explicit path only.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 (every agent starts small and still finds everything), US2 (the pointing files still agree)

---

## Phase 1: Setup

**Purpose**: start from `master` with #138 and #139 in it, and re-derive the plan's assignment from that guide

- [ ] T001 Check the sequencing gate: `gh pr view 142 --json state,mergedAt` and `gh pr view 141 --json state,mergedAt` both show `MERGED`. If either doesn't, stop and report that coding is blocked, changing nothing. Otherwise, in `C:\src\MonteCarlo-140-split-claude-md`: `git status` (clean, on `feature/140-split-claude-md`), `git fetch origin`, `git merge origin/master` (commit the merge; this merge is the only commit before T019's stop). Then save the guide snapshot: `git show origin/master:CLAUDE.md > "$S/guide.md"` and record its byte count (`wc -c`) for the PR.
- [ ] T002 Re-derive plan.md against the merged guide and write the findings to `$S/notes.md` (they go into the PR description):
  - Outline `$S/guide.md`: every `#`/`##`/`###` heading, every Architecture bullet's bold lead-in, every bullet under "Cash-flow features layer on top of that:", and inside the `MonteCarloSimulation.Web` bullet the positions of ` **Agent pipeline** (`, ` **Translations page** (`, ` **English/Spanish** (` and the sentence `Elsewhere in this file, "the main page" means the Scenario runner.` Check each row of plan.md's "Content assignment" still finds its text exactly once. For any text #138 or #139 added, note where it goes by that table's rules (a working rule before `## Architecture`: the index; inside a moved section: with it; a new Architecture bullet: its area's document, or a new `areas/` file and map row).
  - Check each plan.md "Rewordings" Old fragment (R1-R15) still occurs exactly once in the text bound for its file; then grep the guide for further cross-references whose target will be in another file (`above`, `below`, `this file`, `see "`, `(Architecture`, quoted section names, and every relative Markdown link `](` that isn't `http`), and add each as a new R entry in your notes.
  - Check each plan.md "Pointers" anchor still occurs in the text bound for its home file; note any new cross-area rule in #138/#139's text and the pointers it needs.
  - The pointing files: `git grep -n "CLAUDE\.md" -- ':!specs' ':!docs' ':!CLAUDE.md'`. Today's four are in plan.md's "Pointing files"; list any #138 added (for example a template or the README) with the edit each needs by the same rule, and the constitution's current version.
  - BOM state of every file you will touch: `head -c3 <file> | od -An -tx1` (`ef bb bf` = BOM). If any differs from the Files line above, note it and keep that state.
  - Open PRs whose branches change `CLAUDE.md`: for each open PR, `git diff --name-only origin/master...origin/<branch> | grep -x CLAUDE.md` (today expected: #123 `feature/122-gordon-ai`, #22 `feature/change-request-status-spinner`, #25 `docs/security-demo`; check each).

---

## Phase 2: Foundational (the checking scripts)

**Purpose**: the scripts that judge the split, written and self-tested before any file moves. All in `$S`, Node.js, run from Git Bash in the worktree; specifications in plan.md "Verification" and quickstart.md.

- [ ] T003 [P] Write `$S/startup.mjs <repo>` (SC-001): print each counted file and its bytes and the total. Count the root `CLAUDE.md`; `CLAUDE.local.md` and `.claude/CLAUDE.md` if present; every `.claude/rules/**/*.md` whose leading `---` frontmatter has no `paths:` line; and recursively every file reached by a bare `@path` (an `@` at the start of a line or after whitespace, followed by a path character) outside code spans and fenced blocks in any counted file, resolved relative to the importing file, at most four hops. Exit non-zero if the total exceeds 25,000. Run it now on the worktree: it reports only `CLAUDE.md` at about the guide's size, and fails.
- [ ] T004 [P] Write `$S/compare.mjs <guide> <repo> <rewordings>` (SC-002) exactly as quickstart.md section 2 describes: the normalization (both sides the same), unit counts over the index plus `areas/*.md`, rewordings tried on missing units (parse `Old:`/`New:` lines; `…` in an `Old:` matches any run of characters not containing the character after it; an entry's heading `### Rn: <file>, ...` names the file it applies to), and the five reports (`missing`, `duplicated`, `unused rewordings`, `added outside allowed sections`, then `added headings` and `splitter mismatches` for review). The allowed new-text sections are each area document's H1 and its `## Rules from other areas` section, and in the index the `### Map` section, the list item(s) of `### Terms` and the `## Where documentation goes` section. Exit non-zero if any of the first four is non-empty. Self-test: run it with the guide against the unchanged worktree and an empty rewordings file; expect 0 missing and 0 duplicated.
- [ ] T005 [P] Write `$S/refs.mjs <repo> <pointing files...>` (SC-003) checking the six items in quickstart.md section 3 over `CLAUDE.md`, `areas/*.md` and the pointing files from T002. Pointer forms: `` `anchor` in [x](path) `` (the anchor text occurs in the target file) and `"Heading" in [x](path)` (the quoted text equals a heading's text without `#`s, or a `**bold lead-in**`'s text, in the target). GitHub slugs: lowercase, drop characters other than letters, digits, spaces and hyphens, spaces to hyphens. Exit non-zero on any failure.
- [ ] T006 [P] Write `$S/files.mjs <repo>` (SC-004, FR-009): collect `git diff --name-only origin/master...HEAD`, `git diff --name-only`, `git diff --name-only --cached` and `git ls-files --others --exclude-standard`; fail on any path that isn't `CLAUDE.md`, `areas/*.md`, a pointing file listed in `$S/notes.md`, or under `specs/016-split-claude-md/`; fail on any new file starting with `EF BB BF` or containing an LF not preceded by CR; fail on any changed file whose first-three-bytes BOM state differs from `git show origin/master:<path>`'s.

---

## Phase 3: User Story 1 - Every agent starts small and still finds everything (Priority: P1) 🎯 MVP

**Goal**: the index (goal, commands, working rules, map, terms, documentation rule) and ten area documents holding every other sentence of the guide exactly once, with pointers for the cross-area rules (FR-001 to FR-005, FR-008).

**Independent Test**: `startup.mjs` at most 25,000 bytes; `compare.mjs` 0 missing, 0 duplicated, 0 unused rewordings, 0 additions outside the allowed sections; the spot checks in quickstart.md section 2.

- [ ] T007 [US1] Create `specs/016-split-claude-md/rewordings.md` (new; UTF-8 no BOM, CRLF): a title line `# Rewordings: Split CLAUDE.md into a short index plus per-area docs`, one sentence saying every change to a guide sentence made by the move is listed here (FR-004) and that anything else moved word for word, then one entry per rewording in plan.md's form (`### Rn: <file>, "<section>"`, then `Old:`, `New:`, `Why:` lines): R1-R15 from plan.md's table plus any T002 added. The `<file>` is `CLAUDE.md` for the index or `areas/<name>.md`. For R7 write exactly `Old: Free / Plus (…) / Pro (…).` and `New: Free / Plus / Pro.` with `Why: the two tier price figures are deleted (spec, Clarifications); they are elided here because committed files carry no prices.` Never write the figures themselves.
- [ ] T008 [US1] Write the new text as fragment files in `$S/fragments/`, copied from plan.md and adjusted only for what T002 found: `index-map.md` (the plan's `### Map` section: its heading, its one-line introduction and the table; not the `## Architecture` heading or its sentence, which come from the guide and get R4 from the generator), `index-terms.md` (the `### Terms` heading and the 82.5% pointer list item; the generator inserts the moved "main page" sentence above the list item), `index-docs-rule.md` (the `## Where documentation goes` section), and for each of the ten area documents `<name>.head.md` with its H1 title from plan.md "Layout of each area document" and its `## Rules from other areas` section: one list item per plan.md "Pointers" row naming that document in its last column, in the checkable form (links between area documents are relative, e.g. `[optimizer.md](optimizer.md)`). Every area document gets at least the pointers the table gives it; `agent-pipeline.md` has none in the table, so its head is the H1 alone.
- [ ] T009 [US1] Write and run `$S/split.mjs` (research.md R7) to produce `CLAUDE.md` and `areas/engine.md`, `areas/engine-model.md`, `areas/engine-cash-flows.md`, `areas/optimizer.md`, `areas/strategy-lab.md`, `areas/web.md`, `areas/paid-tiers.md`, `areas/gordon.md`, `areas/i18n.md`, `areas/agent-pipeline.md` from `$S/guide.md`:
  - Cut the guide by plan.md's "Content assignment" table, locating each piece by its heading line, bullet lead-in (`- **<lead-in>**` at the start of a line) or the four marker strings inside the Web bullet; exit non-zero naming any marker not found exactly once. Assert coverage: the pieces, in guide order, reproduce the guide exactly apart from line breaks, blank lines and dropped `- ` list markers on former Architecture bullets.
  - Assemble the index: the kept sections, then the guide's `## Architecture` heading and its first sentence, `index-map.md`, `index-terms.md` with the moved "main page" sentence as its first paragraph, then `index-docs-rule.md`. Assemble each area document: its `<name>.head.md`, then one `## <section>` per moved section in guide order (the guide's own heading text, or the bullet's lead-in text as the heading with the bold lead-in kept at the start of the text; `engine-cash-flows.md` uses `## Cash-flow features (`RunSimulator`)`), then the text. The Web bullet's trailing sentences (today "`PagesTests` pins this layout ..." and "The frontend never touches ...") go at the end of `web.md`'s `MonteCarloSimulation.Web` section; `A run "fails" the instant ...` goes at the end of `engine-model.md`.
  - Insert the paragraph breaks plan.md lists (a blank line before each named bold lead-in, only where `. ` or `). ` precedes it); warn and skip any that no longer begins a sentence.
  - Apply each `rewordings.md` entry in its file: the `Old` (with `…` as the wildcard) must match exactly once there, else exit non-zero.
  - Write every output as UTF-8 without a BOM with CRLF line endings, ending with one CRLF.
  Then confirm: no H1 title equals a guide heading; no bare `@path` anywhere in the outputs.
- [ ] T010 [US1] Run `node "$S/startup.mjs" .` (at most 25,000; record the total and the index's size) and `node "$S/compare.mjs" "$S/guide.md" . specs/016-split-claude-md/rewordings.md` (0 missing, 0 duplicated, 0 unused rewordings, 0 additions outside allowed sections). Read the `added headings` and `splitter mismatches` lists and resolve each mismatch by eye. Fix any failure in the generator, the fragments or `rewordings.md` (never by hand-editing the outputs) and rerun T009 and T010 until clean. Then do quickstart.md section 2's spot checks (the Optimizer row leads to `areas/optimizer.md`, whose first moved sentence is the guide's Optimizer bullet's; `areas/engine.md` has the `SimulationParameters` pointer to `ParametersCopy` and `Scenario.Copy`) and read the whole index once for flow.

**Checkpoint**: the split exists and is complete; the pointing files still say only `CLAUDE.md`.

---

## Phase 4: User Story 2 - The files that point at the guide still agree (Priority: P2)

**Goal**: every pointing file's references to `CLAUDE.md` land on the right content, the constitution covers the area documents with its version raised by PATCH (FR-006, FR-007).

**Independent Test**: `refs.mjs` 0 failures; the constitution's preamble, agreement rule and any precedence rule name the area documents; the index says where a new feature's documentation goes.

Edit each file with only the change described (plan.md "Pointing files"); keep its BOM state (none today) and CRLF; after editing, `file <path>` still reports CRLF line terminators.

- [ ] T011 [P] [US2] In `.specify/memory/constitution.md` (no BOM): reword the preamble so `CLAUDE.md` at the repo root, an index, and the area documents under `areas/` that its map lists are the detailed guide, and a plan reads the index and the documents for the areas it touches before choosing an approach (keep the surrounding wording #138 left); change the Governance agreement rule to "This constitution and `CLAUDE.md` with its area documents must agree"; where #138's precedence rule lists `CLAUDE.md`, make it "`CLAUDE.md` and its area documents". Raise the version by PATCH from its current value (e.g. 3.0.0 to 3.0.1) and set Last Amended to today's date. Change nothing else, including the `docs/` bullet.
- [ ] T012 [P] [US2] In `.claude/skills/feature/SKILL.md` (no BOM): change "Follow `CLAUDE.md`: CRLF in the working copy, ..." to "Follow `CLAUDE.md` and, for the area you change, the area documents its map lists: CRLF in the working copy, ..." (rest of the line unchanged). Leave the merged-PR cleanup reference ("Standing procedure once a PR has been merged") as it is: that section stays in the index. If #138 added a precedence rule naming `CLAUDE.md`, make it "`CLAUDE.md` and its area documents". Nothing else.
- [ ] T013 [P] [US2] In `.claude/agents/code-reviewer.md` (no BOM): in "What to look for" item 1, "(`CLAUDE.md`, etc.)" becomes "(`CLAUDE.md` and the area documents its map lists, etc.)"; in Process step 3, "(`CLAUDE.md`, etc.)" becomes the same, and add after it, in the same sentence or one short sentence, that in this repo the intentional quirks are in `areas/engine.md` ("Intentional quirks — not bugs"). Nothing else.
- [ ] T014 [P] [US2] In `.claude/agents/code-structure-reviewer.md` (no BOM): in item 1, "look for `CLAUDE.md`, `README.md`, ..." becomes "look for `CLAUDE.md` (and the area documents its map lists), `README.md`, ..."; in Process step 1, "(`CLAUDE.md`, `README.md`, etc.)" becomes "(`CLAUDE.md` and the area documents its map lists, `README.md`, etc.)". Nothing else.
- [ ] T015 [P] [US2] For each other pointing file T002 listed (if none, mark this task done with "none"): change only its references to `CLAUDE.md`, naming the new home where the content it cites left the index and extending a general "follow `CLAUDE.md`" to the area documents; keep its BOM state and CRLF.
- [ ] T016 [US2] Run `node "$S/refs.mjs" . .specify/memory/constitution.md .claude/skills/feature/SKILL.md .claude/agents/code-reviewer.md .claude/agents/code-structure-reviewer.md <T015's files>`: 0 failures (fix and rerun otherwise). Then read the index's "Where documentation goes" and confirm it answers where a new feature's documentation goes and that area documents are committed while `docs/` stays local (FR-008).

**Checkpoint**: both stories done; the rest is the full checks and the hand-off.

---

## Phase 5: Polish & Cross-Cutting Concerns

- [ ] T017 [P] Run `dotnet test MonteCarlo.sln -c Release` (if the build fails with `MSB3021`/`MSB3027`, stop the stray `MonteCarloSimulation.Web` process first) and, from Git Bash in the worktree, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Both pass with no failures; record the pass counts. A failure here means something outside the docs changed: find and undo it.
- [ ] T018 [P] Run `node "$S/files.mjs" .` (0 failures) and the price checks from quickstart.md section 4: `git grep -n -E 'Plus \(\$|Pro \(\$' -- CLAUDE.md areas` and `grep -n '\$[0-9]' specs/016-split-claude-md/rewordings.md` both find nothing. Confirm no `.gitignore` change and no `.claude/rules/`, `CLAUDE.local.md`, `.claude/CLAUDE.md` or `AGENTS.md` was created. Tick T001-T018 `[X]` in `specs/016-split-claude-md/tasks.md`.
- [ ] T019 Rerun `startup.mjs`, `compare.mjs` and `refs.mjs` on the final working copy and collect the evidence for the PR in `$S/evidence.md`: the guide's bytes (T001) and the start-up context's (SC-001) with the percentage cut; the compare counts (SC-002: missing, duplicated, unused rewordings, additions outside allowed sections, the number of rewordings listed); the reference check's failures (SC-003); the two suites' pass counts and `files.mjs`'s result (SC-004); the size of each area document; the new text from #138/#139 and where it went, and any pointer or rewording added beyond plan.md (from `$S/notes.md`); the pointing-file edits; the open PRs whose branches edit `CLAUDE.md` (T002). **Then stop and report that evidence, with `git status` and `git diff --stat`, without committing or pushing: the Architect reviews the local diff first. T020 runs only after that review, with any fixes it asks for (rerun T010, T016, T017 and T018 after fixes).**
- [ ] T020 After the Architect's review (and any fixes it asked for), tick T019-T020 `[X]`, then stage by path only: `git add CLAUDE.md areas .specify/memory/constitution.md .claude/skills/feature/SKILL.md .claude/agents/code-reviewer.md .claude/agents/code-structure-reviewer.md specs/016-split-claude-md` plus each file T015 changed. Check `git diff --cached --name-only` lists nothing else. Commit as "#140 Split CLAUDE.md into a short index plus per-area docs", a blank line, `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and push with `timeout 90 git push` to `feature/140-split-claude-md`. Then write draft PR #143's description with the repo's `pr-description` skill: what changed (the index, the ten area documents and what each covers, the pointers, the pointing-file edits, the constitution's new version); the evidence from `$S/evidence.md`; a link to the rewordings, `https://github.com/esscott1/MonteCarlo/blob/feature/140-split-claude-md/specs/016-split-claude-md/rewordings.md`; the open PRs whose branches edit the old `CLAUDE.md` and will need to move their edits into the area documents when they rebase (no action taken on them); the owner choices from plan.md; no prices or dollar costs. Keep `Closes #140` and end with the line `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. `gh pr edit` fails in this repo: write the body to `$S/pr-body.md` and run `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/143 -F body=@"$S/pr-body.md"`. Wait for CI (`gh pr checks 143 --watch`) to pass and report the result. Keep the PR a draft: don't mark it ready, approve or merge it.

---

## Dependencies & Execution Order

- **Setup**: T001 (gate and merge), then T002 (re-derive).
- **Foundational**: T003, T004, T005, T006 after T002, in parallel (four scripts); T004's self-test before Phase 3.
- **US1**: T007 and T008 after T002 (in parallel: different files); T009 after T007 and T008; T010 after T009 (loop T009-T010 until clean).
- **US2**: T011-T015 after T010 (they point at the finished layout), in parallel (different files); T016 after them.
- **Polish**: T017 and T018 after T016, in parallel; T019 after both, then the stop for the Architect's review; T020 last.

### Parallel example

```text
After T002:   T003 startup.mjs | T004 compare.mjs | T005 refs.mjs | T006 files.mjs | T007 rewordings.md | T008 fragments
After T010:   T011 constitution | T012 SKILL.md | T013 code-reviewer.md | T014 code-structure-reviewer.md | T015 others
After T016:   T017 test suites | T018 files and price checks
```

## Implementation Strategy

US1 is the MVP: once T010 is clean, the start-up context is cut and no guidance is lost. US2 then makes the governance and agent files point at the new layout. The work ships as one commit on the existing draft PR #143 after the Architect's review of the local diff; the PR stays a draft for the owner's gate 4.
