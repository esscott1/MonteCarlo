# Personas for the game's acceptance testing

Made-up households for the `game-uat` agent (`.claude/agents/game-uat.md`) to upload on `play.html`. Each is a saved inputs file, version 3 (`specs/035-later-life-care-event/contracts/inputs-file-v3.md`), and every one opens with the app's own reader (`InputsFile.parse`). All plans start on 2027-01-01. Files 02 to 11 use inputs only Plus can change, so a Free visitor sees some of them at their Free values.

| File | Who | What it is for |
|---|---|---|
| `01-page-defaults` | The Scenario runner's own defaults: 57, single, $1.4M, $1M arriving in year 10, $8,000 a month | The baseline; the money arriving as a recharge |
| `02-hits-the-wall` | 65, $205,000, no Social Security, $5,500 a month | The brick wall: nothing left and nothing coming in |
| `03-short-but-drives-on` | The same person with $2,100 of Social Security from 67 | Rough road and smoke, then driving on to the end |
| `04-comfortable-couple` | Married, 64, $3M, $7,000 a month | The finish sign in every market; a charge gauge above 100% |
| `05-early-retiree-locked-money` | 51, nearly all Tax Deferred, $6,000 a month | Short years before 59½ with plenty on paper, then a smooth road |
| `06-still-working-couple` | Married, 58, a job paying $11,000 a month to the end of 2032 | Job pay recharging; the off-ramp, staying on and going back to work |
| `07-two-annuities` | 66, a SPIA bought at the start with Tax Deferred money and a DIA with a COLA bought with after-tax money | Annuity income in the recharge line; the annuity station beside annuities already planned |
| `08-life-events` | 60, mortgage paid off, Medicare, later-life care, an event named `Grandkids' college <fund>`, money arriving twice (after-tax and Tax Deferred), phase ages 72 and 88 | Every kind of sign; a name that must show as typed |
| `09-all-stocks` | The defaults with 100% stocks at 9% and 25%, no money arriving | Returns signs with one class; big swings between markets |
| `10-late-life-short-trip` | 85, plan through 92, Social Security claimed years ago | A trip of a few years; required distributions; later-life care from the start |
| `11-optimizer-file` | A file saved from the Spending Optimizer | Thomas asking only the monthly spend and the Social Security start |
| `x1-not-an-inputs-file` | Other JSON | Refused as not an inputs file |
| `x2-damaged` | A file cut short | Refused as damaged |
| `x3-newer-version` | Version 99 | Refused as from a newer version |

What each is for is what the household was built to show, not a promise: `02` should reach the wall in most markets and `04` the finish sign in all five, but the agent reports what it sees. A Social Security amount of 0 (file 02) is deliberate; if the game or the runner refuses it, that is a finding.

A new or changed input means a new file version (`CLAUDE.md`, Saved inputs): add the input to these files then, and keep the old ones opening.
