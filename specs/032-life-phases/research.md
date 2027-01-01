# Research: Life Phases

## R1. Phases stay in the browser

- **Decision**: a script with no page or text in it works out the phases from the birthdate, Balances as of date, last day of work, plan length and the two ages. The server never receives them.
- **Rationale**: they change no result (FR-002), so sending them would only create something to validate and ignore. Results stay provably unaffected.
- **Dates**: the first January 1 on which someone is *N* is in birth year + *N* when the birthday is January 1, otherwise birth year + *N* + 1. Born 7/7/1969, 75 gives 1/1/2045. Go-go years starts on January 1 of the year after the last day of work.
- **Alternatives**: phases in Core, rejected because nothing there would read them.

## R2. One figure per year for all events

- **Decision**: `RetirementTimeline.Build` sums the events into `RetirementYear.EventSpending`, in that year's dollars: change × 12 × (inflation factor, or 1 in future dollars) × the share of the calendar year from the later of the event's date and the model year's start to the model year's end. The year's spending is `max(0, Withdrawal × InflationFactor × Fraction + EventSpending)`, in one method used by both `SimulateYear` and `BridgeNeed`.
- **Rationale**: events don't depend on the market, so they belong in the timeline, and the yearly loop gains one addition. With no events the added term is 0 and the sum is the same number, bit for bit.
- **Effect**: nothing before an event's date changes, whatever its kind (FR-007, FR-012).
- **Known result**: the Monthly Spending rises with inflation as a whole, so taking off a fixed 500 years from now removes 500, not 500 grown by inflation. This is what the owner asked for.

## R3. The Optimizer needs no scaling

- **Decision**: remove the scale factor and the offsets switch. Each spend tried sets `Withdrawal`; events sit in the timeline at their own dollars.
- **Rationale**: this is FR-015 by construction, for both pages' searches, Optimize Social Security and the stop-work solver. Spending still never falls as the starting spend rises, so the break-even search stays valid.

## R4. The Medicare estimate

One person, per month, 2026:

| Part | Figure | Source | Confidence |
|---|---|---|---|
| Part B standard premium | 202.90 | [CMS, 2026 Parts A & B premiums](https://www.cms.gov/newsroom/fact-sheets/2026-medicare-parts-b-premiums-deductibles) | Official |
| Part D drug plan | 38.99 | [CMS, 2026 Part D national base beneficiary premium](https://www.cms.gov/newsroom/fact-sheets/2026-medicare-part-d-bid-information-and-part-d-premium-stabilization-demonstration-parameters) | Official; a reference figure, not an average of what people pay |
| Supplement (Medigap) | 190 | No official average. [MoneyGeek](https://moneygeek.com/insurance/health/medicare-supplement-plans-cost/) gives 189 for all supplement plans at 65; figures for Plan G at 65 run from about 130 to 250 | **Rough: the owner approves it at gate 3** |

- **Decision**: 431.89, shown as 432; married filing jointly 863.78, shown as 864. Out-of-pocket care isn't included.
- **Not in it**: the income surcharge. `MedicareIrmaa` already charges it each simulated year from income two years earlier. That is better than guessing it from the Monthly Spending, since the same spending can come with very different taxable income.
- **Where**: `MedicareCosts` in Core. The pages carry the figures as attributes, and a test keeps them equal, as is done for the standard deduction.

## R5. Saved file version 2

- **Decision**: the ages and events go in the `shared` part, since both pages have them. Version 1 files are brought up to version 2 when read: default ages, no events, and a flag when they held old changes, so the note can say they were left out.
- **Rationale**: the project's rule is that every older version still opens, and a test keeps an example file of each.

## R6. Links and the hand-off

- **Decision**: link version 5 is version 4 with the changes replaced by the ages and events. An event's name is percent-encoded, including `~`, because links join values with `~` and only hold Latin text. The hand-off becomes version 4. Older links and hand-offs open without their changes.

## R7. "Spending below zero" needs the engine

- **Decision**: Core reports the first calendar year in which events take spending below 0, for a given starting spend. `/api/run` and the Optimizer's result carry it only when there is one.
- **Rationale**: the page can't tell without the inflation table, and copying that would break "one engine". Leaving the field out otherwise keeps today's responses byte-identical.

## R8. Limits

- Seven events replace the limit of five changes. A monthly change may be 0. Names are 1 to 40 characters and are shown only as plain text.
