# Research: Stop-work date solver

All timings are from a throwaway prototype outside the repo (Release build, the owner's computer, 12 cores), calling the Optimizer in process. They are not timings of a real request.

Three households were measured, each with a job from the plan start:

- **default**: the Scenario runner's defaults with $10,000 a month of pay (plan start 2027-01-01, born 1969-07-07, 40 years, $1M arriving in year 10);
- **modest**: $500,000 Tax Deferred, $100,000 Brokerage, $9,000 pay, nothing arriving;
- **young**: born 1982-03-01, 50 years, $12,000 pay, nothing arriving.

## R1. Checking every year with Optimize is too slow

One Optimize run with annuities weighed takes 0.8 to 1.4 s for the default household, 0.3 to 0.55 s for modest and 0.1 to 0.4 s for young. Running all of them (0 to the horizon) takes about 33 s, 17 s and 8 s. Without annuities the default household's run takes 0.15 to 0.22 s.

**Decision**: don't check every year with Optimize.

**Alternatives considered**:

- *Bisect the years.* Rejected: spend isn't always higher with more work. For the default household it was 15,019, 14,946, 15,018 and 14,843 $/mo at 32, 33, 34 and 35 years (FR-006).
- *Leave annuities out.* Fast enough, but it would disagree with Optimize (FR-009, FR-010). The owner chose to keep them.
- *A simpler estimate of each year's spend.* Rejected: a second calculation that could disagree (constitution II).

## R2. Screen and verify

**Decision**: a pass/fail **screen** at the asked spend skips years, and Optimize **verifies** the year it finds and the one before.

The screen asks, for one number of years: does any claiming age Optimize would weigh, with any order and conversion line, on any of a small set of annuity plans, keep enough of the 167 paths at this spend? It stops at the first that does, and abandons a candidate as soon as it can't reach the count.

Measured on the default household, against every year checked with Optimize:

| Spends | Wrong answers | Median | 9 in 10 within | Slowest | Over 5 s |
|---|---|---|---|---|---|
| 41 round spends over the range | 0 | 2.5 to 2.7 s | 3.7 s | 8.9 s | 3 |
| 79 spends on the boundaries between years | 0 | 3.1 s | 6.7 s | 8.2 s | not counted |

The screen itself averaged about 1 s (slowest 2.6 s); the rest is Optimize runs. Modest answered in at most about 2 s and young in at most about 1.6 s.

**Rationale**: the answer is always an Optimize run, so it can't claim a year Optimize wouldn't allow.

**Owner's decision (2026-12-29)**: 5 seconds can't be promised, so the limit is 10, with most answers within 5 (spec SC-004).

## R3. The search

With `N` years of work from 0 to the horizon, and `known` the years already run through Optimize:

1. Take the first `N` that either is known and allows the spend, or is unknown and passes the screen.
2. If there is none: when the horizon is already known, the answer is "not reachable"; otherwise run Optimize at the horizon and go back to 1.
3. If that `N` is unknown, run it and go back to 1.
4. If `N` is above 0 and `N − 1` is unknown, run it and go back to 1.
5. The answer is `N`.

Each pass runs at most one new year, so the loop ends.

**The screen's annuity plans**:

- no purchase;
- "as much as possible" plans: at retirement, the largest candidate of each kind (funding, level or COLA) or none; for each money-arriving row, everything available, level and COLA where allowed, or none; every combination;
- the purchases each Optimize run of this question chose, and those purchases without the later ones;
- with planned purchases entered, also each set of them: all kept, all dropped, and what each Optimize run kept.

A plan whose money-arriving row can't be bought with is skipped, and a household outside the purchase ages (55 to 80) screens only "no purchase".

## R4. Other targets

The runner's Optimize aims at 82.5%, the midpoint of 80-85. A target of 50 or 99 can't be written as a `SurvivalRange` midpoint (whole percents, minimum below maximum).

**Decision**: an internal `AimAt` on `OptimizationInputs`, used in place of the range's midpoint where a spend is read from the break-evens. Null everywhere else.

**Rationale**: one place reads the target (`SpendingOptimizer.BestCandidate`), and 82.5 / 100 is exactly the number 80-85 gives today, so the default target matches the runner bit for bit.

The paths needed are `ceil(target × 167)`, 138 at 82.5%.

## R5. What counts as "allows the spend"

The runner's page shows `Math.round(annual / 12)`. A year counts when that number is at least the asked monthly spend, which is the same as `annual ≥ (ceil(spend) − 0.5) × 12`; the screen tests that figure.

**Survival reached** is counted on the answering plan (its annuities, claiming age, order and conversion line) at the lower of the asked annual spend and Optimize's own annual spend, so it is never below the target because of the rounding.

## R6. "Not reachable" and the best survival

**Decision**: after the screen finds nothing, one more pass finds the most paths any year, claiming age, pair and annuity plan keeps at the asked spend, from the horizon down, ties going to the fewer years.

Measured: default at $17,000 a month, 42 of 167 paths in 1.7 s; at $20,000, 2 in 1.1 s; at $30,000 and more, none in about 0.75 s; modest about 0.3 s. A "not reachable" answer is then about 5 s at worst.

## R7. Endpoints

**Decision**: plain JSON answers, not a stream, like `/api/run/optimize-social-security`. A second endpoint for "one more year".

**Rationale**: the consumer is a program that words the finished answer. One more year takes the answered years from the caller, so nothing is stored and no search is repeated: two Optimize runs, about 2 s.

The search runs off the request thread and stops when the caller goes away.

## R8. Effect of the computer

One Optimize run, default household, 12 cores, at 3, 10, 20 and 32 years:

| Household | 12 cores | 2 cores |
|---|---|---|
| no planned purchase | 0.8 to 1.0 s | 1.2 to 2.5 s |
| 1 planned annuity | 1.5 to 2.2 s | 2.4 to 5.5 s |
| 3 planned annuities | 2.3 to 3.1 s | 3.5 to 7.9 s |
| 3 money-arriving rows | 1.0 to 1.2 s | 1.5 to 3.3 s |

The whole prototype at 2 cores, default household, 41 round spends: no wrong answer, median 4.0 s, 9 in 10 within 6.3 s, slowest 10.5 s, 8 over 5 s. A server's cores are likely slower than this computer's, so these are a lower bound.
