# Implementation Plan: Save my inputs to a file, and load them back

**Branch**: `feature/174-save-load-inputs` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/029-save-load-inputs/spec.md`

## Summary

Both pages get Save inputs and Upload inputs, in a row of their own above Your inputs. Everything happens in the browser: no C# in the app changes.

- **The format** is one JSON shape, version 1, with a `shared` part and a part for the page that saved it ([contracts/inputs-file.md](contracts/inputs-file.md)). A new script, `inputs-file.js`, writes and checks it. It has no page or text in it, so Node tests cover it.
- **The controls, the note and Undo** are a second new script, `saved-inputs.js`, shared by both pages.
- **Each page** supplies two functions: one reads its own inputs, one fills them. The shared ones live in `inputs.js` ([research.md](research.md) R3).
- **Undo** is a snapshot taken just before the load, put back by the same fill (R5).
- **The round-trip test** walks the browser suite's field inventory, so an input added later fails CI until the file covers it (R7).

**Build order: after #166.** That feature replaces the `years` input with `planThroughAge` in the same scripts. Building this one first would put a field in version 1 that disappears days later (R1).

## Technical Context

**Language/Version**: plain HTML and JavaScript, no build step; C# / .NET 10 for tests only

**Primary Dependencies**: none added

**Storage**: a file the visitor keeps; nothing on the server or in browser storage

**Testing**: `node --test` (`tools/inputs-file`, `tools/i18n`), xUnit (`MonteCarloSimulation.Web.Tests`), Playwright (`tests/browser`)

**Target Platform**: the existing web app and current browsers

**Project Type**: web app

**Performance Goals**: a file is a few kilobytes; saving and loading feel instant

**Constraints**: requests, responses, shared links and the hand-off unchanged; the file's content is untrusted and only ever becomes field values or plain text

**Scale/Scope**: 2 pages, 2 new scripts, 3 changed scripts, 2 translation files

## Constitution Check

| Principle | Result |
|---|---|
| I. The goal decides | Pass. No model choice changes, so no Strategy Lab rerun. |
| II. One engine | Pass. Core isn't touched, and no figure is calculated from a file. |
| III. Tested before it ships | Pass. The format is pinned by Node tests, the behaviour by browser tests, the markup by Web tests. |
| IV. English and Spanish | Pass. Every key has its Spanish below; the review sheet is regenerated. |
| V. Paid features in one place | Pass. The fill asks `Paywall.can(feature)`, and the server's checks are unchanged. |

Checked again after the design: no change.

## Wording

**HTML** means the English is in the pages; the rest is in `en.json`. The Spanish is a draft for the owner to correct.

| Key | English | Spanish |
|---|---|---|
| `inputs.file.save` (HTML) | Save inputs | Guardar datos |
| `inputs.file.upload` (HTML) | Upload inputs | Cargar datos |
| `inputs.file.privacy` (HTML) | The file holds your birthdate and balances and isn't encrypted. Keep it somewhere private. | El archivo contiene su fecha de nacimiento y sus saldos, y no está cifrado. Guárdelo en un lugar privado. |
| `inputs.file.loaded` | Loaded {file}. | Se cargó {file}. |
| `inputs.file.undo` | Undo | Deshacer |
| `inputs.file.undone` | Your earlier inputs are back. | Sus datos anteriores están de vuelta. |
| `inputs.file.otherPage` | Not used on this page: {list}. | No se usan en esta página: {list}. |
| `inputs.file.locked` | Left at their Free values: {list}. | Se dejaron en sus valores gratuitos: {list}. |
| `inputs.file.notInputs` | {file} isn't a saved inputs file. Your inputs haven't changed. | {file} no es un archivo de datos guardados. Sus datos no han cambiado. |
| `inputs.file.damaged` | {file} is damaged or incomplete. Your inputs haven't changed. | {file} está dañado o incompleto. Sus datos no han cambiado. |
| `inputs.file.newer` | {file} was saved by a newer version of this site. Reload the page and try again. Your inputs haven't changed. | {file} se guardó con una versión más reciente de este sitio. Recargue la página e inténtelo de nuevo. Sus datos no han cambiado. |
| `inputs.file.kind.<kind>` | the names of the kinds in [data-model.md](data-model.md) | with them |

## Project Structure

### Documentation (this feature)

```text
specs/029-save-load-inputs/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/inputs-file.md
└── checklists/requirements.md
```

### Source Code

```text
MonteCarloSimulation.Web/wwwroot/
├── inputs-file.js      # new: window.InputsFile, the format (no DOM, no text)
├── saved-inputs.js     # new: window.SavedInputs, the buttons, note and Undo
├── inputs.js           # readShared(), fillShared()
├── app.js              # the runner's own inputs; busy while running or optimizing
├── optimal.js          # the Optimizer's own inputs; busy while searching
├── index.html, optimal.html, styles.css
└── i18n/en.json, es.json
MonteCarloSimulation.Web.Tests/PagesTests.cs
tools/inputs-file/inputs-file.test.mjs    # new
tools/i18n/i18n-lib.mjs                   # saved-inputs.js joins SCRIPTS
tests/browser/
├── flows/saved-inputs.spec.js            # new
├── support/fields.js                     # the inventory's enter/read helpers, exported
├── flows/layout.spec.js                  # the new row as its own section
└── baselines/layout/                     # new files for that row only
docs/i18n-review.csv, README.md, CLAUDE.md
```

**Structure Decision**: the existing layout. Rules without a page get their own small script with Node tests, as `scenario-link.js` and `date-fields.js` do. Scripts load in the order `inputs.js`, `paywall.js`, `inputs-file.js`, `saved-inputs.js`, then the page's own.

## Risks

- **#166 slips.** If the owner wants this first, version 1 stores `years` and #166 adds version 2. That costs an extra version to support for good.
- **#167 (Life Phases)** will change those rows. It then needs version 2 of the format; the round-trip test will say so.
- **#122 (Gordon)** also edits both pages. Whichever merges second merges `master` and reruns the tests.
- **Fill order.** Filling one field can move another (the filing status moves the deduction; the plan start moves the job's start). The fill order is fixed in data-model.md, and the round-trip test starts from non-default values in every field.
