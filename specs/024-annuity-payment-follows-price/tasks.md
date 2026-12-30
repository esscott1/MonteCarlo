# Tasks: An annuity's monthly payment follows its purchase price

**Input**: Design documents from `specs/024-annuity-payment-follows-price/`

**Tests**: Required (SC-006 and the constitution). In each phase, write the tests first and see them fail.

**Paths**: `Web/` is `MonteCarloSimulation.Web/`, `Web.Tests/` is `MonteCarloSimulation.Web.Tests/`.

## Phase 1: Setup

- [X] T001 In `tests/browser/`, run `npm ci` and `npx playwright install chromium`, then record a green baseline of `dotnet test MonteCarlo.sln`, the Node tests (Git Bash) and `npm test`

## Phase 2: Foundational (the rate and its arithmetic, needed by every story)

- [X] T002 [P] Tests in `Web.Tests/SpiaRateTests.cs` for `RateFor` and `?wait=`:
  - `RateFor` with no wait equals `MonthlyPer100k` at every age 55-80, both sexes
  - ages 0-120 give a positive rate that never falls, both sexes
  - the rate rises with every month of wait 1-24, and wait 0 is the SPIA's
  - `MonthlyPer100k` is still null at 54.4 and 80.6
  - `wait` of -1, 25 or 1.5 is a 400 keyed `wait` (so read it as a number, not a whole number); omitted gives today's response
  - age 85 answers with `estimated` true and `reason` `age`; replace the test expecting null there
- [X] T003 [P] Tests in `tools/annuity-payment/annuity-payment.test.mjs` for `age`, `waitMonths` (0-24, month ends), `monthly` (one rounding with the COLA; null for a zero, empty or missing price or rate) and `matches` (within one dollar), loading the script with `vm` as `tools/run-sort/run-sort.test.mjs` does
- [X] T004 In `Web/SpiaPayoutModel.cs`, give `Payout` an optional wait in months (0 stays bit-identical) and add `RateFor(age, sex, waitMonths = 0)` per research R1 and R2; leave `MonthlyPer100k` unchanged
- [X] T005 In `Web/SpiaRateEndpoints.cs`, add `wait` ("Wait must be a whole number of months from 0 to 24.") and answer with `RateFor` per `contracts/annuity-payment.md`
- [X] T006 [P] Create `Web/wwwroot/annuity-payment.js` (`window.AnnuityPayment`) per the contract, and load it before `app.js` in `Web/wwwroot/index.html`
- [X] T007 [P] In `Web/wwwroot/paywall.js`, make `lockInput` keep a field read-only when unlocked if it has `data-page-readonly` (R8)

**Checkpoint**: T002 and T003 pass.

## Phase 3: User Story 1 - The payment always matches the price (P1) MVP

**Goal**: Unchecked rows follow the table; no run uses an old payment.

**Independent test**: Halve a handed-off annuity's price and press Run at once: the payment shown and sent both halve.

- [X] T008 [P] [US1] Browser tests in `tests/browser/flows/annuity-payment.spec.js`:
  - a new row starts unchecked, read-only, with a payment matching the rate service's figure for its price
  - changing the price, purchase date, birthdate and COLA each updates it
  - changing the purchase date with the rate response held back, then pressing Run: the request waits and carries the new payment
  - the same for Optimize and Optimize Social Security
  - the rate request failing: Run sends nothing, the Annuity tab opens with the message; with it working again, the next Run goes ahead
  - adding a money-arriving row leaves the payment read-only
  - switching language changes the rate line's text but not the payment or the box
- [X] T009 [US1] In `Web/wwwroot/index.html`, add the **I have my own quote** checkbox (`annuityOwnQuote`, unchecked, `data-requires="annuity"`, key `runner.annuity.ownQuote`) beside Return (monthly $), remove the **Use this rate** button, and reword the payment's title
- [X] T010 [US1] In `Web/wwwroot/app.js`, replace `initAnnuityCola`, `setColaPriced`, `useAnnuityRate` and `COLA_FACTOR` with `syncAnnuityPayment(row)`: the row's rate key (age to 4 decimals, gender, wait), the payment from `AnnuityPayment.monthly`, the field empty while its rate is unknown, and read-only through `data-page-readonly`. Call it on every change listed in the plan, on tier changes, and after a row is added; focus the new row's Investment Amount
- [X] T011 [US1] In `Web/wwwroot/app.js`, add `annuityPaymentsReady()` per research R4 (wait, retry a failed lookup once, repeat if inputs changed) and await it after `Paywall.ready` in the form's submit handler, Optimize and `optimizeSocialSecurity`. On failure, show the message on the row's own-quote box, clear it afterwards, and report an errors result through `runner:result`
- [X] T012 [US1] In `Web/wwwroot/styles.css`, style the read-only payment from the existing colour tokens, light and dark
- [X] T013 [US1] Add `runner.annuity.ownQuote`, the reworded title and `runner.rate.failed` to `Web/wwwroot/i18n/en.json` and `es.json`; remove `runner.rate.use`
- [X] T014 [US1] Update `tests/browser/fields/runner.js`: add `annuityOwnQuote{i}`, check it first for `annuityMonthlyAmount{i}`, and update the COLA's dependent payment; keep `PagesTests`' COLA factor check in `Web.Tests/PagesTests.cs` pointed at `annuity-payment.js`

