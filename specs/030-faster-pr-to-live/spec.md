# Feature Specification: Faster from pull request to live

**Issue**: #177 (https://github.com/esscott1/MonteCarlo/issues/177)

**Feature Branch**: `feature/177-faster-pr-to-live`

**Created**: 2026-12-31

**Status**: Draft

**Input**: Issue #177 and the owner's confirmed summary (2026-12-31). From opening a pull request to the change being live takes about 22 minutes: about 13 for the PR check and about 9 for the deploy after merge. Almost all of it is test time, and most of that is avoidable. The goal is about 10 minutes, without losing any protection the tests give. Only tests, workflows and documents change; site visitors see no difference.

## Background

Measured on GitHub's runners on 2026-12-31:

| Step | PR check (run 53022338671) | Deploy (run 53024490439) |
|---|---|---|
| .NET tests | 625 s | 500 s |
| Browser tests | 120 s, plus 25 s installing Chromium | not run |
| Publish and deploy | n/a | about 35 s |
| Whole run | about 13 min | about 9 min |

The .NET test projects run one after another. In that PR check, by project:

| Project | Tests | Time |
|---|---|---|
| Core.Tests | 396 | 15 s |
| StrategyLab.Tests | 27 | 2 s |
| Optimizer.Tests | 162 | 6 min 58 s |
| Web.Tests | 422 | 2 min 52 s |

Three things cause it:

1. The stop-work solver's tests (issue #163) check the solver against a full Optimize run for every number of years of work, for ten households, and each test repeats that comparison from nothing. They took Optimizer.Tests from about 1 minute to about 7.
2. The deploy runs the whole .NET suite again, minutes after the PR check passed it.
3. The PR check does everything in one job, in a row.

The deploy can't simply stop testing. The owner often has several branches open and doesn't require them to be up to date before merging, so two pull requests that each passed can clash once both are merged. The deploy is the first place the combined code is tested.

**Terms.** The **slow set** is the tests marked slow. The **fast set** is every other test: the .NET tests not marked slow, the script tests and the browser tests. The **full .NET suite** is every .NET test, slow ones included.

## Clarifications

### Session 2026-12-31

- Q: When should the slow tests run, given that a bug only they catch could be live for up to a day? → A: Nightly only. Each behaviour keeps a fast test, and the full suite still runs locally before a pull request is opened.
- Q: Should a time target missed by a little on GitHub's runners hold up the pull request? → A: No. Show the time and carry on; running long never adds another approval or check by the owner.
- Q: Should this feature also stop two close merges from deploying at the same time, where the older could finish last? → A: Yes. Deploys run one at a time and the newest merge always ends up live.

## User Scenarios & Testing *(mandatory)*

The "users" here are the people and agents who change the app: the owner, Claude in the owner's session, and the agent pipeline's handlers.

### User Story 1 - A pull request's check finishes in 5 minutes (Priority: P1)

Whoever opens a pull request learns within 5 minutes whether it is safe to merge, from one final result that covers every group of tests.

**Why this priority**: Every change waits for this check, often several times, and it is the longest wait.

**Independent Test**: Open a pull request and time its check from start to final result. Then break one test in each group, one at a time, and confirm the final result fails each time.

**Acceptance Scenarios**:

1. **Given** a pull request whose tests all pass, **When** its check runs, **Then** the final result, named `test`, is a success within 5 minutes of the start.
2. **Given** a failure in any one group (engine, web, scripts, browser), **When** the check ends, **Then** the final result is a failure and the failing group can be seen by name.
3. **Given** a group that is cancelled, skipped or never starts, **When** the check ends, **Then** the final result is not a success.
4. **Given** a new push to the same pull request, **When** the earlier check is still running, **Then** the earlier one is cancelled, as today.
5. **Given** a check started by the agent pipeline, **When** it starts and ends, **Then** the commit shows the status `CI / test (started by the agent workflow)` as pending and then as the result of all the groups together.

---

### User Story 2 - The tests are cheaper and still protect the same behaviour (Priority: P1)

