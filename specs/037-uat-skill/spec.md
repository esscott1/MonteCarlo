# Feature Specification: The /uat skill, its two tester agents and the UAT personas

**Issue**: #194 (https://github.com/esscott1/MonteCarlo/issues/194)

**Feature Branch**: `feature/194-uat-skill`

**Created**: 2027-01-01

**Status**: Draft

**Input**: The owner's confirmed summary of 2027-01-01. Where this differs from the issue's text, this spec rules.

- **Need.** The acceptance-testing skill, its two subagents and the persona files are drafted, but exist only as untracked files in the shared main folder. A session in a feature's own worktree can't use them until they are on `master`.
- **What's new.** Four things reach `master`, as drafted and changed only where a check below needs a fix:
  - the `/uat` skill (`.claude/skills/uat/SKILL.md`): `/uat game`, `/uat pages` (or `/uat tests`) and `/uat all`; `/uat` alone lists the three options and asks which;
  - the `game-uat` agent (`.claude/agents/game-uat.md`), which plays "Play the game" with the personas and reports bugs, player feedback and parity gaps against the Scenario runner and the Spending Optimizer;
  - the `tester` agent (`.claude/agents/tester.md`), which runs every automated test, explains each failure, then uses the site's pages in a browser looking for bugs;
  - the personas (`tests/uat/personas/`): a README, eleven saved inputs files (`01` to `11`) and three files that must be refused (`x1` to `x3`).
- **Who it's for.** The owner, and agents working in this repository. No visitor sees anything.
- **Out of scope.** Application code, the site's pages and the existing automated tests' behaviour. The agents' reports (`docs/uat/`) stay local and are never committed.

## Clarifications

### Session 2027-01-01

- Q: Should the project's shared tool configuration (`.mcp.json`) gain a browser tool entry, or is the browser tool each machine's own? → A: Each machine's own. The skill gives the line that adds it and stops without it.
- Q: Is the automated persona check in scope? → A: Yes, with the repository's other script tests, so the existing check runs it with no change to the check's definition.
- Q: Does "done" include a first run of each agent, with fixes to the skill and agents from what it shows? → A: No. The files are committed as drafted; what the first runs show is fixed afterwards as its own work.
- Q: How are the untracked drafts in the main folder handled? → A: Copied into the feature's worktree and left untouched; after the merge they are compared with the committed copies and removed with the owner's OK.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Acceptance testing from any worktree (Priority: P1)

The owner is reviewing a feature in its own worktree and types `/uat game`, `/uat pages` or `/uat all`. The skill, the agent it launches and the personas the agent uploads are all there, because they came with `master`.

**Why this priority**: It is the whole reason for the issue. Today the tooling exists in one folder only, and the folder where features are built and reviewed doesn't have it.

**Independent Test**: Create a fresh worktree from `master` after the merge and list the four sets of files; start a session there and see `/uat` and the two agents offered.

**Acceptance Scenarios**:

1. **Given** a worktree freshly created from `master`, **When** the owner lists the skill, the two agent files and the persona folder, **Then** all are present: the skill, both agents, the README, files `01` to `11` and files `x1` to `x3`.
2. **Given** a session in that worktree, **When** the owner types `/uat` with no word, **Then** nothing is launched and the three options (game, pages, all) are listed with a question asking which.
3. **Given** a session in that worktree, **When** the owner types `/uat game`, `/uat pages`, `/uat tests` or `/uat all`, **Then** the matching agent or agents are launched as the skill describes (`all`: the tester first, then the game agent).
4. **Given** the files as committed, **When** they are compared with the owner's drafts, **Then** every difference is one this spec's checks required, and each is named in the pull request's description.

---

### User Story 2 - The personas keep opening as intended (Priority: P1)

The persona files are saved inputs files, and the saved inputs format gains a version whenever an input is added or changed. Someone changing the format must learn at once, from the ordinary checks, when a persona no longer opens or a file that should be refused is accepted (or refused for another reason).

