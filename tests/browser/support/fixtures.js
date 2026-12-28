// Every browser test imports test and expect from here. They add:
// - the offline guard: a browser request anywhere but the app the suite started is aborted, and fails the test;
// - freePage (a fresh visitor) and plusPage (signed in with the run's Plus code by global-setup.js);
// - text() and pattern() for expected text from the translation files.
import { test as base, expect } from '@playwright/test';
import { PLUS_STATE } from '../global-setup.js';
import { BASE_URL } from '../playwright.config.js';

export { text, pattern, raw, hasPlaceholder, normalise } from './i18n.js';

async function guard(context, use, testInfo) {
    const outside = [];
    await context.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith(`${BASE_URL}/`) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
        outside.push(url);
        return route.abort('blockedbyclient');
    });
    await use(context);
    expect(outside, `requests leaving the machine in "${testInfo.title}"`).toEqual([]);
}

// The browser-context options of the project (playwright.config.js use), for contexts the fixtures make themselves
const contextOptions = ({ baseURL, viewport, colorScheme, locale, timezoneId }) => ({ baseURL, viewport, colorScheme, locale, timezoneId });

export const test = base.extend({
    context: async ({ context }, use, testInfo) => guard(context, use, testInfo),

    freePage: async ({ browser }, use, testInfo) => {
        const context = await browser.newContext(contextOptions(testInfo.project.use));
        await guard(context, async (c) => use(await c.newPage()), testInfo);
        await context.close();
    },

    plusPage: async ({ browser }, use, testInfo) => {
        const context = await browser.newContext({ ...contextOptions(testInfo.project.use), storageState: PLUS_STATE });
        await guard(context, async (c) => use(await c.newPage()), testInfo);
        await context.close();
    },
});

export { expect };
