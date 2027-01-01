# Data model: Play the game

Nothing here is stored on the server. All of it lives in the page while the game is open; the plan alone is kept for the tab's session.

## Plan

The saved inputs file's `inputs` object, version 2 (`specs/032-life-phases/contracts/inputs-file-v2.md`): `shared` and `runner`, values as the strings the Scenario runner's fields hold.

| Operation | Where | Rule |
|---|---|---|
| From a file | `InputsFile.parse` | whole or not at all; a `runner` file is complete; an `optimizer` file lacks the monthly spend and the Social Security claim, which Thomas asks (pull request B; refused in A) |
| From Thomas | `thomas-script.js` | starts as the Scenario runner's defaults (read from `index.html`'s own default values, which a test compares) and each answer writes fields |
| To a request | `PlanRequest.toRequest(inputs, { freeDefaults, can, rate })` | the body `app.js`'s `runRequest()` would post for the same inputs; `iterations` always 99 |
| From a request | `PlanRequest.toInputs(request)` | for the plan as driven; `toInputs(toRequest(x))` gives `x` back for every example file |
| Tier limits | `PlanRequest.limit(inputs, me)` | fields the tier can't change take their Free values; returns the kinds changed, for the note |
| Kept | `sessionStorage.playPlan` | the `inputs` and how it was made (`file` or `thomas`); cleared by "Start a new plan" |

## Question (Thomas's script)

```text
{ id, tab, fills: [file field names], kind: 'essential' | 'verify', input: 'date' | 'money' | 'choice' | 'age' | 'percent' | 'rows',
  default, ask(plan), says(plan), valid(answer, plan), apply(answer, plan), needs: feature | null, when(plan) }
```

- `tab` is one of the seven (`demographics`, `assetClasses`, `yourMoney`, `otherIncome`, `employment`, `lifePhases`, `annuity`).
- `needs` names the feature the input is locked behind; without it the question is said, not asked (story 3, scenario 5).
- `when` leaves a question out when it can't apply (the last day of work with no job).

**Essentials, in order**

