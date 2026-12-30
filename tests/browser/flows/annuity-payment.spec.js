// An annuity's monthly payment follows its price, dates, age and COLA from the current rates, unless the visitor checks
// "I have my own quote" (#161; specs/024-annuity-payment-follows-price). Expected payments come from the app's own rate
// service, never from figures written here.
import { test, expect, pattern } from '../support/fixtures.js';
import { openOptimizer, openRunner, openTab, runButton, setLanguage } from '../support/pages.js';

const RATE = '**/api/spia-rate*';
const BIRTHDATE = '1969-07-07';

const field = (page, name, i = 0) => page.locator(`#run-form [name="annuity${name}${i}"]`);
const row = (page, i = 0) => page.locator('#annuity-rows .annuity-row').nth(i);
const payment = (page, i = 0) => field(page, 'MonthlyAmount', i);
const quote = (page, i = 0) => field(page, 'OwnQuote', i);
const number = async (input) => Number((await input.inputValue()).replace(/,/g, ''));
const dollars = (value) => value.toLocaleString('en-US');

async function addAnnuity(page) {
    await openTab(page, 'tab-annuity');
    await page.locator('#annuity-add').click();
}

async function openWithAnnuity(page) {
    await openRunner(page);
    await addAnnuity(page);
    await expect(payment(page)).not.toHaveValue('');
}

async function fill(input, value) {
    await input.fill(value);
    await input.blur();
}

// What the rate service pays for a price, bought on a date (and a DIA's wait), as the page should show it
async function expected(page, { price, date, wait = 0, cola = false, birthdate = BIRTHDATE }) {
    const per100k = await page.evaluate(async ([born, bought, months]) => {
        const age = (Date.parse(bought) - Date.parse(born)) / (365.25 * 86_400_000);
        return (await (await fetch(`/api/spia-rate?age=${age}&sex=male&wait=${months}`)).json()).monthlyPer100k;
    }, [birthdate, date, wait]);
    return dollars(Math.round(per100k * price / 100_000 * (cola ? 0.9 : 1)));
}

const runRequest = (page) => page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');

// Holds every rate request from here on until release()
async function holdRates(page) {
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    const asked = new Promise((resolve) => {
        page.route(RATE, async (route) => {
            resolve();
            await released;
            await route.fallback();
        });
    });
    return { release, asked: () => asked };
}

// The run requests sent so far
function sentRuns(page) {
    const sent = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/run')) sent.push(r.url()); });
    return sent;
}

test.describe('the payment follows the price', () => {
    test('a new annuity starts with the payment for its price, which can\'t be typed over', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        await expect(quote(page)).not.toBeChecked();
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2027-01-01' }));
        await expect(payment(page)).toHaveAttribute('readonly', '');
        await expect(row(page).locator('.annuity-rate-text')).toContainText(`$${await payment(page).inputValue()}`);

        // Adding any row re-applies the visitor's locks, which must leave it read-only
        await openTab(page, 'tab-income');
        await page.locator('.arrival-add').click();
        await expect(payment(page)).toHaveAttribute('readonly', '');
    });

    test('the price, purchase date, birthdate and COLA each change it', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        await field(page, 'PaidWith').selectOption('afterTax');

        await fill(field(page, 'Investment'), '900000');
        await expect(payment(page)).toHaveValue(await expected(page, { price: 900_000, date: '2027-01-01' }));
        await fill(field(page, 'Investment'), '400000');
        await fill(field(page, 'PurchaseDate'), '2030-01-01');
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2030-01-01' }));
        await field(page, 'Cola').check();
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2030-01-01', cola: true }));
        await field(page, 'Cola').uncheck();
        await openTab(page, 'tab-demographics');
        await fill(page.locator('#run-form [name="birthdate"]'), '1964-07-07');
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2030-01-01', birthdate: '1964-07-07' }));
    });

    test('switching language changes the words, not the payment', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        const before = await payment(page).inputValue();
        const english = await row(page).locator('.annuity-rate-text').innerText();
        await setLanguage(page, 'es');
        await expect(row(page).locator('.annuity-rate-text')).not.toHaveText(english);
        await expect(payment(page)).toHaveValue(before);
        await expect(quote(page)).not.toBeChecked();
    });
});

