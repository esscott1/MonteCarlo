# Contract: shared scenario link, version 4

`index.html#s=4.<base64url of the values joined by ~>`

- **Version 4** = version 3's values, in version 3's order (`FIELDS`, the money-arriving rows, the annuities, the job), then:
  - the number of withdrawal changes (0 to 5);
  - for each, in page order, `WITHDRAWAL_CHANGE_FIELDS`: the monthly amount as the page shows it (cents kept, so a shared run is exactly the original), then the year.
- `encode` always writes version 4. A scenario with no rows ends `~0`.
- `decode` reads versions 1, 2, 3 and 4. Versions 1 to 3 give `withdrawalChanges: []`. A link is taken whole or not at all, as today.
- `featuresNeeded(request, defaults)` adds `graduated-withdrawals` when `withdrawalChanges` isn't empty, so a Free visitor is offered Plus first.
- `scenario-link.test.mjs` keeps its pinned version 1, 2 and 3 links and adds a pinned version 4 link with two rows, plus a round trip.
