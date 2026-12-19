# Feature Specification: Remove the annuity the Optimizer added, to re-run it from a clean start

**Issue**: #134 (https://github.com/esscott1/MonteCarlo/issues/134)

**Feature Branch**: `feature/134-remove-bought-annuity`

**Created**: 2026-12-18

**Status**: Draft

**Input**: The owner's request (2026-12-18), filed as issue #134: "when running the Optimizer, after the optimizer provides an answer that includes buying an annuity, when i want to rerun the optimizer I can not delete the annuity it has in the inputs. I want to be able to remove the annuity that the optimizer added so I can change other inputs and re-run the Optimizer."
- **Why.** Once the Optimizer has bought an annuity, the inputs show the plan with the annuity: lowered balances, notes about the purchase and a filled-in Annuity tab. There is no way to take it out and get back to the inputs the user entered, so they can't tell what the next run will start from, and on the Scenario runner the next run really doesn't start from their own inputs.
- **What.** A clear way to remove what the Optimizer bought, on both places that run it (the Optimal page and the Scenario runner's Optimize button), putting the inputs back to what the user entered, so a re-run decides afresh.
- **Unchanged.** The engine, the Optimizer and the server. The same inputs give the same results.

### What happens today (checked on the local web app as a Plus visitor, 2026-12-18)

The checks used each page's default inputs ($1,000,000 Tax Deferred; Roth $15,000 basis + $5,000 gain; Brokerage $100,000 basis + $300,000 gain; $1,000,000 after-tax money arriving in year 10) on 167 simulated markets. With them, the Optimizer buys two annuities: $1,000,000 with Tax Deferred money on the plan start date ($6,314/mo), and $1,000,000 from Brokerage on Jan 1, 2038, after the money arrives ($6,769/mo, with the COLA). The spend is $9,083/mo.

**On the Optimal page:**
- After the result, Tax Deferred reads 0 and has the note "$1,000,000 of $1,000,000 bought the annuity. Find optimal adds it back and decides again." (Brokerage and Roth get the same kind of note when they paid.) The money-arriving row keeps its $1,000,000, since the later purchase is paid from the account the money lands in.
- The Annuity tab says "The Optimizer bought this annuity with Tax Deferred money: $1,000,000, paying $6,314/mo…", shows $1,000,000 and $6,313.85 in read-only fields, and lists the later purchase under "Bought after money arrives".
- **Nothing on the page removes any of it.** The Annuity tab has no button, its fields are read-only, and the only way to make the purchase go away is to run again.
- **A re-run with no edits already starts from a clean start.** Find optimal sends the full $1,000,000 Tax Deferred (what the purchase took is added back) and the Optimizer decides afresh. The page has no annuity inputs, so the cap of three annuities never applies here. So the problem here is mostly that the page *looks* stuck. The note says that the money comes back, but there's no visible way to undo the purchase.
- **The trap: editing a lowered balance double counts.** A user who types their real Tax Deferred balance ($1,000,000) back into the field, thinking that undoes the purchase, has the next run send **$2,000,000**. By design, an edited field counts as what's left after the purchase, and the $1,000,000 it took is added on top. The note doesn't warn about this.
- Unticking **Consider buying an annuity** and running again does give a result without a purchase and puts the full balances back, but only after a whole run.

**On the Scenario runner (Optimize):**
- After Optimize, Tax Deferred reads 0, and the Annuity tab has two ordinary rows: "Annuity 1" $1,000,000 / $6,313.85, Paid with **Already owned**, in a tax-deferred account; "Annuity 2" $1,000,000 / $6,769.41, Paid with Brokerage, bought Jan 1, 2038, with the COLA. The hand-off note says so.
- **Each row can be removed** with its Remove button. But removing Annuity 1 **doesn't give back** the $1,000,000 it was paid from: Tax Deferred stays at 0, so the money is simply gone from the scenario. (Removing Annuity 2 loses nothing, since that purchase is paid from Brokerage in each market on its date.)
- **A second Optimize doesn't start from a clean start.** It sends Tax Deferred 0 and both rows, the first as an annuity the household already owns. The Optimizer therefore treats its own earlier purchases as the user's: they count toward the cap of three annuities, and anything it buys would be added on top. In the check, the second run bought nothing more and gave the same $9,083/mo (the plan it was handed already holds the purchases), so the form looked unchanged. With one annuity of the user's own already entered, the earlier purchases fill the cap and the Optimizer can't buy at all.
- The Optimal page's **Run in Scenario runner** puts its purchases into the runner the same way (the plan-start one as Already owned, with the balances lowered), so those rows behave the same.

(CLAUDE.md still describes a purchase after money arrives as lowering its money-arriving row and being paid with that row, `arrivalTaken`/`paidWith: arrivalN`. Since #125 (spec 008) it is paid from the account the money lands in and lowers nothing: the plan should correct that text with this feature.)

## Clarifications

### Session 2026-12-18

The owner couldn't answer questions while the spec was written, so each point below was settled with a default to confirm.

- Q: How does a user remove what the Optimizer bought on the Optimal page? → A: (default chosen for the owner, to confirm) A **Remove the Optimizer's annuity** button on the Annuity tab, shown only while the inputs show a purchase from the last result. The same action is offered as a link in each note under a lowered balance (Tax Deferred, Brokerage, Roth), since the lowered balance is where users get stuck. One action removes everything the result bought: the plan-start purchase and every purchase after money arrives. Removing one purchase alone isn't offered: the result was found with all of them, and the next run decides each afresh anyway.
- Q: What does Remove put back on the Optimal page? → A: (default chosen for the owner, to confirm) Each balance a purchase was paid from gets back what the purchase took. For Brokerage, what it took from basis and from gain already includes the sale's estimated tax (the sale was grossed up for it), so the tax comes back inside those two amounts and is never added a second time. With the field unedited since the result, that is exactly what the user entered. With the field edited since, the edit is read as today (what's left after the purchase) and the amount is added to it, so Remove sends the same request the next Find optimal would have sent. The balance notes go. The Annuity tab returns to its no-purchase state, with a line saying the Optimizer's annuity was removed and Find optimal decides again. The money-arriving rows aren't touched (a purchase after money arrives never changed them).
- Q: What happens to the recommendation card after Remove? → A: (default chosen for the owner, to confirm) It stays, with a line added: "You removed the annuity from your inputs. This recommendation still includes it. Select Find optimal to decide again from your own balances." Hiding the card would throw away an answer the user may still want to read or hand off, and leaving it unmarked would describe a plan the inputs no longer show. **Run in Scenario runner** keeps handing over the result as it was found, annuity included (it already hands over the request the result came from, not the form). The line goes with the next run.
- Q: What does the next Find optimal start from? → A: (default chosen for the owner, to confirm) The user's own balances, whether or not they pressed Remove, and whatever other inputs they changed. The Optimizer still decides afresh whether to buy (Consider buying an annuity stays as set, ticked by default). This is already true today; it becomes a requirement so it stays true. Remove doesn't change the request: it only makes the inputs show what will be sent.
- Q: How do the Scenario runner's Optimize purchases become removable with their money? → A: (default chosen for the owner, to confirm) The rows Optimize adds stay ordinary rows, but the page remembers which rows it added and what each took from the balances, and marks each with a short line: "Added by the Optimizer", plus, for the plan-start purchase, what Remove gives back to which balance (for example "Remove gives $1,000,000 back to Tax Deferred"), so the user can see it before typing a balance in. Removing such a row with its Remove button gives back what it took (the plan-start purchase's balances, the Brokerage sale's estimated tax inside its basis and gain amounts; a purchase after money arrives took nothing), so the scenario returns to what the user entered. A row the user edits becomes the user's own: the mark goes, it stays on a re-run, and removing it gives nothing back, since the user has made it their annuity. **An edit** is any change the visitor makes to a control in that row: Return (monthly $), Investment Amount, SPIA/DIA, the Payments start date, Paid with, the Purchase date, the tax-deferred box, the COLA box (its re-pricing of Return is part of the same edit) or Use this rate. Changes the page makes itself don't count: filling the row, a paywall lock or unlock, a date the page moves into its allowed range when the Plan start date or Horizon changes, and the suggested rate refreshing. The mark belongs to its row, not its place, so removing another row (which renumbers them) keeps it. Money is given back only by a row's Remove and when the visitor loses the annuity feature (below); when a hand-off or a shared link replaces the whole form, it sets the balances itself, so nothing is given back.
- Q: What does a re-run of the runner's Optimize start from? → A: (default chosen for the owner, to confirm) Before it sends anything, Optimize leaves out the rows the last Optimize added (still marked) and adds back what they took to the balances, so the Optimizer neither counts its own earlier purchases against the cap of three nor buys on top of them. The form changes only when a result arrives: the marked rows go, the balances become the ones it was sent with less what the new result bought, and the new purchases are added (marked) after the user's own rows. A result that buys nothing leaves no marked rows and the balances as sent. A failed, refused or stopped Optimize leaves the form exactly as it was. The user's own rows are sent and counted as today. The request is built from the same fields as today, just with those rows left out and those amounts added, so it has no new fields. A plain Run, Optimize Social Security and Share scenario use the form as shown, marked rows and lowered balances included, as today.
- Q: Do the rows from the Optimal page's Run in Scenario runner count as Optimize's? → A: (default chosen for the owner, to confirm) Yes: they're the same purchases, put in the same way, so they get the same mark, the same give-back on Remove and the same clean start on the runner's next Optimize. The hand-off then has to say what each balance gave for the plan-start purchase. That's an optional addition to hand-off version 3 (as `saleTax` and the user's own mix were); an older hand-off without it is read as today (ordinary rows, nothing given back). Purchases after money arrives took nothing from the balances, so their rows are marked from what the hand-off already says.
- Q: What about balances Gordon fills on the Scenario runner? → A: (default chosen for the owner, to confirm, added at review) Gordon asks for the user's balances, so a balance Gordon fills is the full balance, not what's left after a purchase. Filling it ends what marked rows took from that field: Remove and the next Optimize add nothing more to it (the marks stay, so the next Optimize still leaves those rows out). Otherwise "Change something" or "Start over" after an Optimize, then Optimize again, would send the purchase twice.
- Q: What must not change? → A: (default chosen for the owner, to confirm) Nothing in the engine, the Optimizer or the server, and no request field, response or result for the same inputs. This is display and input handling only. The tiers are today's: the purchase feature is Plus (`annuity`), so only Plus and Pro visitors ever see a purchase to remove; the Free teaser and Free Only mode are unchanged. All new text is in English and Spanish, and every new control works from the keyboard.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clear the Optimizer's annuity on the Optimal page (Priority: P1)

