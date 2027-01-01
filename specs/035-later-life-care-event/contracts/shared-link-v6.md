# The shared link, version 6

`index.html#s=6.<base64url>`. Version 5 (`specs/032-life-phases/contracts/shared-link-v5.md`) with one more event kind. The order of values is unchanged.

## Event kinds

| Kind | Letter | Fields after kind, date and the future-dollars flag |
|---|---|---|
| `mortgage` | `m` | monthly change |
| `medicare` | `d` | premium, costs |
| `other` | `o` | monthly change, name |
| `care` | `c` | monthly change (new in version 6) |

- `encode` writes version 6.
- The link holds each event's date and no age. A `care` event opened from a link keeps its date and doesn't follow the tab's Later-life care age.
- A link with two `care` events doesn't decode.
- `featuresNeeded` is unchanged: any event needs `graduated-withdrawals`.

## Older versions

Versions 1 to 5 decode as before, with the code that exists. The test keeps its pinned links and gains one for version 6.
