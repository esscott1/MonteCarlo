// A throwaway probe (tasks T022): checks that a new file in flows/ runs in CI with no CI change. Deleted next commit.
import { test, expect } from '../support/fixtures.js';

test('probe: the splash page loads', async ({ freePage: page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();
});
