// "Nothing else moved" (spec User Story 3): every tab of both pages at each window size it has a layout for, measured
// against baselines/layout/*.json (support/layout.js). Measured from each element's own section - the inputs tile, the
// bar above it, the row of tiles - and never the page header or title, which the title handler may change (research R8).
// As Plus, so every input shows, with the default inputs and the light theme. After an intended layout change run
// `npm run test:update` and commit the baselines' diff with it.
import { test, expect, expectLayout } from '../support/fixtures.js';
import { openOptimizer, openRunner } from '../support/pages.js';
import runnerFields from '../fields/runner.js';
import optimizerFields from '../fields/optimizer.js';

const SIZES = {
    desktop: { width: 1280, height: 900 },
    wide: { width: 1600, height: 1000 },
    narrow: { width: 820, height: 1000 },
};

const TABS = ['demographics', 'assets', 'money', 'income', 'employment', 'phases', 'annuity'];

const pages = [
    {
        key: 'runner', label: 'Scenario runner', open: openRunner, fields: runnerFields, bar: '.withdrawal-focus',
        cases: [['desktop'], ['wide', 'chart-hidden'], ['narrow']],
    },
    {
        key: 'optimizer', label: 'Optimizer', open: openOptimizer, fields: optimizerFields, bar: '.submit-row',
        cases: [['desktop'], ['narrow']],
    },
];

async function show(page, p, size, variant) {
    await page.setViewportSize(SIZES[size]);
    await p.open(page);
    if (variant === 'chart-hidden') await page.locator('#chart-toggle').click();
}

// A field's control and its label, by name; a row input is measured in its first row
function fieldTargets(fields, filter) {
    const targets = {};
    for (const entry of fields.filter(filter)) {
        const name = entry.name.replace('{i}', String(entry.at ?? 0));
        const control = `[name="${name}"]`;
        targets[`control:${name}`] = control;
        targets[`label:${name}`] = { selector: control, closest: 'label' };
    }
    return targets;
}

for (const p of pages) {
    for (const [size, variant] of p.cases) {
        const suffix = `${p.key}-${size}${variant ? `-${variant}` : ''}`;
        const meta = { page: p.label, size: `${SIZES[size].width}x${SIZES[size].height}`, variant: variant ?? null };

        for (const tab of TABS) {
            test(`layout: ${p.label}, ${tab} tab, ${size}${variant ? `, ${variant}` : ''}`, async ({ plusPage: page }, testInfo) => {
                await show(page, p, size, variant);
                const tabButton = page.locator(`#tab-${tab}`);
                await tabButton.click();
                await expect(tabButton).toHaveAttribute('aria-selected', 'true');
                await expectLayout(page, testInfo, `${suffix}-${tab}`, { ...meta, tab }, '.tabs-tile', {
                    tablist: '.tabs-tile [role="tablist"]',
                    panel: `#panel-${tab}`,
                    ...fieldTargets(p.fields, (e) => e.tab === `panel-${tab}`),
                });
            });
        }

        test(`layout: ${p.label}, the bar above the inputs and the tiles, ${size}${variant ? `, ${variant}` : ''}`, async ({ plusPage: page }, testInfo) => {
            await show(page, p, size, variant);
            await expectLayout(page, testInfo, `${suffix}-bar`, { ...meta, tab: null }, p.bar, {
                ...fieldTargets(p.fields, (e) => e.tab === null),
                submit: `${p.bar} button[type="submit"]`,
                optimize: '#optimize-run',
            });
            await expectLayout(page, testInfo, `${suffix}-tiles`, { ...meta, tab: null }, '.inputs-layout', {
                inputsTile: '.inputs-layout > .tabs-tile',
                secondTile: '.inputs-layout > :nth-child(2)',
            });
        });

        test(`layout: ${p.label}, Save and Upload inputs, ${size}${variant ? `, ${variant}` : ''}`, async ({ plusPage: page }, testInfo) => {
            await show(page, p, size, variant);
            await expectLayout(page, testInfo, `${suffix}-saved-inputs`, { ...meta, tab: null }, '.saved-inputs', {
                save: '#inputs-save',
                upload: '#inputs-upload',
                privacy: '#inputs-file-privacy',
            });
        });
    }
}