A Plus visitor runs Find optimal and the result buys a $1,000,000 annuity with Tax Deferred money and another after money arrives. They want to try a different Plan start date without the annuity in the way. On the Annuity tab (or from the note under Tax Deferred) they select **Remove the Optimizer's annuity**. Tax Deferred shows $1,000,000 again, the note under it goes, and the Annuity tab says the annuity was removed and shows nothing bought. The card is still there, with a line saying it includes the annuity they removed. They change the date and select Find optimal.

**Why this priority**: This is the request: the user can see the inputs they entered again, without having to know that the next run adds the money back.

**Independent Test**: Run the Optimal page's defaults to a result with both purchases, press Remove, and check each balance, note, the Annuity tab and the card; check that the request Find optimal sends is the same before and after Remove.

**Acceptance Scenarios**:

1. **Given** a result that bought an annuity with Tax Deferred money, **When** the visitor presses Remove, **Then** Tax Deferred shows the balance they entered, its note is gone, and the Annuity tab's bought amount and payment read 0, its COLA box is unticked, its tax-deferred box is back to its default, the bought-after-money-arrives list is gone, and its status line says the Optimizer's annuity was removed and Find optimal decides again.
2. **Given** a result that bought with after-tax money (Brokerage, then Roth), **When** the visitor presses Remove, **Then** the Brokerage basis and gain and the Roth basis and gain each get back what the purchase took (for Brokerage, the sale's estimated tax is already inside those amounts and isn't added again), and their notes are gone.
3. **Given** a result with purchases after money arrives only, **When** the visitor presses Remove, **Then** the list of them is gone, and the balances and money-arriving rows are unchanged (they never changed).
4. **Given** a result with a purchase, **When** the visitor reaches Remove from the keyboard (on the Annuity tab or in a balance note) and presses Enter or Space, **Then** it does the same as a click, and focus moves to the Annuity tab's status line (from the tab's button) or to that balance field (from its note).
5. **Given** a result without any purchase (none helped, Consider buying an annuity unticked, or a Free teaser), **When** the Annuity tab is shown, **Then** there is no Remove.
6. **Given** a removed purchase, **When** the visitor switches the language, **Then** the page still shows the removed state, in the new language.

