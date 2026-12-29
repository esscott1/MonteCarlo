// A Free visitor's paid inputs are locked and a Plus visitor's unlocked (spec User Story 2, scenario 6). What each
// visitor may use comes from /api/me's features and each input's data-requires, never from a tier's name (constitution V).
import { test, expect } from '../support/fixtures.js';
import { openRunner, openOptimizer, openTab } from '../support/pages.js';

const PAGES = [
    { name: 'Scenario runner', open: openRunner },
    { name: 'Optimizer', open: openOptimizer },
];

// Every control with data-requires, and whether it's locked the way paywall.js locks it. A control inside a hidden group
// (other than a tab panel that isn't selected) doesn't apply right now, such as an owned annuity's purchase date, and
// may be disabled for that reason, so it's left out.
const controls = (page) => page.evaluate(() =>
    [...document.querySelectorAll('input[data-requires], select[data-requires], textarea[data-requires], button[data-requires]')]
        .filter((el) => { const hidden = el.closest('[hidden]'); return !hidden || hidden.matches('[role="tabpanel"]'); })
        .map((el) => ({
        id: el.id || el.name || el.className,
        feature: el.dataset.requires,
        // An annuity's payment set from the rates is read-only for everyone until "I have my own quote" is checked
        locked: el.disabled || (el.readOnly && el.dataset.pageReadonly !== 'true'),
    })));

const features = async (page) => (await (await page.request.get('/api/me')).json()).features;

for (const { name, open } of PAGES) {
    test(`${name}: a Free visitor's paid inputs are locked`, async ({ freePage: page }) => {
        await open(page);
        const allowed = await features(page);
        const list = await controls(page);
        expect(list.length).toBeGreaterThan(0);
        const wrong = list.filter((c) => c.locked === allowed.includes(c.feature));
        expect(wrong, 'inputs whose lock doesn\'t match the visitor\'s features').toEqual([]);
        await expect(page.locator('.paid-badge-button').first()).toBeVisible();
    });

    test(`${name}: a Plus visitor's paid inputs are unlocked`, async ({ plusPage: page }) => {
        await open(page);
        // An annuity row on the Scenario runner, so its paid inputs are there to check
        if (name === 'Scenario runner') {
            await openTab(page, 'tab-annuity');
            await page.locator('#annuity-add').click();
        }
        const allowed = await features(page);
        const list = await controls(page);
        const wrong = list.filter((c) => c.locked === allowed.includes(c.feature));
        expect(wrong, 'inputs whose lock doesn\'t match the visitor\'s features').toEqual([]);
        await expect(page.locator('.tier-marker').first()).toBeVisible();
    });
}
