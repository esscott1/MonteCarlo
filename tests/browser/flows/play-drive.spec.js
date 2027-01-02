// Play the game (#190; specs/036-play-the-game), pull request A: from the splash page's tile to the bank, a saved inputs
// file, and the drive seen from the driver's seat. What the road shows is compared with the /api/run answer the page
// itself received, picked here by the results summary's ranking (how soon a run fell short, then what it ended with),
// not by the page's code. Most tests ask for reduced motion, which moves the trip a year at a time, so nothing waits on
// the clock; one watches a short plan drive. The request the game posts must be the one the Scenario runner posts for
// the same file, so the two can't drift apart.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { fillInventory } from '../support/fields.js';
import { openRunner, runButton, setLanguage, setTheme } from '../support/pages.js';
import runnerFields from '../fields/runner.js';

const SHARES = { worst: 0, p10: 0.1, p50: 0.5, p90: 0.9, best: 1 };
const SAVED_DAY = '2027-01-15'; // the suite's page clock
const example = (version = 3) => JSON.parse(fs.readFileSync(new URL(`../../../tools/inputs-file/version-${version}-runner.json`, import.meta.url), 'utf8'));

const main = (page) => page.locator('main#play');
const scene = (page) => page.locator('#road-scene');
const note = (page) => page.locator('#play-note');
const next = (page) => page.locator('#road-next');
const marketButton = (page, market) => page.locator(`#road-markets [data-market="${market}"]`);
const sign = (page, kind, year) => page.locator(`#road-scene [data-sign="${kind}"][data-year="${year}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
// A return as the sign shows it, to a tenth of a percent; below zero only when the shown figure is
const tenths = (value) => Math.round(value * 1000);
const shown = (value) => `${tenths(value) < 0 ? '-' : '+'}${(Math.abs(tenths(value)) / 10).toFixed(1)}%`;
// Where a speedometer's needle or mark points: -90 at 0 dollars, 0 straight up, 90 at the maximum or more
const angle = async (page, id) => Number(/rotate\((-?[\d.]+) /.exec(await page.locator(`#${id}`).getAttribute('transform'))[1]) + 0;
const dollars = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Math.round(value));

async function openPlay(page) {
    await page.goto('/play.html');
    await expect(page.locator('#play-upload')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
}

const choose = (page, name, content) => page.locator('#play-file').setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
});

// Uploads a file and waits for the road; gives the request the page posted and the answer it received
async function drive(page, file, name = 'plan.json') {
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
    await choose(page, name, file);
    const response = await answered;
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    return { request: response.request().postDataJSON(), data: await response.json() };
}

// The run a market plays, as the road should show it: every year it drives, a short year spending what the run reports
function expectedRun(data, market) {
    const runs = data.output.result.runs;
    const severity = (run) => (run.failed ? run.years.length : Number.MAX_SAFE_INTEGER);
    const order = [...runs].sort((a, b) => severity(a) - severity(b) || a.endingBalance - b.endingBalance);
    const run = order[Math.floor((order.length - 1) * SHARES[market])];
    const spentIn = new Map((run.shortYears ?? []).map((s) => [s.year, s.spent]));
    const birthYear = Number(data.parameters.birthdate.slice(0, 4));
    const years = [...run.years, ...(run.laterYears ?? [])].map((y) => {
        const short = spentIn.has(y.year);
        const spent = short ? Math.min(y.withdrawal, Math.max(0, spentIn.get(y.year))) : y.withdrawal;
        const months = y.yearFraction * 12;
        return {
            calendarYear: y.calendarYear, age: y.calendarYear - birthYear, short, spent, balance: Math.max(0, y.balance),
            monthlySpent: spent / months, monthlyDesired: y.withdrawal / months,
            // Today's dollars: the engine's inflation factor for the year taken out
            monthlySpentToday: spent / months / data.output.inflationFactors[y.year],
            monthlyDesiredToday: y.withdrawal / months / data.output.inflationFactors[y.year],
            stocks: y.stockReturn, bonds: y.bondReturn, cash: y.cashReturn,
            socialSecurity: y.socialSecurityIncome > 0 ? y.socialSecurityIncome / y.socialSecurityMonths : 0,
            income: y.socialSecurityIncome > 0 || y.annuityIncome > 0 || (y.wageIncome ?? 0) > 0
                || (y.moneyArrivedAfterTax ?? 0) + (y.moneyArrivedTaxDeferred ?? 0) > 0,
        };
    });
    // The wall: the first year from which nothing is left, nothing is spent and nothing comes in, to the end
    let wall = -1;
    for (let i = years.length - 1; i >= 0 && run.failed; i--) {
        if (years[i].income || years[i].spent >= 0.5 || years[i].balance >= 0.5) break;
        wall = i;
    }
    const bands = data.output.balanceBands;
    return { failed: run.failed, endingBalance: run.endingBalance, start: bands[0].middle, startMonthly: data.parameters.withdrawal / 12, endYear: Number(bands[bands.length - 1].date.slice(0, 4)), years, wall };
}

