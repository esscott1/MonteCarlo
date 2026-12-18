# Data model: Let the Optimizer aim for a survival range the user chooses

## SurvivalRange (Optimizer, new)

| Field | Type | Rule |
|---|---|---|
| `MinPercent` | int | 50 to 99 (`Lowest`, `Highest`) |
| `MaxPercent` | int | 50 to 99; `MinPercent < MaxPercent` |
| `High` | double | `MaxPercent / 100.0` |
| `Midpoint` | double | `(MinPercent + MaxPercent) / 200.0` |
| `Low` | double | `MinPercent / 100.0` |

`SurvivalRange.Default` is (80, 85): `High` 0.85, `Midpoint` 0.825, `Low` 0.80, exactly. The constructor throws `ArgumentOutOfRangeException` for anything `IsValid` refuses.

## OptimizationInputs (Optimizer, changed)

- `Survival`: `SurvivalRange`, default `SurvivalRange.Default`. The search maximizes the spend at `Midpoint`.

## ClaimingAgeResult (Optimizer, meaning changed, shape unchanged)

- `SpendAt85`: the spend at the range's maximum (`High`).
- `SpendAtMidpoint`: the spend at its midpoint.
- `SpendAt80`: the spend at its minimum (`Low`).

`AnnuityPurchaseDecision.SpendWithout/SpendWith` and `OptimalTeaserEvent` read `SpendAtMidpoint` as before.

## OptimalRequest (Web, changed)

| Field | Type | Rule |
|---|---|---|
| `SurvivalMin` | double? | with `SurvivalMax`: both or neither; whole, 50-99; below `SurvivalMax`. Error key `survivalMin`. |
| `SurvivalMax` | double? | whole, 50-99. Error key `survivalMax`. |

Neither sent means 80 and 85 (`ToSurvivalRange()` → `SurvivalRange.Default`). Without `optimizer-full`, any value other than 80 (min) or 85 (max) is a 403 on that key.

## Hand-off (`sessionStorage.simulatorHandoff`, version 3, fields added)

- `survivalMin`, `survivalMax`: numbers, the range the handed-off result was found with. Missing means 80 and 85 (older hand-offs).

## Results view (Scenario runner, `app.js`, field added)

- `survivalRange`: `{ min, max }` for the run an Optimal-page hand-off started, else null (80-85).
