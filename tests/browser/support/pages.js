// Shared steps. Elements are found by id, name, role, data-* or a stable class, never by their text (FR-006), and every
// wait is for something the page shows (FR-005).
import { expect } from '@playwright/test';

export async function openRunner(page) {
    await page.goto('/index.html');
    await expect(page.locator('#run-form')).toBeVisible();
    await page.evaluate(() => window.Paywall?.ready);
}

export async function openOptimizer(page) {
    await page.goto('/optimal.html');
    await expect(page.locator('#optimal-submit')).toBeVisible();
    await page.evaluate(() => window.Paywall?.ready);
}

export async function openTab(page, tabId) {
    const tab = page.locator(`#${tabId}`);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
}

export const runButton = (page) => page.locator('#run-form .withdrawal-focus button[type="submit"]');

// Press Run and wait for the survival summary
export async function runAndWait(page) {
    await runButton(page).click();
    await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });
}

export async function setLanguage(page, lang) {
    if ((await page.locator('html').getAttribute('lang')) !== lang) await page.locator('.lang-toggle').first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

// The theme the page shows: its saved choice, else the computer's setting (theme.js)
const shownTheme = (page) => page.evaluate(() => document.documentElement.dataset.theme
    ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

export async function setTheme(page, theme) {
    if ((await shownTheme(page)) !== theme) await page.locator('.theme-toggle').first().click();
    await expect.poll(() => shownTheme(page)).toBe(theme);
}
