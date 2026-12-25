# Feature Specification: Split CLAUDE.md into a short index plus per-area docs

**Issue**: #140 (https://github.com/esscott1/MonteCarlo/issues/140)

**Feature Branch**: `feature/140-split-claude-md`

**Created**: 2026-12-24

**Status**: Approved (minimal-scope review by agent 2, under the owner's multi-agent pipeline of 2026-12-24)

**Input**: Issue #140, written from the owner's request (follow-up 2 of the #136 process review): "CLAUDE.md is about 138 KB (roughly 35,000 tokens), and every agent loads all of it before starting. In the multi-agent pipeline that cost is paid six or more times per feature, and its very long paragraphs make every documentation update error-prone. Success: a short CLAUDE.md (the goal, commands, rules and a map of where things live); each area's detail in its own file (for example the web pages, the Optimizer, the engine model, the Strategy Lab, paid tiers, Gordon, i18n), read when a task touches that area; no guidance is lost in the move; the constitution and other files that point to CLAUDE.md still agree; agents start with a much smaller context. For the project's own development process, no app change. To be coded after the delegated-gates and tab-columns features merge, since both edit CLAUDE.md."

## Background

`CLAUDE.md` at the repo root is the project's guide for agents: what the app is and its goal, the commands, the working rules and a detailed description of every part of the code. On 2026-12-24 it is 138,537 bytes. Claude Code loads the root `CLAUDE.md` in full when a session starts in the repo, so every agent and sub-agent starts with all of it, whatever its task touches.

Committed files that point at `CLAUDE.md` or rely on its content (on 2026-12-24): the constitution (it calls `CLAUDE.md` "the detailed guide to the code and the working rules" and requires the two to agree), the `/feature` skill (it sends agents to `CLAUDE.md` for the encoding and staging rules and the "Standing procedure once a PR has been merged"), and the two reviewer agents in `.claude/agents/` (they check `CLAUDE.md` for the documented architecture and the intentional quirks). No test, workflow or script reads `CLAUDE.md`. Other merges may add more such references, so the set this feature updates is *the pointing files*: every committed file outside `specs/` and `docs/` that names `CLAUDE.md`, found by a search of `master` when coding starts.

**Terms used here.** *The guide*: `CLAUDE.md` as it stands on `master` when this feature's coding starts. *The index*: the new, short root `CLAUDE.md`. *Area documents*: the new files that hold each area's detail. *Start-up context*: every repo file Claude Code loads when a session starts at the repo root: the root `CLAUDE.md`, its `@` imports (recursively), any `CLAUDE.local.md`, and any `.claude/rules/` file without a `paths:` restriction. The owner's user-level `~/.claude/CLAUDE.md` and auto-memory are outside the measure.

## Clarifications

### Session 2026-12-24

These were answered by the minimal-scope reviewing agent (agent 2), not the owner, under the owner's multi-agent pipeline.

- Q: The paid-tiers text in the guide gives the tier price labels in dollars, and the owner's standing rule forbids prices or dollar costs in committed files; how does the move handle them? → A: The move deletes the two parenthesized dollar figures after Plus and Pro. The same bullet already says each tier's price label is config (`Tiers` in appsettings.json), so no sentence is added. It is the move's one content correction, listed with the other rewordings.
- Q: Besides the start-up context, must each area's reading set (the index plus that area's documents) stay under a size budget? → A: No. Only the start-up context is measured; area documents are read on demand, and their size follows from the text they hold, which moves as written.
- Q: Which constitution version bump does the change need? → A: PATCH, from whatever version the constitution has when coding starts: the change rewords how it refers to `CLAUDE.md` and extends its agreement rule to the area documents, and adds, removes or redefines no principle.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every agent starts small and still finds everything (Priority: P1)

An agent starting any task in the repo receives the goal, the commands, the working rules every task needs and a map of where each area's detail lives, at a fraction of today's size. When its task touches an area, it follows the map to that area's documents and finds there every piece of guidance the guide had about it.

**Why this priority**: This is the cost the issue exists to cut, and the split is only acceptable if no guidance is lost or made hard to find.

**Independent Test**: Measure the start-up context; check the guide against the index and area documents sentence by sentence; for a sample of areas, follow the map and check the area's guidance is there.

