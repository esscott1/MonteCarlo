---
description: "Tasks: The agent team's delegated gates, team mode and templates"
---

# Tasks: The agent team's delegated gates, team mode and templates

**Input**: `specs/014-team-gates/` — spec.md (approved, minimal scope), plan.md (read its "Decisions" and "Design" sections before starting: Design gives the exact wording), research.md, quickstart.md

**Prerequisites**: work in the worktree `C:\src\MonteCarlo-138-team-gates` on branch `feature/138-team-gates` (draft PR #142), never in `C:\src\MonteCarlo`

**Gate 3**: Approved by the decision reviewer (agent 4) under the owner's team-mode authorization of 2026-12-24 (https://github.com/esscott1/MonteCarlo/issues/138#issuecomment-8051032141), with no group A decision open.

**Tests**: no new automated test (process documents only, no behaviour to pin). Verification is the consistency check and quickstart steps in T011 and both full test suites in T012 (SC-003).

**Scope guard**: everything under the spec's "Out of scope" stays out: no small lane, no reordering of stages, no coordinator checklist, no BOM-listing script, no change to the app, tests, workflows, the stock `.specify/templates/*.md` or any `.claude/skills/speckit-*` skill. Don't edit CLAUDE.md beyond its Spec Kit passage (#140 will restructure it later).

**Files**: UTF-8 with CRLF line endings in the working copy; keep each file's BOM state. Checked: `.specify/memory/constitution.md`, `.claude/skills/feature/SKILL.md`, `.claude/skills/pr-description/SKILL.md`, `.specify/templates/tasks-template.md`, `CLAUDE.md` and `README.md` all have **no BOM**, and the three new files get none. The Edit tool keeps a file's CRLF; a file you create with the Write tool comes out LF, so convert each new file afterwards from Git Bash with `perl -pi -e 's/\r?\n/\r\n/' <file>` and check `file <file>` says "with CRLF line terminators". Don't use `sed -i` (it writes LF). No prices or dollar costs in anything committed.

**Precedence**: the committed files (CLAUDE.md, the constitution, the skills, the templates, this feature's spec, plan and tasks) win over any brief; if a brief contradicts one, follow the file and report the conflict.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: the user story the task serves (US1 team mode, US2 templates)

---

## Phase 1: Setup

**Purpose**: start from current master

- [X] T001 In `C:\src\MonteCarlo-138-team-gates`, run `git status` (clean, on `feature/138-team-gates`), `git fetch origin`, and if `git rev-list --count HEAD..origin/master` is above 0, `git merge origin/master` (commit the merge). Confirm the BOM states named under **Files** with `head -c3 <file> | od -An -tx1` from Git Bash (none of them starts `ef bb bf`).

---

## Phase 2: Foundational

**Purpose**: the constitution is the rule every other document must agree with, so it changes first

- [X] T002 Amend `.specify/memory/constitution.md` exactly as plan.md, Design 1 says:
  - In **Requirements and approvals**, replace the three-line bullet that begins "- Work moves through five gates, each needing the owner's go-ahead:" (it ends "The `/feature` skill runs the gates.") with Design 1's two bullets: the gates bullet ("Each needs the owner's go-ahead, except the two that team mode delegates.") and the **Delegated gates (team mode).** bullet, word for word, wrapped at about 104 characters with two-space continuation indents like the neighbouring bullets.
  - In **Development workflow**, add Design 1's **Committed files win over briefs.** bullet as the section's last bullet, word for word, wrapped the same way.
  - Change the footer to `**Version**: 3.0.0 | **Ratified**: 2026-10-30 | **Last Amended**: <today's local date, YYYY-MM-DD>`.
  - Change nothing else (principles I-V, Infrastructure and records, Governance stay as they are). Don't add a Sync Impact Report to the file: it goes into the PR description (T014), from plan.md's "Sync Impact Report".

**Checkpoint**: the rule is written; the skill, CLAUDE.md and README now follow it.

---

## Phase 3: User Story 1 - Start an issue in team mode and get a draft PR back (Priority: P1) 🎯 MVP

**Goal**: the `/feature` skill has a team mode the owner starts at gate 1, recorded and checkable on the issue, with agents approving gates 2 and 3 and the owner keeping gates 0, 1 and 4 and merging (FR-001 to FR-004, FR-007, FR-008).

**Independent Test**: quickstart.md steps 3 and 4: the authorization check finds #138's record, and the constitution, the skill, CLAUDE.md and README agree on who approves each gate.

### Implementation for User Story 1

- [X] T003 [US1] Edit the existing sections of `.claude/skills/feature/SKILL.md` as plan.md, Design 2's first list says, each change word for word from there:
  - the frontmatter `description` (add ", or, in team mode, letting an agent team approve gates 2 and 3" after "stopping for the owner's approval at every gate", and `"team mode for #112"` among the quoted trigger phrases; keep it one line);
  - the opening paragraph ("**Outside team mode it never runs two gates without the owner's go-ahead**; in team mode (below) agents approve gates 2 and 3 of that one issue. It never merges.");
  - Ground rules: append the team-mode exception and the "'Approve' always means a gate" sentence ("no agent approves (`gh pr review --approve`) or merges a pull request; one is marked ready or closed only on the owner's go-ahead for that pull request.") to "**Only the owner approves.**", and add the new "**Committed files win over briefs.**" bullet right after it;
  - the stage table's last row becomes "| PR ready for review | **Merging:** the owner's, not a gate. Say so; never merge. |", and right under the table add the sentence on a team-mode record ("If the issue has a team-mode record (Team mode, *Checking the authorization*), gates 2 and 3 run as Team mode says, from the stage found.");
  - Gate 1: before "Then, on go:"'s steps add "If the owner says go **in team mode**, follow Team mode from here."; append to step 5 "Under the clarify session's heading, write "Answered by the owner." (In team mode the minimal-scope reviewer answers instead: see Team mode.)";
  - Gate 4 step 1: replace `gh pr edit <pr> --body-file <file>` with `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/<pr> -F body=@<file>` (adding "(`gh pr edit` fails in this repo)"), and "keeping `Closes #<n>`" with "keeping `Closes #<n>` and the Evidence section the evidence task wrote";
  - rename the heading "### Gate 5 — merge (the owner's)" to "### Merging — the owner's (not a gate)", its text unchanged.
  Leave every other line of the standard flow as it is (FR-007).
- [X] T004 [US1] In `.claude/skills/feature/SKILL.md`, add a new section `## Team mode` after the Merging subsection and before `## Abandoning a feature` (depends on T003, same file). Write it from plan.md, Design 2's numbered list, items 1-10, as short subsections or bold-led paragraphs in the skill's style, each named by the item's bold name in plan.md (the process-record template and quickstart point to *Checking the authorization* and *The process record's figures* by name), carrying every item's content:
  1. what it is (chosen by the owner at gate 1 in this session; gates 2 and 3 by agents; gates 0, 1, 4 and merging the owner's; each role a separate agent started by the coordinator session with the Agent tool; models and effort the coordinator's choice; only the feature's worktree);
  2. recording the authorization: the exact `gh issue comment <n> --body-file <file>` text from item 2, with its "write the body file without a BOM" (the comment beginning `Team mode authorized by the owner in the session of <YYYY-MM-DD>:`), posted before any agent starts, nothing else in it, its URL kept for the approvals; the rule "Only the coordinator session posts a Team mode comment, and only right after the owner's words in that session; no agent posts or edits one." word for word; a record that needs changing is withdrawn and posted again, never edited;
  3. checking the authorization: item 3's `gh api --paginate ... --jq '...'` command copied character for character from plan.md (don't retype it; quickstart step 3 runs the skill's copy) with "run from Git Bash", who runs it and when (as item 3 says: on resuming and before stages 4, 8 and, after group A answers, 9), comments print oldest first so the last line printed decides, nothing or a withdrawal means ask the owner, and the list of things that never start or continue team mode;
  4. stopping or taking it back, with the exact withdrawal comment text;
  5. the roles and their numbers (agents 1-5 and the Architect);
  6. the 14 stages in order, as in item 6, each with its commit message, card move and what the agent must not do (agent 1 runs no clarify; agent 3 runs no analyze; agent 5 stops without committing or pushing before the Architect's code review; gate 4 in team mode is `gh pr ready` with no description rewrite); the decision reviewer's stage must name `decision-list-template.md`, `specs/<NNN>-<slug>/decisions.md`, the three sources it collects (analyze's open decisions and agent 2's "Not settled" questions, grouped A, B or C by its judgment; Architect findings still disputed after a fix round, always group A), and the group A stop; agent 2 writes gate 2's Status line, and agent 4 gate 3's line, in their fix rounds after the Architect's review (stages 4 and 8), not before it; the coder's stage must put the browser check for visible changes before the Architect's code review; the evaluation stage must name `process-record-template.md` and `docs/process-reviews/<n>-<slug>.md` (local, never committed);
  7. the two approval-record formats from item 7, exactly (the spec's `**Status**: Approved (gate 2, ...)` line and tasks.md's `**Gate 3**: Approved by the decision reviewer (agent 4) ...` line);
  8. reviews and fix rounds (Architect read-only; findings passed word for word; one fix round by the owning agent; a disputed finding goes to the owner as group A before coding, or into the PR description for code);
  9. briefs (point to files, repeat the precedence rule; a newer owner decision is written into the file first);
  10. the process record's figures, with plan.md item 10's token rule copied word for word (from "for each stage" to "No prices or dollar costs.").
- [X] T005 [P] [US1] In `CLAUDE.md`, Spec Kit section, the paragraph beginning "**Feature requirements come from GitHub Issues**" (plan.md, Design 7): replace "`/feature <n>` takes issue *n* through five gates, each waiting for the owner's go-ahead -" with "`/feature <n>` takes issue *n* through five gates, each waiting for the owner's go-ahead unless the owner starts it in team mode (below) -", and right after that paragraph's sentence ending "- and the owner merges." insert Design 7's **Team mode** passage word for word (same paragraph, one space before it). Change nothing else in CLAUDE.md.
- [X] T006 [P] [US1] In `README.md`, section "How a feature request becomes a feature" (plan.md, Design 8): change the intro's "and the owner approves every step." to "and the owner approves every step, or lets an agent team approve two of them (below)."; change step 3's lead to Design 8's wording ("**`/feature <number>` takes an approved issue through four gates** (gates 1-4; the `approved` label is gate 0). At each one it stops for the owner's go-ahead, unless the owner chose team mode:"); insert Design 8's new step 4 ("**Or, in team mode, an agent team runs gates 2 and 3.** ...", ending with the pull-request sentence) after step 3's four sub-bullets; renumber "**The owner merges.**" to 5. Change nothing else in README.

**Checkpoint**: team mode is written down and allowed; the standard flow reads as before apart from the clarify label, gate 4's command and the Merging heading.

---

## Phase 4: User Story 2 - The standard outputs come from templates (Priority: P2)

**Goal**: every tasks.md ends with the evidence task, the decision list uses groups A/B/C, and the process record counts its figures one way, all safe from a Spec Kit upgrade (FR-005, FR-006).

**Independent Test**: quickstart.md steps 1, 2 and 5: `setup-tasks.ps1 -Json` reports the override, which differs from the stock template only by the project's change; both other templates exist and the skill names them.

### Implementation for User Story 2

- [X] T007 [P] [US2] Create `.specify/templates/overrides/tasks-template.md` (new folder) as a copy of `.specify/templates/tasks-template.md` (`cp` from Git Bash keeps its bytes: no BOM, CRLF), then make plan.md, Design 3's four changes with the Edit tool, word for word: the HTML comment on its own line right after the frontmatter's closing `---` ("Project override (not copied into tasks.md) of Spec Kit 1.2.3's stock ... diff this file against the new stock template and carry its changes over. ..."); the sentence added inside the "IMPORTANT: The tasks below are SAMPLE TASKS" comment before its closing `====` line; the `TXXX Evidence:` task as the last task of "## Phase N: Polish & Cross-Cutting Concerns", after `- [ ] TXXX Run quickstart.md validation`; and the Phase Dependencies line `- **Polish (Final Phase)**: Depends on all desired user stories being complete; its evidence task runs last`. Do not edit `.specify/templates/tasks-template.md`.
- [X] T008 [P] [US2] Create `.claude/skills/feature/decision-list-template.md` (no BOM, CRLF) as plan.md, Design 4 describes: title `# Decisions: <feature title>`; the header lines (Issue, "Written by the decision reviewer (agent 4)", date, the owner's team-mode authorization URL); the sources sentence (analyze's open decisions and the minimal-scope reviewer's "Not settled" questions, grouped by the decision reviewer's judgment; Architect findings still disputed after a fix round, always group A); sections **A. Needs the owner before coding** (the pipeline stops before any code until the owner answers; entry `A1. <question>` with Source, Options, Recommendation, **Owner's answer**, the answer also written into the file it changes), **B. Default taken; answer only to override** (entry `B1. <question>` with Source, Default taken, Why, Where it's written) and **C. Later** (entry `C1. <idea or question>` with Source, Why it waits); "None." for an empty group; a closing line: no prices or dollar costs. Use `<placeholders>` in angle brackets for everything to fill in.
- [X] T009 [P] [US2] Create `.claude/skills/feature/process-record-template.md` (no BOM, CRLF) as plan.md, Design 5 describes: the header (issue, PR, "Written by the Architect", date, commit, and "Local only: `docs/` is never committed; saved as `docs/process-reviews/<n>-<slug>.md`"); **Summary**; **Process record** with the table header `| Stage | Agent | Agent time | Tool uses | Tokens | Fix rounds | Decisions |`, one placeholder row for each of the 11 agent stages of the skill's Team mode (spec writer, minimal-scope reviewer, Architect review of the spec, planner, Architect review of the plan and tasks, decision reviewer, Architect review of the decision list, coder, Architect review of the code, coder's evidence task, Architect's process evaluation; the gate 1, group A and gate 4 stages are the owner's and get no row) and a totals row, with under it the line "Figures follow the token rule in `.claude/skills/feature/SKILL.md`, Team mode, *The process record's figures*." (a pointer, not a copy of the rule); **Where hand-offs lost information**; **Changes to the pipeline**; **Follow-up specs** (each: problem, approach, benefit, size S/M/L; suggested, not filed); **Next steps**; the closing rule: no prices or dollar costs, only tokens, durations, counts and pass rates.
- [X] T010 [P] [US2] Edit `.claude/skills/pr-description/SKILL.md` as plan.md, Design 6 says: append to step 1 "If the PR already has a description (`gh pr view <pr> --json body`), keep its `## Evidence` section and its `Closes #<n>` line."; add a `## Evidence` section to the format between `## Changes` and `## Author`, with Design 6's sentence ("The test pass counts, the measurements, and any step not run, as the feature's evidence task recorded them. Carry an existing Evidence section over unchanged unless newer figures replace it; leave it out only for a PR with no tests or measurements."). Keep the file's existing layout (its last line has no trailing newline; leave that as it is).

**Checkpoint**: both stories are in place; the rest is verification and the PR.

---

## Phase 5: Polish & Cross-Cutting Concerns

- [X] T011 Consistency check (SC-001, FR-008) and quickstart steps 1-5 (depends on T002-T010). Do every step of `specs/014-team-gates/quickstart.md` 1-5 and record the outcome of each. For step 4, write a small table (for the report and the PR) with a row for each of gate 0, gate 1, gate 2, gate 3, gate 4 and merging, and a column for each of the constitution, the skill, CLAUDE.md and README, saying who approves it there in the standard flow and in team mode ("—" where a document doesn't mention it). Every filled cell must agree (gates 2 and 3: agents in team mode, the owner otherwise; everything else: the owner), no document may count a sixth gate, and every one that speaks of pull requests must say the same as plan.md's wording: no agent approves (`gh pr review --approve`) or merges one, and one is marked ready or closed only on the owner's go-ahead for that pull request. Leave the Jira change-request pipeline's "Merging the PR is the only human approval" (CLAUDE.md's Agent pipeline, README's change-request section) out of the comparison, and say so in the table's note: it is a different pipeline, which this feature doesn't change. Also check the authorization comment text, the check command and the two approval-line formats read the same wherever they appear (skill, templates, CLAUDE.md), and that the process-record template points to the skill's token rule instead of copying it, and run `git status --short` together with `git diff --stat origin/master`: between them they must show only the six edited files (constitution, the two skills' `SKILL.md`, CLAUDE.md, README, and this feature's tasks.md once ticked), the three untracked new files (the override and the two templates) and the spec folder's committed files (`specs/014-team-gates/`). Fix any disagreement in the file that is wrong before going on.
- [X] T012 Run `dotnet test MonteCarlo.sln -c Release` and, from Git Bash in the worktree, `node --test .github/scripts/*.test.mjs tools/*/*.test.mjs`. Both pass with no failures; record the pass counts for the PR (if the build fails with `MSB3021`/`MSB3027`, stop the stray `MonteCarloSimulation.Web` process first).
- [X] T013 **Stop and report without committing or pushing**: the T011 table and quickstart outcomes, the T012 pass counts, and any step not run. The Architect reviews the local diff first; T014 runs only after that review, with any fixes it asks for in the same commit.
- [X] T014 Evidence (after the Architect's review of the local diff and its fixes): tick this file's tasks `[X]`; stage by path only (`git add .specify/memory/constitution.md .specify/templates/overrides/tasks-template.md .claude/skills/feature/SKILL.md .claude/skills/feature/decision-list-template.md .claude/skills/feature/process-record-template.md .claude/skills/pr-description/SKILL.md CLAUDE.md README.md specs/014-team-gates/tasks.md`); commit as "#138 The agent team's delegated gates, team mode and templates", a blank line, and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; push with `timeout 90 git push` to `feature/138-team-gates`. Then write draft PR #142's description with the repo's `pr-description` skill (with its new Evidence section): What, Why, Changes (one bullet per file), the Sync Impact Report from plan.md, Evidence (the T012 pass counts, the T011 consistency table and quickstart outcomes, any step not run), Author; keep "Closes #138" and end with the line "🤖 Generated with [Claude Code](https://claude.com/claude-code)". Write the body to a file in the scratchpad and set it with `gh api -X PATCH repos/esscott1/MonteCarlo/pulls/142 -F body=@<file>` (`gh pr edit` fails here). Wait for CI (`gh pr checks 142 --watch`) to pass. Keep the PR a draft: don't mark it ready, approve, merge or close it; gate 4 and merging are the owner's.

---

## Dependencies & Execution Order

- **Setup (T001)** first.
- **Foundational (T002)** before every story task: the other documents take their wording from the constitution.
- **US1**: T003 then T004 (same file); T005 and T006 in parallel with them and with each other.
- **US2**: T007, T008, T009, T010 in any order or in parallel (four different files); independent of US1's files, though T004 names T008's and T009's files by path.
- **Polish**: T011 after T002-T010; T012 after T011; T013 stops for the Architect's review; T014 last, after that review.

### Parallel example

```text
After T002:
  T003 → T004   .claude/skills/feature/SKILL.md
  T005          CLAUDE.md
  T006          README.md
  T007          .specify/templates/overrides/tasks-template.md
  T008          .claude/skills/feature/decision-list-template.md
  T009          .claude/skills/feature/process-record-template.md
  T010          .claude/skills/pr-description/SKILL.md
Then T011, T012, T013 (stop), T014.
```

## Implementation Strategy

The MVP is User Story 1 on top of the constitution: with T002-T006 done, team mode is allowed and written down. User Story 2 then makes its outputs standard. Both ship together in one commit to the existing draft PR #142, after the consistency check, both test suites and the Architect's review of the local diff.
