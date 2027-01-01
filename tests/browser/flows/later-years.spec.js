// A run that falls short carries on to the end of the plan (#187; specs/034-carry-on-past-shortfall). Its year table
// lists every year: the ones that fell short have an orange row saying how far short, and the table ends by saying the
// chart and the averages count the run as $0 from its first short year. The rows are compared with the run's own data.
import { test, expect, text } from '../support/fixtures.js';
import { openRunner, openTab, runAndWait, setLanguage, setTheme } from '../support/pages.js';

const field = (page, name) => page.locator(`#run-form [name="${name}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
const group = (page, run) => page.locator(`#results tbody.run-group[data-run="${run}"]`);
const yearRows = (page, run) => group(page, run).locator('.run-table tbody tr:not(.run-income-row)');

async function set(page, name, value) {
    await field(page, name).fill(value);
    await field(page, name).blur();
}

// The runs on the page: each one's place, years and short years
const runsOnPage = (page) => page.evaluate(() => view.output.result.runs.map((run, index) => ({ // eslint-disable-line no-undef
    index,
    failed: run.failed,
    failureYear: run.failureYear,
    firstShortCalendarYear: run.failed ? run.years[run.years.length - 1].calendarYear : null,
    years: run.years.length,
    laterYears: run.laterYears.map((y) => ({
        year: y.year, calendarYear: y.calendarYear, ageEligible: y.ageEligible,
    })),
    lastCalendarYear: [...run.years, ...run.laterYears].at(-1).calendarYear,
    shortYears: run.shortYears.map((entry) => {
        const y = [...run.years, ...run.laterYears][entry.year];
        return { year: entry.year, calendarYear: y.calendarYear, spent: entry.spent, withdrawal: y.withdrawal, ageEligible: y.ageEligible };
    }),
})));

async function openRun(page, run) {
    await group(page, run).locator('.run-toggle').click();
    await expect(group(page, run).locator('.run-table')).toBeVisible();
}

const usd = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

test('a run that fell short lists every year; its short years are orange and say how far short', async ({ plusPage: page }) => {
    await openRunner(page);
    await set(page, 'withdrawal', '14,000');
    await runAndWait(page);
    const runs = await runsOnPage(page);
    const run = runs.find((r) => r.failed && r.laterYears.length > 3);
    expect(run, 'a run that fell short with years after it').toBeTruthy();
    const planYears = await page.evaluate(() => view.output.balanceBands.length - 1); // eslint-disable-line no-undef

    // Its line still names the first short year
    await expect(group(page, run.index).locator('.failure')).toHaveText(fillIn('runner.run.failed', { year: run.failureYear }));

    await openRun(page, run.index);
    const rows = yearRows(page, run.index);
    await expect(rows).toHaveCount(run.years + run.laterYears.length);
    expect(run.years + run.laterYears.length).toBe(planYears);
    await expect(rows.last().locator('td').first()).toContainText(String(run.lastCalendarYear));

    // Exactly the run's short years are orange, each with its line
    const orange = group(page, run.index).locator('.run-table tr.short-year');
    await expect(orange).toHaveCount(run.shortYears.length);
    expect(run.shortYears[0].year).toBe(run.failureYear);
    for (const [i, short] of run.shortYears.entries()) {
        const row = orange.nth(i);
        await expect(row.locator('td').first()).toContainText(String(short.calendarYear));
        const gap = short.withdrawal - short.spent;
        const line = gap >= 0.5
            ? fillIn('runner.shortLine', { amount: usd(gap), percent: String(Math.round((gap / short.withdrawal) * 100)) })
            : text('en', 'runner.shortLine.other');
        await expect(row.locator('.short-line')).toHaveText(line);
        expect(short.spent).toBeLessThanOrEqual(short.withdrawal + 0.01);
    }
    const orangeColour = await orange.first().locator('td').first().evaluate((td) => getComputedStyle(td).backgroundColor);
    expect(orangeColour).toBe('rgb(255, 226, 189)');

    // Today's sentence about the first short year, then the $0 note
    const closing = group(page, run.index).locator('.run-table tr.run-income-row');
    await expect(closing).toHaveCount(2);
    await expect(closing.first()).toContainText(String(run.firstShortCalendarYear));
    await expect(group(page, run.index).locator('.counted-zero-note')).toHaveText(fillIn('runner.countedZero', { year: String(run.firstShortCalendarYear) }));

    // Spanish and dark: the same rows, in their words and colour
    await setLanguage(page, 'es');
    await openRun(page, run.index);
    await expect(group(page, run.index).locator('.counted-zero-note')).toHaveText(fillIn('runner.countedZero', { year: String(run.firstShortCalendarYear) }, 'es'));
    await expect(group(page, run.index).locator('.failure')).toHaveText(fillIn('runner.run.failed', { year: run.failureYear }, 'es'));
    await setTheme(page, 'dark');
    await expect.poll(() => group(page, run.index).locator('.run-table tr.short-year td').first()
        .evaluate((td) => getComputedStyle(td).backgroundColor)).toBe('rgb(91, 58, 16)');
});

test('a run that lasted has no later years and no orange row', async ({ plusPage: page }) => {
    await openRunner(page);
    await set(page, 'withdrawal', '3,000');
    await runAndWait(page);
    const runs = await runsOnPage(page);
    const run = runs.find((r) => !r.failed);
    expect(run.laterYears).toEqual([]);
    expect(run.shortYears).toEqual([]);

    await openRun(page, run.index);
    await expect(yearRows(page, run.index)).toHaveCount(run.years);
    await expect(group(page, run.index).locator('tr.short-year')).toHaveCount(0);
    await expect(group(page, run.index).locator('.counted-zero-note')).toHaveCount(0);
});

test('a Free visitor sees the later years too, under the tax-detail preview', async ({ freePage: page }) => {
    await openRunner(page);
    await set(page, 'withdrawal', '14,000');
    await runAndWait(page);
    const runs = await runsOnPage(page);
    const run = runs.find((r) => r.failed && r.laterYears.length > 3);
    expect(run, 'a run that fell short with years after it').toBeTruthy();

    await openRun(page, run.index);
    await expect(yearRows(page, run.index)).toHaveCount(run.years + run.laterYears.length);
    await expect(group(page, run.index).locator('.run-table tr.short-year')).toHaveCount(run.shortYears.length);
    await expect(group(page, run.index).locator('.counted-zero-note')).toBeVisible();
    // Past the preview's first years no row has the full tax detail
    expect(await page.evaluate((index) => view.output.result.runs[index].laterYears // eslint-disable-line no-undef
        .filter((y) => y.year >= view.taxDetailYears).every((y) => y.ordinaryBracketRate === undefined), run.index)).toBe(true); // eslint-disable-line no-undef
});

test('money locked before 59½: short years until the gate opens, then the plan is met again', async ({ plusPage: page }) => {
    await openRunner(page);
    // 55 when the plan starts, with little outside Tax Deferred and nothing arriving
    await openTab(page, 'tab-demographics');
    await set(page, 'birthdate', '1972-01-01');
    await openTab(page, 'tab-money');
    await set(page, 'initialTaxableBalance', '2,500,000');
    await set(page, 'initialBrokerageBasis', '30,000');
    await set(page, 'initialBrokerageUnrealizedGain', '0');
    await set(page, 'initialRothBasis', '0');
    await set(page, 'initialRothUnrealizedGain', '0');
    await openTab(page, 'tab-income');
    await set(page, 'arrivalAmount0', '0');
    await set(page, 'withdrawal', '6,000');
    await runAndWait(page);

    const runs = await runsOnPage(page);
    const failed = runs.filter((r) => r.failed);
    expect(failed.length, 'the money that can be reached runs out before the gate opens').toBeGreaterThan(0);
    const run = failed.find((r) => r.shortYears.every((s) => !s.ageEligible));
    expect(run, 'a run short only while its money is locked').toBeTruthy();
    const open = run.laterYears.filter((y) => y.ageEligible);
    expect(open.length).toBeGreaterThan(20);

    await openRun(page, run.index);
    const orange = group(page, run.index).locator('.run-table tr.short-year');
    await expect(orange).toHaveCount(run.shortYears.length);
    // Every orange row is before the first year the money could be withdrawn
    const firstOpen = open[0].calendarYear;
    for (const short of run.shortYears) expect(short.calendarYear).toBeLessThan(firstOpen);
    const lastRow = yearRows(page, run.index).last();
    await expect(lastRow).not.toHaveClass(/short-year/);
});