**Acceptance Scenarios**:

1. **Given** the split is merged, **When** an agent session starts at the repo root, **Then** its start-up context is at most 25,000 bytes, and the branch, pull request, merged-PR cleanup, encoding, Spec Kit and CI rules are in it.
2. **Given** a task that changes the Optimizer, **When** the agent reads the index and the documents the map names for the Optimizer, **Then** every passage the guide had about the Optimizer is in them.
3. **Given** a change in one area that a rule documented in another area governs (for example adding a field to `SimulationParameters`, which needs the copy helpers in the Optimizer and the Strategy Lab extended), **When** the agent reads the documents for the area it is changing, **Then** it finds the rule or a pointer to it.

---

### User Story 2 - The files that point at the guide still agree (Priority: P2)

The constitution, the `/feature` skill and the reviewer agents still point to the right place, and whoever documents a later change knows which file to edit.

**Why this priority**: Governance files that point at moved text, or an index with no rule for where new text goes, undo the split.

**Independent Test**: Follow every reference to `CLAUDE.md` in the pointing files and check each lands on the content it names; read the index for where a new feature's documentation goes.

**Acceptance Scenarios**:

1. **Given** the constitution's description of `CLAUDE.md` and its agreement rule, **When** the split is merged, **Then** it describes the index and area documents, its agreement rule covers them, and its version and Last Amended date are raised.
2. **Given** the pointers in the pointing files (for example the `/feature` skill's to the encoding and staging rules and the merged-PR procedure, and the reviewer agents' to the architecture and the intentional quirks), **When** an agent follows them, **Then** it finds that content where the pointer says.

### Edge Cases

