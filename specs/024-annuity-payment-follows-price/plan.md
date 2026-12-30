# Implementation Plan: An annuity's monthly payment follows its purchase price

**Branch**: `feature/161-annuity-payment-follows-price` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md) | **Issue**: #161

**Input**: Feature specification from `specs/024-annuity-payment-follows-price/spec.md`

## Summary

The Scenario runner holds an annuity's price and its monthly payment as two unrelated inputs, joined only by the **Use this rate** button. This makes the payment a result of the row's other inputs unless the visitor checks **I have my own quote**.

- **Server:** the rate service answers for every age and for a DIA's wait, using the pricing formula it already has. It estimates where it used to answer "none".
- **Page:** a small script without DOM, `annuity-payment.js`, works out the payment. `app.js` keeps each row's payment in step, and one check before every run waits for the current payment or stops the run.

`Core` and the Optimizer don't change.

## Technical Context

**Language/Version**: C# / .NET 10 (`MonteCarloSimulation.Web`); vanilla JavaScript, no build step (`wwwroot`)

**Primary Dependencies**: None new

**Storage**: N/A

**Testing**: xUnit (`MonteCarloSimulation.Web.Tests`), `node --test` (`tools/`), Playwright (`tests/browser/`)

**Target Platform**: Current desktop and mobile browsers; ASP.NET Core on Linux

**Project Type**: Web application (static pages over a minimal API)

**Performance Goals**: A price or COLA change updates the payment with no request. A new age or wait takes one small request, kept for the visit.

**Constraints**: Run results for a given payment are unchanged; the Optimizer's results are bit-identical; shared links keep their format (version 4).

**Scale/Scope**: One page and one endpoint, up to 3 rows

## Constitution Check

| Principle | Status |
|---|---|
| I. The goal decides | Pass. No model choice changes. The Optimizer still weighs purchases at ages 55-80 only, so no lab rerun. |
| II. One engine | Pass. No simulation math is added. Annuity pricing stays in `SpiaPayoutModel` on the server; the page only multiplies its rate by the price. |
| III. Tested before it ships | Pass. Unit, endpoint, Node and browser tests below. |
| IV. English and Spanish | Pass. New and reworded strings in both languages; review sheet regenerated. |
| V. Paid features in one place | Pass. The checkbox uses the existing `annuity` feature. The server's locks don't change. |
| Records | Pass. Nothing secret or priced. |

Re-checked after design: still passes.

## Project Structure

### Documentation (this feature)

```text
specs/024-annuity-payment-follows-price/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/annuity-payment.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
MonteCarloSimulation.Web/
├── SpiaPayoutModel.cs            # Payout takes a wait; new RateFor(age, sex, waitMonths)
├── SpiaRateEndpoints.cs          # ?wait=; always a rate
└── wwwroot/
    ├── annuity-payment.js        # NEW: AnnuityPayment, no DOM or text
    ├── index.html                # the checkbox, no Use this rate button, the script
    ├── app.js                    # row payment state, the check before a run, hand-off and link rows
    ├── optimal.js                # the hand-off carries the rate's gender
    ├── paywall.js                # unlocking leaves a page-held read-only field read-only
    ├── styles.css                # the read-only payment
    └── i18n/en.json, es.json
docs/i18n-review.csv
MonteCarloSimulation.Web.Tests/SpiaRateTests.cs, PagesTests.cs
tools/annuity-payment/annuity-payment.test.mjs    # NEW
tests/browser/fields/runner.js
tests/browser/flows/annuity-payment.spec.js       # NEW
CLAUDE.md, README.md (where it describes Use this rate)
```

**Structure Decision**: Arithmetic goes in a script a Node test can pin, as `run-sort.js` and `date-fields.js` do. `app.js` holds only the wiring.

## Approach by requirement

- **FR-001, FR-011 (checkbox):** `annuityOwnQuote` in the row template, unchecked, `data-requires="annuity"`.
- **FR-002, FR-004 (following):** `syncAnnuityPayment(row)` runs on every change to the price, purchase date, type, start date, COLA, birthdate, plan start and tier. Unchecked, it writes the payment and holds the field read-only. Checked, it touches only the rate line. It replaces `useAnnuityRate`, `initAnnuityCola` and `setColaPriced`.
- **FR-003, FR-013 (unchanged rates):** `MonthlyPer100k` stays as it is, null outside 55-80, and is still what the Optimizer calls. The endpoint calls the new `RateFor`.
- **FR-005 (rate line):** the text, source and license stay on every row; the button goes.
- **FR-006, FR-008 (never an old payment):** while a rate is being looked up, the field is empty rather than showing the old figure. `annuityPaymentsReady()` is awaited by Run, Optimize and Optimize Social Security before they read the form. It waits for lookups, retries failed ones once, and otherwise stops the run (research R4). Share scenario sends the last run's request, so it's covered by Run.
- **FR-007 (estimates):** research R1 and R2.
- **FR-009 (hand-offs):** rows arrive unchecked. The page and the Optimizer must round the age the same way and use the same gender (R5, R6).
- **FR-010 (links):** the row remembers the link's payment until its rate is known, then settles the box (R7).
- **FR-012:** new keys, reworded `runner.rate.*`, and Spanish.

## Complexity Tracking

None.
