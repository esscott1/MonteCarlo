# Contract: shared scenario link, version 2

The hash is `index.html#s=2.<base64url>`. The values are joined by `~` in this fixed order, and the order never changes once released.

1. **Version 1's fixed fields**, in their version-1 order and encodings, without `newMoney`, `yearNewMoney` and `includeAnnuity`.
2. **Arrival count** `n` (0–3), then `n` groups of `amount~years~kind`. `kind` is `a` for after-tax and `t` for Tax Deferred.
3. **Annuity count** `m` (0–3), then `m` groups of version 1's annuity fields:
   - `monthlyAmount`, `investment`;
   - `type` (`s` for SPIA, `d` for DIA);
   - `startDate` (`yyyymmdd`, or empty for a SPIA);
   - `taxDeferred` (0/1), `cola` (0/1);
   - `colaRate` (written `2`, read as any number, left out of the request);
   - (US4) `paidWith` (`o` already owned, `t` Tax Deferred, `b` Brokerage, `r` Roth, `1`–`3` a money-arriving row);
   - (US4) `purchaseDate` (`yyyymmdd`, or empty when owned or paid from a money-arriving row).

   Version 2 isn't released yet, so these two values are added in place and the pinned version-2 link is re-pinned.

**Decoding rules**
- **Whole or nothing**: the value count must equal what the counts imply, every value must parse, and a DIA needs a date. Otherwise `decode` returns `null`, as today.
- **Version 1 links** still decode:
  - `newMoney`/`yearNewMoney` become `moneyArrivals: [{ amount: newMoney, years: yearNewMoney, kind: "afterTax" }]` when `newMoney != 0`, and `[]` when it is 0;
  - an included annuity becomes a one-item `annuities` list, already owned, and no annuity becomes `[]`.
- **`featuresNeeded`**:
  - any arrival with a non-zero amount needs `inheritance`;
  - any annuity needs `annuity`;
  - any annuity with a COLA needs `annuity-cola`;
  - the other checks are unchanged.
- **A row past the horizon** decodes, and the form then refuses it (the spec's Clarifications).

**Pinned links** (`tools/scenario-link/scenario-link.test.mjs`): the existing version-1 link, plus a new version-2 link with two arrivals and two annuities.
