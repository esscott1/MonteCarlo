// The Life Phases tab on both pages (#167; specs/032-life-phases): named phases for every visitor, which never change a
// result, and Plus's dated events, each in today's or future dollars. Each event's age beside its date, Later-life care as
// an event and the message past the end of the plan are #189 (specs/035-later-life-care-event).
import { test, expect, text } from '../support/fixtures.js';
import { pattern } from '../support/i18n.js';
import { openOptimizer, openRunner, openTab, runAndWait, setLanguage } from '../support/pages.js';

const PAGES = [
    { key: 'runner', open: openRunner, form: '#run-form', api: '/api/run' },
    { key: 'optimizer', open: openOptimizer, form: '#optimal-form', api: '/api/optimal' },
];

const field = (page, name) => page.locator(`:is(#run-form, #optimal-form) [name="${name}"]`);
const rows = (page) => page.locator('#event-rows .event-row');
const phase = (page, key) => page.locator(`[data-phase="${key}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
const span = (start, end, from, to) => fillIn('phases.span', { start, end, from, to });

async function set(page, name, value) {
    await field(page, name).fill(value);
    await field(page, name).blur();
}

async function add(page, kind) {
    const n = await rows(page).count();
    await page.locator('#event-kind').selectOption(kind);
    await page.locator('#event-add').click();
    await expect(rows(page)).toHaveCount(n + 1);
    return rows(page).nth(n);
}

async function addMortgage(page) {
    await add(page, 'mortgage');
    await set(page, 'eventDate0', '2036-05-01');
    await set(page, 'eventChange0', '-500');
}

// The request the page sends when its button is pressed
async function sent(page, p) {
    const request = page.waitForRequest((r) => new URL(r.url()).pathname === p.api);
    await page.locator(`${p.form} button[type="submit"]`).click();
    return (await request).postDataJSON();
}

// The quickest full answer: the fewest markets and no annuity search
async function findOptimal(page) {
    await field(page, 'paths').and(page.locator('[value="167"]')).check();
    await openTab(page, 'tab-annuity');
    await field(page, 'considerAnnuities').uncheck();
    await page.locator('#optimal-submit').click();
    await expect(page.locator('#optimal-card .run-in-simulator')).toBeVisible({ timeout: 60_000 });
}

for (const p of PAGES) {
    test.describe(p.key, () => {
        test('Free: the phases are named and dated, and follow the ages', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            // No job: no working years. Born July 7, 1969, from January 1, 2027 to January 1, 2065
            await expect(phase(page, 'working')).toBeHidden();
            await expect(phase(page, 'goGo').locator('.phase-span')).toHaveText(span('Jan 1, 2027', 'Dec 31, 2044', 57, 75));
            await expect(phase(page, 'slowGo').locator('.phase-span')).toHaveText(span('Jan 1, 2045', 'Dec 31, 2054', 75, 85));
            await expect(phase(page, 'laterLife').locator('.phase-span')).toHaveText(span('Jan 1, 2055', 'Dec 31, 2064', 85, 95));

            await set(page, 'slowGoAge', '70');
            await expect(phase(page, 'goGo').locator('.phase-span')).toHaveText(span('Jan 1, 2027', 'Dec 31, 2039', 57, 70));

            await openTab(page, 'tab-employment');
            await set(page, 'employmentMonthlyGross', '9000');
            await set(page, 'employmentEndDate', '2031-06-30');
            await openTab(page, 'tab-phases');
            await expect(phase(page, 'working').locator('.phase-span')).toHaveText(span('Jan 1, 2027', 'Jun 30, 2031', 57, 61));
            await expect(phase(page, 'goGo').locator('.phase-span')).toHaveText(span('Jan 1, 2032', 'Dec 31, 2039', 62, 70));
        });

        test('Free: a wrong phase age has its message, keeps the last dates and never stops a run', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            const message = page.locator('#phase-message');
            await expect(message).toBeHidden();
            for (const [name, value, key, values] of [
                ['slowGoAge', '', 'phases.ageWhole', {}],
                ['slowGoAge', '90', 'phases.ageOrder', {}],
                ['slowGoAge', '20', 'phases.ageRange', { low: 57, high: 94 }],
            ]) {
                await set(page, name, value);
                await expect(message).toHaveText(fillIn(key, values));
                await expect(phase(page, 'slowGo').locator('.phase-span')).toHaveText(span('Jan 1, 2045', 'Dec 31, 2054', 75, 85));
            }
            // Nothing about the phases is sent
            const body = await sent(page, p);
            expect(body.spendingEvents).toEqual([]);
            expect(JSON.stringify(body)).not.toMatch(/phase|slowGo|laterLife/i);
        });

        test('Free: events are locked, with the Plus badge on their section', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await expect(page.locator('#event-add')).toBeDisabled();
            await expect(page.locator('#event-kind')).toBeDisabled();
            await expect(page.locator('#panel-phases .events h3 .paid-badge')).toBeVisible();
            await expect(page.locator('#tab-phases .paid-badge')).toHaveCount(0);
            await expect(field(page, 'slowGoAge')).toBeEditable();
        });

        test('Plus: each kind of event is sent as entered', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await expect(page.locator('#event-none')).toBeVisible();
            await addMortgage(page);
            await expect(page.locator('#event-none')).toBeHidden();
            await add(page, 'medicare');
            await set(page, 'eventPremium1', '1400');
            await add(page, 'other');
            await set(page, 'eventName2', 'Travel');
            await set(page, 'eventDate2', '2030-01-01');
            await set(page, 'eventChange2', '300');
            await expect(rows(page).nth(2).locator('.event-title')).toHaveText(fillIn('phases.event.title', { n: 3, name: 'Travel' }));

            expect((await sent(page, p)).spendingEvents).toEqual([
                { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
                { kind: 'medicare', date: '2034-07-01', premium: 1400, costs: 432, futureDollars: false },
                { kind: 'other', name: 'Travel', date: '2030-01-01', monthlyChange: 300, futureDollars: false },
            ]);
        });

        test('Plus: removing an event renumbers the rest', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await addMortgage(page);
            await add(page, 'other');
            await set(page, 'eventName1', 'Travel');
            await rows(page).first().locator('.event-remove').click();
            await expect(rows(page)).toHaveCount(1);
            await expect(field(page, 'eventName0')).toHaveValue('Travel');
            await expect(page.locator('#event-add')).toBeFocused();
        });

        test('Plus: the Medicare estimate is a link that shows its amounts', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            const row = await add(page, 'medicare');
            await expect(row.locator('.event-date')).toHaveText(fillIn('phases.medicare.date', { date: 'Jul 1, 2034' }));
            await expect(field(page, 'eventCosts0')).toHaveValue('432');

            const link = row.locator('.event-estimate a');
            const details = row.locator('.event-estimate [role="tooltip"]');
            await expect(link).toHaveText('$432');
            await expect(details).toBeHidden();
            // The details open below the link, so it needs room there
            await row.evaluate((el) => el.scrollIntoView({ block: 'start' }));
            await link.hover();
            await expect(details).toBeVisible();
            for (const amount of ['$202.90', '$38.99', '$190.00', '$431.89']) await expect(details).toContainText(amount);
            await expect(details).toContainText(text('en', 'phases.medicare.surcharge'));
            await expect(details).toBeInViewport({ ratio: 1 });
            await page.mouse.move(0, 0);
            await expect(details).toBeHidden();
            // From the keyboard, and by a tap, which doesn't leave the page
            await link.focus();
            await expect(details).toBeVisible();
            const url = page.url();
            await link.click();
            expect(page.url()).toBe(url);
        });

        test('Plus: Medicare costs follow the estimate until the visitor enters their own', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            const row = await add(page, 'medicare');
            const net = row.locator('.event-net');
            await set(page, 'eventPremium0', '1400');
            await expect(net).toHaveText(fillIn('phases.medicare.net', { amount: '−$968' }));

            const choose = async (status) => {
                await openTab(page, 'tab-demographics');
                await page.locator(`[name="filingStatus"][value="${status}"]`).check();
                await openTab(page, 'tab-phases');
            };
            await choose('married');
            await expect(field(page, 'eventCosts0')).toHaveValue('864');
            await expect(row.locator('.event-estimate a')).toHaveText('$864');
            await expect(row.locator('.event-estimate [role="tooltip"]')).toContainText('$863.78');
            await expect(net).toHaveText(fillIn('phases.medicare.net', { amount: '−$536' }));

            await set(page, 'eventCosts0', '1000');
            await choose('single');
            await expect(field(page, 'eventCosts0')).toHaveValue('1,000');
            // Emptied, they go back to it
            await set(page, 'eventCosts0', '');
            await expect(field(page, 'eventCosts0')).toHaveValue('432');
            await choose('married');
            await expect(field(page, 'eventCosts0')).toHaveValue('864');
        });

        test('Plus: Medicare can be added once, and only when it starts during the plan', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            const option = page.locator('#event-kind option[value="medicare"]');
            await expect(option).toBeEnabled();
            const row = await add(page, 'medicare');
            await expect(option).toBeDisabled();

            // Already 65 when the plan starts: the event says so, and a run stops on it
            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '1960-03-15');
            await page.locator(`${p.form} button[type="submit"]`).click();
            await expect(page.locator('#tab-phases')).toHaveAttribute('aria-selected', 'true');
            await expect(row.locator('.event-flag')).toHaveText(text('en', 'phases.medicare.notApplicable'));
            await row.locator('.event-remove').click();
            await expect(option).toBeDisabled();

            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '1969-07-07');
            await openTab(page, 'tab-phases');
            await expect(option).toBeEnabled();
        });

        // --- #189: an age beside each date, Later-life care, and the end of the plan. Born July 7, 1969; the plan runs
        // from January 1, 2027 to January 1, 2065 (through age 95). ---

        test('Plus: an age sets the date, a date shows the nearest age, and only the date is sent', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await add(page, 'mortgage');
            await expect(field(page, 'eventAge0')).toHaveValue('');
            await set(page, 'eventChange0', '-500');
            await set(page, 'eventAge0', '72');
            await expect(field(page, 'eventDate0')).toHaveValue('2041-07-07');
            // Typed, the date follows before the field is left
            await field(page, 'eventAge0').fill('70');
            await expect(field(page, 'eventDate0')).toHaveValue('2039-07-07');
            await field(page, 'eventAge0').blur();

            await set(page, 'eventDate0', '2041-03-01');
            await expect(field(page, 'eventAge0')).toHaveValue('72');
            await set(page, 'eventDate0', '2040-10-01');
            await expect(field(page, 'eventAge0')).toHaveValue('71');
            // Anything but a whole number changes nothing, and the date's age comes back
            for (const typed of ['', '7x']) {
                await set(page, 'eventAge0', typed);
                await expect(field(page, 'eventAge0')).toHaveValue('71');
                await expect(field(page, 'eventDate0')).toHaveValue('2040-10-01');
            }

            // Another birthdate keeps the date and works the age out again; without one there's no age
            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '1970-07-07');
            await openTab(page, 'tab-phases');
            await expect(field(page, 'eventDate0')).toHaveValue('2040-10-01');
            await expect(field(page, 'eventAge0')).toHaveValue('70');
            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '');
            await openTab(page, 'tab-phases');
            await expect(field(page, 'eventAge0')).toHaveValue('');
            await expect(field(page, 'eventAge0')).toBeDisabled();
            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '1969-07-07');
            await openTab(page, 'tab-phases');
            await expect(field(page, 'eventAge0')).toBeEnabled();

            // Medicare's date is worked out, so it has no age to type: its line names the age
            const medicare = await add(page, 'medicare');
            await expect(medicare.locator('[name^="eventAge"]')).toHaveCount(0);
            await expect(medicare.locator('.event-date')).toContainText('65');
            await medicare.locator('.event-remove').click();

            const body = await sent(page, p);
            expect(body.spendingEvents).toEqual([{ kind: 'mortgage', date: '2040-10-01', monthlyChange: -500, futureDollars: true }]);
            expect(JSON.stringify(body)).not.toMatch(/eventAge|"age"/i);
        });

        test('Plus: Later-life care arrives filled in, once, and follows the tab\'s age until its own is typed', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            const phaseLine = await phase(page, 'laterLife').locator('.phase-span').textContent();
            const option = page.locator('#event-kind option[value="care"]');
            await expect(option).toBeEnabled();
            const row = await add(page, 'care');
            await expect(row.locator('.event-title')).toHaveText(fillIn('phases.event.title', { n: 1, name: text('en', 'phases.kind.care') }));
            await expect(field(page, 'eventChange0')).toHaveValue('1,000');
            await expect(field(page, 'eventFutureDollars0')).toBeChecked();
            await expect(field(page, 'eventAge0')).toHaveValue('85');
            await expect(field(page, 'eventDate0')).toHaveValue('2054-07-07');
            await expect(option).toBeDisabled();
            // The phase is still only a name: the event doesn't move it
            await expect(phase(page, 'laterLife').locator('.phase-span')).toHaveText(phaseLine);

            await set(page, 'laterLifeAge', '88');
            await expect(field(page, 'eventAge0')).toHaveValue('88');
            await expect(field(page, 'eventDate0')).toHaveValue('2057-07-07');
            await set(page, 'eventAge0', '86');
            await expect(field(page, 'eventDate0')).toHaveValue('2055-07-07');
            await set(page, 'laterLifeAge', '90');
            await expect(field(page, 'eventDate0')).toHaveValue('2055-07-07');
            await expect(field(page, 'eventAge0')).toHaveValue('86');

            await row.locator('.event-remove').click();
            await expect(option).toBeEnabled();
            await add(page, 'care');
            await expect(field(page, 'eventDate0')).toHaveValue('2059-07-07');
            expect((await sent(page, p)).spendingEvents).toEqual([{ kind: 'care', date: '2059-07-07', monthlyChange: 1000, futureDollars: true }]);
        });

        test('Plus: Later-life care starts with the plan for someone already past the age', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-demographics');
            await set(page, 'birthdate', '1940-07-07');
            await openTab(page, 'tab-phases');
            await add(page, 'care');
            await expect(field(page, 'eventDate0')).toHaveValue('2027-01-01');
            await expect(field(page, 'eventAge0')).toHaveValue('86');
        });

        test('Plus: an event past the end of the plan says so, and nothing runs', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await add(page, 'mortgage');
            await set(page, 'eventChange0', '-500');
            const date = field(page, 'eventDate0');
            const message = () => date.evaluate((el) => el.validationMessage);
            const line = date.locator('xpath=following-sibling::*[contains(@class, "date-message")]');
            const beyond = text('en', 'inputs.eventBeyondPlan');

            await set(page, 'eventAge0', '97');
            await expect(date).toHaveValue('2066-07-07');
            await expect.poll(message).toBe(beyond);
            await expect(line).toHaveText(beyond);

            // From another tab, nothing is sent and this tab opens
            const started = [];
            page.on('request', (r) => { if (/^\/api\/(run|optimal)/.test(new URL(r.url()).pathname)) started.push(r.url()); });
            const buttons = [`${p.form} button[type="submit"]`, ...(p.key === 'runner' ? ['#optimize-run'] : [])];
            for (const button of buttons) {
                await openTab(page, 'tab-demographics');
                await page.locator(button).click();
                await expect(page.locator('#tab-phases')).toHaveAttribute('aria-selected', 'true');
            }
            expect(started).toEqual([]);

            // The plan's last day is the last an event can start on
            await set(page, 'eventDate0', '2065-01-01');
            await expect.poll(message).toBe(beyond);
            await set(page, 'eventDate0', '2064-12-31');
            await expect.poll(message).toBe('');
            await expect(line).toBeHidden();
            // Before the plan starts, the message is the one every date has
            await set(page, 'eventDate0', '2026-06-01');
            await expect.poll(message).toMatch(pattern('en', 'inputs.date.range'));

            // A shorter plan leaves an event that was inside it past its end
            await set(page, 'eventAge0', '94');
            await expect.poll(message).toBe('');
            await openTab(page, 'tab-demographics');
            await set(page, 'planThroughAge', '90');
            await openTab(page, 'tab-phases');
            await expect.poll(message).toBe(beyond);
            await expect(line).toHaveText(beyond);
            await set(page, 'eventAge0', '89');
            await expect.poll(message).toBe('');

            // Later-life care added to a plan that ends before its age says so at once
            await openTab(page, 'tab-demographics');
            await set(page, 'planThroughAge', '80');
            await openTab(page, 'tab-phases');
            await set(page, 'eventAge0', '70');
            await add(page, 'care');
            await expect(field(page, 'eventDate1')).toHaveValue('2054-07-07');
            await expect(field(page, 'eventDate1').locator('xpath=following-sibling::*[contains(@class, "date-message")]')).toHaveText(beyond);
        });

        test('Plus: the tab reads in Spanish, the visitor\'s own name kept', async ({ plusPage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await add(page, 'medicare');
            await add(page, 'other');
            await set(page, 'eventName1', 'Travel');
            await setLanguage(page, 'es');
            await expect(phase(page, 'goGo').locator('strong')).toHaveText(text('es', 'phases.goGo'));
            await expect(rows(page).nth(0).locator('.event-title')).toHaveText(fillIn('phases.event.title', { n: 1, name: text('es', 'phases.kind.medicare') }, 'es'));
            await expect(rows(page).nth(1).locator('.event-title')).toHaveText(fillIn('phases.event.title', { n: 2, name: 'Travel' }, 'es'));
            await expect(rows(page).nth(0).locator('.event-estimate [role="tooltip"]')).toContainText(text('es', 'phases.medicare.surcharge'));
            // Later-life care, its age and the message past the end of the plan (#189)
            const care = await add(page, 'care');
            await expect(care.locator('.event-title')).toHaveText(fillIn('phases.event.title', { n: 3, name: text('es', 'phases.kind.care') }, 'es'));
            await expect(care.locator('label', { has: page.locator('[name="eventAge2"]') })).toContainText(text('es', 'phases.age'));
            await set(page, 'eventAge2', '99');
            await expect(field(page, 'eventDate2').locator('xpath=following-sibling::*[contains(@class, "date-message")]')).toHaveText(text('es', 'inputs.eventBeyondPlan'));
        });

        test('Free: Later-life care is locked with the other events', async ({ freePage: page }) => {
            await p.open(page);
            await openTab(page, 'tab-phases');
            await expect(page.locator('#event-kind')).toBeDisabled();
            await expect(page.locator('#event-add')).toBeDisabled();
            await expect(rows(page)).toHaveCount(0);
        });
    });
}

test('runner: results list the events, and say when they leave nothing to spend', async ({ plusPage: page }) => {
    await openRunner(page);
    await openTab(page, 'tab-phases');
    await addMortgage(page);
    await runAndWait(page);
    const below = (year) => fillIn('phases.belowZero', { year });
    await expect(page.locator('#results .summary-details')).toContainText(
        fillIn('phases.line.future', { name: text('en', 'phases.kind.mortgage'), amount: '−$500', date: 'May 1, 2036', age: 66 }));
    await expect(page.locator('#results .summary-box')).not.toContainText(below(2036));

    await add(page, 'other');
    await set(page, 'eventName1', '<b>Gift</b>');
    await set(page, 'eventDate1', '2040-01-01');
    await set(page, 'eventChange1', '-20000');
    await page.locator('#run-form .withdrawal-focus button[type="submit"]').click();
    // In view without opening More detail
    await expect(page.locator('#results .summary-box').getByText(below(2040))).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#results .summary-details')).toContainText('<b>Gift</b>');
});

test('runner: Optimize changes only the Monthly Spending', async ({ plusPage: page }) => {
    await openRunner(page);
    await openTab(page, 'tab-phases');
    await addMortgage(page);
    const before = await field(page, 'withdrawal').inputValue();
    const run = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');
    await page.locator('#optimize-run').click();
    expect((await run).postDataJSON().spendingEvents).toEqual([{ kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true }]);
    await expect(field(page, 'withdrawal')).not.toHaveValue(before);
    await expect(field(page, 'eventChange0')).toHaveValue('-500');
});

test('optimizer: the card lists the events, and the Scenario Runner gets them with the phase ages', async ({ plusPage: page }) => {
    await openOptimizer(page);
    await openTab(page, 'tab-phases');
    await set(page, 'slowGoAge', '72');
    await addMortgage(page);
    await add(page, 'medicare');
    await add(page, 'care');
    await findOptimal(page);
    const card = page.locator('#optimal-card');
    await expect(card).toContainText(fillIn('phases.line.future', { name: text('en', 'phases.kind.mortgage'), amount: '−$500', date: 'May 1, 2036', age: 66 }));
    await expect(card).toContainText(fillIn('phases.line.today', { name: text('en', 'phases.kind.medicare'), amount: '+$432', date: 'Jul 1, 2034', age: 64 }));
    await expect(card).toContainText(fillIn('phases.line.future', { name: text('en', 'phases.kind.care'), amount: '+$1,000', date: 'Jul 7, 2054', age: 85 }));

    const run = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');
    await card.locator('.run-in-simulator').click();
    expect((await run).postDataJSON().spendingEvents).toEqual([
        { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
        { kind: 'medicare', date: '2034-07-01', premium: 0, costs: 432, futureDollars: false },
        { kind: 'care', date: '2054-07-07', monthlyChange: 1000, futureDollars: true },
    ]);
    await expect(field(page, 'slowGoAge')).toHaveValue('72');
    await expect(field(page, 'eventAge2')).toHaveValue('85');
    // Costs equal to the estimate go on following it
    await openTab(page, 'tab-demographics');
    await page.locator('[name="filingStatus"][value="married"]').check();
    await expect(field(page, 'eventCosts1')).toHaveValue('864');
});

test('runner: a shared link opens with the events and phase ages', async ({ plusPage: page }) => {
    await openRunner(page);
    await openTab(page, 'tab-phases');
    await set(page, 'laterLifeAge', '88');
    await addMortgage(page);
    await add(page, 'other');
    await set(page, 'eventName1', 'Año ~ viajes');
    await set(page, 'eventDate1', '2030-01-01');
    await set(page, 'eventChange1', '300');
    await add(page, 'care');
    await runAndWait(page);
    await expect(page.locator('#results .summary-details')).toContainText(
        fillIn('phases.line.future', { name: text('en', 'phases.kind.care'), amount: '+$1,000', date: 'Jul 7, 2057', age: 88 }));
    // The link the page made, whether copied or shown to copy by hand
    await page.evaluate(() => {
        window.sharedLink = null;
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (link) => { window.sharedLink = link; } } });
    });
    await page.locator('#share-scenario').click();
    await expect.poll(() => page.evaluate(() => window.sharedLink)).toContain('#s=6.');
    const link = new URL(await page.evaluate(() => window.sharedLink));

    await page.goto('/splash.html');
    const run = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');
    await page.goto(`/index.html${link.hash}`);
    expect((await run).postDataJSON().spendingEvents).toEqual([
        { kind: 'mortgage', date: '2036-05-01', monthlyChange: -500, futureDollars: true },
        { kind: 'other', name: 'Año ~ viajes', date: '2030-01-01', monthlyChange: 300, futureDollars: false },
        { kind: 'care', date: '2057-07-07', monthlyChange: 1000, futureDollars: true },
    ]);
    await expect(field(page, 'laterLifeAge')).toHaveValue('88');
    // A link holds the event's date: opened, it no longer follows the tab's age
    await openTab(page, 'tab-phases');
    await set(page, 'laterLifeAge', '90');
    await expect(field(page, 'eventDate2')).toHaveValue('2057-07-07');
});
