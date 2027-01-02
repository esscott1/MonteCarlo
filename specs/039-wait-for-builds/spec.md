# Feature Specification: One build or test run at a time on this machine

**Issue**: #198 (https://github.com/esscott1/MonteCarlo/issues/198)

**Feature Branch**: `feature/198-wait-for-builds`

**Created**: 2027-01-01

**Status**: Draft. The owner sent the issue straight to gate 4 on 2027-01-01; the decisions below are reviewed on the pull request.

**Input**: The issue's text, filed by the owner.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A session waits its turn (Priority: P1)

Several agent sessions work on this machine at once, each in its own worktree, and none can see the others. Each Optimize
run uses every core, so two runs at once slow both badly. Before a session builds or tests, it finds out whether
another is doing so, and waits.

**Independent Test**: With a test run going in one session, run the check in another: it reports busy and names the run.
With only the web app and the editor running, it reports free.

**Acceptance Scenarios**:

1. **Given** another session is building, testing or running the browser suite, **When** a session is about to do so,
   **Then** it waits and checks again each minute.
2. **Given** the other run is still going after 10 minutes, **Then** the session tells the owner and doesn't start.
3. **Given** only a web app started with `dotnet run`, idle build workers or the editor's `dotnet` processes, **Then**
   the check reports free.
4. **Given** the only run is one this session started, **Then** it doesn't count against it.

### Edge Cases

- Two sessions check at the same moment: both can start (accepted, see Assumptions).
- A crashed run leaves nothing to clean up: the check reads the live processes only.
- A run started by the owner by hand counts as another session's.
- A process whose parent has exited can't be traced to a session, so it counts as another's.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Before a .NET build, a .NET test run, the browser test suite, a `dotnet run` (it builds) or a Strategy Lab
  run, a session MUST check for another session's run.
- **FR-002**: While one is going, it MUST wait, checking each minute; after 10 minutes it MUST tell the owner.
- **FR-003**: It MUST never stop another session's processes to get a turn.
- **FR-004**: The check MUST count other sessions' builds, test runs, browser test runs and Strategy Lab runs, and MUST
  NOT count this session's own, a running web app, idle build or compiler servers, or the editor's processes.
- **FR-005**: `CLAUDE.md` holds the rule, the constitution agrees, and the `/feature` skill's test steps follow it. Every
  agent reads `CLAUDE.md`, the `tester` agent included.

## Success Criteria *(mandatory)*

- **SC-001**: A session following the rule starts no build or test run while another's is visible to the check.
- **SC-002**: A session left with only idle processes on the machine starts at once.

## Assumptions

- **A rule and a check, not a lock.** A lock would close the race between two checks made at the same moment, but it must
  be taken and released by every run and cleared after a crash. The check needs none of that. If sessions still collide,
  a lock is the next step.
- **The browser suite counts**: it publishes the app and drives it in browsers.
- **The Strategy Lab counts**: it uses every core.
- The Node script tests are short and don't count.
- A session's subagents share its processes, so the check doesn't hold them back from each other; a session runs one build
  or test at a time itself.
- Windows only, like the machine it protects. The PR check and the nightly run are unaffected.
- Out of scope: whether agents run only the fast tests before a PR.
