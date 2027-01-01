# Feature Specification: Save my inputs to a file, and load them back

**Issue**: #174 (https://github.com/esscott1/MonteCarlo/issues/174)

**Feature Branch**: `feature/174-save-load-inputs`

**Created**: 2026-12-31

**Status**: Approved 2026-12-31 (the plan's three corrections are marked "Plan:")

**Input**: The owner's confirmed summary of 2026-12-31 (in the session that took #174 through gate 0 and gate 1).

- **The problem.** Inputs are lost when the page closes or reloads, so a visitor has to retype them. Share scenario helps only partly: it is only on the Scenario Runner, appears only after a run, and gives a link rather than a file.
- **What the owner chose.** Both the Scenario Runner and the Spending Optimizer get a Save inputs button, which downloads a file, and an upload control, which fills the form from such a file. It is for every tier. One file format serves both pages, and a file from one loads on the other. Inputs that mean different things on the two pages are never converted silently. Uploading fills the form and doesn't start a run.
- **What stays.** The simulation, what the pages send to the server, Share scenario, and Run in Scenario Runner.

## Clarifications

### Session 2026-12-31

- Q: When a file is loaded over edits that haven't been saved, what should the page do? → A: Load it at once, and offer Undo in the confirmation note.
- Q: When a page loads the other page's file and then saves, should the new file still hold the other page's own values? → A: No. A file holds only the inputs of the page it was saved from.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save my inputs and load them again (Priority: P1)

A visitor fills in the Scenario Runner or the Spending Optimizer and selects Save inputs. A file downloads. Days later they open the same page, upload the file, and every input is as they left it, ready to check, change or run.

**Why this priority**: It is the request itself. Without it, every visit starts from the defaults.

**Independent Test**: On each page, change every input from its default, save, reload the page, upload the file, and compare every input with what was entered.

**Acceptance Scenarios**:

1. **Given** the Scenario Runner with $500,000 in Tax Deferred, a 30-year horizon and a 60/30/10 mix, and no run yet, **When** the visitor selects Save inputs, **Then** a file downloads.
2. **Given** that file and a freshly loaded Scenario Runner, **When** the visitor uploads it, **Then** those inputs and every other one hold the saved values, and no run starts.
3. **Given** the Spending Optimizer with its own inputs changed, **When** the visitor saves, reloads and uploads, **Then** every input holds the saved value, and no search starts.
4. **Given** a Plus visitor's scenario with three money-arriving rows, a job, two annuities and three life-phase changes, **When** it is saved and loaded, **Then** each row returns in the same order with the same values.
5. **Given** results on screen, **When** a file is loaded, **Then** the results stay, as they do when an input is edited, until the visitor runs again.
6. **Given** a form with unsaved edits, **When** the visitor loads a file and selects Undo in the note, **Then** every input is as it was just before the load.

---

### User Story 2 - Refuse a file that can't be read (Priority: P1)

A visitor picks the wrong file, or one that was cut short. The page says what is wrong, and nothing they had entered changes.

**Why this priority**: A form half filled from a bad file would give wrong results without warning.

**Independent Test**: Enter some inputs, upload each kind of bad file in turn, and check the message and that every input is unchanged.

**Acceptance Scenarios**:

1. **Given** a form with edits, **When** the visitor uploads a photo, an unrelated data file, or a saved file cut in half, **Then** a message says it isn't a saved inputs file or is damaged, and every input is unchanged.
2. **Given** a file made by a later version of the site, **When** it is uploaded to a page that doesn't know that version, **Then** a message says to reload the page and try again, and every input is unchanged.
3. **Given** a refused file, **When** the visitor picks a good one, **Then** it loads and the message goes away.

---

### User Story 3 - Use one page's file on the other (Priority: P2)

A visitor who saved on the Spending Optimizer uploads the file on the Scenario Runner, or the other way round. What the two pages share is filled in. A note names what wasn't, so they know what to enter by hand.

**Why this priority**: It saves entering the same household twice, but each page is useful without it.

**Independent Test**: Save on each page with every input changed, load on the other, and compare the shared inputs, the inputs left alone, and the note.

**Acceptance Scenarios**:

1. **Given** a file saved on the Spending Optimizer, **When** it is loaded on the Scenario Runner, **Then** the shared inputs hold the file's values, and the note names the Social Security estimates and any life-phase changes as not loaded.
2. **Given** a file saved on the Scenario Runner, **When** it is loaded on the Spending Optimizer, **Then** the shared inputs hold the file's values, and the note names the monthly spending, the Social Security claim, and any annuities or life-phase totals as not loaded.
3. **Given** either case, **When** the file is loaded, **Then** the inputs named in the note keep the values the page had before.
4. **Given** the Scenario Runner filled from a Spending Optimizer file, **When** the visitor saves there, **Then** the new file is a Scenario Runner file, holding that page's inputs and none of the Optimizer's own.

---

### User Story 4 - A Free visitor loads a file with Plus inputs (Priority: P2)

Someone saved a scenario while they had Plus and opens it on Free. Everything Free allows is filled in, and a note names what was left out.

**Why this priority**: Saved files outlive an access code. Skipping values silently would mislead, and filling them would get the run refused.

**Independent Test**: Save as a Plus visitor with every Plus input used, load as Free, check the note against what was skipped, then run.

**Acceptance Scenarios**:

1. **Given** such a file, **When** a Free visitor loads it, **Then** locked inputs keep their Free values, the rest are filled in, and the note names each kind of input that was skipped.
2. **Given** that form, **When** the visitor runs it, **Then** the run is not refused for using a paid feature.
3. **Given** a file with Roth and Brokerage split into basis and gain, **When** a Free visitor loads it, **Then** each account's total is the file's total, and the note says the split wasn't used.

---

### Edge Cases

- **An unfinished form.** Save works with empty or out-of-range inputs. The file holds them as entered, and loading brings them back with the page's usual messages. Plan: a half-typed date is saved as empty, because browsers don't tell a page what was typed until the date is complete.
- **A date that has since gone out of range.** It is filled in as saved, and the page's usual message explains the range. It is not moved.
- **Dates and amounts that follow others.** A loaded date counts as the visitor's own, so filling in the birthdate or plan start doesn't replace it.
- **An annuity's payment.** A payment typed from the visitor's own quote returns as typed. A payment the page works out from today's rates is worked out again, so it may differ from the day the file was saved.
- **A mix the Optimizer chose.** The file holds the visitor's own mix, the one a rerun would use, not the one the Optimizer put in the table. Annuities the Optimizer bought are results, so they are not saved.
- **The same file twice.** Uploading a file again after editing the form loads it again.
- **A run or search in progress.** Upload waits, as Run and Optimize do.
- **An edited file.** Too many rows, a missing part or an unknown choice makes the file damaged, and it is refused whole. Its text is only ever treated as values.

## Requirements *(mandatory)*

### Functional Requirements

**Saving**

- **FR-001**: Both pages MUST offer Save inputs to every tier, before any run, within reach from every inputs tab.
- **FR-002**: Save inputs MUST download one file holding every input the visitor can set on that page's plan, and only that page's, as entered, including unfinished or out-of-range ones. It MUST NOT hold results, passphrases, access codes, or the language, theme and open-tab choices.
- **FR-003**: The file's name MUST say what it is, which page it came from and the day it was saved.
- **FR-004**: The pages MUST say, beside the controls, that the file holds the visitor's birthdate and balances and isn't encrypted.

**Loading**

- **FR-005**: Both pages MUST let every tier choose a saved file and MUST fill the form from it.
- **FR-006**: A file loaded on the page it was saved from, by a visitor with the same features, MUST restore every saved input exactly, and replace all rows on the page with the file's.
- **FR-007**: Loading MUST NOT start a run or a search, or change results already shown.
- **FR-008**: After loading, the page MUST confirm which file was loaded and offer Undo, which puts every input back as it was just before the load. Undo is offered until the visitor next edits an input, runs, or loads another file. Loading MUST NOT ask for confirmation first.
- **FR-009**: A file that isn't a saved inputs file, is damaged, or has a version the page doesn't know MUST be refused whole, with a message saying which, leaving every input unchanged.

**Between the pages**

- **FR-010**: Both pages MUST write and read one format, and each MUST accept files saved on the other.
- **FR-011**: These shared inputs MUST carry over: the Balances as of date, birthdate, filing status, the plan's length (Plan: "Plan through age", which #166 puts in place of "Horizon (years)"), the asset classes table and correlation, the account balances, Allow Roth conversions, money arriving, the job, and the standard deduction.
- **FR-012**: Inputs that differ between the pages (the runner's Social Security claim and the Optimizer's three estimates; the runner's life-phase totals and the Optimizer's changes) MUST NOT be converted. Nor may inputs that only one page has be guessed for the other.
- **FR-013**: When a file from the other page is loaded, a note MUST name every kind of input in it that wasn't used, and those on the page MUST keep their values.

**Tiers**

- **FR-014**: Loading MUST fill only inputs the visitor's tier can change, leave locked ones at their Free values, and name each kind it skipped. An account's total MUST carry over even when its split can't.
- **FR-015**: Loading a file MUST NOT unlock anything. The server's checks stay as they are.

**Format, privacy and language**

- **FR-016**: The file MUST be readable as text and carry a version number. A later version of the site MUST still open files saved by earlier ones.
- **FR-017**: The format MUST be documented in the repo.
- **FR-018**: The file MUST be made and read on the visitor's device, and MUST NOT be sent to or stored by the server.
- **FR-019**: Every new control, message and note MUST be in English and Spanish, and work by keyboard and screen reader. A file saved in one language MUST load in the other.

### Key Entities

- **Saved inputs file**: a format name, a version, the page it was saved from, the day it was saved, and the inputs.
- **Shared inputs**: the household facts both pages ask for in the same way (FR-011).
- **Page-only inputs**: the runner's monthly spending, iterations, Social Security claim, annuities and life-phase totals; the Optimizer's simulated markets, confidence range, Social Security estimates, choose-the-mix and consider-annuities choices, annuity gender, and life-phase changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On both pages, 100% of the inputs, each changed from its default, match after save, reload and load.
- **SC-002**: Restoring a saved plan takes no typing and under 15 seconds.
- **SC-003**: Every bad file tried (wrong type, empty, cut short, wrong structure, later version) is refused with a message, with no input changed.
- **SC-004**: In both directions between the pages, every shared input matches, and every input not carried over is named in the note.
- **SC-005**: A Free visitor can run after loading any valid file whose values are in range, with no refusal for a paid feature.
- **SC-006**: Saving and loading send nothing from the file over the network. Plan: the one exception is the rate lookup the Scenario Runner already makes for any annuity on the form, which sends an age, not the file.

## Assumptions

- The visitor keeps and names their files. The site holds no list of them, and there are no accounts.
- The file is a small JSON file, an ordinary text format.
- Share scenario keeps its own link format; the two stay separate, and neither opens the other's.
- Gordon doesn't save or load files.
- The Optimize Social Security box on the Scenario Runner, with its own estimates, isn't part of the plan's inputs and isn't saved.
- Files from other planning tools aren't supported.