// A plan with nothing but its balances, its spending and Social Security: no job, no money arriving, no annuity, no events
function barePlan({ spending, socialSecurity = '2500', through = '95' }) {
    const file = example();
    const { shared, runner } = file.inputs;
    Object.assign(shared, { birthdate: '1962-07-07', planThroughAge: through, events: [] });
    shared.moneyArriving = [{ amount: '0', years: '10', kind: 'afterTax' }];
    shared.job = { monthlyPay: '0', startDate: '', lastDay: '' };
    runner.monthlySpending = spending;
    runner.socialSecurity = { startDate: '2031-07-07', monthlyAmount: socialSecurity };
    runner.annuities = [];
    return file;
}

test.describe('a year at a time', () => {
    test.beforeEach(async ({ plusPage }) => {
        await plusPage.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('the splash tile opens the bank, and a saved inputs file goes straight to the road', async ({ plusPage: page }) => {
        await page.goto('/');
        const tile = page.locator('.splash-tiles a.splash-tile').nth(2);
        await expect(tile).toHaveAttribute('id', 'tile-play');
        await expect(page.locator('.splash-tiles .paid-badge[data-feature="game"]')).toBeVisible();
        await tile.click();
        await expect(page).toHaveURL(/\/play\.html$/);
        await expect(main(page)).toHaveAttribute('data-step', 'bank');
        await expect(page.locator('#play-step')).toHaveText(fillIn('play.step.bank', { step: '1', steps: '2' }));
        await expect(page.locator('#bank-scene')).toBeVisible();
        expect(await page.locator('#bank-scene > *').count()).toBeGreaterThan(20);
        await expect(page.locator('#play-preview-note')).toBeHidden();
        await expect(page.locator('#play-road')).toBeHidden();

        const runs = [];
        page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/run') runs.push(r.url()); });
        await drive(page, example());
        expect(runs).toHaveLength(1);
        await expect(page.locator('#play-step')).toHaveText(fillIn('play.step.road', { step: '2', steps: '2' }));
        await expect(note(page)).toHaveText(fillIn('inputs.file.loaded', { file: 'plan.json' }));
        await expect(page.locator('#play-bank')).toBeHidden();
        // A trip never starts by itself, and opens on the 50th percentile
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(marketButton(page, 'p50')).toHaveAttribute('aria-checked', 'true');
        for (const market of Object.keys(SHARES)) await expect(marketButton(page, market)).toBeEnabled();
        await expect(page.locator('#road-mirror')).toBeHidden();
        await expect(page.locator('#road-ending')).toBeHidden();
        // The way back
        await page.locator('.page-header a.icon-button').click();
        await expect(page).toHaveURL(/\/$/);
    });

    test('each year brings its marker and returns; the mirror holds the year behind, the dashboard the gauges', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, example());
        const run = expectedRun(data, 'p50');
        expect(run.years.length).toBeGreaterThan(20);
        let recharged = 0;
        const arrows = { up: 0, down: 0 };

        for (let i = 0; i < run.years.length; i++) {
            const year = run.years[i];
            await next(page).click();
            await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
            if (run.wall >= 0 && i >= run.wall) break;
            if (i === run.years.length - 1) {
                // The last step passes the last marker to the trip's end: the mirror holds that year
                await expect(scene(page)).toHaveAttribute('data-state', run.failed ? 'arrived' : 'finished');
                await expect(page.locator('#road-mirror')).toHaveAttribute('data-year', String(year.calendarYear));
                await expect(page.locator('#road-mirror')).toHaveAttribute('data-spent', String(Math.round(year.spent)));
                break;
            }

            // The mile marker: the year, the age reached in it and what was spent
            const marker = sign(page, 'marker', year.calendarYear);
            await expect(marker).toBeVisible();
            await expect(marker).toHaveAttribute('data-spent', String(Math.round(year.spent)));
            await expect(marker).toHaveAttribute('data-age', String(year.age));
            await expect(marker).toContainText(fillIn('game.marker.year', { year: String(year.calendarYear), age: String(year.age) }));
            await expect(marker).toContainText(dollars(year.spent));
            // Then the year's returns
            const returns = sign(page, 'returns', year.calendarYear);
            await expect(returns).toBeVisible();
            for (const name of ['stocks', 'bonds', 'cash']) {
                await expect(returns).toHaveAttribute(`data-${name}`, shown(year[name]));
                const value = returns.locator(`[data-class="${name}"]`);
                await expect(value).toHaveText(shown(year[name]));
                if (tenths(year[name]) < 0) await expect(value).toHaveClass(/negative/);
                else await expect(value).not.toHaveClass(/negative/);
            }

            // The mirror: the year just passed, and nothing in the first year
            const mirror = page.locator('#road-mirror');
            if (i === 0) {
                await expect(mirror).toBeHidden();
                await expect(mirror).not.toHaveAttribute('data-year');
            } else {
                const behind = run.years[i - 1];
                await expect(mirror).toBeVisible();
                await expect(mirror).toHaveAttribute('data-year', String(behind.calendarYear));
                await expect(page.locator('#road-mirror-text')).toHaveText(fillIn('play.mirror.text', {
                    year: String(behind.calendarYear), age: String(behind.age), amount: dollars(behind.spent),
                }));
            }

            // The charge: the balance against the starting total. The speedometer: the month's spend against the desired.
            const charge = page.locator('#road-charge');
            await expect(charge).toHaveAttribute('data-balance', String(Math.round(year.balance)));
            await expect(charge).toHaveAttribute('data-charge', String(Math.round((year.balance / run.start) * 100)));
            const spend = page.locator('#road-spend');
            await expect(spend).toHaveAttribute('data-spent', String(Math.round(year.monthlySpent)));
            await expect(spend).toHaveAttribute('data-desired', String(Math.round(year.monthlyDesired)));
            await expect(page.locator('#road-desired-text')).toHaveText(fillIn('play.desired', { desired: dollars(year.monthlyDesired) }));
            // The same month in today's dollars, on the speedometer left of it; each on its own scale, the same all trip
            const today = page.locator('#road-spend-today');
            await expect(today).toHaveAttribute('data-spent', String(Math.round(year.monthlySpentToday)));
            await expect(today).toHaveAttribute('data-desired', String(Math.round(year.monthlyDesiredToday)));
            await expect(page.locator('#road-today-spent-text')).toHaveText(fillIn('game.monthly', { spent: dollars(year.monthlySpentToday) }));
            await expect(page.locator('#road-today-desired-text')).toHaveText(fillIn('play.desiredToday', { desired: dollars(year.monthlyDesiredToday) }));
            await expect(today).toHaveAttribute('data-max', String(Math.round(2 * run.startMonthly)));
            await expect(spend).toHaveAttribute('data-max', String(Math.round(4 * run.startMonthly)));
            // The arrow beside the balance: up or down against the year before, none in the first year or when equal
            const change = i === 0 ? 0 : Math.round(year.balance) - Math.round(run.years[i - 1].balance);
            const arrow = page.locator('#road-charge-arrow');
            if (change === 0) {
                await expect(arrow).toBeHidden();
                await expect(charge).not.toHaveAttribute('data-direction');
            } else {
                arrows[change > 0 ? 'up' : 'down']++;
                await expect(arrow).toBeVisible();
                await expect(arrow).toHaveText(change > 0 ? '▲' : '▼');
                await expect(arrow).toHaveAttribute('data-direction', change > 0 ? 'up' : 'down');
                await expect(arrow).toHaveAttribute('aria-label', text('en', change > 0 ? 'play.balance.up' : 'play.balance.down'));
                await expect(charge).toHaveAttribute('data-direction', change > 0 ? 'up' : 'down');
            }
            if (year.socialSecurity > 0) {
                recharged++;
                await expect(page.locator('#road-recharge')).toContainText(fillIn('game.source.amount', {
                    name: text('en', 'game.source.socialSecurity'), amount: dollars(year.socialSecurity),
                }));
            }
            await expect(scene(page)).toHaveAttribute('data-rough', String(year.short));
            await expect(page.locator('#road-status')).toContainText(fillIn(year.short ? 'game.status.short' : 'game.status', {
                year: String(year.calendarYear), age: String(year.age), spent: dollars(year.monthlySpent), desired: dollars(year.monthlyDesired),
            }));
        }
        expect(recharged, 'years Social Security recharged').toBeGreaterThan(10);
        expect(arrows.up + arrows.down, 'years with an arrow').toBeGreaterThan(10);
    });

    // #197: two speedometers whose scales never move. Today's dollars runs to twice the starting monthly spend, so a plan
    // without events reads that spend, needle straight up, all the way; future dollars runs to four times it and rises
    // with inflation.
    test('two speedometers: today\'s dollars holds the starting spend in the middle while future dollars rises', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, barePlan({ spending: '8000' }));
        const run = expectedRun(data, 'p50');
        // Each says which dollars it is in (the English is the page's own; the Spanish is checked with the language)
        await expect(page.locator('#road-today-caption')).toHaveAttribute('data-i18n', 'play.dial.today');
        await expect(page.locator('#road-future-caption')).toHaveAttribute('data-i18n', 'play.dial.future');
        await expect(page.locator('#road-today-caption')).not.toBeEmpty();
        await expect(page.locator('#road-future-caption')).not.toBeEmpty();
        // Today's dollars stands left of future dollars
        const [left, right] = [await page.locator('#road-spend-today').boundingBox(), await page.locator('#road-spend').boundingBox()];
        expect(left.x + left.width).toBeLessThanOrEqual(right.x + 1);

        let steady = 0;
        let before = -91;
        for (let i = 0; i < run.years.length - 1 && (run.wall < 0 || i < run.wall); i++) {
            const year = run.years[i];
            await next(page).click();
            await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
            for (const [id, label] of [['road-today-min', '0'], ['road-today-max', '16K'], ['road-future-min', '0'], ['road-future-max', '32K']]) {
                await expect(page.locator(`#${id}`)).toHaveText(label);
            }
            // The planned spend, in today's dollars: $8,000 and the middle of the scale, every year
            await expect(page.locator('#road-spend-today')).toHaveAttribute('data-desired', '8000');
            expect(await angle(page, 'road-today-mark')).toBe(0);
            if (!year.short) {
                steady++;
                await expect(page.locator('#road-spend-today')).toHaveAttribute('data-spent', '8000');
                expect(await angle(page, 'road-today-needle')).toBe(0);
            }
            // In future dollars it only rises, and sits at its share of the scale
            const future = await angle(page, 'road-desired-mark');
            expect(future).toBeGreaterThan(before);
            expect(future).toBeCloseTo(-90 + 180 * year.monthlyDesired / 32000, 1);
            before = future;
        }
        expect(steady, 'years that met their plan').toBeGreaterThan(10);
    });

    test('a spend above a speedometer\'s maximum rests at the right end, the figure under it the real one', async ({ plusPage: page }) => {
        const file = barePlan({ spending: '1000' });
        file.inputs.shared.events = [{ kind: 'other', name: 'Round the world', date: '2028-01-01', monthlyChange: '2500', futureDollars: false }];
        await openPlay(page);
        const { data } = await drive(page, file);
        const run = expectedRun(data, 'p50');
        await next(page).click();
        await expect(page.locator('#road-today-max')).toHaveText('2K');
        await expect(page.locator('#road-future-max')).toHaveText('4K');
        expect(await angle(page, 'road-today-mark')).toBe(0);
        await next(page).click();
        await expect(scene(page)).toHaveAttribute('data-year', '2028');
        expect(await angle(page, 'road-today-mark')).toBe(90);
        expect(await angle(page, 'road-today-needle')).toBe(90);
        await expect(page.locator('#road-spend-today')).toHaveAttribute('data-desired', '3500');
        await expect(page.locator('#road-today-spent-text')).toHaveText(fillIn('game.monthly', { spent: dollars(run.years[1].monthlySpentToday) }));
        await expect(page.locator('#road-spend-today')).toHaveAttribute('data-max', '2000');
        // Future dollars has room left: 3,500 and a year's inflation, under 4,000
        expect(await angle(page, 'road-desired-mark')).toBeLessThan(90);
    });

    test('a negative return is red, and a class the plan doesn\'t hold has no line', async ({ plusPage: page }) => {
        const file = example();
        Object.assign(file.inputs.shared.assets, { stockAllocation: '70', bondAllocation: '30', cashAllocation: '0' });
        await openPlay(page);
        const { data } = await drive(page, file);
        await marketButton(page, 'worst').click();
        await expect(scene(page)).toHaveAttribute('data-market', 'worst');
        const run = expectedRun(data, 'worst');
        let negatives = 0;
        for (let i = 0; i < run.years.length && (run.wall < 0 || i < run.wall); i++) {
            const year = run.years[i];
            await next(page).click();
            const returns = sign(page, 'returns', year.calendarYear);
            await expect(returns).toHaveAttribute('data-stocks', shown(year.stocks));
            await expect(returns).not.toHaveAttribute('data-cash');
            await expect(returns.locator('[data-class]')).toHaveCount(2);
            if (tenths(year.stocks) < 0) {
                negatives++;
                await expect(returns.locator('[data-class="stocks"]')).toHaveClass(/negative/);
            }
        }
        expect(negatives, 'years of the worst market with stocks down').toBeGreaterThan(0);
    });

    test('five markets, the 50th first; another market starts again at year one', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, example());
        await next(page).click();
        await next(page).click();
        for (const market of ['worst', 'p10', 'p90', 'best', 'p50']) {
            await marketButton(page, market).click();
            await expect(marketButton(page, market)).toHaveAttribute('aria-checked', 'true');
            await expect(page.locator('#road-markets [aria-checked="true"]')).toHaveCount(1);
            await expect(scene(page)).toHaveAttribute('data-state', 'parked');
            await expect(page.locator('#road-progress')).toHaveValue('0');
            const run = expectedRun(data, market);
            await next(page).click();
            await expect(sign(page, 'marker', run.years[0].calendarYear)).toHaveAttribute('data-spent', String(Math.round(run.years[0].spent)));
            await expect(page.locator('#road-charge')).toHaveAttribute('data-balance', String(Math.round(run.years[0].balance)));
        }
        // By keyboard: the arrows move through the group
        await marketButton(page, 'p50').focus();
        await page.keyboard.press('ArrowRight');
        await expect(marketButton(page, 'p90')).toBeFocused();
        await expect(marketButton(page, 'p90')).toHaveAttribute('aria-checked', 'true');
    });

    test('the signs for the plan\'s phases and events stand in their years, the next one named ahead', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, example());
        const run = expectedRun(data, 'p50');
        // Travel starts on January 1, 2030, the plan's fourth year
        await expect(page.locator('#road-ahead')).not.toBeEmpty();
        const travelAt = run.years.findIndex((y) => y.calendarYear === 2030);
        for (let i = 0; i < travelAt; i++) await next(page).click();
        const travel = sign(page, 'event', 2030).filter({ hasText: 'Travel' });
        await expect(travel).toBeVisible();
        await expect(travel).toHaveAttribute('data-kind', 'other');
        await next(page).click();
        await expect(page.locator('#road-status')).toContainText('Travel');
        // The phases are named by the plan's own ages: slow-go from 72
        await expect(page.locator('#road-scene [data-sign="phase"][data-key="slowGo"]')).toHaveAttribute('data-year', String(1969 + 72 + 1));
    });

    // #197: a year's phases and events hang over the road on a gantry (a post at the left-hand roadside, an arm across,
    // the board over the lanes); every other sign stays at the roadside
    test('life phase and event signs hang over the road from a post on the left; the other signs stay at the roadside', async ({ plusPage: page }) => {
        const file = example();
        file.inputs.shared.events.push({ kind: 'other', name: 'A very long name for an event, forty ch', date: '2029-01-01', monthlyChange: '100', futureDollars: false });
        await openPlay(page);
        const { data } = await drive(page, file);
        const run = expectedRun(data, 'p50');
        const view = await scene(page).boundingBox();
        const middle = view.x + view.width / 2;
        const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        let seen = 0;

        for (let i = 0; i < 8; i++) {
            const year = run.years[i];
            await next(page).click();
            await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
            const mirror = await page.locator('#road-mirror').boundingBox();
            const dash = await page.locator('#road-dash').boundingBox();
            for (const gantry of await page.locator('#road-scene [data-overhead="true"]:not([display="none"])').all()) {
                seen++;
                const board = await gantry.locator('.drive-board').boundingBox();
                const post = await gantry.locator('.drive-gantry-post').boundingBox();
                const arm = await gantry.locator('.drive-gantry-arm').boundingBox();
                // The board is over the road's middle, the post left of it, the arm from the post across to the board
                expect(Math.abs(board.x + board.width / 2 - middle)).toBeLessThan(2);
                expect(post.x + post.width).toBeLessThan(board.x);
                expect(arm.x).toBeCloseTo(post.x, 0);
                expect(arm.x + arm.width).toBeGreaterThan(middle);
                expect(arm.y).toBeLessThanOrEqual(board.y);
                // It hangs: the board's lower edge is above the post's foot, on the road
                expect(board.y + board.height).toBeLessThan(post.y + post.height);
                // Its words stay inside the board
                for (const line of await gantry.locator('text').all()) {
                    const words = await line.boundingBox();
                    if (!words || words.width === 0) continue;
                    expect(words.x).toBeGreaterThanOrEqual(board.x);
                    expect(words.x + words.width).toBeLessThanOrEqual(board.x + board.width);
                }
                expect(overlaps(board, dash)).toBe(false);
                if (mirror) expect(overlaps(board, mirror)).toBe(false);
            }
            // Every other sign in view stands clear of the road's middle
            for (const kind of ['marker', 'returns', 'rough']) {
                for (const roadside of await page.locator(`#road-scene g[data-sign="${kind}"]:not([display="none"])`).all()) {
                    const box = await roadside.boundingBox();
                    expect(box.x > middle || box.x + box.width < middle, `${kind} beside the road`).toBe(true);
                }
            }
        }
        expect(seen, 'overhead signs in view').toBeGreaterThan(5);
        await expect(page.locator('#road-scene g[data-sign][data-overhead]')).toHaveCount(0);
        // The long name is on an overhead board, whole in its tooltip
        const long = page.locator('#road-scene [data-overhead="true"] [data-sign="event"][data-year="2029"]').filter({ hasText: 'A very long name' });
        await expect(long.locator('title')).toHaveText('A very long name for an event, forty ch');
    });

    test('a plan that lasts ends at the finish, with its four buttons', async ({ plusPage: page }) => {
        const file = barePlan({ spending: '1500' });
        await openPlay(page);
        const { data, request } = await drive(page, file);
        const run = expectedRun(data, 'p50');
        expect(run.failed).toBe(false);
        const progress = page.locator('#road-progress');
        await progress.focus();
        await page.keyboard.press('End');
        await expect(scene(page)).toHaveAttribute('data-state', 'finished');
        const last = run.years[run.years.length - 1];
        await expect(progress).toHaveAttribute('aria-valuetext', fillIn('game.progress.value', { year: String(last.calendarYear), age: String(last.age) }));
        const ending = page.locator('#road-ending');
        await expect(ending).toBeVisible();
        await expect(ending).toHaveAttribute('data-sign', 'finish');
        await expect(page.locator('#road-ending-text')).toHaveText(fillIn('game.finish', {
            year: String(run.endYear), age: String(run.endYear - 1962 - 1), amount: dollars(run.endingBalance),
        }));
        for (const id of ['road-again', 'road-save', 'road-open-runner', 'road-new-plan']) await expect(page.locator(`#${id}`)).toBeVisible();
        await expect(next(page)).toBeDisabled();

        // Save: the plan as driven, as a file the Scenario runner opens
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#road-save').click()]);
        expect(download.suggestedFilename()).toBe(`financial-freedom-runner-inputs-${SAVED_DAY}.json`);
        const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
        expect(saved).toMatchObject({ format: 'financial-freedom-planner-inputs', version: 3, page: 'runner', saved: SAVED_DAY });
        expect(saved.inputs).toEqual(file.inputs);

        // Open in the Scenario runner: a shared link of the request that was run
        const href = await page.locator('#road-open-runner').getAttribute('href');
        expect(href).toMatch(/^index\.html#s=6\./);
        const decoded = await page.evaluate((hash) => window.ScenarioLink.decode(`#${hash}`), href.split('#')[1]);
        expect(decoded).toMatchObject({ withdrawal: request.withdrawal, birthdate: request.birthdate, iterations: 99, years: request.years });

        // Drive again: back to the start
        await page.locator('#road-again').click();
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(ending).toBeHidden();
        await page.keyboard.press('Home');

        // Start a new plan: the bank again, and nothing kept
        await progress.focus();
        await page.keyboard.press('End');
        page.once('dialog', (dialog) => dialog.accept());
        await page.locator('#road-new-plan').click();
        await expect(main(page)).toHaveAttribute('data-step', 'bank');
        await expect(note(page)).toBeEmpty();
        expect(await page.evaluate(() => sessionStorage.getItem('playPlan'))).toBeNull();
    });

    test('a year that falls short is rough; with income still arriving the trip reaches the end of the plan', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, barePlan({ spending: '14000' }));
        const run = expectedRun(data, 'p50');
        expect(run.failed).toBe(true);
        expect(run.wall, 'Social Security keeps paying, so there is no wall').toBe(-1);
        const firstShort = run.years.findIndex((y) => y.short);
        for (let i = 0; i <= firstShort; i++) await next(page).click();
        const year = run.years[firstShort];
        await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
        await expect(scene(page)).toHaveAttribute('data-rough', 'true');
        await expect(page.locator('#road-scene .drive-smoke')).toBeVisible();
        await expect(page.locator(`#road-scene [data-sign="rough"][data-year="${year.calendarYear}"]`)).toHaveCount(1);
        await expect(page.locator('#road-short')).toHaveText(fillIn('play.short', { amount: dollars(year.monthlyDesired - year.monthlySpent) }));
        await expect(page.locator('#road-spend')).toHaveClass(/short/);
        await expect(sign(page, 'marker', year.calendarYear)).toHaveAttribute('data-spent', String(Math.round(year.spent)));
        // The year before met its plan
        if (firstShort > 0) {
            await page.locator('#road-previous').click();
            await expect(scene(page)).toHaveAttribute('data-rough', 'false');
            await expect(page.locator('#road-short')).toBeHidden();
        }

        await page.locator('#road-progress').focus();
        await page.keyboard.press('End');
        await expect(scene(page)).toHaveAttribute('data-state', 'arrived');
        const shortYears = run.years.filter((y) => y.short).length;
        await expect(page.locator('#road-ending-text')).toHaveText(fillIn(shortYears === 1 ? 'game.arrived.one' : 'game.arrived', {
            year: String(run.endYear), age: String(run.endYear - 1962 - 1), amount: dollars(run.years[run.years.length - 1].balance), count: String(shortYears),
        }));
    });

    test('with nothing left and nothing coming in, the trip ends at the wall', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, barePlan({ spending: '30000', socialSecurity: '0' }));
        const run = expectedRun(data, 'p50');
        expect(run.wall, 'the year the wall stands in').toBeGreaterThan(0);
        for (let i = 0; i <= run.wall; i++) await next(page).click();
        await expect(scene(page)).toHaveAttribute('data-state', 'wall');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[run.wall].calendarYear));
        await expect(page.locator('#road-scene .drive-wall')).toBeVisible();
        // The wall's own year has no marker
        await expect(page.locator(`#road-scene [data-sign="marker"][data-year="${run.years[run.wall].calendarYear}"]`)).toHaveCount(0);
        await expect(page.locator('#road-scene [data-sign="marker"]')).toHaveCount(run.wall);
        await expect(page.locator('#road-ending')).toHaveAttribute('data-sign', 'wall');
        await expect(page.locator('#road-ending-text')).toHaveText(fillIn('game.wall', {
            year: String(run.years[run.wall].calendarYear), age: String(run.years[run.wall].age),
        }));
        await expect(next(page)).toBeDisabled();
    });

    test('the progress bar moves the trip, by keyboard too', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, barePlan({ spending: '1500' }));
        const run = expectedRun(data, 'p50');
        const progress = page.locator('#road-progress');
        await progress.focus();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[1].calendarYear));
        await expect(progress).toHaveValue('2');
        await expect(progress).toHaveAttribute('aria-valuetext', fillIn('game.progress.value', { year: String(run.years[1].calendarYear), age: String(run.years[1].age) }));
        await page.keyboard.press('ArrowLeft');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[0].calendarYear));
        await page.keyboard.press('Home');
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await progress.fill('5');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[4].calendarYear));
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    });

    test('Spanish and dark keep the year reached', async ({ plusPage: page }) => {
        await openPlay(page);
        const { data } = await drive(page, example());
        const run = expectedRun(data, 'p50');
        for (let i = 0; i < 3; i++) await next(page).click();
        const year = run.years[2];
        const light = await page.evaluate(() => getComputedStyle(document.querySelector('#road-dash')).backgroundColor);

        await setLanguage(page, 'es');
        await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
        await expect(page.locator('#play-step')).toHaveText(fillIn('play.step.road', { step: '2', steps: '2' }, 'es'));
        await expect(sign(page, 'marker', year.calendarYear)).toContainText(text('es', 'play.marker.spent'));
        await expect(sign(page, 'marker', year.calendarYear)).toContainText(fillIn('game.marker.year', { year: String(year.calendarYear), age: String(year.age) }, 'es'));
        await expect(page.locator('#road-status')).toContainText(fillIn('game.status', {
            year: String(year.calendarYear), age: String(year.age), spent: dollars(year.monthlySpent), desired: dollars(year.monthlyDesired),
        }, 'es'));
        await expect(note(page)).toHaveText(fillIn('inputs.file.loaded', { file: 'plan.json' }, 'es'));
        await expect(marketButton(page, 'p50')).toHaveText(text('es', 'game.market.p50'));
        // The two speedometers and the balance's arrow, in Spanish
        await expect(page.locator('#road-today-caption')).toHaveText(text('es', 'play.dial.today'));
        await expect(page.locator('#road-future-caption')).toHaveText(text('es', 'play.dial.future'));
        await expect(page.locator('#road-today-desired-text')).toHaveText(fillIn('play.desiredToday', { desired: dollars(year.monthlyDesiredToday) }, 'es'));
        const rose = Math.round(year.balance) - Math.round(run.years[1].balance);
        if (rose !== 0) await expect(page.locator('#road-charge-arrow')).toHaveAttribute('aria-label', text('es', rose > 0 ? 'play.balance.up' : 'play.balance.down'));
        const arrowColour = () => page.evaluate(() => getComputedStyle(document.querySelector('#road-charge-arrow')).color);
        const lightArrow = await arrowColour();

        await setTheme(page, 'dark');
        await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
        // The arrow's green or red is the dashboard's own, the same on its dark surface in both modes
        if (rose !== 0) expect(await arrowColour()).toBe(lightArrow);
        expect(await page.evaluate(() => getComputedStyle(document.querySelector('#road-dash')).backgroundColor)).not.toBe(light);
        await setLanguage(page, 'en');
        await setTheme(page, 'light');
    });

    test('a narrow window keeps the windshield, mirror and dashboard, and never scrolls sideways', async ({ plusPage: page }) => {
        await page.setViewportSize({ width: 380, height: 760 });
        await openPlay(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        const { data } = await drive(page, example());
        const run = expectedRun(data, 'p50');
        await next(page).click();
        await next(page).click();
        for (const id of ['road-scene', 'road-mirror', 'road-charge', 'road-spend-today', 'road-spend', 'road-progress', 'road-status']) await expect(page.locator(`#${id}`)).toBeVisible();
        // The balance gauge and the two speedometers are whole, inside the window, and none covers another
        const boxes = [];
        for (const id of ['road-charge', 'road-spend-today', 'road-spend']) boxes.push(await page.locator(`#${id}`).boundingBox());
        boxes.forEach((box, n) => {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(380);
            boxes.slice(n + 1).forEach((other) => expect(box.x + box.width <= other.x + 1 || other.x + other.width <= box.x + 1 || box.y + box.height <= other.y + 1 || other.y + other.height <= box.y + 1).toBe(true));
        });
        // An overhead sign's board stays inside the windshield
        const overhead = page.locator('#road-scene [data-overhead="true"]:not([display="none"]) .drive-board').first();
        await expect(overhead).toBeVisible();
        const board = await overhead.boundingBox();
        expect(board.x).toBeGreaterThanOrEqual(0);
        expect(board.x + board.width).toBeLessThanOrEqual(380);
        await expect(sign(page, 'marker', run.years[1].calendarYear)).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        // The marker stands inside the windshield
        const box = await sign(page, 'marker', run.years[1].calendarYear).boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(380);
    });

    test('a file that isn\'t a Scenario runner\'s inputs is refused, with why, and the plan in hand stays', async ({ plusPage: page }) => {
        await openPlay(page);
        const runs = [];
        page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/run') runs.push(r.url()); });
        await choose(page, 'notes.json', 'hello');
        await expect(note(page)).toHaveText(fillIn('inputs.file.notInputs', { file: 'notes.json' }));
        await choose(page, 'broken.json', '{"format":');
        await expect(note(page)).toHaveText(fillIn('inputs.file.damaged', { file: 'broken.json' }));
        await choose(page, 'later.json', { ...example(), version: 99 });
        await expect(note(page)).toHaveText(fillIn('inputs.file.newer', { file: 'later.json' }));
        await expect(main(page)).toHaveAttribute('data-step', 'bank');
        expect(runs).toEqual([]);

        await drive(page, example());
        await choose(page, 'notes.json', 'hello');
        await expect(note(page)).toHaveText(fillIn('inputs.file.notInputs', { file: 'notes.json' }));
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('playPlan')).plan.name)).toBe('plan.json');
    });

    test('an older file opens as the Scenario runner opens it, with the same note', async ({ plusPage: page }) => {
        await openPlay(page);
        const { request } = await drive(page, example(1), 'old.json');
        await expect(note(page)).toHaveText(`${fillIn('inputs.file.loaded', { file: 'old.json' })} ${text('en', 'inputs.file.oldChanges')}`);
        expect(request.spendingEvents).toEqual([]);
    });

    test('the plan is kept while the tab is open: leaving and coming back returns to the road', async ({ plusPage: page }) => {
        await openPlay(page);
        const { request } = await drive(page, example());
        await page.goto('/');
        const again = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');
        await page.goto('/play.html');
        expect((await again).postDataJSON()).toEqual(request);
        await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
        await expect(note(page)).toHaveText(fillIn('inputs.file.loaded', { file: 'plan.json' }));
        // Only this tab's session holds it
        expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /play/i.test(key)))).toEqual([]);
    });

    test('when the markets can\'t be worked out the game says so, keeps the plan and offers to try again', async ({ plusPage: page }) => {
        await openPlay(page);
        await page.route('**/api/run', (route) => route.abort('failed'));
        await choose(page, 'plan.json', example());
        await expect(note(page)).toContainText(text('en', 'play.run.failed'));
        await expect(main(page)).toHaveAttribute('data-step', 'bank');
        const retry = page.locator('#play-retry');
        await expect(retry).toBeVisible();
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('playPlan')).plan.name)).toBe('plan.json');
        await page.unroute('**/api/run');
        await retry.click();
        await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
        await expect(retry).toBeHidden();
    });

    test('a plan the server refuses is explained, in the page\'s language', async ({ plusPage: page }) => {
        const file = example();
        file.inputs.shared.assets.stockAllocation = '50';
        await openPlay(page);
        await choose(page, 'plan.json', file);
        await expect(note(page)).toContainText(text('en', 'server.allocationTotal'));
        await expect(main(page)).toHaveAttribute('data-step', 'bank');
        await expect(page.locator('#play-retry')).toBeHidden();
    });
});

