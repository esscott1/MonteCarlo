// The Scenario runner runs with its default inputs and shows results (spec User Story 2, scenario 1). The runs are
// random, so no number is checked: only that each part of the results is there.
import { test, expect } from '../support/fixtures.js';
import { openRunner, runAndWait } from '../support/pages.js';

test('a run with the default inputs shows the summary, the chart and one line per run', async ({ freePage: page }) => {
    await openRunner(page);
    const iterations = Number(await page.locator('[name="iterations"]').inputValue());
    expect(iterations).toBeGreaterThan(0);

    await runAndWait(page);

    await expect(page.locator('#results .summary-box .summary-headline')).not.toBeEmpty();
    await expect(page.locator('#balance-chart svg polyline').first()).toBeVisible();
    await expect(page.locator('#results tbody.run-group')).toHaveCount(iterations);
    await expect(page.locator('#run-status a')).toBeVisible();
});
