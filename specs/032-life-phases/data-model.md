# Data model: Life Phases

## Life phase (browser only)

| Field | Meaning |
|---|---|
| key | `working`, `goGo`, `slowGo`, `laterLife` |
| start, end | dates; the end is the day before the next phase, except Working years, which ends on the last day of work when that comes first |
| fromAge, toAge | whole ages on those dates |

Inputs: `slowGoAge` (75) and `laterLifeAge` (85), whole numbers, the second above the first. An age the visitor typed must fall inside the plan. A wrong age shows a message and doesn't stop a run; the rows keep the last ages that were right, and links and the hand-off carry those. A phase is left out when it starts after the plan ends or a later phase has already begun at the plan's start. Go-go years is left out when Slow-go years starts first.

## Event

| Field | Mortgage paid off | Medicare starts | Other |
|---|---|---|---|
| kind | `mortgage` | `medicare` | `other` |
| name | the kind's name, in the page's language | the same | typed, 1 to 40 characters |
| date | typed, from the plan's start to the day before it ends | the first of the 65th-birthday month, read-only | typed, the same range |
| monthly change | typed, signed | costs less premium | typed, signed |
| premium, costs | - | typed, 0 or more | - |
| future dollars | ticked | unticked | unticked |

- At most 7 events, at most one of them Medicare. Medicare needs the household to be under 65 on the plan's start.
- Costs follow the estimate (and the filing status) until the visitor edits them.

## Engine

- `SpendingEvent(DateOnly Date, double Amount, bool FutureDollars)`: `Amount` is annual and signed.
- `SimulationParameters.SpendingEvents`: empty by default.
- `RetirementYear.EventSpending`: that year's total, in that year's dollars.
- `MedicareCosts`: `PartB`, `PartD`, `Supplement`, one person's monthly figures for the tables' year.

## Removed

`WithdrawalChange`, `SimulationParameters.WithdrawalChanges`, `WithdrawalChangeScale`, `WithdrawalChangesAreOffsets`, `WithdrawalOffsets`, `WithdrawalChangeRequest`, `GraduatedPlan`.
