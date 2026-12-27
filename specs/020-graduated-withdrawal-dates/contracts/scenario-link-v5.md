# Contract: shared scenario link, version 5

`index.html#s=5.<base64url of the values joined by ~>`

- **Version 5** = version 4's values in version 4's order, except that each withdrawal change's fields (`WITHDRAWAL_CHANGE_FIELDS`) are its monthly amount as the page shows it, then its `date` (`yyyymmdd`, as the link's other dates) in place of its year.
- `encode` always writes version 5. A scenario with no changes ends `~0`.
- `decode` reads versions 1-5. Versions 1-3 give `withdrawalChanges: []`. Version 4 gives each change `{ amount, date }` with `date` = January 1 of (the plan start's calendar year + its year), the day it started then, so the run is identical (spec FR-013, SC-005). A link is taken whole or not at all.
- `featuresNeeded` is unchanged: any change needs `graduated-withdrawals`.
- `scenario-link.test.mjs` keeps its pinned version 1-4 links (the version 4 one now decoding to January 1 dates), adds a pinned version 5 link with a mid-year change, and a round trip.
