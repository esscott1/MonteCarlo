# Contract: shared link, version 5

`index.html#s=5.<base64url>`: version 4's values up to and including the job, then

1. the Slow-go age and the Later-life age;
2. the number of events, 0 to 7;
3. per event: kind (`m`, `d` for Medicare, `o`), date (`yyyymmdd`), future dollars (`0`/`1`), then
   - `m`: monthly change;
   - `d`: premium, costs;
   - `o`: monthly change, name (percent-encoded, `~` included).

- Any event needs `graduated-withdrawals`. The ages need nothing.
- Versions 1 to 4 still open, with the default ages and no events; version 4's changes are read past and dropped.
- A link is taken whole or not at all, as today.