**Why this priority**: A persona that silently stops opening makes every later acceptance run test less than it claims, and the agent can't tell a stale persona from a bug in the game.

**Independent Test**: Run the repository's script tests; break one persona (or bump one refused file's reason) and see the run fail naming that file.

**Acceptance Scenarios**:

1. **Given** the persona files as committed, **When** each of `01` to `11` is opened with the app's own reader of saved inputs files, **Then** each opens as a file, and `11` as a Spending Optimizer file, the others as Scenario runner files.
2. **Given** the three refused files, **When** each is opened with the same reader, **Then** `x1` is refused as not an inputs file, `x2` as damaged and `x3` as from a newer version.
3. **Given** a persona that no longer opens, or a refused file that is accepted or refused for a different reason, **When** the pull request check runs, **Then** it fails and names the file.
4. **Given** the persona folder's README, **When** its table of files is compared with the folder, **Then** every file is listed and every listed file exists.

---

### User Story 3 - The existing checks are undisturbed (Priority: P2)

Adding a folder of JSON files and three instruction files must not change what the repository's checks run. The script tests and the browser suite must not pick up anything under `tests/uat/` by accident, and the pull request check must pass.

**Why this priority**: A change that is only tooling must not cost a failed or slower check for every later pull request.

**Independent Test**: Compare the list of tests each group runs before and after; the only additions are the ones this feature adds on purpose.

**Acceptance Scenarios**:

1. **Given** the feature branch, **When** the script tests run, **Then** the tests run are those on `master` plus only the persona check of story 2.
2. **Given** the feature branch, **When** the browser suite runs, **Then** it runs exactly the tests it runs on `master`, and none of them reads `tests/uat/`.
3. **Given** the pull request, **When** its check finishes, **Then** all four groups pass.

---

### User Story 4 - Someone new can find the tooling (Priority: P3)

An agent or the owner reading the project's guidance learns that `/uat` exists, what each word does, which agent does what, where the personas are and where the reports go.

**Why this priority**: The tooling works without it, but tooling nobody knows about isn't used, and the guidance is what every new session reads.

**Independent Test**: Read `CLAUDE.md` and the README alone and answer: how do I run acceptance testing, with what, and where is the report?

**Acceptance Scenarios**:

1. **Given** `CLAUDE.md`, **When** read, **Then** it names `/uat` and its three words, the `game-uat` and `tester` agents and what each is for, `tests/uat/personas/`, that reports go to `docs/uat/` which stays local, and that a new saved inputs file version means updating the personas.
2. **Given** the README, **When** read, **Then** it mentions `/uat`, the two agents and the personas, and points to the skill for detail.
3. **Given** the skill and the agents' own text, **When** compared with `CLAUDE.md` and the README, **Then** none contradicts another (the words, the agents' names, the folders, the ports).

---

### Edge Cases