- **The guide changes before coding starts** (#139 has edited it since; other branches may too): the split starts from `master`'s `CLAUDE.md` at that time, so their edits are carried over; this spec does not depend on today's wording.
- **Guidance that belongs to two areas** (the Optimizer's hand-off to the Scenario runner, Free-tier locks mirrored by shared links): it has one home and the other area points to it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The root `CLAUDE.md` MUST become a short index holding: what the app is and its goal; the commands; the working rules that apply to every task (branches and pull requests, the merged-PR cleanup, tags, encoding and line endings, Spec Kit and the issue workflow, CI and deployment, the Windows locked-build gotcha); the map (FR-002); and the rule for where documentation goes: an area's detail in its area document, the index only for what it holds now, a new area a new document and map entry.
- **FR-002**: The index MUST hold a map with one entry per area document: its path, what it covers and which kinds of change should read it. The areas MUST cover at least those the issue names (the web pages, the Optimizer, the engine model, the Strategy Lab, paid tiers, Gordon, i18n).
- **FR-003**: Area documents MUST be committed, openable by the path the map gives, and not part of the start-up context as defined under Terms (not inlined in or imported by the index, and not loaded at start by any other mechanism, such as a `.claude/rules/` file without `paths:`).
- **FR-004**: No guidance may be lost: every sentence of the guide MUST appear in exactly one file, the index or an area document. The only edits allowed are new headings (an existing bold lead-in kept, or its change listed as a rewording), paragraph breaks at sentence boundaries, cross-reference wording that names the file now holding the text, the pointer sentences FR-005 and FR-006 require, rewording a term's or rule's scope from "this file" to the files it now covers, the new map and documentation-rule text, and deleting the tier price labels' two dollar figures (Clarifications). Every rewording MUST be listed in a committed `specs/016-split-claude-md/rewordings.md`, linked from the pull request, as its location and old fragment → new fragment.
- **FR-005**: Guidance needed by more than one area, including rules one area documents that a change in another must follow (such as the `SimulationParameters` copy helpers and the shared-link versioning rule), MUST have one home, with a pointer to it from each other area it affects or a place in the index.
- **FR-006**: Every reference MUST still resolve: those inside the moved text (to another section, "above"/"below", a defined term such as "the main page") in the file that now holds it, and those in the pointing files, updated to name the new home where the content left the index. In the pointing files only their references to `CLAUDE.md` may change.
- **FR-007**: Wherever the constitution names `CLAUDE.md` as governing guidance (its preamble, its agreement rule, any precedence rule), it MUST cover the index and the area documents, and its version MUST rise by PATCH with the Last Amended date updated. The same applies to the `/feature` skill's general instruction to follow `CLAUDE.md`.
- **FR-008**: The rule about which documentation is committed MUST stay unambiguous next to the area documents' location (the "`docs/` stays local" rule in the guide and the constitution, with its exceptions).
- **FR-009**: Only documentation and process files may change (no app code, test, workflow or script). New files MUST be UTF-8 without a BOM with CRLF line endings in the working copy, and `CLAUDE.md` MUST keep its no-BOM, CRLF state.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The start-up context, in bytes in the working copy, is at most 25,000, down from 138,537 (at least 80% smaller).
- **SC-002**: A sentence-by-sentence comparison of the guide with the index and area documents (both sides normalized the same way: whitespace, list and heading markers stripped, each heading and each line of the fenced code block one unit) finds 0 sentences missing and 0 in more than one file, apart from those `rewordings.md` lists.
- **SC-003**: 0 broken references: every path and section name that the index, the area documents and the pointing files use to point at guidance exists.
- **SC-004**: `dotnet test MonteCarlo.sln` and the Node tests pass unchanged, and the diff touches only `CLAUDE.md`, the new area documents, the pointing files (the constitution included) and `specs/016-split-claude-md/`.

## Assumptions

- **How guidance loads** (Claude Code): the `CLAUDE.md` files from the working directory up to the repo root load at session start; a subdirectory's `CLAUDE.md` loads only when files in it are read; a file imported with `@path` loads eagerly; `CLAUDE.local.md` loads at start; a `.claude/rules/` file loads at start unless a `paths:` restriction makes it load only when matching files are read. The plan verifies any of these it relies on, `.claude/rules/` with and without `paths:` included, before using it.
- **The size target**: 25,000 bytes. The cross-cutting parts of today's guide come to about 13,000 bytes, leaving room for the map and the documentation rule.
- **What counts as cross-cutting**: rules that apply whatever area a task touches stay in the index; everything else moves. Where borderline content goes (the intentional quirks, the allocation-free hot-path rule, the test-project paragraph) is the plan's call, within FR-005, FR-006 and SC-001.
- **Text moves as written**: no rewording beyond FR-004's allowed edits; stale facts are carried over, not corrected.
- **Where the area documents live and how many there are** is the plan's choice, within FR-003 and FR-008.
- **Sequencing**: #139 (more tab columns) has merged and #138 was abandoned; coding starts from `master` whenever the owner chooses.
- **Agent handlers**: the automated change-request handler starts from the same root `CLAUDE.md`, so it gains the smaller start-up context with no change to its prompt or workflow.

## Out of scope

- Rewriting, condensing, correcting or updating the guidance itself, stale facts included, apart from deleting the tier price labels' two dollar figures; a later spec may do that area by area.
- A per-area size budget (the index plus an area's documents under half the guide); removed by the minimal-scope review: only the start-up context is the issue's measure.
- A plan-made inventory of cross-area rules checked one by one in the PR (was FR-007 and SC-006); removed by the minimal-scope review: FR-005's one-home-plus-pointer rule and the acceptance example cover it.
- A separate success criterion for no sentence in two files (was SC-003); merged into SC-002, the same comparison.
- A separate requirement that each piece of guidance has one home (was FR-006); merged into FR-004 (exactly one file) and FR-005 (pointers).
- A separate user story for the documentation rule (was Story 3); its rule is in FR-001 and its reference checks in Story 2.
- The Key Entities section and edge cases already covered by a requirement (references inside the guide, the `docs/` rule, agents that read no code, imported files, branches in flight); removed as duplicates.
- An automated test or CI check that keeps the index under its size or checks the map's links over time.
- Updating earlier specs that mention `CLAUDE.md`: they record their own time.
- The owner's private files outside the repo (the global `CLAUDE.md`, memory notes) that mention sections of this guide.
- Changes to the README, the Spec Kit skills, scripts and templates, or the agent handlers' prompts and workflows, except a pointing file's references to `CLAUDE.md` (FR-006).
- Splitting other large files.
- Resolving conflicts in other branches that edit the old `CLAUDE.md`.
