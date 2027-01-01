# Contract: `POST /api/run/check`

Checks a plan as `POST /api/run` would, without running it. Thomas uses it after each answer. Pull request B. Every tier.

## Request

The body `POST /api/run` takes.

## Answers

| Status | When | Body |
|---|---|---|
| 400 | `RunRequest.Validate()` finds errors | the validation problem `/api/run` gives, same keys and messages |
| 403 | the visitor's tier can't use some input (`FreeTier.LockedInputs`, `LockedAnnuity`, `LockedSpendingEvents`) | as `/api/run` |
| 204 | otherwise | none |

It shares the checks with `/api/run` through one method, so the two can't differ; a test posts the same invalid and locked bodies to both and compares status and body. It runs no simulation and changes nothing.

Limited like the page's other form posts aren't: a fixed window of 120 an hour per address (`run-check` policy), since it is called once per answer.