test.describe('no run uses an old payment', () => {
    const starts = [
        { name: 'Run', path: '/api/run', press: (page) => runButton(page).click() },
        { name: 'Optimize', path: '/api/run/optimize', press: (page) => page.locator('#optimize-run').click() },
        {
            name: 'Optimize Social Security', path: '/api/run/optimize-social-security', press: async (page) => {
                await openTab(page, 'tab-income');
                await page.locator('#optimize-ss').click();
                await page.locator('#ss-flyout button[type="submit"]').click();
            },
        },
    ];
    for (const { name, path, press } of starts) {
        test(`${name} waits for the payment of a price and date just changed`, async ({ plusPage: page }) => {
            await openWithAnnuity(page);
            const want = await expected(page, { price: 200_000, date: '2031-01-01' });
            const sent = sentRuns(page);
            const rates = await holdRates(page);

            await fill(field(page, 'Investment'), '200000');
            await fill(field(page, 'PurchaseDate'), '2031-01-01');
            await rates.asked();
            await expect(payment(page)).toHaveValue('');
            await press(page);
            expect(sent).toEqual([]);

            const request = page.waitForRequest((r) => new URL(r.url()).pathname === path);
            rates.release();
            const [annuity] = (await request).postDataJSON().annuities;
            expect(annuity).toMatchObject({ investment: 200_000, purchaseDate: '2031-01-01', monthlyAmount: Number(want.replace(/,/g, '')) });
        });
    }

    test('a rate that can\'t be loaded stops the run and says so, and the next Run tries again', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        const sent = sentRuns(page);
        await page.route(RATE, (route) => route.abort());
        await fill(field(page, 'PurchaseDate'), '2032-01-01');
        await openTab(page, 'tab-demographics');
        await runButton(page).click();

        await expect(page.locator('#tab-annuity')).toHaveAttribute('aria-selected', 'true');
        await expect(row(page).locator('.annuity-rate-text')).toHaveText(pattern('en', 'runner.rate.failed'));
        await expect(page.locator('#results .error-box')).toBeVisible();
        await expect.poll(() => quote(page).evaluate((el) => el.validationMessage)).toMatch(pattern('en', 'runner.rate.failed'));
        await expect(payment(page)).toHaveValue('');
        expect(sent).toEqual([]);

        await page.unroute(RATE);
        const request = runRequest(page);
        await runButton(page).click();
        expect(dollars((await request).postDataJSON().annuities[0].monthlyAmount)).toBe(await expected(page, { price: 400_000, date: '2032-01-01' }));
    });
});

test('in Spanish, an estimate and a rate that can\'t be loaded say so', async ({ plusPage: page }) => {
    await openWithAnnuity(page);
    await setLanguage(page, 'es');
    await row(page).locator('[name="annuityType0"][value="dia"]').check();
    await expect(row(page).locator('.annuity-rate-text')).toHaveText(pattern('es', 'runner.rate.dia'));

    await page.route(RATE, (route) => route.abort());
    await fill(field(page, 'PurchaseDate'), '2032-01-01');
    await runButton(page).click();
    await expect(row(page).locator('.annuity-rate-text')).toHaveText(pattern('es', 'runner.rate.failed'));
    await expect(page.locator('#results .error-box')).toBeVisible();
});

test.describe('the visitor\'s own quote', () => {
    test('it stays as typed whatever else changes, and unchecking goes back to the rates', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        await field(page, 'PaidWith').selectOption('afterTax');
        const table = await payment(page).inputValue();
        await quote(page).check();
        await expect(payment(page)).toHaveValue(table);
        await expect(payment(page)).not.toHaveAttribute('readonly', '');
        await fill(payment(page), '3000');

        await fill(field(page, 'Investment'), '500000');
        await fill(field(page, 'PurchaseDate'), '2030-01-01');
        await field(page, 'Cola').check();
        const now = await expected(page, { price: 500_000, date: '2030-01-01', cola: true });
        // The rate's figure is there to compare with
        await expect(row(page).locator('.annuity-rate-text')).toContainText(`$${now}`);
        await expect(payment(page)).toHaveValue('3,000');

        await quote(page).uncheck();
        await expect(payment(page)).toHaveValue(now);
        await expect(payment(page)).toHaveAttribute('readonly', '');
    });

    test('each annuity has its own, and a run needs no rate for it', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        await quote(page).check();
        await fill(payment(page), '3000');
        await addAnnuity(page);
        await expect(quote(page, 1)).not.toBeChecked();
        await expect(payment(page, 1)).toHaveValue(await expected(page, { price: 400_000, date: '2027-01-01' }));
        await expect(payment(page)).toHaveValue('3,000');
        await row(page, 1).locator('.annuity-remove').click();

        await page.route(RATE, (route) => route.abort());
        await fill(field(page, 'PurchaseDate'), '2033-01-01');
        const request = runRequest(page);
        await runButton(page).click();
        expect((await request).postDataJSON().annuities[0].monthlyAmount).toBe(3000);
    });

    test('a Free visitor has no annuity to quote for', async ({ freePage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-annuity');
        await expect(page.locator('#annuity-add')).toBeDisabled();
        await expect(page.locator('#annuity-rows .annuity-row')).toHaveCount(0);
    });
});