The slowest tests do the same checking with less repeated work, and only truly exhaustive comparisons leave the fast set. The owner can see from the pull request that nothing went unprotected.

**Why this priority**: It gives most of the time saved, and it is where protection could be lost by accident.

**Independent Test**: Compare the list of tests before and after, and check that each test marked slow has a named fast test for the same behaviour. Break the solver on purpose and confirm the fast set fails.

**Acceptance Scenarios**:

1. **Given** the finished work, **When** its changes are listed, **Then** no file of the app, the engine, the Optimizer or the Strategy Lab has changed.
2. **Given** a test moved to the slow set, **When** the owner reads the pull request, **Then** it names the fast test that still covers that behaviour.
3. **Given** the solver changed so that its answer is one year off, **When** the fast set runs, **Then** it fails.
4. **Given** several tests that need the same calculation from the same inputs, **When** they run together, **Then** the calculation is done once.

---

### User Story 3 - The deploy tests the merged code in 6 minutes or less (Priority: P2)

After a merge, the fast set runs on the combined code, and the site is published only when every group passed.

**Why this priority**: It saves about 3 minutes a merge, and adds the browser tests, which the deploy doesn't run today. It reuses story 1's groups.

**Independent Test**: Merge a change and time the deploy from the merge to the new version being live. On a branch, confirm that a failure in any group keeps the publishing step from running.

**Acceptance Scenarios**:

