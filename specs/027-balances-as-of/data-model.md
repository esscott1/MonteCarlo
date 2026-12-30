# Data model: "Balances as of" date

No stored or sent data changes. `retirementDate` keeps its name and format (`yyyy-mm-dd`) in the form, requests, responses, shared links and the hand-off.

## The date's value on a page

| Source | Value | When |
|---|---|---|
| Written in the HTML | `2027-01-01` | always, for both `retirementDate` and `employmentStartDate` |
| Default | first day of the visitor's local month, at the earliest `2027-01-01` | when the scripts start, if the field hasn't been edited |
| Restored by the browser | what the visitor had | replaces the default |
| Shared link, hand-off, Gordon | the plan's own date | replaces any of the above |
| Typed | what the visitor types; empty stays empty | any time |

Allowed range (unchanged): from January 1, 2026 or the day after the birthdate, whichever is later, to the 100th birthday.

## Default by date

| Visitor's local date | Default |
|---|---|
| 2026-12-30 | 2027-01-01 |
| 2027-01-31 | 2027-01-01 |
| 2027-02-01 | 2027-02-01 |
| 2027-03-15 | 2027-03-01 |
| 2027-03-31, 23:59 | 2027-03-01 |
| 2027-04-01, 00:01 | 2027-04-01 |
| 2028-02-29 | 2028-02-01 |
| 2031-12-20 | 2031-12-01 |

## The Your Money line

| Date field | Line |
|---|---|
| a complete date in the allowed range | "Balances as of Mar 1, 2027" |
| empty, half typed or out of range | hidden |
