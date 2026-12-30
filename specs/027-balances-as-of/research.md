# Research: "Balances as of" date

## R1. Computing the default

**Decision**: `DateFields.defaultPlanStart(date = new Date())` returns the first day of the month of `DateFields.today(date)`, or `FIRST_PLAN_START` (`'2027-01-01'`) when that is later. An implausible year also gives `FIRST_PLAN_START`.

**Rationale**: `date-fields.js` holds the pages' date rules with no page and no text, and has Node tests. `today()` already reads the visitor's local date, so a visitor in Denver on March 31 at 11 PM gets March 1, not April 1.

**Alternatives considered**: the server filling the date into the HTML (the pages are static files, and the server doesn't know the visitor's date); a date changed by hand each month.

## R2. Filling the field without replacing a restored date

**Decision**: `Inputs.initPlanStart(form)` sets the field's `defaultValue`, not its `value`, and both pages call it before every other `init` that reads the plan start (`initMoneyArrivals`, `initEmployment`, `initDateFields`, the life-phase and annuity setup).

**Rationale**: in the HTML standard, changing a field's default changes what it shows only while nobody has edited it. A date the browser restored on Back or reload counts as edited, so it stays, even one that happens to be 1/1/2027. Shared links and hand-offs set `value` later, once the page's text has loaded, so they win too. Everything that follows the plan start reads it when it is set up, so the order alone makes it follow; no event has to be sent.

**Alternatives considered**: setting `value` when it still equals 1/1/2027 (would replace a restored 1/1/2027); checking whether the visit is a reload (says nothing about whether the field was edited).

**Known and unchanged**: on a restored page, a job start date the visitor had chosen already goes back to following the plan start, because the page doesn't remember that it was chosen. This work doesn't change that.

## R3. The line above the balances

**Decision**: a `p.subgroup-hint.span-all[data-balances-as-of]`, hidden in the HTML, first in `#panel-money` on both pages. `refreshDateFields` writes `t('inputs.balancesAsOf', { date: formatAsOf(value) })` into it and shows it while the date is plausible and in range; otherwise it is hidden.

**Rationale**: `refreshDateFields` already runs on every input and change, language switch, hand-off, shared link and Gordon action, so the line can't miss one. `formatAsOf` is how the pages write dates in both languages ("Mar 1, 2027").

**Alternatives considered**: its own listeners (would miss page fills, which set values without events).

## R4. The hint under the date

**Decision**: the label and a `p.subgroup-hint#plan-start-hint` share one grid cell (a small wrapper), and the input points at the hint with `aria-describedby`.

**Rationale**: a hint outside the label keeps the field's spoken name "Balances as of" and is still read as its description. In one cell it stays under its own field in the two- and three-column layouts. The date message line goes right after the input, inside the label, so it appears above the hint.

**Alternatives considered**: a full-width hint row (sits under Birthdate as well); the hint inside the label (makes the field's name three sentences long).

## R5. Tests that don't depend on the day

**Decision**: the shared browser fixture calls `context.clock.setFixedTime` with noon on January 15, 2027, Denver time, for `context`, `freePage` and `plusPage`. The new flow sets its own dates over it. .NET tests already send their own dates.

**Rationale**: with that clock the default is 1/1/2027, the date the inventories, samples and layout baselines were written against. `setFixedTime` freezes only what the page reads as the date; timers and the page's waiting still run, and the suite's ban on `setTimeout` stands. The server keeps the real clock, which matters only for birthdates (at most 100 years ago; the samples are 1965 and 1969) and for its own cookie and quota times, which the page's clock doesn't affect.

**Alternatives considered**: setting the date in every test (the default itself would go untested, and new tests would forget); running the whole suite at three dates (the samples belong to one default, and it would triple the run for what one flow covers).

SC-005 follows from this: the suite's outcome can't change with the day, and `plan-start.spec.js` with the Node tests cover the default at dates in 2026, mid-2027 and a later year.

## R6. A note shared by two pages with different English

`runner.annuity.noteSpia` is on both pages: the runner says "on its purchase date", the Optimizer "on your plan start date", and the one Spanish text matches the runner's. The Optimizer's changes under FR-014, so it gets its own key, `optimal.annuity.noteSpia`, with its own Spanish.
