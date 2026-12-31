# Data model: "Plan through age"

No stored or sent data changes. `years` keeps its name and meaning in requests, responses, shared links and the hand-off.

## On the page

| Value | Where | Notes |
|---|---|---|
| Plan through age | the `planThroughAge` input | whole number, default 95, set by the visitor |
| Plan years | worked out on each read | age less the whole age on the plan's start date |
| Plan end | worked out | the start date's anniversary that many years later |

## The rule by example (age 95)

| Birthdate | Start | Age at start | Years | Ends |
|---|---|---|---|---|
| 1969-07-07 | 2027-01-01 | 57 | 38 | 2065-01-01 |
| 1969-07-07 | 2026-12-29 | 57 | 38 | 2064-12-29 |
| 1969-07-07 | 2027-07-06 | 57 | 38 | 2065-07-06 |
| 1969-07-07 | 2027-07-07 | 58 | 37 | 2064-07-07 |
| 1969-07-07 | 2027-07-08 | 58 | 37 | 2064-07-08 |
| 1960-02-29 | 2027-02-27 | 66 | 29 | 2056-02-27 |
| 1960-02-29 | 2027-02-28 | 67 | 28 | 2055-02-28 |

## Allowed ages

| Page | Lowest | Highest |
|---|---|---|
| Scenario Runner | age at the start + 1 | 110 |
| Spending Optimizer | age at the start + 1 | 110, or age at the start + 100 if less |

## The field's state

| Dates | Age | Message | Line | Years |
|---|---|---|---|---|
| both valid | in range | none | shown | worked out |
| both valid | a whole number not above the age at the start | "must be later than your age..." | hidden | none |
| both valid | empty, not whole, or above the highest | "must be a whole number from..." | hidden | none |
| either empty, half typed or out of range | any | none (the date has its own) | hidden | none unless both are still plausible and the age is in range |
