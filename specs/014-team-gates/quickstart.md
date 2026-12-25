# Quickstart: check the team mode, the gates and the templates

Everything runs in the worktree `C:\src\MonteCarlo-138-team-gates`. No app run is needed: nothing visible changes.

## 1. Spec Kit uses the override (FR-005, FR-006)

From PowerShell in the worktree:

```powershell
$env:SPECIFY_FEATURE_DIRECTORY = 'specs/014-team-gates'
.specify/scripts/powershell/setup-tasks.ps1 -Json
```

Expected: `TASKS_TEMPLATE` ends in `.specify\templates\overrides\tasks-template.md`, and `TASKS_TEMPLATE_CONTENT` contains `TXXX Evidence:`. `git diff --stat origin/master -- .specify/templates/tasks-template.md` prints nothing (the stock file is unchanged).

## 2. The override differs from the stock template only by the project's change

From Git Bash: `diff .specify/templates/tasks-template.md .specify/templates/overrides/tasks-template.md`. Expected: only the added HTML comment after the frontmatter, the added sentence in the SAMPLE TASKS comment, the evidence task, and the Polish dependency line.

## 3. The authorization check works on #138's own record (FR-001)

```bash
gh api --paginate repos/esscott1/MonteCarlo/issues/138/comments --jq '.[] | select(.author_association == "OWNER") | select(.updated_at == .created_at) | select(.performed_via_github_app == null) | select((.body | startswith("Team mode authorized")) or (.body | startswith("Team mode withdrawn"))) | {created_at, html_url, body}'
```

Expected: one result (comments print oldest first, so with several the last line decides), the comment posted on 2026-12-25 (UTC) beginning "Team mode authorized by the owner". The same command on an issue without a record prints nothing, which the skill reads as "ask the owner".

## 4. The documents agree on who approves each gate (SC-001)

Read the gates passages of the constitution ("Requirements and approvals", "Development workflow"), `.claude/skills/feature/SKILL.md` (the opening, Ground rules, the stage table, Gate 1, Gate 4, Merging, Team mode), CLAUDE.md's Spec Kit section and README's "How a feature request becomes a feature". For each of gate 0, 1, 2, 3, 4 and merging, note who approves it in the standard flow and in team mode. Expected: every document that mentions a gate gives the same answer (gates 2 and 3 agents in team mode, everything else the owner), none counts a sixth gate, and every one that speaks of pull requests says the same: no agent approves (`gh pr review --approve`) or merges one, and one is marked ready or closed only on the owner's go-ahead for that pull request. The Jira change-request pipeline's "Merging the PR is the only human approval" (CLAUDE.md's Agent pipeline, README's change-request section) is a different pipeline and is left out of the comparison. Also: `grep -n "Gate 5" .claude/skills/feature/SKILL.md` prints nothing.

## 5. The templates exist and the skill names them (FR-006, User Story 2)

`ls .claude/skills/feature/` shows `SKILL.md`, `decision-list-template.md` and `process-record-template.md`; `grep -n "decision-list-template.md\|process-record-template.md" .claude/skills/feature/SKILL.md` finds both. The decision list has groups A, B and C; the process record's table has the columns Stage, Agent, Agent time, Tool uses, Tokens, Fix rounds, Decisions and the token rule under it. `git diff origin/master -- .specify .claude CLAUDE.md README.md | grep '^+' | grep '\$[0-9]'` and `grep -n '\$[0-9]' .specify/templates/overrides/tasks-template.md .claude/skills/feature/decision-list-template.md .claude/skills/feature/process-record-template.md` both print nothing (the second covers the three new files, untracked until the commit; README and CLAUDE.md already name the tiers' prices, which this feature doesn't touch).

## 6. The automated tests still pass (SC-003)

```bash
dotnet test MonteCarlo.sln -c Release
node --test .github/scripts/*.test.mjs tools/*/*.test.mjs   # from Git Bash
```

Expected: no failures in either; record the pass counts for the PR.

## Later, outside this PR (SC-002)

On the next issue the owner runs in team mode with no group A decision: the owner is asked only at gates 0, 1 and 4 and for merging; its spec's Status line and clarify session name who approved and answered; its tasks.md ends with the evidence task from the template, with no fix round to add it.
