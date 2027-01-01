# Data model: the saved inputs file

The exact shape is in [contracts/inputs-file.md](contracts/inputs-file.md).

## Kinds

What the notes name. A feature means the visitor needs it to load that kind.

| Kind | Part | Feature | English | Spanish |
|---|---|---|---|---|
| `assetReturns` | shared | `custom-returns` | the asset classes' returns, standard deviations and correlation | los rendimientos, desviaciones estándar y correlación de las clases de activos |
| `accountSplit` | shared | `account-basis-split` | how Roth and Brokerage divide into basis and gain | la división de Roth y Brokerage entre base y ganancia |
| `rothConversions` | shared | `roth-conversions` | Allow Roth conversions | Permitir conversiones Roth |
| `moneyArriving` | shared | `inheritance` | money arriving | dinero que llega |
| `standardDeduction` | shared | `standard-deduction` | the standard deduction | la deducción estándar |
| `spending` | runner | none | monthly spending | el gasto mensual |
| `iterations` | runner | none | iterations | las iteraciones |
| `ssClaim` | runner | none | the Social Security start date and amount | la fecha de inicio y el monto del Seguro Social |
| `annuities` | runner | `annuity` | annuities | las anualidades |
| `annuityCola` | runner | `annuity-cola` | the annuity COLA | el COLA de la anualidad |
| `lifePhaseTotals` | runner | `graduated-withdrawals` | life-phase amounts | los montos de las etapas de vida |
| `ssEstimates` | optimizer | none | the Social Security estimates at 62, 67 and 70 | los estimados del Seguro Social a los 62, 67 y 70 |
| `optimizerSettings` | optimizer | `optimizer-full` | the simulated markets, confidence range and mix choice | los mercados simulados, el rango de confianza y la elección de la combinación |
| `annuityChoice` | optimizer | `annuity` (consider), `annuity-gender` (gender) | the Optimizer's annuity choices | las opciones de anualidades del Optimizador |
| `lifePhaseChanges` | optimizer | `graduated-withdrawals` | life-phase changes | los cambios de las etapas de vida |

The other shared inputs (dates, filing status, plan through age, allocations, balances, the job) load for everyone and are never named.

## What the note says

- **Not used on this page**: every kind in the other page's part. Rows (annuities, life phases) are named only when the file has some, and `annuityCola` is never named here, since "annuities" covers it.
- **Left at their Free values**: kinds the visitor can't change whose file value differs from the field's. The other page's part is never listed here, whatever the tier.
- A kind appears once, in the table's order. Neither sentence shows when its list is empty.

## Checking a file, in order

| Check | Result |
|---|---|
| over 1 MB, not JSON-like text (doesn't start with `{`), or another `format` | not a saved inputs file |
| starts like one but isn't complete JSON | damaged |
| `version` is a whole number above the newest known | newer version |
| any other `version`, an unknown `page`, a missing part or field, a wrong type, an unknown choice, a string over 100 characters, too many or too few rows | damaged |

Names the version doesn't know are ignored. An out-of-range value isn't damage: it loads, and the page's own message shows.

## Fill order

1. Balances as of, birthdate, plan through age.
2. Filing status, then the standard deduction, which the status moves.
3. Balances and Roth conversions, allocations and returns.
4. Money-arriving rows, then the job (pay, start, end; the start counts as chosen).
5. The page's own: the runner's spending, iterations, Social Security (start counts as chosen), annuities, life phases; or the Optimizer's estimates, settings, annuity choices, life phases.
6. One refresh: totals, allocation line, date ranges and messages, row checks, annuity payments, earnings-test note, confidence-range text.

## States of the note

| State | Leaves when |
|---|---|
| none | a file is chosen |
| loaded, with Undo | the visitor edits, runs, loads, or their tier changes (Undo goes, the text stays); or selects Undo |
| undone | the next edit, run or load |
| refused | the next file chosen, edit or run |