- **No browser tool in the session.** The skill says so and stops, offering the tester's automated tests alone; the game agent never falls back to reading the code and guessing. This is the drafts' behaviour and stays.
- **The untracked drafts in the main folder after the merge.** Updating `master` there would be refused while untracked files of the same names exist. They are removed, with the owner's OK, once the committed copies are confirmed identical (or to differ only by this feature's named fixes).
- **A draft changes in the main folder while the feature is in progress.** The copy is taken once; before the pull request is opened the drafts are compared again and any difference is shown to the owner.
- **A persona names an input the visitor's tier can't change.** Not a fault in the file: a Free visitor sees those inputs at their Free values, which the README already says.
- **The saved inputs format gains a version later.** The persona check still passes while the old version still opens (the format's own rule); the README tells whoever adds the version to add the new input to the personas.
- **The Plus code.** It is given in the session and passed to the agent; it must not appear in any committed file or report. The committed files are checked for it.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: `master` MUST hold the `/uat` skill, the `game-uat` and `tester` agents, and the persona folder (its README, files `01` to `11` and files `x1` to `x3`), delivered through one pull request.
- **FR-002**: The committed files MUST be the owner's drafts, changed only where a requirement here needs it; each change MUST be named in the pull request's description.
- **FR-003**: `/uat` with no word, or a word other than `game`, `pages`, `tests` or `all`, MUST launch nothing, list exactly the three options and ask which.
- **FR-004**: `/uat game` MUST launch the `game-uat` agent; `/uat pages` and `/uat tests` the `tester` agent; `/uat all` the tester first and, once it has finished, the game agent.
- **FR-005**: Both agents MUST change no code, tests, specs or configuration and file no issues; their only writes are their reports and screenshots under `docs/uat/`, which is never committed.
- **FR-006**: Every persona file `01` to `11` MUST open with the app's own reader of saved inputs files; `x1`, `x2` and `x3` MUST be refused as not an inputs file, damaged and from a newer version, in that order.
- **FR-007**: An automated check that runs with the pull request check MUST fail, naming the file, when FR-006 stops holding or when the README's table and the folder's files disagree.
- **FR-008**: The script tests and the browser suite MUST NOT run, or read, anything under `tests/uat/` other than the check of FR-007.
- **FR-009**: `CLAUDE.md` MUST describe `/uat`, the two agents, the personas, where reports go, and the personas' tie to the saved inputs file version; the README MUST mention them and point to the skill.
- **FR-010**: No committed file MAY hold an access code, a secret, personal data or a price; the personas are made-up households.
- **FR-011**: The pull request check MUST pass with all four groups.
- **FR-012**: After the merge, the untracked drafts in the main folder MUST be removed only with the owner's OK and only after being compared with the committed copies.

### Key Entities

- **The skill**: the owner's entry point, `/uat <word>`; launches agents and relays their reports, nothing else.
- **A tester agent**: an instruction file for a subagent. `game-uat` plays the game; `tester` runs the tests and uses the pages.
- **A persona**: a made-up household as a saved inputs file, built to show one thing in the game (the wall, a rough road, annuity income, every kind of sign).
- **A refused file**: a file that is deliberately not a valid saved inputs file, with the one reason it must be refused for.
- **A report**: what an agent writes for the owner under `docs/uat/`; local, never committed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a worktree created from `master` after the merge, all 18 files (the skill, 2 agents, the README, 11 personas, 3 refused files) are present with no copying by hand.
- **SC-002**: 11 of 11 personas open and 3 of 3 refused files are refused for their intended reason, shown by a check that runs on every pull request.
- **SC-003**: Breaking any one persona or refused file makes that check fail with the file's name in its message.
- **SC-004**: The browser suite runs the same number of tests as on `master`; the script tests run the same plus the persona check only.
- **SC-005**: The persona check adds less than 5 seconds to the script tests.
- **SC-006**: From `CLAUDE.md` or the README alone, a reader can say how to start each of the three kinds of run and where its report is written.
- **SC-007**: The pull request's check passes on its first run after the pull request is opened.

## Assumptions

These are the defaults taken where the issue left a choice open. The owner confirmed the first four on 2027-01-01 (Clarifications).

- **The browser tool stays each machine's own.** The project's shared tool configuration gains no browser entry; the skill already says how to add one and stops without it. (The issue: "decide whether to commit a project `.mcp.json` for it or leave it to each machine".)
- **The persona check is in scope** (the issue says "consider"): it is the only thing that keeps the personas true when the file version changes.
- **A first run of each agent is not part of "done".** The files are committed as drafted; what the first `/uat` runs show about the skill and the agents' instructions is fixed afterwards, as its own work.
- **The drafts are copied, not moved.** The main folder's untracked originals stay untouched until the merge, then are removed with the owner's OK (FR-012).
- The agents' model, colours and wording are the drafts'; this feature doesn't review their instructions beyond consistency with the project's guidance (story 4, scenario 3).
- The persona check lives with the repository's other script tests, so the existing check runs it with no change to the check's definition.
- No Spanish, page text, layout baseline or field inventory changes: nothing a visitor sees changes.
