// Hide chart gives the inputs the whole width; Show chart brings the chart back, drawn (spec User Story 2, scenario 2; #136).
import { test, expect } from '../support/fixtures.js';
import { openRunner, runAndWait } from '../support/pages.js';

test('Hide chart widens the inputs, Show chart brings the chart back drawn', async ({ freePage: page }) => {
    await openRunner(page);
    await runAndWait(page);
    const toggle = page.locator('#chart-toggle');
    const chart = page.locator('#chart-tile');
    const layout = page.locator('.inputs-layout');

    await toggle.click();
    await expect(chart).toBeHidden();
    await expect(layout).toHaveClass(/\bchart-hidden\b/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const tile = await page.locator('.tabs-tile').boundingBox();
    const whole = await layout.boundingBox();
    expect(tile.width / whole.width, 'the inputs tile\'s share of the width').toBeGreaterThan(0.95);

    await toggle.click();
    await expect(chart).toBeVisible();
    await expect(layout).not.toHaveClass(/\bchart-hidden\b/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#balance-chart svg polyline').first()).toBeVisible();
});