// #197: the overhead sign seen close to, which a year at a time never gets: the progress bar puts the car just short of it
test('close to, an overhead sign is large over the road, inside the windshield and clear of the mirror', async ({ plusPage: page }) => {
    await openPlay(page);
    const { data } = await drive(page, example());
    const run = expectedRun(data, 'p50');
    // Travel's sign stands 0.65 of the way through 2030
    const at = run.years.findIndex((y) => y.calendarYear === 2030);
    await page.locator('#road-progress').fill(String(at + 0.62));
    await expect(scene(page)).toHaveAttribute('data-year', '2030');
    const gantry = page.locator('#road-scene [data-overhead="true"][data-year="2030"]');
    await expect(gantry).toBeVisible();
    const view = await scene(page).boundingBox();
    const board = await gantry.locator('.drive-board').boundingBox();
    const mirror = await page.locator('#road-mirror').boundingBox();
    expect(board.width).toBeGreaterThan(view.width * 0.18);
    expect(Math.abs(board.x + board.width / 2 - (view.x + view.width / 2))).toBeLessThan(2);
    expect(board.y).toBeGreaterThanOrEqual(mirror.y + mirror.height);
    expect(board.y + board.height).toBeLessThan(view.y + view.height * 0.5);
    await expect(gantry.locator('[data-sign="event"]')).toContainText('Travel');
});

