// The light/dark toggle switches the page's colours, and the choice carries to the other pages (spec User Story 2,
// scenario 5). Colours are compared with the page's own --page token, never with literal values.
import { test, expect } from '../support/fixtures.js';
import { setTheme } from '../support/pages.js';

// The body's background, and the colour --page resolves to in the current theme
const colours = (page) => page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.background = 'var(--page)';
    document.body.append(probe);
    const token = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { body: getComputedStyle(document.body).backgroundColor, token };
});

test('dark mode changes the colours and carries to the other pages', async ({ freePage: page }) => {
    await page.goto('/index.html');
    await setTheme(page, 'light');
    const light = await colours(page);
    expect(light.body).not.toBe(light.token);

    await setTheme(page, 'dark');
    const dark = await colours(page);
    expect(dark.body).toBe(dark.token);
    expect(dark.body).not.toBe(light.body);

    await page.goto('/optimal.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect((await colours(page)).body).toBe(dark.body);

    await setTheme(page, 'light');
    expect((await colours(page)).body).toBe(light.body);
});
