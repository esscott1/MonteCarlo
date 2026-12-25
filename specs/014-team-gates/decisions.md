# Decisions: The agent team's delegated gates, team mode and templates

**Issue**: #138 (https://github.com/esscott1/MonteCarlo/issues/138)

**Written by**: the decision reviewer (agent 4), 2026-12-25

**Authorization**: the owner's team-mode authorization of 2026-12-24, https://github.com/esscott1/MonteCarlo/issues/138#issuecomment-8051032141

**Sources**: analyze's open decisions and the Architect's candidates, grouped by the decision reviewer's judgment; Architect findings still disputed after a fix round would be group A (there are none). This run wrote the list in the shape of plan.md, Design 4, before the template exists.

## A. Needs the owner before coding

None.

## B. Default taken; answer only to override

B1. Which constitution version?
- Source: spec Assumptions; plan Decision 9
- Default taken: 3.0.0 (MAJOR)
- Why: it redefines an existing approval rule, as the owner chose on #126; 2.1.0 is a one-line footer change
- Where it's written: plan.md Decision 9 and Sync Impact Report; tasks.md T002

B2. Where does a team-mode run's decision list go?
- Source: plan Decision 3
- Default taken: committed as `specs/<NNN>-<slug>/decisions.md`
- Why: the owner can review the answers and defaults at gate 4, and as a file it wins over briefs
- Where it's written: plan.md Decision 3 and Design 2 item 6; this file

B3. How is team mode taken back?
- Source: plan Decision 4 and Design 2 item 4
- Default taken: a `Team mode withdrawn` comment from the owner's session ends it
- Why: a session that starts later can see that the owner took it back
- Where it's written: plan.md Design 2 items 3 and 4

B4. What is the skill's "Gate 5" called?
- Source: plan Decision 8
- Default taken: "Merging (not a gate)"
- Why: no document then counts six gates
- Where it's written: plan.md Design 2; tasks.md T003

B5. How does standard gate 4 set the PR body?
- Source: plan Decision 7
- Default taken: `gh api -X PATCH` instead of `gh pr edit`
- Why: `gh pr edit` fails in this repo
- Where it's written: plan.md Design 2; tasks.md T003

B6. Where does the constitution's Sync Impact Report go?
- Source: plan Decision 9; research 8
- Default taken: plan.md and the PR description, not the constitution file
- Why: the constitution has never kept one, and the `speckit-constitution` skill removes it before commit
- Where it's written: plan.md "Sync Impact Report"; tasks.md T002 and T014

B7. When are the approval lines written?
- Source: plan Decision 5
- Default taken: both (gate 2's Status line, gate 3's tasks.md line) in the owning agent's fix round after the Architect's review
- Why: each approval follows the review of what it approves
- Where it's written: plan.md Design 2 items 6 and 7

B8. Who runs the authorization check, and when?
- Source: analyze F4; Architect review 3, S1
- Default taken: the coordinator, from Git Bash, when resuming and before stages 4, 8 and, after group A answers, 9; it passes the comment URL to the approving agent
- Why: one place checks, and every approval line needs the URL
- Where it's written: plan.md Design 2 item 3; tasks.md T004 item 3

B9. Does an edited comment count?
- Source: analyze F2
- Default taken: an edited authorization doesn't count, and an edited withdrawal still ends team mode
- Why: the check fails toward asking the owner
- Where it's written: plan.md Decision 4 and Design 2 item 3; research.md 4

B10. Whose withdrawal counts?
- Source: plan Decision 4
- Default taken: only comments with `author_association` `OWNER`
- Why: it keeps the plan's filter; letting anyone's comment stop team mode would be safe but would invite noise
- Where it's written: plan.md Design 2 item 3

B11. Where does a disputed Architect finding go?
- Source: analyze F1; spec FR-002
- Default taken: always group A (before coding) or the PR description (for code)
- Why: the spec says so; the decision reviewer doesn't regrade it
- Where it's written: plan.md Design 2 items 6 and 8 and Design 4; tasks.md T004 item 6 and T008

## C. Later

C1. Prices in the README, appsettings and tests
- Source: the Architect
- Why it waits: outside this feature's scope

C2. A separate bot identity for agents, so that `OWNER` means the human
- Source: the Architect
- Why it waits: today every agent's `gh` shows `OWNER`, and only the who-posts rule guards the record; a bot account is infrastructure work

C3. Keep the procedure detail (who posts the record) in the skill only, so the constitution's Delegated gates bullet stays short
- Source: analyze F7
- Why it waits: the two copies are word for word for now; the Architect agrees it waits

No prices or dollar costs in this file.