test.describe('estimates where no rate is published', () => {
    test('a DIA pays more the longer it waits, and its price moves it like any other', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        const spia = await number(payment(page));
        await row(page).locator('[name="annuityType0"][value="dia"]').check();
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2027-01-01', wait: 12 }));
        const oneYear = await number(payment(page));
        await fill(field(page, 'StartDate'), '2029-01-01');
        await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2027-01-01', wait: 24 }));
        const twoYears = await number(payment(page));
        expect(oneYear).toBeGreaterThan(spia);
        expect(twoYears).toBeGreaterThan(oneYear);
        await expect(row(page).locator('.annuity-rate-text')).toHaveText(pattern('en', 'runner.rate.dia'));

        await fill(field(page, 'Investment'), '200000');
        await expect.poll(async () => Math.abs(await number(payment(page)) - twoYears / 2)).toBeLessThanOrEqual(1);

        await row(page).locator('[name="annuityType0"][value="spia"]').check();
        await fill(field(page, 'Investment'), '400000');
        await expect.poll(() => number(payment(page))).toBe(spia);
    });

    for (const [age, birthdate] of [[50, '1977-01-01'], [85, '1942-01-01']]) {
        test(`a purchase at ${age} gets an estimate that says so`, async ({ plusPage: page }) => {
            await openRunner(page);
            await openTab(page, 'tab-demographics');
            await fill(page.locator('#run-form [name="birthdate"]'), birthdate);
            await addAnnuity(page);
            await expect(payment(page)).toHaveValue(await expected(page, { price: 400_000, date: '2027-01-01', birthdate }));
            expect(await number(payment(page))).toBeGreaterThan(0);
            const outside = await page.evaluate(() => window.t('runner.rate.outsideAges'));
            await expect(row(page).locator('.annuity-rate-text')).toContainText(outside);
        });
    }
});

