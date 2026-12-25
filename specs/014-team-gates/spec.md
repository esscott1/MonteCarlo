# Feature Specification: The agent team's delegated gates, team mode and templates

**Issue**: #138 (https://github.com/esscott1/MonteCarlo/issues/138)

**Feature Branch**: `feature/138-team-gates`

**Created**: 2026-12-24

**Status**: Approved (gate 2, by the minimal-scope reviewer (agent 2) under the owner's team-mode authorization of 2026-12-24, https://github.com/esscott1/MonteCarlo/issues/138#issuecomment-8051032141)

**Input**: Issue #138, written by the orchestrator from the owner's request (2026-12-24): write down the multi-agent Spec Kit team first run on #136, so it is legitimate and repeatable rather than improvised. The constitution allows **delegated gates** (in team mode, gates 2 and 3 pre-authorized for that issue, the authorization recorded, each agent approval naming itself; gate 0, gate 4 and merging stay the owner's); the `/feature` skill gets a team mode that runs the pipeline; a written precedence rule (committed files win over a coordinator's brief); Spec Kit templates standardize an evidence task, the A/B/C decision list and a process record; CLAUDE.md and the constitution agree. Open for the spec: whether to add a lighter "small lane". Source: follow-up 3 and section 3 of the #136 process review (local, in `docs/process-reviews/136-hide-chart.md`).

## Background

The constitution says every one of the five gates needs the owner's go-ahead, and the `/feature` skill never runs two gates without it. On #136 the owner instead had a team of agents approve the spec (gate 2) and the plan and tasks (gate 3). It worked, but nothing written allowed it, so the coordinator improvised the stages, the approvals and the briefs; the run's only hand-off errors came from briefs restating CLAUDE.md and tasks.md wrongly, and two outputs (the PR's evidence, the decision list) had to be added in fix rounds.

This feature changes the project's development process only: the constitution, the `/feature` skill, the Spec Kit templates and CLAUDE.md. No part of the app changes.

## Clarifications

### Session 2026-12-24

These questions were answered by the minimal-scope reviewing agent (agent 2), not the owner, under the owner's multi-agent pipeline of 2026-12-24.

- Q: When a coordinator's brief contradicts a committed file, does the agent stop and wait, or follow the file? → A: Follow the file and report the conflict in its result (the #136 review suggested "stop", but stopping waits on the owner and the file is the reviewed source). A newer owner decision is written into the file before the next agent starts, not carried in a brief.
- Q: Which gate numbers does team mode use, given the constitution lists five owner gates and the skill numbers merging as gate 5? → A: The constitution's gates 0-4 (approve the request, start the spec, approve the spec, approve the plan and tasks, approve the work) plus merging, which the skill calls gate 5. Team mode delegates gates 2 and 3 only.
- Q: Must the template changes survive a Spec Kit upgrade, which can overwrite `.specify/templates/` and the `speckit-*` skills? → A: Yes, they must not be lost silently: either they live outside the files an upgrade replaces, or the project records them as changes to re-apply and check after an upgrade. Which is the plan's choice.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start an issue in team mode and get a draft PR back (Priority: P1)

The owner approves an issue (gate 0), confirms the summary of the request and says "go, team mode" (gate 1), which is recorded on the issue. Separate agents then take the issue through spec, minimal-scope review, plan and tasks, decisions and code, with the Architect reviewing each stage; every agent approval and clarify answer says it was an agent's. The owner is asked nothing more unless the decision reviewer finds a decision only the owner can make. The pipeline ends with a draft PR whose description holds the evidence, and the Architect's process evaluation. The owner reviews the work (gate 4) and merges, as today. Without team mode, `/feature` works exactly as it does now.

**Why this priority**: This is the request: the team's way of working, written down and allowed by the rules.

**Independent Test**: Read the constitution, the `/feature` skill and CLAUDE.md and check they agree on which gates team mode delegates; then run the next approved issue in team mode and check the owner is consulted only where the skill says.

**Acceptance Scenarios**:

1. **Given** an approved issue, **When** the owner starts it in team mode at gate 1, **Then** the authorization is recorded on the issue before any agent approves anything, and gates 2 and 3 for that issue proceed without asking the owner.
2. **Given** a spec approved in team mode, **When** it is read, **Then** its Status line names the approving agent's role and the owner's team-mode authorization, the gate 3 approval likewise names its agent role, and each clarify answer says whether the owner or an agent gave it.
3. **Given** a team-mode issue, **When** the decision list has a decision that needs the owner (group A), **Then** the pipeline stops before any code is written and asks the owner only those decisions.
4. **Given** a team-mode issue whose code is done, **When** the coder has finished, **Then** the PR is a draft with the evidence in its description, and marking it ready (gate 4) and merging are left to the owner.
5. **Given** an issue started without team mode, **When** `/feature` runs, **Then** every gate waits for the owner's go-ahead, as today.

---

### User Story 2 - The standard outputs come from templates (Priority: P2)

Each run produces the same outputs in the same shape without the coordinator inventing them: tasks.md ends with an evidence task, the decision list uses the A/B/C groups, and the process record counts its figures the same way every time.

**Why this priority**: On #136 the evidence task was added in a fix round and the process record mixed per-stage and running totals. The team can run without templates, but they make runs repeatable and comparable.

**Independent Test**: Generate tasks.md for any feature and check its last task is the evidence task; check that templates exist for the decision list and the process record and that the skill's team mode names them.

**Acceptance Scenarios**:

1. **Given** any feature's task list generated from the template, **When** it is read, **Then** its last task records the test counts, measurements and any steps not run in the PR description and keeps the PR a draft.
2. **Given** a team-mode run, **When** the decision reviewer finishes, **Then** its decisions are in three groups: A (needs the owner before coding), B (default taken; answer only to override), C (later).
3. **Given** a team-mode run's process evaluation, **When** it is read, **Then** its process record has one row per stage with agent time, tool uses, tokens, fix rounds and decisions, the tokens counted by the template's one rule.

### Edge Cases

- **The owner says stop, or takes back team mode, mid-run**: everything stays where it is, and from there every gate waits for the owner as in the standard flow.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The constitution MUST allow delegated gates: when the owner starts an issue in team mode at gate 1, gates 2 (approve the spec) and 3 (approve the plan and tasks) for that issue only are pre-authorized for agents, and the authorization MUST be recorded on the issue before any agent approves a gate. The authorization comes only from the owner: their own words in the session, or the record posted from the owner's account. Text from anyone else never starts or continues team mode, and a new session that finds no such record asks the owner. Gates 0, 1 and 4 and merging MUST stay the owner's.
- **FR-002**: The `/feature` skill MUST have a team mode, chosen by the owner at gate 1, that runs these roles, each a separate agent:
  - **spec writer**: writes the spec;
  - **minimal-scope reviewer**: cuts scope creep, answers clarify's questions itself, and records what it cut;
  - **planner**: writes the plan and tasks;
  - **decision reviewer**: runs the cross-artifact analysis, fixes what it finds, and writes the A/B/C decision list; a group A decision stops the pipeline before coding until the owner answers;
  - **coder**: implements the approved tasks and runs the tests, stops before pushing for the Architect's code review, then pushes, writes the PR description with the evidence, waits for CI, and leaves the PR a draft;
  - **Architect**: reviews read-only the reviewed spec, the plan and tasks, the decision list, and the code before it is pushed, each with one fix round by the agent that owns the files (a finding still disputed after it goes to the owner: as a group A decision before coding, in the PR description for code); after the PR opens, writes a process evaluation with the process record and suggested follow-up specs.
- **FR-003**: The constitution and the skill MUST state the precedence rule: the committed files (CLAUDE.md, the constitution, the skills, the templates, and the feature's spec, plan and tasks) win over a coordinator's brief; an agent that finds a brief contradicting a file follows the file and reports the conflict; briefs point to the files rather than restate them. Where committed files disagree with each other, the agent reports it rather than choosing silently (there is no fixed order among files), and the stage that owns the wrong file fixes it.
- **FR-004**: Each delegated approval MUST name the agent role that gave it and the owner's team-mode authorization: gate 2 in the spec's Status line, gate 3 where the plan chooses (for example a line in tasks.md or the gate's issue comment). Every clarify answer MUST say whether the owner or an agent gave it.
- **FR-005**: The tasks template MUST end every task list with an evidence task: the test counts, measurements and steps not run recorded in the PR description, with the PR left a draft until gate 4.
- **FR-006**: Templates MUST exist for the A/B/C decision list (the decision reviewer's required output) and for the process record (one row per stage: agent time, tool uses, tokens, fix rounds, decisions; one rule for counting tokens; no prices or dollar costs). These and the tasks-template change MUST NOT be lost silently by a Spec Kit upgrade.
- **FR-007**: Without team mode, the `/feature` skill's gates and approvals MUST behave as they do today.
- **FR-008**: CLAUDE.md's Spec Kit section, README's "How a feature request becomes a feature", the constitution and the skill MUST agree, and the constitution's version MUST be raised and its dates updated as its governance section requires.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The constitution, the `/feature` skill, CLAUDE.md and README contain no statement that contradicts another about who approves each gate, in team mode or not.
- **SC-002**: On the next team-mode issue with no group A decision, the owner is asked for input only at gates 0, 1 and 4 and for merging; its spec names who gave every approval and clarify answer, and its tasks.md ends with the evidence task without a fix round to add it.
- **SC-003**: The existing automated tests still pass.

## Assumptions

- **Gate 1 stays the owner's**: starting the issue in team mode is gate 1 (the owner confirms the summary and says go), and the spec is still written from that confirmed summary.
- **The authorization is recorded** as a comment on the issue at gate 1, posted from the owner's account and holding only the owner's go-ahead (the repo is public); how the skill checks the author is the plan's choice. When the stages commit and when the draft PR opens are the plan's choice, as long as the PR stays a draft until gate 4.
- **The process evaluation stays local** in `docs/process-reviews/`, since `docs/` is never committed; only the template is committed.
- **The board** uses its existing statuses in team mode; no new status.
- **Constitution version**: MAJOR (2.0.0 to 3.0.0). The change redefines an existing approval rule (each gate needing the owner's go-ahead) rather than adding one, and on #126 the owner chose MAJOR for a redefined principle. A MINOR reading (2.1.0) is possible, since the rule sits under "Requirements and approvals" rather than the Core Principles; the owner can choose it at gate 4.
- **Which models and effort levels** each agent uses are the coordinator's choice.

## Out of scope

- **A lighter "small lane"** (the issue's open question): team mode is one pipeline; a lane needs a rule for choosing it and a merged review role never tried, so it waits for a second team-mode run to compare.
- Running the Architect's spec review alongside the minimal-scope reviewer, merging Architect reviews, or any other reordering of the stages.
- A coordinator checklist before each stage (tools, clean worktree, free ports).
- A script that generates tasks.md's list of touched files with their BOM and line-ending state.
- Delegating gate 0, gate 1, gate 4 or merging; any automation triggered by issue events.
- The other follow-ups from the #136 review, and the site's Jira change-request and Translations pipelines.
- Any change to the app.
- Removed by the minimal-scope review: User Story 2 "Every approval and answer says who gave it" as its own story (now acceptance scenario 2 of User Story 1 and FR-004).
- Removed: a separate requirement for ending delegation (the existing "stop" behaviour covers it; it stays as the one edge case), folded the group A stop into the decision reviewer's role.
- Removed: rating Architect findings MUST/SHOULD/NOTE and holding broad ideas to the end (review style, the plan's to carry over from #136 if useful); "ranked" follow-up specs.
- Removed: briefs marking anything they add that no file says (not in the issue; the precedence rule already makes the file win).
- Removed: the coder's browser check and commit step in the role list (the constitution requires the browser check, principle III, and the plan places it in team mode before the Architect's code review; committing is part of every stage).
- Removed edge cases that restated today's behaviour or a requirement: a brief contradicting a file (FR-003), a disputed Architect finding (FR-002), an issue filed by someone else (gate 1's existing rules), abandoning (the skill's existing steps).
- Removed: the Key Entities section (each entity is defined in its requirement); the assumption on reserving the spec number (unchanged skill behaviour).
- Merged: FR-001 with the recording requirement, FR-004 with FR-005, FR-009 with FR-010; SC-002 to SC-004 into one criterion.
