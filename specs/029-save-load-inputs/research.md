# Research: saving and loading inputs

## R1. Order with #166

- **Decision**: build after #166 merges. Version 1 stores `planThroughAge`, the age as entered.
- **Rationale**: #166 is planned and changes the same lines of `inputs.js`, `app.js` and `optimal.js`. Storing what the visitor set keeps FR-006's exact round trip.
- **Alternatives**: store `years` now and add version 2 with #166 (two versions to read for good); store both (they can disagree).

## R2. The format

- **Decision**: JSON with `format`, `version`, `page`, `saved` and `inputs`, where `inputs` has `shared` and one of `runner` or `optimizer`. Field values are strings as entered, money without thousands commas; choices and ticks are fixed words and booleans.
- **Rationale**: strings hold an empty or out-of-range field exactly, which numbers can't. Plain names keep it readable (FR-016).
- **Alternatives**: the request bodies (they convert to annual amounts and fractions, drop a job with no pay, and can't hold an unfinished field); the shared link's packed text (unreadable, and only the runner's); a raw dump of every field by name (ties the file to markup names).

## R3. Reading and filling

- **Decision**: `Inputs.readShared(form)` and `Inputs.fillShared(form, shared, can)` in `inputs.js`; `readOwn`/`fillOwn` in each page's script. Fills write raw values, then run the page's existing refreshers once. `Inputs.setEmployment`, `applyScenarioRequest` and the like aren't reused for the fill itself.
- **Rationale**: the existing setters suit complete requests: they reset a job with no pay and turn blanks into 0. Row builders (`addArrivalRow`, `addAnnuityRow`, `addWithdrawalChangeRow`, `addChangeRow`) are reused.
- **Following dates**: the Social Security start's "chosen by the visitor" flag is a private variable in `app.js`. It becomes `dataset.chosen`, as the job's start already has, so a load can set it and Undo can put it back.

## R4. What a visitor's tier can't change

- **Decision**: each field's feature is the one its `data-requires` names. The fill skips it when `Paywall.can` says no, then compares the file's value with what the field holds; only a difference goes in the note.
- **Rationale**: a file saved on Free holds the locked defaults, and naming those as skipped would be noise.
- **Accounts**: a Free visitor's file also stores each account's total as entered. Loading on Free uses that total, else basis plus gain. The split goes in the note only when it differs from the Free shares.

## R5. Undo

- **Decision**: before filling, take the page's snapshot in the file's own shape plus three things a file doesn't hold: which dates follow others, the Optimizer's chosen-mix state, and unsettled shared-link payments. Undo fills from it. The offer goes at the next edit, added or removed row, run, load, or change of tier.
- **How an edit is noticed**: the form's `input`, `change` and `submit` events and clicks on its row and Optimize buttons, ignored while the fill itself is running.
- **Alternatives**: `form.reset()` (loses rows and earlier edits); a history of edits (more than was asked).

## R6. Files in the browser

- **Saving**: a `Blob` and a temporary link with `download`. The name is `financial-freedom-<runner|optimizer>-inputs-<yyyy-mm-dd>.json`, with the visitor's own day.
- **Loading**: a hidden, unnamed file input opened by the button, so it isn't part of any request. It's cleared after each choice, so the same file can be chosen twice. Files over 1 MB are refused unread.
- **Busy**: Upload is disabled while a run, Optimize or a search is working, since their answers fill inputs.
- **Untrusted text**: a file's strings go only into `value`, and its name only through `textContent`.
- **Limit found**: a half-typed date reads as empty, so it is saved as empty. The spec says so.

## R7. Keeping the file complete

- **Decision**: the browser round-trip test sets every field in `fields/runner.js` and `fields/optimizer.js` to its valid sample, saves, reloads, uploads and compares. The coverage guard already forces new inputs into those lists.
- **Rationale**: a new input that the file forgets then fails CI without anyone remembering it.

## R8. Annuity payments

- **Decision**: save `ownQuote`, and the payment only with it. Otherwise the page works it out from today's rate, as it does now. A row the Optimizer bought keeps `rateSex`, the rate it was priced with.
- **Rationale**: matches the spec; no stale payment is ever shown as current.
