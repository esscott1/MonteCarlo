# Mockups for issue #190: Play the game

Issue: https://github.com/esscott1/MonteCarlo/issues/190
Exported 2027-01-01 from the owner's design canvas (private): https://claude.ai/artifact/6skJpHGSBdpsmKcgvkM7BB

## Pictures, in the order a player meets them

1. `1-splash-page.png` - the splash page with the third tile, "Play the game", and its Plus badge.
2. `2-arriving-at-e-virtuant.png` - the player walks from the car into the bank, e-Virtuant. Two ways to start: upload a saved inputs file, or go inside.
3. `3-meeting-thomas.png` - the player across a desk from Thomas, the financial advisor, who asks the questions that fill the Scenario runner's tabs. Question 1 of 8 is shown.
4. `4-first-person-drive.png` - the drive, seen through the windshield. The 10th percentile market is shown.
5. `5-scenario-runner-game-tab-reference.png` - the side-on Game tab mockup that issue #185 was built from, for reference only.

## `source/`

The mockups' own markup (`*.dc.html`): each is HTML with inline SVG inside an `<x-dc>` element, and a small script whose `renderVals()` holds the sample data and states. They need the design canvas's runtime to run, so read them for exact positions, colours, wording and states; they are not pages to serve.

## What the pictures do not show

- Every number, question and sample answer is a placeholder.
- The crash (a brick wall, only when the portfolio is at $0 and no other income is coming in) is in `source/FirstPerson.dc.html` (`crashDisplay`, the `noOtherIncome` switch) but not in a picture.
- The "Annuity station" sign and the - / + buttons under the monthly spend hint at later phases and do nothing.
- Nothing moves: the pictures are stills.
- Gordon is out of scope.