**Checkpoint**: The reported bug is fixed.

## Phase 4: User Story 2 - Use my own quote (P2)

**Goal**: A typed quote is the visitor's alone.

**Independent test**: Check, type, change the price, run: the typed payment is sent.

- [X] T015 [P] [US2] Browser tests in `tests/browser/flows/annuity-payment.spec.js`: checking keeps the figure and allows typing; price, date, birthdate and COLA changes leave the quote and update the rate line; unchecking restores the table's payment; two rows are independent; a failed rate lookup doesn't stop a run with a quote; a Free visitor has no annuity rows
- [X] T016 [US2] In `Web/wwwroot/app.js`, handle the box in `syncAnnuityPayment` and `annuityPaymentsReady` (checked rows are never written to and never waited for)

## Phase 5: User Story 3 - A close estimate where the table has no rate (P3)

**Goal**: DIAs and ages outside 55-80 follow their estimates, labeled.

**Independent test**: Turn a SPIA into a DIA starting 2 years later: the payment rises, labeled an estimate.

- [X] T017 [P] [US3] Browser tests in `tests/browser/flows/annuity-payment.spec.js`: SPIA to DIA and back; a later start pays more and an earlier one less; purchases at 50 and 85 get a labeled estimate; halving a DIA's price halves its payment to the dollar
- [X] T018 [US3] In `Web/wwwroot/app.js`, send the wait for a DIA and word the rate line for a DIA, for an age outside 55-80, and for both
- [X] T019 [US3] Reword `runner.rate.dia` and `runner.rate.noAge` as estimates in `Web/wwwroot/i18n/en.json` and `es.json`

## Phase 6: User Story 4 - Scenarios that arrive already filled in (P3)

**Goal**: Hand-offs follow the table; links run as shared.

**Independent test**: A hand-off opens unchecked with the Optimizer's payment; a link with another payment opens checked with it.

- [X] T020 [P] [US4] Browser tests in `tests/browser/flows/annuity-payment.spec.js`: a hand-off and the runner's Optimize open unchecked with the Optimizer's payment to the dollar, and a kept row keeps its quote; a hand-off with a woman's rate keeps it as Pro; a link with today's payment opens unchecked, one with another payment (and one whose lookup fails) opens checked and runs with it; a version 3 link still opens
- [X] T021 [US4] In `Web/wwwroot/optimal.js`, add `sex` to each annuity handed off, from the request behind the result; in `Web/wwwroot/app.js`, keep it on the row and use it for that row's rate when `annuity-gender` is allowed
- [X] T022 [US4] In `Web/wwwroot/app.js`, have rows from `applyScenarioRequest` keep the link's payment until their rate is known or fails, then settle the box per research R7, before the run goes ahead

## Phase 7: Polish

- [X] T023 Regenerate `docs/i18n-review.csv` (`node tools/i18n/review-sheet.mjs`)
- [X] T024 [P] Update `CLAUDE.md` (the Annuity tab, the suggested SPIA rate, the hand-off and shared links) and `README.md` (its **Use this rate** paragraph)
- [X] T025 Run `npm run test:update` in `tests/browser/` only if the Annuity tab's layout baselines change, and review the diff of `tests/browser/baselines/layout/`
- [X] T026 Run the full checks in `quickstart.md`, by hand steps included, and confirm the Optimizer's seeded results are unchanged by its existing tests

## Dependencies

- Phase 2 blocks every story.
- US1 comes first. US2, US3 and US4 each need US1's `syncAnnuityPayment`; US4's checked links also need US2.
- Tasks in `app.js`, the i18n files and the spec file `annuity-payment.spec.js` run one after another, even across stories.

## Parallel opportunities

- T002 with T003; T006 with T007 and with T004-T005.
- Each story's browser tests can be written alongside the previous story's last code task.

## Implementation strategy

US1 alone fixes the reported bug, but it removes free typing, so it ships together with US2. All four stories go out in one pull request.