---

### User Story 2 - Re-running the Optimal page always starts from the user's own inputs (Priority: P1)

After a result with a purchase, the visitor either presses Remove or just changes other inputs, and selects Find optimal. Either way, the Optimizer starts from the balances they entered and decides again whether to buy.

**Why this priority**: The point of removing is to re-run from a clean start. This must hold whether or not the user finds Remove, and must keep holding.

**Independent Test**: Capture the request Find optimal sends after a purchase with no edits, after Remove, and after editing another input; check the balances are the entered ones and the result for unchanged inputs is the same as the first run's.

**Acceptance Scenarios**:

1. **Given** a result with a purchase and no edits, **When** the visitor selects Find optimal, **Then** the request carries the balances they entered, and the result is the same as the first run's.
2. **Given** a result with a purchase, **When** the visitor presses Remove and then selects Find optimal, **Then** the request is identical to the one without Remove.
3. **Given** a removed purchase and Consider buying an annuity still ticked, **When** the Optimizer runs, **Then** it may buy again, and a new purchase is shown as today.
4. **Given** a removed purchase and an edited Tax Deferred field, **When** the visitor selects Find optimal, **Then** the edited value is sent as it stands (nothing more is added).
5. **Given** a result with a purchase and an edited Tax Deferred field without Remove, **When** the visitor selects Find optimal, **Then** the request is as today (the edit read as what's left, the purchase added back), and the Tax Deferred note says so before the run.

---

### User Story 3 - Remove an Optimize annuity on the Scenario runner and get its money back (Priority: P1)

A Plus visitor on the Scenario runner presses Optimize, and the plan buys an annuity with Tax Deferred money on the plan start date and one after money arrives. They don't want the first one. They press its row's Remove: the row goes, and Tax Deferred shows the balance they entered again.

**Why this priority**: Today removing the row loses the money it was bought with, so the scenario is silently poorer than the user's own. That is the clearest case of "I can't delete the annuity".

**Independent Test**: Optimize the runner's defaults, check each added row is marked "Added by the Optimizer" (the plan-start one saying what Remove gives back), remove each one and check the balances it was paid from.

**Acceptance Scenarios**:

1. **Given** an Optimize result that bought with Tax Deferred money, **When** the visitor removes that row, **Then** Tax Deferred gets back what the purchase took.
2. **Given** an Optimize result that bought with after-tax money, **When** the visitor removes that row, **Then** the Brokerage and Roth fields get back what it took (the sale's estimated tax already inside the Brokerage amounts).
3. **Given** a row Optimize added for a purchase after money arrives, **When** the visitor removes it, **Then** the row goes and no balance changes.
4. **Given** a row Optimize added that the visitor then edits, **When** they remove it, **Then** the row goes and no balance changes (it has become theirs).
5. **Given** an Optimize row, **When** the page is drawn, after a language switch, or after another row is removed, **Then** the row carries the "Added by the Optimizer" mark, in the page's language, and loses it once the visitor edits the row (a paywall lock or a date the page moves doesn't count).

---

### User Story 4 - The runner's Optimize starts over each time (Priority: P2)

A visitor who optimized once changes their spending horizon and presses Optimize again. The Optimizer gets the balances they entered and only their own annuities, and its answer replaces the earlier purchases instead of stacking on them.

**Why this priority**: Without it, the Optimizer's earlier purchases count against the cap of three and as money already spent, so a second Optimize can't reach the plan it would find from the user's own inputs.

**Independent Test**: Optimize the defaults twice with no edits and check the second request has the entered balances and no Optimize rows, and the form after the second run matches the form after the first; add one annuity of the visitor's own, optimize twice, and check both runs could buy.

**Acceptance Scenarios**:

1. **Given** rows from the last Optimize, still marked, **When** the visitor presses Optimize again, **Then** the request leaves those rows out and carries the balances with what they took added back.
2. **Given** the same inputs, **When** Optimize runs twice, **Then** the form after the second run (balances, rows, spend, Social Security start) is the same as after the first, with no extra rows.
3. **Given** one annuity of the visitor's own and two rows from the last Optimize, **When** they press Optimize, **Then** the Optimizer counts one annuity toward the cap of three, and Add annuity follows the rows actually on the form.
4. **Given** rows from the last Optimize, **When** the next Optimize fails, is refused or stops, **Then** the form is exactly as it was before it was pressed (rows, marks and balances).
5. **Given** a plain Run, Optimize Social Security or Share scenario (not Optimize) after Optimize, **When** it runs, **Then** it uses the form as shown, Optimize rows and lowered balances included, as today.
6. **Given** an Optimize result that buys nothing this time, **When** it arrives, **Then** the marked rows are gone and the balances are the ones it was sent with.

---

### User Story 5 - Rows from Run in Scenario runner behave the same (Priority: P3)

A visitor hands an Optimal page result with a purchase to the Scenario runner. The rows it adds carry the same mark, give back their balances when removed, and are left out on the runner's next Optimize.

**Why this priority**: Same purchases, same inputs; the user shouldn't have to know which button put a row there. Lower priority because the Optimal page itself is covered by Story 1.

**Independent Test**: Hand off the Optimal defaults' result, check the marks, remove the plan-start row and check Tax Deferred; press Optimize and check the request.

**Acceptance Scenarios**:

1. **Given** a hand-off with a plan-start purchase, **When** the runner fills its form, **Then** that row and each purchase after money arrives carry the mark.
2. **Given** that hand-off, **When** the visitor removes the plan-start row, **Then** the balances it was paid from get back what it took.
3. **Given** a hand-off saved before this feature (without what each balance gave), **When** the runner opens it, **Then** its rows are ordinary rows as today: no mark, nothing given back on Remove, and they're sent on the next Optimize.

---

### Edge Cases

- A result that bought nothing at the plan start but bought after money arrives: the balances never changed; Remove clears the list on the Annuity tab and the card gets its line.
- A purchase that took Brokerage gain but no basis, or Roth gain only: each field gets back exactly what was taken from it, rounded to the cent as the page rounds today.
- A balance field edited to 0 before Remove: it shows what the purchase took (0 is read as what's left). A blank field counts as 0 the same way, so Remove never shows a non-number.
- The Optimal page after the visitor loses Plus in another tab: the purchase stays shown, as today, and Remove still works; removing isn't a paid feature. A Free visitor's account totals follow the fields as they do today.
- Remove pressed, then Run in Scenario runner: the runner gets the result as it was found, annuity and lowered balances included (the card still describes it, with its line).
- Remove pressed while a run is in progress: not offered while Find optimal is working; it's shown again if that run ends without a result.
- A run that ends in errors or stops after Remove: the removed state stays (nothing comes back). A run that ends in errors or stops *without* Remove leaves the purchase shown, as today, and Remove still offered.
- Consider buying an annuity unticked after a purchase: as today the inputs still show the purchase until the next run or Remove; Remove works the same.
- The chosen mix (#130): Remove touches only the purchase. A mix the Optimizer chose stays in the allocation fields with its note, and goes the way it does today.
- The runner: Optimize rows when a tier loses `annuity` (another tab signs out): every row is dropped as today, and the balances get back what Optimize rows took, so a Free visitor's form holds the balances they entered.
- The runner: a reload or Share scenario after Optimize. Which rows Optimize added isn't kept: a reload starts from the page's defaults as today, and a shared link's version and field order don't change, so its rows open as the visitor's own.
- The runner: the hand-off note after a row is removed still describes the run on screen until the next run, as today.
- Gordon presses the runner's Optimize for the visitor; a second Optimize from Gordon starts over in the same way. When Gordon fills a balance in between ("Change something", "Start over", "Show me an example"), that balance is the full one: nothing is added to it (see Clarifications).
- The runner: the visitor edits a balance after Optimize and then removes the plan-start row. The amount is added to the field as it stands (the same rule as the Optimal page: the edit is what's left). The row's mark says what Remove will give back, so this is visible before they type.
- The runner: a hand-off or shared link opened over a form that has marked rows replaces every row and sets the balances itself; nothing is given back and its own rows are marked (hand-off) or plain (link).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Optimal page MUST offer **Remove the Optimizer's annuity** on the Annuity tab, and the same action in each note under a lowered balance, only while the inputs show a purchase from the last finished result (at the plan start, after money arrives, or both).
- **FR-002**: Remove on the Optimal page MUST give each balance field back what the result's purchase took from it, as the result reported it per field (for Brokerage, its basis and gain amounts, which already include the sale's estimated tax; the tax MUST NOT be added again), added to the field's value as it stands (a blank field counting as 0) and rounded to the cent, so the field shows what the next Find optimal would send.
- **FR-003**: Remove on the Optimal page MUST clear the balance notes, return the Annuity tab to its no-purchase state (bought amount and payment 0, COLA unticked, tax-deferred box at its default, no bought-after-money-arrives list) and show a status line saying the annuity was removed and Find optimal decides again; the money-arriving rows MUST NOT change.
- **FR-004**: After Remove, the recommendation card MUST stay, with a line saying the inputs no longer include the annuity it was found with; Run in Scenario runner MUST keep handing over the result as found. The line goes with the next run.
- **FR-005**: Find optimal MUST always send the balances the user entered, never less what an earlier result bought, whether or not Remove was pressed and whatever other inputs changed; with no other edits, the request MUST be identical with and without Remove, and an edited field after Remove MUST be sent as it stands.
- **FR-006**: The Tax Deferred, Brokerage and Roth notes after a purchase MUST say that an edit to the field is read as what's left after the purchase (and the purchase added back), and point to Remove to type the full balance instead.
- **FR-007**: On the Scenario runner, each row added by Optimize (or by the Optimal page's hand-off) MUST carry an "Added by the Optimizer" mark while unedited, the plan-start purchase's mark also saying what Remove gives back to which balance. The mark MUST follow its row through renumbering and language switches. A visitor's change to any control in the row (as listed in the Clarifications, Use this rate and the COLA box included) MUST remove the mark and make the row the user's own; changes the page makes itself (filling the row, paywall locks, dates moved into range, the suggested rate refreshing) MUST NOT.
- **FR-008**: Removing a marked row MUST give back to the balances what that purchase took from them, added to each field as it stands (nothing for a purchase after money arrives); removing an unmarked row MUST change no balance. Replacing the whole form (a hand-off, a shared link) MUST NOT give anything back.
- **FR-009**: The runner's Optimize MUST build its request from the same fields as today, leaving out the marked rows and adding what they took to the balances, so the Optimizer neither counts them toward the cap of three nor buys on top of them; the user's own rows MUST be sent as today. Run, Optimize Social Security and Share scenario MUST keep using the form as shown.
- **FR-010**: The runner's form MUST change only when Optimize returns a result: the marked rows go, the balances become those sent less what the result bought, and its purchases are added, marked, after the user's own rows (none when it buys nothing). A failed, refused or stopped Optimize MUST leave rows, marks and balances unchanged.
- **FR-011**: The Optimal page's hand-off MUST say what each balance gave for the plan-start purchase, as an optional addition to version 3, so its rows can be marked; a hand-off without it MUST open as today.
- **FR-012**: When the runner drops every row because the visitor lost `annuity`, the balances MUST get back what marked rows took.
- **FR-013**: Nothing in the engine, the Optimizer, the server or the request and response formats MAY change; the same inputs MUST give the same results, the shared link's format MUST NOT change (marks aren't carried), and the Free teaser and Free Only mode MUST be unchanged. The only format that grows is the page-to-page hand-off (FR-011).
- **FR-014**: Every new string (the button, the link, the status line, the card's line, the balance notes' new wording, the row mark) MUST be in English and Spanish through the i18n layer, with the review sheet regenerated.
- **FR-015**: Every new control MUST be a real button (or link-button) reachable by Tab and operated by Enter and Space, with an accessible name, and focus MUST land on a visible element after it acts.
- **FR-016**: CLAUDE.md (and the README where it describes the Optimizer's purchases) MUST describe the new behaviour in the same PR, including correcting the stale description of purchases after money arrives.
- **FR-017**: A balance Gordon fills on the Scenario runner MUST count as the full balance: it ends what marked rows took from that field, so neither Remove nor the next Optimize adds anything to it, and the row's mark stops naming it.
- **FR-018**: Removing (on either page) MUST NOT be a paid feature: it's offered whenever the inputs show a purchase, whatever the visitor's tier is now.

### Key Entities

- **The Optimizer's purchase in the inputs**: what the last result bought (at the plan start and after money arrives), what each balance field gave for it, and whether it's still shown or was removed.
- **A runner row added by Optimize**: an ordinary annuity row plus a mark and what its purchase took from each balance field; it loses both once the user edits it, and loses what it took from a field once Gordon fills that field.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a result with a purchase, a Plus visitor returns every balance to what they entered in one action on the Optimal page, and in one Remove per row on the Scenario runner, with no other step.
- **SC-002**: On the Optimal page, the request Find optimal sends with no other edits is identical, field for field, before and after Remove, and the result for unchanged inputs is the same as the first run's.
- **SC-003**: On the Scenario runner, two Optimize runs in a row on unchanged inputs leave the same form (balances, rows, spend, Social Security start); the second request carries the entered balances and none of the first run's purchases.
- **SC-004**: Retyping the entered balance after Remove sends that balance once, never twice.
- **SC-005**: Every existing automated test passes unchanged except those pinning the page text this feature changes, and the Optimizer's and engine's results are byte-identical for the same request.
- **SC-006**: Every new control works by keyboard alone and every new string appears in Spanish when the page is in Spanish.

## Assumptions

- The owner's "the Optimizer" covers both places that run it: the Optimal page (titled "Monte Carlo Portfolio Optimizer") and the Scenario runner's Optimize button. Both are in scope.
- Removing one purchase out of several isn't needed on the Optimal page: the next run decides every purchase again.
- Which runner rows Optimize added is page state for the open tab only; it isn't saved across reloads or carried in shared links (both start from what they hold today).
- The give-back on both pages uses the amounts the result reported for each balance field, the same amounts the pages already use to lower them and add them back.
- No Strategy Lab rerun: no model choice changes.
- The owner confirms the clarifications' defaults at the spec gate; none blocks planning.
- **How it's tested.** There's no browser test framework, so: the arithmetic and bookkeeping (the add-back per field with blanks as 0 and cents rounding, what a removed marked row gives back, the runner's Optimize request built without marked rows, a result replacing marked rows, an edit or a Gordon fill ending a give-back, reading the hand-off's optional addition) go in a small DOM-free script with Node tests, as `run-story.js` has; the static markup (the Remove button on the Optimal page's Annuity tab, hidden, a real button with a `data-i18n` key; the row template's mark element) is pinned by `PagesTests`; the strings by the i18n test; FR-013 by the existing server, Optimizer and engine tests passing unchanged. Focus, keyboard use, the language switch, paywall locks, the hand-off, Gordon and the double-count check (SC-004) are a manual browser check, as Plus, on both pages.

## Review notes (2026-12-18)

**Checked against the code** (this branch at `f684eb0`): `optimal.js` (`readRequest` adds `taken(field)` to every balance field; `applyPurchase` lowers them; `renderPurchaseNotes`/`renderBalanceNotes`; `#bought-arrivals`; `mixShown`, #130's add-back of the user's own mix; `simulatorHandoff`, built from `lastRequest` and the result, not the form), `optimal.html`'s Annuity tab and balance notes, `inputs.js` (`PURCHASE_FIELDS`, `purchaseTaken`, `parseNumber`), `app.js` (`initOptimize` sending `runRequest()` as is; `applyOptimized` lowering the balances and adding rows after those already there; `addHandoffAnnuities`/`fillAnnuityRow` giving the plan-start purchase Paid with Already owned; the Remove handler only removing the row and renumbering; `clearAnnuities` on `paywall:change` without `annuity`, and in the hand-off and shared link; `applySimulatorHandoff`), `paywall.js` (a lock fires `input` and `change` on the input), `scenario-link.js` (no place for a mark, so links stay plain), `gordon.js` (`setTaxDeferred`/`setRoth`/`setBrokerage` fill the balances), the Optimizer's `AnnuitySource` (Brokerage basis and gain are the grossed-up sale, so they already hold the sale's tax), `en.json`'s notes, `PagesTests` and specs 008 and 010.

**The background is accurate.** The double count on the Optimal page, the runner's Remove giving nothing back, and a second Optimize sending the earlier purchases as owned rows (filling the cap of three with one row of the user's own) all match the code. One fix: the money-arriving change was #125 (spec 008), not "#008".

**Changes:**
- **The Brokerage sale's tax.** "the sale's estimated tax included" could be read as adding the tax on top. The Optimizer's basis and gain amounts already include it, so the spec now says the tax comes back inside them and is never added twice (Clarifications, US1, US3, FR-002).
- **Blank and 0 fields.** A blank field counts as 0 for Remove (`parseNumber` gives NaN), and a field edited to 0 shows what was taken (edge cases, FR-002).
- **What counts as editing a runner row.** Now a list: the visitor's change to any control in the row, Use this rate and the COLA box (with its re-pricing) included. Changes the page makes don't count: filling the row, paywall locks (which fire `input`/`change`), dates moved into range, the suggested rate refreshing. The mark follows its row through renumbering and language switches (Clarifications, US3, FR-007).
- **When money is given back.** Only a row's Remove and losing `annuity`. A hand-off or shared link that replaces the form sets the balances itself, so nothing is given back (Clarifications, edge cases, FR-008).
- **The mark says what Remove gives back.** On the runner, typing the full balance and then removing the row would count the purchase twice, just like the Optimal page's trap. The plan-start row's mark now names the amount and the balance, so the user can see it before typing (Clarifications, FR-007).
- **Gordon.** Gordon's "Change something", "Start over" and the example fill balances with the user's full amounts. Under "an edit is what's left", the next Optimize would have sent the purchase twice. So a balance Gordon fills now counts as full (new clarification, FR-017, edge case).
- **The runner's Optimize result.** A result that buys nothing now removes the marked rows and leaves the balances as sent. Run, Optimize Social Security and Share scenario keep using the form as shown. The request uses today's fields only (Clarifications, US4, FR-009, FR-010).
- **The hand-off.** What each balance gave is an optional addition to version 3, as `saleTax` was. FR-013 now says the hand-off is the only format that grows (FR-011, FR-013).
- **Tiers.** Remove isn't a paid feature, and it still works on the Optimal page after the visitor loses Plus in another tab (FR-018, edge case).
- **The Optimal page during and after runs.** Remove is hidden while Find optimal works and offered again if the run ends without a result. A failed run without Remove leaves the purchase shown, as today (edge cases).
- **Testability.** Focus targets are named (US1.4). "Under 10 seconds" was dropped from SC-001. A new Assumptions bullet says what each kind of test pins: a DOM-free script with Node tests, `PagesTests`, the i18n test, the existing server tests, or a manual browser check.

**No contradictions remain** with spec 008 (purchases after money arrives take nothing from the balances and lower no row), spec 010 (Remove doesn't touch the chosen mix, which keeps its own add-back) or Free's locks (Free never has a purchase or a runner row; FR-012 hands the balances back before Free's totals are shown).

**For the owner:** the defaults to confirm are the Clarifications. The two added at review are the Gordon rule (FR-017) and the mark naming what Remove gives back. Neither blocks the plan.

**Verdict: APPROVED**. The background matches the code, the add-back rules are unambiguous for unedited, edited, 0 and blank fields, Brokerage's tax, Roth, purchases after money arrives and the chosen mix, the runner's mark is well defined, the requests keep their fields, and every requirement has a named way to be tested.