| # | Tab | Question | Fills |
|---|---|---|---|
| 1 | Demographics | When were you born? | `birthdate` |
| 2 | Demographics | When does the plan start? (default: the first of this month) | `retirementDate` |
| 3 | Demographics | Single, or married filing jointly? | `filingStatus` (and the standard deduction's default) |
| 4 | Your Money | Tax Deferred balance | `initialTaxableBalance` |
| 5 | Your Money | Roth balance | the Roth total, or basis and gain for a tier with the split |
| 6 | Your Money | Brokerage balance | the Brokerage total, or basis and gain |
| 7 | Employment | Are you still working? Monthly pay before tax | `employmentMonthlyGross` |
| 8 | Employment | Your last day of work (only with pay) | `employmentEndDate` |
| 9 | Other Income | Social Security: monthly amount at 67 | kept for 10 |
| 10 | Other Income | When will you start it? (62-70) | `socialSecurityStartDate`, `socialSecurityMonthlyAmount` (the amount at 67 moved along `SocialSecurityShape`) |
| 11 | (the focus above the tabs) | How much do you want to spend a month? | `withdrawal` |

**Defaults to verify, in order** (each: "That's right" or "Change it")

| # | Tab | Default stated | Needs |
|---|---|---|---|
| 12 | Other Income | $1,000,000 after tax arrives 10 years in | `inheritance` |
| 13 | Demographics | The plan runs through age 95 | none |
| 14 | Asset Classes | 60% stocks, 30% bonds, 10% cash | none |
| 15 | Asset Classes | Each class's return and swings, and how stocks and bonds move together | `custom-returns` |
| 16 | Your Money | Roth conversions allowed | `roth-conversions` |
| 17 | Other Income | The standard deduction | `standard-deduction` |
| 18 | Life Phases | Slow-go from 75, later-life care from 85 | none |
| 19 | Life Phases | No lasting changes to spending (a mortgage paid off, Medicare starting, care, other) | `graduated-withdrawals` |
| 20 | Annuity | No annuity planned | `annuity` |

Changing 12 takes up to three rows; 19 up to seven events; 20 up to three annuities (amount, type, money, purchase date; the payment from today's rate). The job's start date (the plan start) and the number of runs (99) are the deliberately fixed fields; the guard test lists them.

**State**: `position` in the list, `answers` (so Back restores them), and `plan`. Uploading at any point replaces the plan and ends the interview.

## Market

One of `worst`, `p10`, `p50`, `p90`, `best` (`GameTrip.MARKETS`), and the run it picks from the first `/api/run` answer. For a replay it is reduced to a **market path**:

```text
{ withdrawalStrategy, rothConversionTarget,            // as /api/run reported them
  years: [{ rate, stock, bond, cash }] }               // one per model year, years then laterYears
```

## Trip

`GameTrip`'s trip as built for the Game tab (`years`, each with `calendarYear`, `age`, `spent`, `desired`, `balance`, `charge`, `recharge`, `returns`, `signs`, `rough`; and an ending `finish`, `arrived`, `wall` or `preview`). The game adds, per year, `offers` (below) and, for the mirror, nothing: the mirror reads the year before.

**Scene states** (`data-state` on the scene, which the tests read): `parked` → `driving` ⇄ `paused` → `finished` | `arrived` | `wall` | `preview-end`; `station` while the annuity station is open.

## Offer (which decisions are open in a year)

Worked out by `drive-decisions.js` from the plan as driven so far and the year:

| Offer | Open when |
|---|---|
| `spend` | every year but the last |
| `stopWork` | the year has pay and is not the plan's last |
| `keepWorking` | the job's last day falls in this year |
| `returnToWork` | the plan has a job, the year has no pay, the age reached is under 70 |
| `claim` | the age reached is 62 to 69 and Social Security hasn't started; at 70 it is taken without asking |
| `annuity` | fewer than three annuities, and the age on next January 1 (nearest birthday) is 55 to 80, the ages the Optimizer buys at |

No offer in the preview, and none in the year the trip ends.

## Decision

```text
{ year,                     // the calendar year it was made in; it takes hold the next January 1
  kind: 'spend',        monthlyChange }                 // today's dollars, a multiple of 100, the year's total change
| kind: 'stopWork' | 'keepWorking' | 'returnToWork'
| kind: 'claim'
| kind: 'annuity',      amount, paidWith: 'taxDeferred' | 'afterTax', cola }
```

- At most one decision of each kind a year (a second `spend` in a year replaces the first; `annuity` may repeat up to the three a plan holds).
- The list is ordered by year. "Start over" and a new market empty it.

**What each becomes in the plan** (`GameDecisions.Apply`, C#)

| Decision in year Y | Plan change |
|---|---|
| `spend` | a spending event from January 1, Y+1: `monthlyChange × 12` a year, in today's dollars |
| `stopWork` | the job's (or the current return's) last day is December 31, Y |
| `keepWorking` | the job's last day becomes the plan's last day, until a `stopWork` |
| `returnToWork` | a `WorkPeriod` from January 1, Y+1 to the plan's last day, until a `stopWork` |
| `claim` | the Social Security start is the birthday in Y+1 (or at 70: the 70th birthday); the amount is `SocialSecurityCurve.FromClaim(plan's claim)` read at that age |
| `annuity` | a SPIA, a planned purchase dated January 1, Y+1, paid with the named money; the payment is today's best rate at the age on that date × amount ÷ 100,000 (× 0.9 with the rising payment, which Tax Deferred money allows only from 59½) |

**Validation** (400, keyed `decisions[i].<field>`): the year inside the plan and not its last; in order; the kind open in that year by the table above, judged on the plan as driven up to it; a spend change that is a multiple of 100 and doesn't take the desired spend below 0; an annuity amount of at least 10,000 and no more than three annuities in all. The station on the page limits the amount to what the chosen money holds in the year shown; the server doesn't check it against a balance, since the engine buys as much as the market's balance allows, as for any planned purchase, and the year's sign says when it bought part.

## Replay answer

```text
{ run,             // one run: years, laterYears, shortYears, failureYear, as /api/run sends a run
  planAsDriven,    // a /api/run body holding the decisions the planner can hold
  leftOut,         // [ 'returnToWork' | 'spendChanges' ] , empty when nothing was
  claimOffers,     // [{ age, monthly }] for 62-70 from the plan's claim, today's dollars: the turn's signs
  asSetUp: { endingBalance, shortYears, failureYear } }   // the same market with no decisions, for the ending
```
