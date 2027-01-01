// Every browser test imports test and expect from here. They add:
// - the offline guard: a browser request anywhere but the app the suite started is aborted, and fails the test;
// - freePage (a fresh visitor) and plusPage (signed in with the run's Plus code by global-setup.js);
// - text() and pattern() for expected text from the translation files;
// - expectLayout() for layout baselines (support/layout.js);
// - a page clock fixed at PAGE_NOW, so no result depends on the day the suite runs: the pages' default plan start follows
//   the month. A test about another day calls page.clock.setFixedTime before opening its page. Timers still run.
import { test as base, expect } from '@playwright/test';
import { PLUS_STATE } from '../global-setup.js';
import { BASE_URL } from '../playwright.config.js';

export { text, pattern, raw, hasPlaceholder, normalise } from './i18n.js';
export { expectLayout } from './layout.js';

// Noon on January 15, 2027 in Denver (the suite's time zone): the plan start's default is then 2027-01-01
export const PAGE_NOW = new Date('2027-01-15T12:00:00-07:00');

async function guard(context, use, testInfo) {
    await context.clock.setFixedTime(PAGE_NOW);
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

// On the owner's Windows machine, the first page loads in a newly started browser can stall for 10-70 s: the page and its
// stylesheet arrive, its scripts not until later (measured 2026-12-28 with and without the request guard; Norton 360 runs
// there, and CI on Linux never stalls). So each worker loads both pages once before its first test, waiting for them as
// long as 2 minutes, and no test pays for the stall. Not a retry: nothing is checked here, and a failed load fails setup.
async function warmUp({ browser }, use, workerInfo) {
    const context = await browser.newContext({ baseURL: workerInfo.project.use.baseURL });
    await context.route('**/*', (route) => (route.request().url().startsWith(`${BASE_URL}/`) ? route.continue() : route.abort('blockedbyclient')));
    const page = await context.newPage();
    for (const url of ['/index.html', '/optimal.html', '/play.html']) await page.goto(url, { waitUntil: 'load', timeout: 120_000 });
    await context.close();
    await use();
}

export const test = base.extend({
    warmUp: [warmUp, { scope: 'worker', auto: true, timeout: 150_000 }],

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