1. **Given** a merge whose tests pass, **When** the deploy runs, **Then** the new version is live within 6 minutes of the workflow's start.
2. **Given** two pull requests that each passed but clash once merged, **When** the second is merged, **Then** a group fails, nothing is published, and the owner is told by GitHub's failure email.
3. **Given** a change only to the Optimizer project, **When** it is merged, **Then** it is deployed. (Today it isn't.)
4. **Given** a test group added or changed, **When** the PR check and the deploy next run, **Then** both use the change, because they share one definition.
5. **Given** a deploy still running, **When** another pull request is merged, **Then** the second deploy waits for the first, and the site ends on the newest merge.

---

### User Story 4 - Every .NET test still runs, every night (Priority: P3)

The full .NET suite runs once a day on `master`, so the exhaustive comparisons keep guarding the code.

**Why this priority**: It is the safety net for what story 2 moves out of the fast set.

**Independent Test**: Start the nightly run by hand and confirm it runs every .NET test. On a branch, break a slow test and confirm the run fails and its summary names that test.

**Acceptance Scenarios**:

1. **Given** a day has passed, **When** the scheduled time comes, **Then** the full .NET suite runs on `master` with nothing filtered out.
2. **Given** a failing test, **When** the nightly run ends, **Then** the run is marked failed and its summary names each failing test.
3. **Given** the owner wants the full suite now, **When** they start the run by hand, **Then** it runs the same way.

### Edge Cases

- A test group finds no tests to run (a mistyped filter or a moved project): the group fails rather than passing empty.
- A run is cancelled while the agent pipeline's status is pending: the status still ends as a failure, never left pending.
- Several pull requests are merged while a deploy is running: only the newest waiting one needs to run, since it holds the others' changes.
- A pull request changes the shared test definition itself: its check uses the changed definition, so a mistake shows before the merge.
- A saved package cache is missing or out of date: packages are downloaded as today, and the result is the same.
- GitHub turns off scheduled runs in a public repository after 60 days without activity: the documents say so, and starting the run by hand still works.

## Requirements *(mandatory)*

### Functional Requirements

**The tests**

- **FR-001**: Only tests, workflows, documents and this spec change. No file under the Core, Optimizer, Web or Strategy Lab projects changes; their test projects may.
- **FR-002**: The tests to slim are chosen by measurement. The pull request lists the ten slowest tests before and after.
- **FR-003**: The stop-work solver's comparisons with Optimize are calculated once per household and target, and shared by the tests that need them. Their simulated market count is lowered where the test doesn't depend on a particular count.
- **FR-004**: Expected values that depend on the market count are recalculated from the unchanged app code, with a comment saying how. A test that pins figures at 167 markets on purpose either keeps 167 in the slow set or is recalculated this way.
- **FR-005**: Exhaustive comparisons that are still long after FR-003 are marked slow. Every behaviour keeps at least one test in the fast set, and the pull request names it for each test moved.
- **FR-006**: The web tests for the stop-work, runner Optimize, Optimizer and paid-tier endpoints are reviewed the same way: where several tests send the same request to read different parts of the answer, it is sent once and shared.
- **FR-007**: No test is deleted without a named replacement, no assertion is loosened, no tolerance is widened and no retry is added. The browser suite's rules (two workers, no retries, no fixed waits, the offline and coverage guards, the layout tolerance) stay as they are.

**The PR check**

- **FR-008**: The fast set runs as four groups at the same time: engine (Core, Strategy Lab and Optimizer tests), web (Web tests), scripts (the Node tests) and browser (the Playwright suite, its report kept as now).
- **FR-009**: A final job named `test` always runs and succeeds only when all four groups succeeded.
- **FR-010**: The agent pipeline's commit status keeps its name and meaning: pending at the start, then the result of all four groups. The pipeline's scripts and their tests don't change.
- **FR-011**: A new push still cancels the check it replaces.
- **FR-012**: Downloaded packages are kept between runs and refreshed when the projects' package lists change.
- **FR-013**: A group that runs no tests fails.

**The deploy**

- **FR-014**: The PR check and the deploy use one shared definition of the four groups.
- **FR-015**: The deploy runs the four groups on the merged commit and publishes only when every one succeeded. Otherwise it publishes nothing and the workflow fails.
- **FR-016**: A change to the Optimizer project or to the shared test definition also starts the deploy workflow.
- **FR-017**: Deploys run one at a time. A running deploy is never cancelled by a newer merge, and the newest merge is always the last one published.
- **FR-018**: No repository setting or branch rule is added or changed.

**The nightly run**

- **FR-019**: Once a day, and whenever started by hand, the full .NET suite runs on `master` with no filter.
- **FR-020**: A failed nightly run fails its workflow, and its summary names the failing tests.

**The documents**

- **FR-021**: `CLAUDE.md` (Commands and Deployment), `README.md` and the constitution describe the slow set, how to run everything locally, what each workflow runs, the shared definition and the nightly run, and agree with each other.
- **FR-022**: Before a pull request is opened, the full .NET suite, slow tests included, still passes locally, as the constitution requires today.

## Success Criteria *(mandatory)*

### Measurable Outcomes

Measured on GitHub's runners and reported in the pull request beside the figures above. A missed time target (SC-001 to SC-003) is reported with what the time was spent on; it doesn't hold up the pull request or need another approval. SC-004 to SC-006 must be met.

- **SC-001**: A pull request's check takes 5 minutes or less from start to final result (about 13 before).
- **SC-002**: A deploy takes 6 minutes or less from start to live, tests included (about 9 before).
- **SC-003**: The Optimizer tests take 90 seconds or less in the PR check (6 min 58 s before).
- **SC-004**: Every .NET test that existed before runs at least once a day, or has a named replacement that does. The script and browser tests all still run on every pull request, and now on every deploy too.
- **SC-005**: Every test moved to the slow set has a named fast test for the same behaviour.
- **SC-006**: A failure in any one group stops the merge check from passing and stops the site from being published.

SC-002 can only be measured by a real deploy, so it is confirmed on the first deploy after the merge.

## Assumptions

- Lowering the market count is not loosening an assertion: the comparison with Optimize stays exact, on fewer markets, and exhaustive versions stay in the slow set.
- The nightly run covers the .NET tests only. The script and browser tests have no slow set and already run on every pull request and deploy.
- "Start" is when the workflow run begins, and the targets are for a normal run with a warm package cache. A deploy that waited for an earlier one is timed from when it starts running.
- The workflow's trigger rules stay path-based: a merge that touches only documents or tests doesn't deploy.

## Out of Scope

- The solver's speed on the live site (issue #170).
- Running .NET test projects in parallel inside one job. The Optimizer already uses every core, so they would mostly wait on each other.
- Any branch protection rule or required check.
