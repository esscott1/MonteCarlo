# Data model: An annuity's monthly payment follows its purchase price

Nothing is stored, and the run request doesn't change.

## Annuity row (on the page)

| Field | Notes |
|---|---|
| Price, purchase date, type, payments start, COLA, paid with | As today |
| Own quote | New checkbox, unchecked by default |
| Payment | Read-only and worked out while own quote is unchecked; the visitor's while checked |
| Rate gender | Set only by an Optimizer hand-off; otherwise as today |
| Link payment | Set only while a shared link's row waits for its rate |

## Rate

Looked up once per visit for each combination of age at purchase, gender and wait.

| State | Payment (unchecked) | Run |
|---|---|---|
| Inputs incomplete (a half-typed date) | Empty | Stops on that input, as today |
| Looking up | Empty | Waits |
| Known | rate × price ÷ 100,000, × 0.9 with the COLA, in whole dollars | Goes ahead |
| Failed | Empty | Tries once more, then stops with a message |

## Own quote transitions

| From | Event | To |
|---|---|---|
| Unchecked | The visitor checks it | Checked, payment starts at the figure showing |
| Checked | Price, date, type, age or COLA changes | Checked, payment untouched, rate line updates |
| Checked | The visitor unchecks it | Unchecked, table's payment |
| Link row waiting | Rate matches within a dollar | Unchecked |
| Link row waiting | Rate differs or fails | Checked, link's payment |
