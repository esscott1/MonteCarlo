// Plan through age (#166; specs/028-plan-through-age): the visitor gives an age, the line under it says when the plan ends
// and how long it is, and the page sends the years. The age stays when a date changes; every limit follows the plan's new
// end; a wrong age has its message; and links, the hand-off and Gordon keep their years. The pages' defaults: born
// 1969-07-07, the plan starting 2027-01-01, so 57 at the start.
import { test, expect, text } from '../support/fixtures.js';
import { openOptimizer, openRunner, openTab, runButton, setLanguage } from '../support/pages.js';

const PAGES = [
    { name: 'Scenario runner', open: openRunner, api: '/api/run', run: runButton, runner: true },
    { name: 'Optimizer', open: openOptimizer, api: '/api/optimal', run: (page) => page.locator('#optimal-submit') },
];

const field = (page, name) => page.locator(`form [name="${name}"]`);
const age = (page) => field(page, 'planThroughAge');
const line = (page) => page.locator('#plan-end');
const message = (page) => age(page).locator('xpath=following-sibling::*[contains(@class, "date-message")]');
const requestTo = (page, path) => page.waitForRequest((r) => new URL(r.url()).pathname === path);

const say = (lang, key, values) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), text(lang, key));
const planEnds = (date, years, through = 95, lang = 'en') => say(lang, 'inputs.planEnds', { date, age: through, years });
const past = (lang = 'en') => text(lang, 'inputs.planAgePast');
const outside = (low, high, lang = 'en') => say(lang, 'inputs.planAgeRange', { low, high });

async function fill(input, value) {
    await input.fill(value);
    await input.blur();
}

async function openDemographics(page, p) {
    await p.open(page);
    await openTab(page, 'tab-demographics');
}

// Presses the page's Run and returns what it sent
async function sent(page, p) {
    const request = requestTo(page, p.api);
    await p.run(page).click();
    return (await request).postDataJSON();
}

for (const p of PAGES) {
    test.describe(p.name, () => {
        test('it opens at 95, says when the plan ends, and sends the years', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await expect(age(page)).toHaveValue('95');
            await expect(line(page)).toHaveText(planEnds('Jan 1, 2065', 38));
            await expect(age(page)).toHaveAccessibleDescription(planEnds('Jan 1, 2065', 38));
            await expect(message(page)).toBeHidden();
            expect((await sent(page, p)).years).toBe(38);

            await fill(age(page), '90');
            await expect(line(page)).toHaveText(planEnds('Jan 1, 2060', 33, 90));
            expect((await sent(page, p)).years).toBe(33);
        });

        test('a late December start plans to the same age', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await fill(field(page, 'retirementDate'), '2026-12-29');
            await expect(line(page)).toHaveText(planEnds('Dec 29, 2064', 38));
            expect((await sent(page, p)).years).toBe(38);
        });

        test('one year is allowed, and reads as one', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await fill(age(page), '58');
            await expect(line(page)).toHaveText(say('en', 'inputs.planEndsOne', { date: 'Jan 1, 2028', age: 58 }));
            await expect(age(page)).toHaveJSProperty('validationMessage', '');
        });

        test('the field and its line in Spanish', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await setLanguage(page, 'es');
            await expect(age(page)).toHaveAccessibleName(text('es', 'form.planThrough'));
            await expect(age(page)).toHaveAttribute('title', text('es', 'form.planThroughTitle'));
            const date = await page.evaluate(() => window.Inputs.formatAsOf('2065-01-01'));
            await expect(line(page)).toHaveText(planEnds(date, 38, 95, 'es'));
        });

        test('the age stays when a date changes, and the years follow', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await fill(field(page, 'retirementDate'), '2027-07-01');
            await expect(line(page)).toHaveText(planEnds('Jul 1, 2065', 38));
            await fill(field(page, 'retirementDate'), '2027-08-01');
            await expect(line(page)).toHaveText(planEnds('Aug 1, 2064', 37));
            await fill(field(page, 'birthdate'), '1959-07-07');
            await expect(line(page)).toHaveText(planEnds('Aug 1, 2054', 27));
            await expect(age(page)).toHaveValue('95');
            expect((await sent(page, p)).years).toBe(27);
        });

        test('every limit follows the plan\'s end, from a new age and from a new birthdate', async ({ plusPage: page }) => {
            await openDemographics(page, p);
            await openTab(page, 'tab-graduated');
            await page.locator('#graduated-add').click();
            if (p.runner) {
                await openTab(page, 'tab-annuity');
                await page.locator('#annuity-add').click();
            }

            // The plan ends January 1 of `end`; `years` is its length
            const check = async (end, years) => {
                await expect(field(page, 'graduatedDate0')).toHaveAttribute('max', `${end - 1}-01-01`);
                await expect(field(page, 'employmentEndDate')).toHaveAttribute('max', `${end}-01-01`);
                if (p.runner) await expect(field(page, 'annuityPurchaseDate0')).toHaveAttribute('max', `${end - 1}-12-31`);
                await openTab(page, 'tab-income');
                await fill(field(page, 'arrivalYears0'), String(years));
                await expect(field(page, 'arrivalYears0')).toHaveJSProperty('validationMessage',
                    say('en', 'inputs.arrivalYearsMax', { n: 1, last: years - 1 }));
                await openTab(page, 'tab-demographics');
            };
            await check(2065, 38);

            // Money in the plan's 38th year is within a longer plan, without touching its field
            await fill(age(page), '96');
            await expect(field(page, 'arrivalYears0')).toHaveJSProperty('validationMessage', '');
            await check(2066, 39);
            // ... and a birthdate that shortens the plan refuses it again
            await fill(age(page), '97');
            await expect(field(page, 'arrivalYears0')).toHaveJSProperty('validationMessage', '');
            await fill(field(page, 'birthdate'), '1959-07-07');
            await expect(field(page, 'arrivalYears0')).toHaveJSProperty('validationMessage',
                say('en', 'inputs.arrivalYearsMax', { n: 1, last: 29 }));
            await check(2057, 30);
        });

        test('a wrong age has its message, in both languages, and no line', async ({ freePage: page }) => {
            await openDemographics(page, p);
            for (const [value, expected] of [['57', past], ['0', past], ['111', (lang) => outside(58, 110, lang)],
                ['90.5', (lang) => outside(58, 110, lang)], ['', (lang) => outside(58, 110, lang)]]) {
                await setLanguage(page, 'en');
                await fill(age(page), value);
                await expect(message(page), value).toHaveText(expected('en'));
                await expect(message(page)).toBeVisible();
                await expect(line(page)).toBeHidden();
                await setLanguage(page, 'es');
                await expect(message(page), value).toHaveText(expected('es'));
            }
            await fill(age(page), '110');
            await expect(message(page)).toBeHidden();
            await expect(line(page)).toBeVisible();
        });

        test('a message waits until the visitor leaves the field', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await age(page).fill('9');
            await expect(line(page)).toBeHidden();
            await expect(message(page)).toBeHidden();
            await age(page).fill('90');
            await expect(line(page)).toBeVisible();
            await age(page).blur();
            await expect(message(page)).toBeHidden();
        });

        test('a birthdate that passes the age says so, keeps the age, and stops a run', async ({ freePage: page }) => {
            await openDemographics(page, p);
            await fill(age(page), '70');
            await fill(field(page, 'birthdate'), '1950-07-07');
            await expect(message(page)).toHaveText(past());
            await expect(message(page)).toBeVisible();
            await expect(age(page)).toHaveValue('70');

            const requests = [];
            page.on('request', (r) => { if (new URL(r.url()).pathname === p.api) requests.push(r.url()); });
            await openTab(page, 'tab-money');
            await p.run(page).click();
            await expect(page.locator('#tab-demographics')).toHaveAttribute('aria-selected', 'true');
            await expect(age(page)).toBeFocused();
            expect(requests).toEqual([]);
        });

        test('a wrong date has the only message, and hides the line', async ({ freePage: page }) => {
            await openDemographics(page, p);
            for (const value of ['1920-01-01', '']) {
                await fill(field(page, 'birthdate'), value);
                await expect(line(page), value).toBeHidden();
                await expect(message(page), value).toBeHidden();
                await expect(age(page)).toHaveJSProperty('validity.customError', false);
            }
            await fill(field(page, 'birthdate'), '1969-07-07');
            await expect(line(page)).toHaveText(planEnds('Jan 1, 2065', 38));
        });
    });
}

