// The Balances as of date (#165; specs/027-balances-as-of): both pages open on the first of the visitor's month, from
// January 1, 2027; what follows the plan start follows it; a plan from elsewhere keeps its own date; Your Money names the
// day; and the job's end is the last day of work. Each test sets the page's clock to its own day.
import { test, expect, text } from '../support/fixtures.js';
import { openOptimizer, openRunner, openTab, runButton, setLanguage } from '../support/pages.js';

const PAGES = [
    { name: 'Scenario runner', open: openRunner, form: '#run-form', path: '/index.html', api: '/api/run', run: runButton },
    { name: 'Optimizer', open: openOptimizer, form: '#optimal-form', path: '/optimal.html', api: '/api/optimal', run: (page) => page.locator('#optimal-submit') },
];

// Noon in Denver, the suite's time zone, unless the test gives a time
const at = (page, day, time = '12:00:00-07:00') => page.clock.setFixedTime(new Date(`${day}T${time}`));
const field = (page, name) => page.locator(`form [name="${name}"]`);
const planStart = (page) => field(page, 'retirementDate');
const line = (page) => page.locator('#panel-money [data-balances-as-of]');
const asOf = (lang, date) => text(lang, 'inputs.balancesAsOf').replace('{date}', date);
const requestTo = (page, path) => page.waitForRequest((r) => new URL(r.url()).pathname === path);

async function fill(input, value) {
    await input.fill(value);
    await input.blur();
}

// Presses the page's Run and returns what it sent
async function sent(page, p) {
    const request = requestTo(page, p.api);
    await p.run(page).click();
    return (await request).postDataJSON();
}

for (const p of PAGES) {
    test.describe(p.name, () => {
        for (const [day, expected, time] of [
            ['2026-12-30', '2027-01-01'],
            ['2027-03-15', '2027-03-01'],
            ['2027-03-31', '2027-03-01', '23:59:00-06:00'],
            ['2027-04-01', '2027-04-01', '00:01:00-06:00'],
            ['2031-12-20', '2031-12-01'],
        ]) {
            test(`on ${day} it opens with ${expected}`, async ({ freePage: page }) => {
                await at(page, day, time);
                await p.open(page);
                await expect(planStart(page)).toHaveValue(expected);
                await expect(planStart(page)).toHaveJSProperty('validationMessage', '');
                await expect(field(page, 'employmentStartDate')).toHaveValue(expected);
                await expect(page.locator('.date-message:visible')).toHaveCount(0);
                expect((await sent(page, p)).retirementDate).toBe(expected);
            });
        }

        test('the hint describes the date, in both languages', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-demographics');
            const hint = page.locator('#plan-start-hint');
            await expect(hint).toBeVisible();
            await expect(planStart(page)).toHaveAccessibleDescription(await hint.innerText());
            await setLanguage(page, 'es');
            await expect(hint).toHaveText(text('es', 'form.retireOnHint'));
            await expect(planStart(page)).toHaveAccessibleName(text('es', 'form.retireOn'));
        });

        test('an earlier date is accepted, and an emptied one stays empty', async ({ freePage: page }) => {
            await at(page, '2027-03-15');
            await p.open(page);
            await openTab(page, 'tab-demographics');
            await fill(planStart(page), '2027-02-10');
            await expect(planStart(page)).toHaveJSProperty('validationMessage', '');
            expect((await sent(page, p)).retirementDate).toBe('2027-02-10');
            await fill(planStart(page), '');
            await expect(planStart(page)).toHaveValue('');
            await expect(planStart(page)).toHaveJSProperty('validity.valueMissing', true);
        });

        test('the job, the life phases and the last year money can arrive follow the default', async ({ plusPage: page }) => {
            await at(page, '2027-03-15');
            await p.open(page);
            await openTab(page, 'tab-graduated');
            await page.locator('#graduated-add').click();
            const years = Number(await field(page, 'graduatedYear0').inputValue());
            await expect(field(page, 'graduatedDate0')).toHaveValue(`${2027 + years}-01-01`);

            // A plan starting March 1 ends inside its 41st calendar year; one starting January 1 has only 40
            await openTab(page, 'tab-income');
            await fill(field(page, 'arrivalYears0'), await field(page, 'years').inputValue());
            await expect(field(page, 'arrivalYears0')).toHaveJSProperty('validationMessage', '');
            await openTab(page, 'tab-demographics');
            await fill(planStart(page), '2027-01-01');
            await expect(field(page, 'arrivalYears0')).not.toHaveJSProperty('validationMessage', '');

            // The job's start follows until the visitor picks their own
            await expect(field(page, 'employmentStartDate')).toHaveValue('2027-01-01');
            await openTab(page, 'tab-employment');
            await fill(field(page, 'employmentStartDate'), '2020-05-01');
            await openTab(page, 'tab-demographics');
            await fill(planStart(page), '2027-06-01');
            await expect(field(page, 'employmentStartDate')).toHaveValue('2020-05-01');
        });

        for (const typed of ['2028-05-20', '2027-01-01']) {
            test(`a typed ${typed} survives leaving the page and coming back`, async ({ freePage: page }) => {
                await at(page, '2027-03-15');
                await p.open(page);
                await openTab(page, 'tab-demographics');
                await fill(planStart(page), typed);
                await page.locator('.page-header a[href="/"]').click();
                await page.waitForURL((url) => url.pathname === '/');
                await page.goBack();
                await expect(page.locator(p.form)).toBeVisible();
                await page.evaluate(() => window.Paywall?.ready);
                await expect(planStart(page)).toHaveValue(typed);
            });
        }

        test('Your Money names the day its balances are for', async ({ freePage: page }) => {
            await at(page, '2027-03-15');
            await p.open(page);
            await openTab(page, 'tab-money');
            await expect(line(page)).toHaveText(asOf('en', 'Mar 1, 2027'));

            await openTab(page, 'tab-demographics');
            await fill(planStart(page), '2027-05-20');
            await openTab(page, 'tab-money');
            await expect(line(page)).toHaveText(asOf('en', 'May 20, 2027'));
            await setLanguage(page, 'es');
            await expect(line(page)).toHaveText(asOf('es', '20 may 2027'));

            // No date: no line. Nor for one the plan can't start on.
            for (const none of ['', '2025-06-01']) {
                await openTab(page, 'tab-demographics');
                await fill(planStart(page), none);
                await openTab(page, 'tab-money');
                await expect(page.locator('#panel-money')).toBeVisible();
                await expect(line(page)).toBeHidden();
            }
        });

        test('a page opened on Your Money shows the line at once', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-money');
            await page.reload();
            await expect(line(page)).toHaveText(asOf('en', 'Jan 1, 2027'));
        });

        test('the last day of work has its own words', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-employment');
            const end = field(page, 'employmentEndDate');
            await fill(field(page, 'employmentMonthlyGross'), '8000');
            await expect(end).toHaveJSProperty('validationMessage', text('en', 'inputs.employmentEndRequired'));
            await fill(field(page, 'employmentStartDate'), '2030-01-01');
            await fill(end, '2029-12-31');
            await expect(end).toHaveJSProperty('validationMessage', text('en', 'inputs.employmentEndAfterStart'));
            await setLanguage(page, 'es');
            await expect(end).toHaveJSProperty('validationMessage', text('es', 'inputs.employmentEndAfterStart'));
            await expect(end).toHaveAccessibleName(new RegExp(`^${text('es', 'form.employment.endDate')}`));
        });
    });
}

