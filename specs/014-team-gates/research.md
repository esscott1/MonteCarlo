# Research: The agent team's delegated gates, team mode and templates

No NEEDS CLARIFICATION remained after the spec's clarifications. These are the plan's choices, each checked against the repo, with the alternatives weighed.

## 1. Keeping the tasks-template change through a Spec Kit upgrade

- **Decision**: a project override, `.specify/templates/overrides/tasks-template.md`, a copy of the stock template plus the evidence task. The stock file stays as installed.
- **Rationale**: `setup-tasks.ps1` (lines 59-60) gets the template from `Resolve-Template` and `Resolve-TemplateContent` in `common.ps1`, whose priority 1 is `.specify/templates/overrides/<name>.md` ("always replace"), ahead of presets and the stock file. `.specify/integrations/speckit.manifest.json` lists the stock templates and scripts an upgrade owns; `overrides/` isn't among them.
- **Cost**: an override replaces the stock file whole, so a later stock improvement is not picked up by itself. Recorded in CLAUDE.md and at the top of the override: after an upgrade, diff the override against the new stock template.
- **Alternatives rejected**: editing `.specify/templates/tasks-template.md` in place (an upgrade overwrites it silently, which FR-006 forbids); a preset under `.specify/presets/` (more machinery, a registry file, for one change); adding the evidence task to `.claude/skills/speckit-tasks/SKILL.md` (listed in `claude.manifest.json`, so also replaced by an upgrade).

## 2. Where the decision-list and process-record templates live

- **Decision**: `.claude/skills/feature/decision-list-template.md` and `.claude/skills/feature/process-record-template.md`.
- **Rationale**: no Spec Kit command reads them, so `overrides/` (which only matters to `Resolve-Template` callers) gives nothing; `claude.manifest.json` lists only the `speckit-*` skills, so `.claude/skills/feature/` is the project's own; the skill that names them sits beside them.
- **Alternatives rejected**: `.specify/templates/` (stock folder, owned by upgrades); `docs/` (never committed).

## 3. Where a run's decision list goes

- **Decision**: `specs/<NNN>-<slug>/decisions.md`, committed by the decision reviewer.
- **Rationale**: the owner's group A answers and the group B defaults then sit in the PR at gate 4; and under the precedence rule a file, not a brief, carries a decision to the next agent.
- **Alternatives rejected**: only in the agent's report (lost after the session, and a brief would have to restate it); `docs/process-reviews/` (never committed, so not reviewable in the PR); the PR description (rewritten later and not read by the next agents as a file).

## 4. How a session confirms the authorization came from the owner

- **Decision**: an issue comment from the owner's session beginning `Team mode authorized`, checked with `gh api .../issues/<n>/comments` and accepted only when `author_association` is `OWNER`, no app posted it and, for an authorization, the comment was never edited (`updated_at` equals `created_at`); a later such comment beginning `Team mode withdrawn` ends it, edited or not (an edit can't turn a withdrawal off, so the check fails toward asking the owner). Only the coordinator session posts one, right after the owner's words; no agent posts or edits one, since every agent's `gh` runs under the owner's token and would also show `OWNER`.
- **Rationale**: the repo is public, so anyone can comment; `author_association` is set by GitHub, not by the comment's text. The repo's owner is the only `OWNER`. #138's record (comment 8051032141, `OWNER`) already has this shape, so the check works on the issue that defines it. The withdrawal record makes the spec's edge case (team mode taken back) hold for a session that starts later.
- **Alternatives rejected**: matching the login name only (a rename breaks it; `OWNER` is the relationship that matters); a label such as `team-mode` (collaborators can add labels, and a label holds no words or date); a PR comment (the PR is opened after the authorization must exist).

## 5. Where gate 3's approval is recorded

- **Decision**: a `**Gate 3**:` line in tasks.md's header, written by the decision reviewer in its fix round after the Architect's review of the decision list, when no group A decision is open.
- **Rationale**: it mirrors gate 2's Status line in spec.md, is committed with the files it approves, and is visible in the PR. The decision reviewer is the agent that checks the spec, plan and tasks agree and that nothing needs the owner, which is what gate 3 asks.
- **Alternatives rejected**: the issue comment alone (not beside the files, and easy to miss at gate 4); a line in plan.md (the tasks are what the coder runs).

## 6. Keeping the evidence through gate 4

- **Decision**: the `pr-description` skill gains an Evidence section and keeps an existing one; team mode's gate 4 doesn't rewrite the description.
- **Rationale**: in the standard flow, gate 4 step 1 rewrites the description with `pr-description`, which would drop the evidence the new last task writes at gate 3. In team mode the coder has already written the final description.
- **Alternatives rejected**: moving the evidence to a PR comment (two places to read); dropping gate 4's rewrite in the standard flow too (changes today's flow, against FR-007).

## 7. Gate numbering

- **Decision**: gates 0-4 plus merging everywhere; the skill's "Gate 5" heading and table row are renamed "Merging (not a gate)".
- **Rationale**: the spec's clarification counts five gates (0-4) plus merging, the constitution says five gates, and README says four gates (1-4) after the `approved` label. A sixth numbered "gate" in the skill is the one place the count can read differently (SC-001). The rename changes no behaviour.
- **Alternative rejected**: keeping "Gate 5" (the clarification allows it, but it leaves a count that disagrees with the constitution's "five gates").

## 8. Constitution version and its Sync Impact Report

- **Decision**: 3.0.0 as the spec's default; the Sync Impact Report lives in plan.md and the PR description, not in the constitution file.
- **Rationale**: the spec takes MAJOR (a redefined approval rule, as the owner chose on #126). The committed constitution has never kept a report, and the `speckit-constitution` skill says the report is removed before the file is committed; the brief's expectation of a report "the constitution uses" therefore yields to the files. Switching to 2.1.0 is the footer line alone.

## 9. The token rule

- **Decision**: per stage, the sum of the total tokens each agent session's completion notice reports, fix rounds and resumed sessions included, a review's fix round in that review's row (for a resumed session whose notice reports a running total, the increase since its previous notice); never a context size or an estimate; "not reported" when missing.
- **Rationale**: the #136 record mixed context sizes with running totals. The completion notice is the one figure the coordinator can read for every session, so the rule is observable and repeatable.