test('the Optimizer plans at most 100 years; the Scenario runner to age 110', async ({ freePage: page }) => {
    for (const [p, high] of [[PAGES[1], 105], [PAGES[0], 110]]) {
        await openDemographics(page, p);
        await fill(field(page, 'birthdate'), '2021-06-01');
        await fill(age(page), '111');
        await expect(message(page)).toHaveText(outside(6, high));
        await fill(age(page), String(high));
        await expect(message(page)).toBeHidden();
        await expect(line(page)).toContainText(String(high - 5));
    }
});

test('a shared link opens at the age its years reach, and runs those years', async ({ plusPage: page }) => {
    await openRunner(page);
    const made = await sent(page, PAGES[0]);
    // Another birthdate and start than the page's own, so the age must be worked out after both are filled in
    const plan = { ...made, birthdate: '1964-09-20', retirementDate: '2028-10-01', years: 30 };
    for (const [request, through] of [[{ ...made, years: 40 }, '97'], [plan, '94']]) {
        const hash = await page.evaluate((r) => window.ScenarioLink.encode(r), request);
        await page.goto('/');
        const run = requestTo(page, '/api/run');
        await page.goto(`/index.html#${hash.replace(/^#/, '')}`);
        expect((await run).postDataJSON().years).toBe(request.years);
        await expect(age(page)).toHaveValue(through);
    }
});

test('the Optimizer hands its age to the Scenario runner', async ({ plusPage: page }) => {
    await openDemographics(page, PAGES[1]);
    await fill(field(page, 'birthdate'), '1964-09-20');
    await fill(age(page), '92');
    // The age is what's tested: the smallest run, with no annuity to weigh
    await page.locator('input[name="paths"][value="167"]').check();
    await openTab(page, 'tab-annuity');
    await page.locator('[name="considerAnnuities"]').uncheck();
    const { years } = await sent(page, PAGES[1]);
    expect(years).toBe(30);
    const handoff = page.locator('#optimal-card .run-in-simulator');
    await expect(handoff).toBeVisible({ timeout: 60_000 });

    const run = requestTo(page, '/api/run');
    await handoff.click();
    expect((await run).postDataJSON().years).toBe(years);
    await expect(age(page)).toHaveValue('92');
});

test('Gordon\'s number of years sets the age that gives them', async ({ freePage: page }) => {
    await openDemographics(page, PAGES[0]);
    await page.evaluate(() => window.Gordon.page.apply({ name: 'setHorizon', value: 30 }));
    await expect(age(page)).toHaveValue('87');
    await expect(line(page)).toHaveText(planEnds('Jan 1, 2057', 30, 87));
    expect(await page.evaluate(() => window.Gordon.page.get().years)).toBe(30);
    expect((await sent(page, PAGES[0])).years).toBe(30);
});
