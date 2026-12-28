// The Optimizer finds a plan and Run in Scenario runner hands it over (spec User Story 2, scenario 3). A Plus visitor,
// since a Free visitor's teaser has no hand-off. The smallest Simulated markets choice keeps it to a few seconds.
import { test, expect } from '../support/fixtures.js';
import { openOptimizer } from '../support/pages.js';

test('the Optimizer\'s plan runs in the Scenario runner', async ({ plusPage: page }) => {
    await openOptimizer(page);
    await page.locator('input[name="paths"][value="167"]').check();
    await page.locator('#optimal-submit').click();

    const handoff = page.locator('#optimal-card .run-in-simulator');
    await expect(handoff).toBeVisible({ timeout: 60_000 });
    const spendLine = await page.locator('#optimal-card .summary-box p').first().innerText();

    await handoff.click();
    await page.waitForURL(/\/index\.html$/);
    await expect(page.locator('#handoff-note')).toBeVisible();
    await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });

    // The runner's Monthly Withdrawal is the card's spend, as the card shows it
    const withdrawal = await page.locator('#withdrawal-input').inputValue();
    expect(withdrawal).toMatch(/^[\d,]+$/);
    expect(spendLine).toContain(`$${withdrawal}`);
});
