# The saved-inputs file, version 3

Version 2 (`specs/032-life-phases/contracts/inputs-file-v2.md`) with one more kind of event. Everything not named here is as in version 2.

```json
{
  "format": "...",
  "version": 3,
  "page": "runner",
  "saved": "2027-01-15",
  "inputs": {
    "shared": {
      "lifePhases": { "slowGoAge": "75", "laterLifeAge": "85" },
      "events": [
        { "kind": "care", "date": "2054-07-07", "monthlyChange": "1000", "futureDollars": true, "followsAge": true }
      ]
    }
  }
}
```

## The `care` event

| Field | Value |
|---|---|
| `kind` | `"care"` |
| `date` | the date field's text, as for a mortgage event |
| `monthlyChange` | the field's text, without commas |
| `futureDollars` | boolean |
| `followsAge` | boolean: whether the date still follows the tab's Later-life care age |

- At most one `care` event; a file with two is `damaged`, as with two Medicare events.
- When `followsAge` is true, the page works the date out again from the loaded age and birthdate.
- No event holds an age.

## Older versions

A version 2 file is read as a version 3 file with no `care` event. A version 1 file is read as before. Neither gets new code.

## Example files

`tools/inputs-file/version-3-runner.json` and `version-3-optimizer.json`, each with a `care` event, beside the earlier versions' examples.
