// The visitor's age beside the Social Security start date (#180; specs/031-social-security-age): completed years and
// months, in both languages, always matching the two dates on the page however they got there, and only shown - never
// sent, saved or shared. The page's defaults: born 1969-07-07, Social Security from the 62nd birthday.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { openOptimizer, openRunner, openTab, runButton, setLanguage } from '../support/pages.js';

const field = (page, name) => page.locator(`form [name="${name}"]`);
const start = (page) => field(page, 'socialSecurityStartDate');
const age = (page) => page.locator('#ss-age');
const requestTo = (page, path) => page.waitForRequest((r) => new URL(r.url()).pathname === path);

function says(years, months, lang = 'en') {
    const key = months === 0 ? 'runner.ssAge' : months === 1 ? 'runner.ssAgeMonth' : 'runner.ssAgeMonths';
    return text(lang, key).replace('{years}', years).replace('{months}', months);
}

async function fill(input, value) {
    await input.fill(value);
    await input.blur();
}

async function openIncome(page) {
    await openRunner(page);
    await openTab(page, 'tab-income');
}

// On another tab, and back
async function setBirthdate(page, value) {
    await openTab(page, 'tab-demographics');
    await fill(field(page, 'birthdate'), value);
    await openTab(page, 'tab-income');
}

// The age shown is the one the two fields' dates give, by counting calendar months (no test date here falls on a day
// some months don't have). Returns the two dates.
async function expectAgeOfDates(page) {
    const birth = await field(page, 'birthdate').inputValue();
    const date = await start(page).inputValue();
    const [[y1, m1, d1], [y2, m2, d2]] = [birth, date].map((value) => value.split('-').map(Number));
    const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
    await openTab(page, 'tab-income');
    await expect(age(page)).toBeVisible();
    await expect(age(page)).toHaveText(says(Math.floor(months / 12), months % 12));
    return { birth, date };
}

// --- User Story 1: see how old I'll be ---

test('the age in years and months, in both languages', async ({ freePage: page }) => {
    await openIncome(page);
    await expect(age(page)).toHaveText(says(62, 0));
    for (const [date, years, months] of [['2033-08-07', 64, 1], ['2033-11-06', 64, 3], ['2033-11-07', 64, 4], ['2039-07-07', 70, 0]]) {
        await fill(start(page), date);
        await expect(age(page)).toHaveText(says(years, months));
    }
    await fill(start(page), '2033-11-07');
    await setLanguage(page, 'es');
    await expect(age(page)).toHaveText(says(64, 4, 'es'));
});

test('screen readers read it with the field, whose name stays the same', async ({ freePage: page }) => {
    await openIncome(page);
    await expect(start(page)).toHaveAccessibleDescription(says(62, 0));
    const label = await page.locator('[data-i18n="runner.ssStart"]').innerText();
    await expect(start(page)).toHaveAccessibleName(label);
});

test('it shows when married and with no Social Security', async ({ freePage: page }) => {
    await openIncome(page);
    await fill(field(page, 'socialSecurityMonthlyAmount'), '0');
    await expect(age(page)).toHaveText(says(62, 0));
    await openTab(page, 'tab-demographics');
    await page.locator('input[name="filingStatus"][value="married"]').check();
    await openTab(page, 'tab-income');
    await expect(age(page)).toBeVisible();
    await expect(age(page)).toHaveText(says(62, 0));
});

test('no age while a date is empty, half typed or out of range', async ({ freePage: page }) => {
    await openIncome(page);
    // While the visitor is still in the field: leaving it empty puts the 62nd birthday back
    await start(page).fill('');
    await expect(age(page)).toBeHidden();
    await start(page).fill('2033-11-07');
    await expect(age(page)).toBeVisible();

    // The first part of the date cleared, the rest still there
    await start(page).blur();
    await start(page).focus();
    await page.keyboard.press('Backspace');
    await expect(start(page)).toHaveJSProperty('validity.badInput', true);
    await expect(age(page)).toBeHidden();

    await fill(start(page), '2029-01-01');
    await expect(age(page)).toBeHidden();
    await fill(start(page), '2033-11-07');
    await expect(age(page)).toBeVisible();
    await setBirthdate(page, '1920-01-01');
    await expect(age(page)).toBeHidden();
});

test('it sits level with the date, to its right', async ({ freePage: page }) => {
    await openIncome(page);
    await fill(start(page), '2034-06-07'); // 64 and 11 months, as long as it gets
    const input = await start(page).boundingBox();
    // The text itself, without the space under it
    const words = await age(page).evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const { x, y, height } = range.getBoundingClientRect();
        return { x, y, height };
    });
    expect(words.x).toBeGreaterThan(input.x + input.width);
    expect(Math.abs((words.y + words.height / 2) - (input.y + input.height / 2))).toBeLessThanOrEqual(3);
});