test('a short plan drives to its finish; Pause, Play and the speed work', async ({ plusPage: page }) => {
    await openPlay(page);
    // Through age 67: three years of road
    await drive(page, barePlan({ spending: '1500', through: '67' }));
    const play = page.locator('#road-play');
    const speed = page.locator('#road-speed');
    await expect(next(page)).toBeHidden();
    await expect(play).toHaveText(text('en', 'game.play'));
    await expect(scene(page)).toHaveAttribute('data-state', 'parked');
    await expect(speed).toHaveText(fillIn('game.speed', { times: '0.5' }));
    for (const times of ['1', '2', '4']) {
        await speed.click();
        await expect(speed).toHaveText(fillIn('game.speed', { times }));
    }

    await play.click();
    await expect(play).toHaveText(text('en', 'game.pause'));
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    await play.click();
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    await play.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-state', 'finished', { timeout: 30_000 });
    await expect(play).toHaveText(text('en', 'game.replay'));
    await expect(page.locator('#road-ending')).toBeVisible();
    await expect(page.locator('#road-mirror')).toBeVisible();
});

// --- The game's request is the Scenario runner's (plan.md, design note 4) ---

// What the Scenario runner posts to /api/run after Upload inputs of the file, then Run
async function runnerRequest(page, name, content) {
    await openRunner(page);
    await page.locator('#inputs-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
    await expect(page.locator('#inputs-file-note')).toContainText(name);
    const posted = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run' && r.method() === 'POST', { timeout: 30_000 });
    await runButton(page).click();
    return (await posted).postDataJSON();
}

// The game always runs the most runs the Scenario runner takes, whatever the file says
const sameBut = ({ iterations, ...request }) => request;

for (const version of [1, 2, 3]) {
    test(`the game posts the Scenario runner's own request for a version ${version} file`, async ({ plusPage: page }) => {
        const content = JSON.stringify(example(version));
        const fromRunner = await runnerRequest(page, 'plan.json', content);
        await openPlay(page);
        const { request } = await drive(page, content);
        expect(request.iterations).toBe(99);
        expect(sameBut(request)).toEqual(sameBut(fromRunner));
    });
}

test('the game posts the Scenario runner\'s own request for a file holding every input\'s sample', async ({ plusPage: page }) => {
    await openRunner(page);
    await fillInventory(page, { page: 'runner', open: openRunner, form: '#run-form', inventory: runnerFields }, runnerFields);
    // The samples are each valid alone; together the allocation must still total 100%
    await page.locator('#tab-assets').click();
    const held = async (name) => Number(await page.locator(`#run-form [name="${name}"]`).inputValue());
    await page.locator('#run-form [name="stockAllocation"]').fill(String(100 - await held('bondAllocation') - await held('cashAllocation')));
    await page.locator('#run-form [name="stockAllocation"]').blur();
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#inputs-save').click()]);
    const content = fs.readFileSync(await download.path(), 'utf8');
    const fromRunner = await runnerRequest(page, 'samples.json', content);
    await openPlay(page);
    const answered = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run' && r.method() === 'POST', { timeout: 30_000 });
    await choose(page, 'samples.json', content);
    expect(sameBut((await answered).postDataJSON())).toEqual(sameBut(fromRunner));
});
