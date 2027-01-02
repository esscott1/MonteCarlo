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

Worked out by the server (`GameDecisions.Offers`, **as built**: the plan first had `drive-decisions.js` work them out, which would have put the rules in two places) from the plan as driven so far, and sent with every replay as `offers`, one entry per year from the last decision's year on. The page posts once with no decisions when a trip starts, to have them; `drive-decisions.js` only reads them (`offerIn`).

| Offer | Open when |
|---|---|
| `spend` | every year but the last |
| `work: stopWork` | the job (or the return to it) pays past December 31 of the year |
| `work: keepWorking` | the last day of work falls in this year, before the plan's last day |
| `work: returnToWork` | the plan has a job, its last day is in an earlier year, and the age reached in the year is under 70 |
| `claim` | next January 1 is from the 62nd to the 70th birthday and before the plan's own start date, and the plan has a benefit. Driving past leaves the plan's own date, so nothing is taken without asking |
| `annuity` | fewer than three annuities, and the age on next January 1 (nearest birthday) is 55 to 80, the ages the Optimizer buys at. The page shows it only with the `annuity` feature |

One work decision a year. No offer in the preview, and none in the year the trip ends.

```text
{ year, spend: true,
  work:    { kind: 'stopWork' | 'keepWorking' | 'returnToWork', lastDay } | null,   // lastDay: the plan's, null once stopped
  claim:   { start, age, monthly, waitStart, waitMonthly, plannedStart, working } | null,
  annuity: { date, age } | null }
```

`claim.monthly` is what taking the turn pays, `waitMonthly` what next year's turn would (or the plan's own claim, when that comes first: `waitStart` = `plannedStart`), in whole dollars of today; `working` is true when pay is still coming the next year and the claim is before 67 (the earnings test isn't modeled, so the page warns).

## Decision

```text
{ year,                     // the calendar year it was made in; it takes hold the next January 1
  kind: 'spend',        monthlyChange, name? }          // today's dollars, a multiple of 100, the year's total change;
                                                        // name (up to 40 characters, "Spending change" without one):
                                                        // the name of the event it becomes, in the page's language
| kind: 'stopWork' | 'keepWorking' | 'returnToWork'
| kind: 'claim'
| kind: 'annuity',      amount, paidWith: 'taxDeferred' | 'afterTax', cola }
```

- At most one spend, one work decision and one claim a year (the page adds a year's − and + presses into its one `spend`, and drops it when they cancel out; `annuity` may repeat up to the three a plan holds).
- The list is ordered by year. "Start over" and a new market empty it.

**What each becomes in the plan** (`GameDecisions.Apply`, C#)

| Decision in year Y | Plan change |
|---|---|
| `spend` | a spending event from January 1, Y+1: `monthlyChange × 12` a year, in today's dollars |
| `stopWork` | the job's (or the current return's) last day is December 31, Y |
| `keepWorking` | a last day of December 31, Y becomes the plan's last day. A last day earlier in Y stays (the year is already driven) and work goes on from January 1, Y+1 to the plan's last day as a `WorkPeriod`, so the months between are without pay and `leftOut` has `returnToWork`. Until a `stopWork` |
| `returnToWork` | a `WorkPeriod` from January 1, Y+1 to the plan's last day, until a `stopWork` |
| `claim` | Social Security starts on January 1, Y+1 (**as built**: the plan said the birthday in Y+1, which would have moved the claim inside a year the decision must not change only by luck of the birthday, and made "turn at 62" depend on it); the amount is `SocialSecurityCurve.FromClaim(plan's claim)` read at the age in whole months on that date, rounded to whole dollars |
| `annuity` | a SPIA, a planned purchase dated January 1, Y+1, paid with the named money; the payment is today's best rate at the age on that date × amount ÷ 100,000 (× 0.9 with the rising payment, which Tax Deferred money allows only from 59½) |

**Validation** (400, keyed `decisions[i].<field>`): the year inside the plan and not its last; in order; the kind open in that year by the table above, judged on the plan as driven up to it; a spend change that is a multiple of 100 and doesn't take the desired spend below 0; an annuity amount of at least 10,000 and no more than three annuities in all. The station on the page limits the amount to what the chosen money holds in the year shown; the server doesn't check it against a balance, since the engine buys as much as the market's balance allows, as for any planned purchase, and the year's sign says when it bought part.

## Replay answer

```text
{ run,             // one run: years, laterYears, shortYears, failureYear, as /api/run sends a run
  planAsDriven,    // a /api/run body holding the decisions the planner can hold
  leftOut,         // [ 'returnToWork' | 'spendChanges' ] , empty when nothing was
  claimOffers,     // [{ age, monthly }] for 62-70 from the plan's claim, today's dollars
  offers,          // what each year offers, from the last decision's year on (above)
  desiredMonthly,  // the monthly spend in today's dollars after every spend change
  asSetUp: { endingBalance, shortYears, failureYear } }   // the same market with no decisions, for the ending
```

**Spend changes beyond the planner's events.** A plan holds 7 spending events. The first spend changes that fit become `other` events in `planAsDriven`; later ones are still driven (the engine's parameters hold them) and `leftOut` has `spendChanges`.

**Per-annuity lists.** After an annuity is bought, every year of the replay lists one more annuity (`annuityIncomeEach`, `annuityPaymentsEach`, `annuityPurchasedEach`, `annuityPurchaseShareEach` gain a trailing 0 in the years before it's bought); every other figure of those years is unchanged.