test('on a phone it stays inside the tile and makes the page no wider', async ({ freePage: page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await openIncome(page);
    await fill(start(page), '2034-06-07');
    await expect(age(page)).toBeVisible();
    const width = () => page.evaluate(() => document.documentElement.scrollWidth);
    const shown = await width();
    const [box, tile] = [await age(page).boundingBox(), await page.locator('.tabs-tile').boundingBox()];
    expect(box.x + box.width).toBeLessThanOrEqual(tile.x + tile.width);
    await age(page).evaluate((el) => { el.hidden = true; });
    expect(shown).toBe(await width());
});

// --- User Story 2: right however the dates got there ---

test('it follows the birthdate, with a start date of the visitor\'s own and with the default one', async ({ freePage: page }) => {
    await openIncome(page);
    await setBirthdate(page, '1968-03-15');
    expect(await expectAgeOfDates(page)).toEqual({ birth: '1968-03-15', date: '2030-03-15' });
    await expect(age(page)).toHaveText(says(62, 0));

    await fill(start(page), '2033-11-07');
    await setBirthdate(page, '1969-07-07');
    expect(await expectAgeOfDates(page)).toEqual({ birth: '1969-07-07', date: '2033-11-07' });

    // Left empty, the start date goes back to the 62nd birthday
    await fill(start(page), '');
    await expect(start(page)).toHaveValue('2031-07-07');
    await expectAgeOfDates(page);
});

for (const { name, press } of [
    { name: 'Optimize', press: (page) => page.locator('#optimize-run').click() },
    {
        name: 'Optimize Social Security', press: async (page) => {
            await page.locator('#optimize-ss').click();
            await page.locator('#ss-flyout button[type="submit"]').click();
        },
    },
]) {
    test(`it follows ${name}`, async ({ plusPage: page }) => {
        await openIncome(page);
        await fill(start(page), '2033-11-07');
        await press(page);
        await expect(page.locator('#handoff-note')).toBeVisible({ timeout: 60_000 });
        expect((await expectAgeOfDates(page)).date).not.toBe('2033-11-07');
    });
}

test('it follows the Spending Optimizer\'s hand-off', async ({ plusPage: page }) => {
    await openOptimizer(page);
    await openTab(page, 'tab-demographics');
    await fill(field(page, 'birthdate'), '1964-09-20');
    // The smallest run, with no annuity to weigh
    await page.locator('input[name="paths"][value="167"]').check();
    await openTab(page, 'tab-annuity');
    await page.locator('[name="considerAnnuities"]').uncheck();
    await page.locator('#optimal-submit').click();
    const handoff = page.locator('#optimal-card .run-in-simulator');
    await expect(handoff).toBeVisible({ timeout: 60_000 });
    await handoff.click();
    await expect(page.locator('#handoff-note')).toBeVisible();
    expect((await expectAgeOfDates(page)).birth).toBe('1964-09-20');
});

test('it follows a shared link', async ({ plusPage: page }) => {
    await openRunner(page);
    const run = requestTo(page, '/api/run');
    await runButton(page).click();
    const plan = { ...(await run).postDataJSON(), birthdate: '1964-09-20', socialSecurityStartDate: '2029-01-25' };
    const hash = await page.evaluate((r) => window.ScenarioLink.encode(r), plan);
    await page.goto('/');
    await page.goto(`/index.html#${hash.replace(/^#/, '')}`);
    await expect(page.locator('#handoff-note')).toBeVisible();
    expect(await expectAgeOfDates(page)).toEqual({ birth: '1964-09-20', date: '2029-01-25' });
    await expect(age(page)).toHaveText(says(64, 4));
});

test('it follows an uploaded file, and its Undo', async ({ plusPage: page }) => {
    await openIncome(page);
    const before = await expectAgeOfDates(page);
    const file = JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-1-runner.json', import.meta.url), 'utf8'));
    file.inputs.shared.birthdate = '1964-09-20';
    file.inputs.runner.socialSecurity.startDate = '2029-01-25';
    await page.locator('#inputs-file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    await expect(page.locator('#inputs-undo')).toBeVisible();
    expect(await expectAgeOfDates(page)).toEqual({ birth: '1964-09-20', date: '2029-01-25' });
    await page.locator('#inputs-undo').click();
    await expect(start(page)).toHaveValue(before.date);
    expect(await expectAgeOfDates(page)).toEqual(before);
});

test('it follows Gordon', async ({ freePage: page }) => {
    await openIncome(page);
    const apply = (action) => page.evaluate((a) => { window.Gordon.page.apply(a); }, action);
    await apply({ name: 'setBirthdate', value: '1964-09-20' });
    expect((await expectAgeOfDates(page)).birth).toBe('1964-09-20');
    await apply({ name: 'setSocialSecurityStart', value: '2029-01-25' });
    expect((await expectAgeOfDates(page)).date).toBe('2029-01-25');
});

// --- Only shown ---

test('requests, saved files and links are the same as without it', async ({ plusPage: page }) => {
    await openIncome(page);
    await fill(start(page), '2033-11-07');
    async function made() {
        const run = requestTo(page, '/api/run');
        await runButton(page).click();
        const request = (await run).postDataJSON();
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#inputs-save').click()]);
        return { request, file: fs.readFileSync(await download.path(), 'utf8'), link: await page.evaluate((r) => window.ScenarioLink.encode(r), request) };
    }
    await expect(age(page)).toBeVisible();
    const withAge = await made();
    await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });
    await age(page).evaluate((el) => el.remove());
    expect(await made()).toEqual(withAge);
});
