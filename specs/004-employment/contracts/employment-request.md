# Contract: the `employment` object on `/api/run` and `/api/optimal`

The same object is on every endpoint that takes a scenario:
- `POST /api/run`;
- `POST /api/run/optimize`;
- `POST /api/run/optimize-social-security`, through `RunRequest`;
- `POST /api/optimal`, through `OptimalRequest`.

```json
"employment": { "monthlyGross": 8000, "startDate": "2027-01-01", "endDate": "2030-12-31" }
```

- **Optional.** A missing object, `null`, or `monthlyGross: 0` all mean no job, and the dates aren't checked.
- **Every tier.** There is no feature check and no 403 for it.
- **Validated with the rest of the request.** A 400 validation problem, with errors keyed as below. Each message has a `server.*` template in `en.json`/`es.json` so the page shows it translated.

| Key | When | Message (English) |
|---|---|---|
| `employment.monthlyGross` | below 0 | "Gross monthly pay must be 0 or more." |
| `employment.startDate` | pay > 0 and missing | "Enter the job's start date." |
| `employment.endDate` | pay > 0 and missing | "Enter the job's end date." |
| `employment.endDate` | start ≥ end | "The job's end date must be after its start date." |
| `employment.endDate` | end on or before the plan start date | "The job's end date must be after the plan start date." |
| `employment.startDate` | start on or after the plan's end (plan start + horizon) | "The job must start before the plan ends." |

The plan-window checks run only when the plan start date and horizon are themselves valid, as money arriving and annuity checks do.

**Echo.** `/api/run` returns `parameters.employment`: `{ monthlyGross, start, end }`, or `null`.

**Per-year output.** Every year in `runs[i].years[j]` adds `wageIncome`, `wageMonths`, `wageTax` and `payrollTax`. A Free visitor's teaser years omit `wageTax` from model year 3 on, like the other tax detail; `payrollTax` is always sent.