test('an annuity is bought on the default plan start', async ({ plusPage: page }) => {
    await at(page, '2027-03-15');
    await openRunner(page);
    await openTab(page, 'tab-annuity');
    await page.locator('#annuity-add').click();
    await expect(field(page, 'annuityPurchaseDate0')).toHaveValue('2027-03-01');
});

// Opens a shared link and returns the request its run sends
async function openLink(page, hash) {
    await page.goto('/');
    const request = requestTo(page, '/api/run');
    await page.goto(`/index.html#${hash.replace(/^#/, '')}`);
    return (await request).postDataJSON();
}

test('a shared link opens with its own date and every other input', async ({ plusPage: page }) => {
    await openRunner(page);
    const made = await sent(page, PAGES[0]);
    expect(made.retirementDate).toBe('2027-01-01');
    const hash = await page.evaluate((r) => window.ScenarioLink.encode(r), made);

    await at(page, '2027-03-15');
    expect(await openLink(page, hash)).toEqual(made);
    await expect(planStart(page)).toHaveValue('2027-01-01');
    await openTab(page, 'tab-money');
    await expect(line(page)).toHaveText(asOf('en', 'Jan 1, 2027'));
});

test('a version 1 link opens with its own date', async ({ plusPage: page }) => {
    // Pinned in tools/scenario-link/scenario-link.test.mjs: a plan starting 1/1/2027 for 40 years, $8,000 a month
    const v1 = 's=1.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xMDAwMDAwfjEwfjE2MDAwfjYwfjMwfjEwfjh-MTl-NC41fjR-My41fjF-MC4xfjA';
    await at(page, '2027-03-15');
    expect(await openLink(page, v1)).toMatchObject({ retirementDate: '2027-01-01', years: 40, withdrawal: 96000, employment: null });
    await expect(planStart(page)).toHaveValue('2027-01-01');
});

test('the Optimizer hands its date to the Scenario runner', async ({ plusPage: page }) => {
    await at(page, '2027-03-15');
    await openOptimizer(page);
    await openTab(page, 'tab-demographics');
    await fill(planStart(page), '2027-02-10');
    // The date is what's tested: the smallest run, with no annuity to weigh
    await page.locator('input[name="paths"][value="167"]').check();
    await openTab(page, 'tab-annuity');
    await page.locator('[name="considerAnnuities"]').uncheck();
    await page.locator('#optimal-submit').click();
    const handoff = page.locator('#optimal-card .run-in-simulator');
    await expect(handoff).toBeVisible({ timeout: 60_000 });

    const request = requestTo(page, '/api/run');
    await handoff.click();
    expect((await request).postDataJSON().retirementDate).toBe('2027-02-10');
    await expect(planStart(page)).toHaveValue('2027-02-10');
    await openTab(page, 'tab-money');
    await expect(line(page)).toHaveText(asOf('en', 'Feb 10, 2027'));
});

test('the line follows a date Gordon sets', async ({ freePage: page }) => {
    await openRunner(page);
    await page.evaluate(() => window.Gordon.page.apply({ name: 'setRetirementDate', value: '2029-08-15' }));
    await openTab(page, 'tab-money');
    await expect(line(page)).toHaveText(asOf('en', 'Aug 15, 2029'));
});