test.describe('scenarios that arrive filled in', () => {
    test('Optimize adds annuities at its own payment, and leaves a quote alone', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        // Small enough to keep beside a bigger purchase, and paying well enough that Optimize keeps it
        await fill(field(page, 'Investment'), '100000');
        await quote(page).check();
        await fill(payment(page), '3000');
        const response = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run/optimize');
        await page.locator('#optimize-run').click();
        const events = (await (await response).text()).trim().split('\n').map((line) => JSON.parse(line));
        const bought = events.find((e) => e.type === 'result').optimum.purchases;
        expect(bought.length).toBeGreaterThan(0);

        await expect(page.locator('#annuity-rows .annuity-row')).toHaveCount(1 + bought.length);
        await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });
        await expect(quote(page)).toBeChecked();
        await expect(payment(page)).toHaveValue('3,000');
        for (const [i, purchase] of bought.entries()) {
            await expect(quote(page, i + 1)).not.toBeChecked();
            expect(Math.abs(await number(payment(page, i + 1)) - purchase.monthlyPayment)).toBeLessThanOrEqual(1);
        }
    });

    // The case that was reported: a cheaper, later annuity kept the payment of the Optimizer's
    test('an Optimizer\'s annuity made cheaper and later runs at its own payment', async ({ plusPage: page }) => {
        await openOptimizer(page);
        await page.locator('input[name="paths"][value="167"]').check();
        await page.locator('#optimal-submit').click();
        await page.locator('#optimal-card .run-in-simulator').click({ timeout: 60_000 });
        await page.waitForURL(/\/index\.html$/);
        await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });
        await openTab(page, 'tab-annuity');
        await expect(quote(page)).not.toBeChecked();
        const optimizers = await number(payment(page));
        expect(await number(field(page, 'Investment'))).toBeGreaterThan(400_000);

        await fill(field(page, 'Investment'), '400000');
        await fill(field(page, 'PurchaseDate'), '2030-01-01');
        const response = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run');
        await runButton(page).click();
        const { parameters } = await (await response).json();
        const want = await expected(page, { price: 400_000, date: '2030-01-01' });
        expect(dollars(parameters.annuities[0].monthlyPayment)).toBe(want);
        expect(parameters.annuities[0].monthlyPayment).toBeLessThan(optimizers);
        await expect(payment(page)).toHaveValue(want);
        await expect(page.locator('#results .summary-details')).toContainText(`$${want}`);
    });

    // The suite has no Pro visitor, so the page is told it has Pro's gender feature and given a woman's rate
    test('a hand-off priced for a woman keeps her rate', async ({ plusPage: page }) => {
        await page.route('**/api/me', async (route) => {
            const response = await route.fetch();
            const me = await response.json();
            await route.fulfill({ response, json: { ...me, features: [...me.features, 'annuity-gender'] } });
        });
        await page.route(RATE, async (route) => {
            const url = new URL(route.request().url());
            const female = url.searchParams.get('sex') === 'female';
            url.searchParams.set('sex', 'male');
            const response = await route.fetch({ url: url.href });
            const rate = await response.json();
            await route.fulfill({ response, json: female ? { ...rate, sex: 'female', monthlyPer100k: 500 } : rate });
        });
        await openOptimizer(page);
        await page.evaluate(() => sessionStorage.setItem('simulatorHandoff', JSON.stringify({
            version: 3, recommendedAge: 67, iterations: 20, withdrawalMonthly: 7000, years: 30,
            birthdate: '1969-07-07', retirementDate: '2027-01-01',
            socialSecurityStartDate: '2036-07-07', socialSecurityMonthlyAmount: 3900,
            initialTaxableBalance: 1000000, initialRothBasis: 15000, initialRothUnrealizedGain: 5000,
            initialBrokerageBasis: 100000, initialBrokerageUnrealizedGain: 300000,
            moneyArrivals: [], annualStandardDeduction: 16000, filingStatus: 'single', enableRothConversions: true,
            annuities: [{ investment: 400000, monthlyPayment: 2000, cola: false, type: 'spia', sex: 'female', paidWith: 'taxDeferred', purchaseDate: '2027-01-01' }],
            assetMix: {
                stockAllocation: 0.6, bondAllocation: 0.3, cashAllocation: 0.1, stockReturn: 0.08, stockStdDev: 0.19,
                bondReturn: 0.045, bondStdDev: 0.04, cashReturn: 0.035, cashStdDev: 0.01, stockBondCorrelation: 0.1,
            },
        })));
        const request = runRequest(page);
        await page.goto('/index.html');
        expect((await request).postDataJSON().annuities[0].monthlyAmount).toBe(2000);
        await expect(quote(page)).not.toBeChecked();
        await expect(payment(page)).toHaveValue('2,000');
    });

    // The link Share scenario would make for the form's annuity, with this payment
    async function linkWithPayment(page, monthlyAmount) {
        const request = runRequest(page);
        await runButton(page).click();
        const sent = (await request).postDataJSON();
        const annuities = [{ ...sent.annuities[0], monthlyAmount: monthlyAmount ?? sent.annuities[0].monthlyAmount }];
        const code = await page.evaluate((r) => window.ScenarioLink.encode(r), { ...sent, annuities });
        return { url: `/index.html#${code.replace(/^#/, '')}`, amount: annuities[0].monthlyAmount };
    }

    async function openLink(page, url) {
        await page.goto('/');
        const request = runRequest(page);
        await page.goto(url);
        return (await request).postDataJSON().annuities;
    }

    test('a link with today\'s payment follows the rates; any other runs as shared', async ({ plusPage: page }) => {
        await openWithAnnuity(page);
        const today = await linkWithPayment(page);
        const other = await linkWithPayment(page, 3456);

        expect((await openLink(page, today.url))[0].monthlyAmount).toBe(today.amount);
        await expect(quote(page)).not.toBeChecked();

        expect((await openLink(page, other.url))[0].monthlyAmount).toBe(3456);
        await expect(quote(page)).toBeChecked();
        await expect(payment(page)).toHaveValue('3,456');

        await page.route(RATE, (route) => route.abort());
        expect((await openLink(page, today.url))[0].monthlyAmount).toBe(today.amount);
        await expect(quote(page)).toBeChecked();
    });

    // The version 3 link tools/scenario-link/scenario-link.test.mjs pins, made before this checkbox
    test('an older link still opens with its payments', async ({ plusPage: page }) => {
        const annuities = await openLink(page, '/index.html#s=3.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMA');
        expect(annuities.map((a) => a.monthlyAmount)).toEqual(await page.evaluate(
            () => window.ScenarioLink.decode('#s=3.NDB-MjB-ODAwMH4xOTY5MDcwN34yMDI3MDEwMX5zfjEwMDAwMDB-MTUwMDB-NTAwMH4xMDAwMDB-MzAwMDAwfjF-Mjc1MH4yMDMxMDcwN34xNjAwMH42MH4zMH4xMH44fjE5fjQuNX40fjMuNX4xfjAuMX4yfjEwMDAwMDB-MTB-YX4zNTAwMDB-NH50fjJ-MjYwMH40MDAwMDB-c35-MX4wfjJ-b35-MTgwMC41fjI1MDAwMH5kfjIwMjkwMzE1fjB-MX4yfmJ-MjAyODA2MDF-OTUwMH4yMDI3MDEwMX4yMDMxMDYzMA').annuities.map((a) => a.monthlyAmount)));
        expect(annuities.length).toBeGreaterThan(0);
    });
});
