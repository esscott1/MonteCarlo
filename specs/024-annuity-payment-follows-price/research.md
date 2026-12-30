# Research: An annuity's monthly payment follows its purchase price

## R1. Rates for ages outside 55-80

- **Decision**: Use `SpiaPayoutModel`'s existing formula at the nearest whole age, with no age limit, labeled an estimate.
- **Rationale**: It already fills in the ages between the published figures, so it joins them without a jump. A trial fit to the December 2026 figures gave, per 100,000 a month: age 40, 565; 50, 595; 54, 614; 55, 620; 80, 1,067; 81, 1,109; 90, 1,593; 100, 1,938. It keeps rising and levels off near 1,950, because the first 5 years are always paid.
- **Alternatives**: Holding the age 55 and 80 rates flat is simpler but further off (a purchase at 90 would be about a third too low). Requiring a quote was the first decision; the owner replaced it.

## R2. Rates for a DIA

- **Decision**: The SPIA rate for the age at purchase × (formula payout with the wait ÷ formula payout without it). The formula leaves out the payments missed during the wait, and the 5 guaranteed years start with the first payment. The wait is counted in whole months, 0 to 24.
- **Rationale**: Scaling the SPIA rate, rather than using the formula's figure directly, keeps a published rate as the starting point, so a DIA with a wait under a month pays exactly the SPIA's rate. The payment always rises with the wait. In the trial fit at 60: 656 with no wait, 709 after 12 months, 767 after 24.
- **Limit**: There are no published DIA rates to check against. Real DIAs may differ in what they pay on a death during the wait.
- **Alternatives**: The SPIA rate at the age payments start ignores the growth during the wait. A second data source has licensing and upkeep costs.

## R3. Where the payment is worked out

- **Decision**: The server gives a monthly rate per 100,000; the page multiplies by the price, and by 0.9 with the COLA, then rounds once to whole dollars.
- **Rationale**: Price and COLA changes then need no request. The Optimizer uses the same product. Today's suggestion rounds twice (before and after the COLA), which can differ from the Optimizer by a dollar.

## R4. Stopping a run

- **Decision**: One awaited check before the form is read. If a rate still can't be had, the message goes on the row's **I have my own quote** box, the Annuity tab opens on it, and the same message shows where run errors do.
- **Rationale**: Browsers don't check read-only fields, so the payment field can't carry the message. A message left in place would block the next press of Run before it could retry, so it's cleared after it's shown. The error result also tells Gordon that a run it started has ended.
- **Detail**: Inputs can change while the check waits, so it repeats until every row's payment belongs to the row as it stands.

## R5. The age sent to the server

- **Decision**: Send the age with 4 decimals instead of 2.
- **Rationale**: The server rounds to the nearest whole age. With 2 decimals, 60.496 is sent as 60.50 and priced at 61, while the Optimizer prices it at 60. A day is 0.0027 of a year, so 4 decimals keep days apart.

## R6. Gender

- **Decision**: No visible change. The Optimizer's hand-off carries the gender its rate used, and the row uses it for its own lookups when the visitor's tier allows it.
- **Rationale**: A Pro visitor can pick a woman's rate on the Optimal page. Today the runner keeps that payment only because it never recalculates it. Once rows follow the table, the runner's hidden man's rate would replace it and break FR-009. The rate line already says whose rate it is.
- **Alternatives**: Opening such a row checked contradicts the owner's decision that hand-offs arrive unchecked.

## R7. Shared links

- **Decision**: No format change. A link's row keeps its payment aside until its rate arrives: within a dollar, it opens unchecked with the table's payment; otherwise, or if the rate can't be looked up, it opens checked with the link's payment.
- **Rationale**: The payment alone decides what runs, so a flag in the link would add a version without changing any result. "Within a dollar" absorbs rounding in older links.
- **Consequence**: A link to a scenario using a woman's rate opens checked, since links don't carry gender.

## R8. Paid locks

- **Decision**: `paywall.js` leaves a field read-only when the page marks it so (`data-page-readonly`).
- **Rationale**: Adding any row re-applies the locks to the whole page, and unlocking sets `readOnly` to false. Without this, adding a money-arriving row would let a visitor type over a table payment.
