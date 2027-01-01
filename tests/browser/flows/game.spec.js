// The chart tile's Game tab (#185; specs/033-game-tab): one run of the results played as a road trip. The figures on
// the road and the gauges are compared with the run's own data, picked here by the results summary's ranking (how soon
// a run fell short, then what it ended with), not by the page's code. Most tests ask for reduced motion, which moves the
// trip a year at a time, so nothing waits on the clock; one watches a short plan drive. A run that falls short drives on
// (#187; specs/034-carry-on-past-shortfall): rough in its short years, to the end of the plan or to the wall.
import { test, expect, text } from '../support/fixtures.js';
import { openRunner, openTab, runAndWait, setLanguage, setTheme } from '../support/pages.js';

const MARKETS = { worst: 0, p10: 0.1, p50: 0.5, p90: 0.9, best: 1 };
const scene = (page) => page.locator('#game-scene');
const field = (page, name) => page.locator(`#run-form [name="${name}"]`);
const marketButton = (page, market) => page.locator(`#game-markets [data-market="${market}"]`);
const sign = (page, kind) => page.locator(`#game-scene [data-sign="${kind}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
// A return as the sign shows it, to a tenth of a percent; below zero only when the shown figure is
const tenths = (value) => Math.round(value * 1000);
const shown = (value) => `${tenths(value) < 0 ? '-' : '+'}${(Math.abs(tenths(value)) / 10).toFixed(1)}%`;
const dollars = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
const BIRTH_YEAR = 1969;   // the page's default birthdate, July 7, 1969

async function set(page, name, value) {
    await field(page, name).fill(value);
    await field(page, name).blur();
}

async function openGame(page) {
    await openTab(page, 'tab-game');
    await expect(page.locator('#panel-game')).toBeVisible();
}

// The run a market button should play and the starting balance, read from the results on the page. Its years are all it
// drives: a run that fell short carries on through its later years, each short year spending what the run reports.
const expectedRun = (page, share) => page.evaluate((at) => {
    // eslint-disable-next-line no-undef
    const { output } = view;
    const severity = (run) => (run.failed ? run.years.length : Number.MAX_SAFE_INTEGER);
    const order = [...output.result.runs].sort((a, b) => severity(a) - severity(b) || a.endingBalance - b.endingBalance);
    const run = order[Math.floor((order.length - 1) * at)];
    const spentIn = new Map((run.shortYears ?? []).map((s) => [s.year, s.spent]));
    return {
        start: output.balanceBands[0].middle,
        failed: run.failed,
        endingBalance: run.endingBalance,
        failureYears: run.years.length,
        years: [...run.years, ...(run.laterYears ?? [])].map((y) => ({
            calendarYear: y.calendarYear, withdrawal: y.withdrawal, yearFraction: y.yearFraction, balance: Math.max(0, y.balance),
            short: spentIn.has(y.year), spent: spentIn.has(y.year) ? Math.min(y.withdrawal, Math.max(0, spentIn.get(y.year))) : y.withdrawal,
            rateOfReturn: y.rateOfReturn, stockReturn: y.stockReturn, bondReturn: y.bondReturn, cashReturn: y.cashReturn,
            socialSecurity: y.socialSecurityIncome > 0 ? y.socialSecurityIncome / y.socialSecurityMonths : 0,
            annuity: y.annuityIncome, pay: y.wageIncome ?? 0, arrived: (y.moneyArrivedAfterTax ?? 0) + (y.moneyArrivedTaxDeferred ?? 0),
        })),
    };
}, share);

// Where the wall stands: the first year from which nothing is left, nothing is spent and nothing comes in, to the end
const wallAt = (run) => {
    let wall = -1;
    for (let i = run.years.length - 1; i >= 0; i--) {
        const y = run.years[i];
        if (y.socialSecurity > 0 || y.annuity > 0 || y.pay > 0 || y.arrived > 0 || y.spent >= 0.5 || y.balance >= 0.5) break;
        wall = i;
    }
    return run.failed ? wall : -1;
};
// The years with a marker: all of them, or those before the wall
const marked = (run) => (wallAt(run) >= 0 ? run.years.slice(0, wallAt(run)) : run.years).map((y) => [y.calendarYear, Math.round(y.spent)]);

// The mile markers on the road, as [year, dollars spent]
const markers = (page) => sign(page, 'marker').evaluateAll((nodes) => nodes.map((n) => [Number(n.dataset.year), Number(n.dataset.spent)]));

test.describe('a year at a time', () => {
    test.beforeEach(async ({ plusPage, freePage }) => {
        await plusPage.emulateMedia({ reducedMotion: 'reduce' });
        await freePage.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('the tile has Graph and Game; Graph is the chart, and Game waits for a run', async ({ plusPage: page }) => {
        await openRunner(page);
        await expect(page.locator('#tab-graph')).toHaveAttribute('aria-selected', 'true');
        await expect(page.locator('#balance-chart svg')).toBeVisible();
        await expect(page.locator('#panel-game')).toBeHidden();

        await openGame(page);
        await expect(page.locator('#panel-graph')).toBeHidden();
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(page.locator('#game-empty')).toBeVisible();
        await expect(page.locator('#game-next')).toBeDisabled();
        await expect(page.locator('#game-gauges')).toBeHidden();
        // The inputs tile's tabs are their own set: its chosen tab is still chosen
        await expect(page.locator('.tabs-tile [role="tab"][aria-selected="true"]')).toHaveCount(1);

        // Back to Graph with the arrow key, and the chart is drawn
        await page.locator('#tab-game').press('ArrowLeft');
        await expect(page.locator('#tab-graph')).toBeFocused();
        await expect(page.locator('#balance-chart svg polyline').first()).toBeVisible();
    });

    test('every year of the 50th percentile trip matches its run: marker, speedometer, charge and returns', async ({ plusPage: page }) => {
        await openRunner(page);
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);
        expect(run.failed, 'the default plan\'s typical market lasts').toBe(false);

        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(marketButton(page, 'p50')).toHaveAttribute('aria-checked', 'true');
        await expect(page.locator('#game-empty')).toBeHidden();
        await expect(page.locator('#game-charge')).toHaveAttribute('data-charge', '100');
        expect(await markers(page)).toEqual(run.years.map((y) => [y.calendarYear, Math.round(y.withdrawal)]));
        // Each marker gives the age reached in its year beside the year
        expect(await sign(page, 'marker').evaluateAll((nodes) => nodes.map((n) => n.querySelector('text').textContent)))
            .toEqual(run.years.map((y) => fillIn('game.marker.year', { year: y.calendarYear, age: y.calendarYear - BIRTH_YEAR })));
        // The progress bar starts at the left, as long as the trip
        const progress = page.locator('#game-progress');
        await expect(progress).toBeEnabled();
        await expect(progress).toHaveValue('0');
        expect(Number(await progress.getAttribute('max'))).toBeCloseTo(run.years.length + 0.45, 10);
        let negatives = 0;
        let recharged = 0;

        const mix = await page.evaluate(() => view.parameters.assetMix); // eslint-disable-line no-undef
        for (const [i, year] of run.years.entries()) {
            // The last step drives on from the last marker to the finish
            await page.locator('#game-next').click();
            await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
            const months = year.yearFraction * 12;
            await expect(page.locator('#game-speedometer')).toHaveAttribute('data-spent', String(Math.round(year.withdrawal / months)));
            await expect(page.locator('#game-speedometer')).toHaveAttribute('data-desired', String(Math.round(year.withdrawal / months)));
            await expect(page.locator('#game-charge')).toHaveAttribute('data-charge', String(Math.round((year.balance / run.start) * 100)));
            await expect(scene(page)).toHaveAttribute('data-rough', 'false');

            const returns = page.locator(`#game-scene [data-sign="returns"][data-year="${year.calendarYear}"]`);
            await expect(returns).toHaveAttribute('data-stocks', shown(year.stockReturn));
            await expect(returns).toHaveAttribute('data-bonds', shown(year.bondReturn));
            await expect(returns).toHaveAttribute('data-cash', shown(year.cashReturn));
            // A figure below zero is in red; the others aren't
            for (const [name, value] of [['stocks', year.stockReturn], ['bonds', year.bondReturn], ['cash', year.cashReturn]]) {
                const figure = returns.locator(`[data-class="${name}"]`);
                if (shown(value).startsWith('-')) {
                    await expect(figure, `${name} in ${year.calendarYear}`).toHaveClass(/negative/);
                    await expect(figure).toHaveCSS('fill', 'rgb(196, 37, 53)');
                    negatives++;
                } else {
                    await expect(figure, `${name} in ${year.calendarYear}`).not.toHaveClass(/negative/);
                }
            }
            // What recharges the gauge this year, each with one payment's dollars
            const sources = [
                year.socialSecurity > 0 ? `${text('en', 'game.source.socialSecurity')} (${dollars(year.socialSecurity)})` : null,
                year.arrived > 0 ? `${text('en', 'game.source.moneyArriving')} (${dollars(year.arrived)})` : null,
            ].filter(Boolean);
            if (sources.length > 0) {
                await expect(page.locator('#game-recharge')).toHaveText(fillIn('game.recharging', { sources: sources.join(', ') }));
                recharged++;
            } else {
                await expect(page.locator('#game-recharge')).toBeHidden();
            }
            await expect(progress).toHaveValue(String(i < run.years.length - 1 ? i + 1 : run.years.length + 0.45));
            await expect(progress).toHaveAttribute('aria-valuetext', fillIn('game.progress.value', { year: year.calendarYear, age: year.calendarYear - BIRTH_YEAR }));
            const blended = mix.stockWeight * year.stockReturn + mix.bondWeight * year.bondReturn + mix.cashWeight * year.cashReturn;
            expect(Math.abs(blended - year.rateOfReturn), `the three returns blend to ${year.calendarYear}'s return`).toBeLessThan(1e-12);
            if (i < run.years.length - 1) await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        }

        expect(negatives, '38 years of stocks include a year below zero').toBeGreaterThan(0);
        expect(recharged, 'Social Security pays in most years').toBeGreaterThan(20);
        await expect(scene(page)).toHaveAttribute('data-state', 'finished');
        await expect(page.locator('#game-ending')).toBeVisible();
        await expect(page.locator('#game-ending')).toHaveAttribute('data-sign', 'finish');
        await expect(page.locator('#game-next')).toBeDisabled();
        // The words for the year are on the page while the trip moves a year at a time
        await expect(page.locator('#game-status')).toBeVisible();
        await expect(page.locator('#game-status')).not.toBeEmpty();

        await page.locator('#game-previous').click();
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        await expect(page.locator('#game-ending')).toBeHidden();
    });

    test('a plan held in one class shows that class alone on its returns signs', async ({ plusPage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-assets');
        await set(page, 'bondAllocation', '0');
        await set(page, 'cashAllocation', '0');
        await set(page, 'stockAllocation', '100');
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);

        const returns = page.locator(`#game-scene [data-sign="returns"][data-year="${run.years[0].calendarYear}"]`);
        await expect(returns).toHaveAttribute('data-stocks', shown(run.years[0].stockReturn));
        expect(await returns.getAttribute('data-bonds')).toBeNull();
        expect(await returns.getAttribute('data-cash')).toBeNull();
        // All in stocks, the year's return is the stocks' own
        expect(run.years[0].stockReturn).toBe(run.years[0].rateOfReturn);
    });

    test('a run that falls short drives on: rough in each short year, to the end of the plan', async ({ plusPage: page }) => {
        await openRunner(page);
        await set(page, 'withdrawal', '16,000');
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);
        expect(run.failed, 'at twice the spending the typical market falls short').toBe(true);
        expect(run.years.length, 'the run carries on to the end of the plan').toBeGreaterThan(run.failureYears);
        // Social Security pays to the end, so there's no wall: every year has its marker, with what it spent
        expect(wallAt(run)).toBe(-1);
        expect(await markers(page)).toEqual(marked(run));

        for (const year of run.years) {
            await page.locator('#game-next').click();
            await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
            await expect(scene(page), String(year.calendarYear)).toHaveAttribute('data-rough', String(year.short));
            const months = year.yearFraction * 12;
            await expect(page.locator('#game-speedometer')).toHaveAttribute('data-spent', String(Math.round(year.spent / months)));
            await expect(page.locator('#game-speedometer')).toHaveAttribute('data-desired', String(Math.round(year.withdrawal / months)));
            if (year.short) {
                await expect(page.locator('#game-scene .game-smoke')).toBeVisible();
                await expect(page.locator('#game-status')).toContainText('short of the plan');
            } else {
                await expect(page.locator('#game-scene .game-smoke')).toBeHidden();
            }
        }
        const short = run.years.filter((y) => y.short);
        expect(run.years[run.failureYears - 1].short).toBe(true);
        expect(short.some((y) => y.spent < y.withdrawal - 1)).toBe(true);

        const last = run.years[run.years.length - 1];
        await expect(scene(page)).toHaveAttribute('data-state', 'arrived');
        await expect(page.locator('#game-ending')).toHaveAttribute('data-sign', 'arrived');
        await expect(page.locator('#game-ending')).toContainText(dollars(last.balance));
        await expect(page.locator('#game-ending')).toContainText(short.length === 1 ? 'in 1 year.' : `in ${short.length} years.`);
        await expect(page.locator('#game-scene .game-crash')).toBeHidden();
        await expect(page.locator('#game-scene .game-end-wall')).toHaveCount(0);
        await expect(page.locator('#game-next')).toBeDisabled();
    });

    test('nothing left and nothing coming in: the car meets a brick wall', async ({ plusPage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-income');
        await set(page, 'socialSecurityMonthlyAmount', '0');
        await set(page, 'arrivalAmount0', '0');
        await set(page, 'withdrawal', '30,000');
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);
        const wall = wallAt(run);
        expect(wall, 'with no income the money runs out for good').toBeGreaterThan(0);
        // The wall's year has no marker: the car never reaches it
        expect(await markers(page)).toEqual(marked(run));
        await expect(sign(page, 'marker')).toHaveCount(wall);
        await expect(page.locator('#game-scene .game-end-wall')).toHaveCount(1);

        for (let i = 0; i < wall; i++) {
            await page.locator('#game-next').click();
            await expect(scene(page)).toHaveAttribute('data-state', 'paused');
            await expect(page.locator('#game-scene .game-crash')).toBeHidden();
        }
        await page.locator('#game-next').click();
        await expect(scene(page)).toHaveAttribute('data-state', 'wall');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[wall].calendarYear));
        await expect(page.locator('#game-ending')).toHaveAttribute('data-sign', 'wall');
        await expect(page.locator('#game-ending')).toHaveText(
            fillIn('game.wall', { year: run.years[wall].calendarYear, age: run.years[wall].calendarYear - BIRTH_YEAR }));
        await expect(page.locator('#game-scene .game-crash')).toBeVisible();
        await expect(page.locator('#game-next')).toBeDisabled();
        await expect(page.locator('#game-charge')).toHaveAttribute('data-charge', '0');

        // Back a year: off the wall, and the ending goes
        await page.locator('#game-previous').click();
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        await expect(page.locator('#game-ending')).toBeHidden();
        await expect(page.locator('#game-scene .game-crash')).toBeHidden();
    });

    test('the progress bar moves the trip to any year, by pointer and by keyboard', async ({ plusPage: page }) => {
        await openRunner(page);
        await openGame(page);
        await expect(page.locator('#game-progress')).toBeDisabled();
        await runAndWait(page);
        const run = await expectedRun(page, MARKETS.p50);
        const progress = page.locator('#game-progress');
        await expect(progress).toBeEnabled();
        // Its English name is the page's own
        const name = await progress.getAttribute('aria-label');
        expect(name).toBeTruthy();
        await expect(progress).toHaveAccessibleName(name);

        // Forward to the tenth year, and the gauges are that year's
        await progress.fill('10');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[9].calendarYear));
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        await expect(page.locator('#game-charge')).toHaveAttribute('data-charge', String(Math.round((run.years[9].balance / run.start) * 100)));
        // A year at a time, the dot lands on a whole year
        await progress.fill('20.4');
        await expect(progress).toHaveValue('20');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[19].calendarYear));
        // Back
        await progress.fill('3');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[2].calendarYear));

        // The keyboard: a year each way, Home and End
        await progress.press('ArrowRight');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[3].calendarYear));
        await progress.press('ArrowLeft');
        await progress.press('ArrowLeft');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[1].calendarYear));
        await expect(progress).toBeFocused();
        await progress.press('End');
        await expect(scene(page)).toHaveAttribute('data-state', 'finished');
        await expect(page.locator('#game-ending')).toBeVisible();
        // Back from the ending clears it
        await progress.fill('5');
        await expect(page.locator('#game-ending')).toBeHidden();
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        await progress.press('Home');
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(progress).toHaveValue('0');

        // The bar follows the Next button, and Spanish names it
        await page.locator('#game-next').click();
        await expect(progress).toHaveValue('1');
        await setLanguage(page, 'es');
        await expect(progress).toHaveAccessibleName(text('es', 'game.progress'));
        await expect(progress).toHaveAttribute('aria-valuetext', fillIn('game.progress.value', { year: run.years[0].calendarYear, age: run.years[0].calendarYear - BIRTH_YEAR }, 'es'));
        await setLanguage(page, 'en');
    });

    test('each market button plays the run at its place in the summary\'s ranking', async ({ plusPage: page }) => {
        await openRunner(page);
        // Enough spending that some markets fall short and some last
        await set(page, 'withdrawal', '11,000');
        await set(page, 'iterations', '99');
        await runAndWait(page);
        await openGame(page);

        for (const [market, share] of Object.entries(MARKETS)) {
            const run = await expectedRun(page, share);
            await marketButton(page, market).click();
            await expect(marketButton(page, market)).toHaveAttribute('aria-checked', 'true');
            await expect(page.locator('#game-markets [aria-checked="true"]')).toHaveCount(1);
            await expect(scene(page)).toHaveAttribute('data-market', market);
            await expect(scene(page)).toHaveAttribute('data-state', 'parked');
            expect(await markers(page), market).toEqual(marked(run));
        }

        // The arrow keys move the choice, and a new run goes back to the 50th percentile
        await marketButton(page, 'best').press('ArrowLeft');
        await expect(marketButton(page, 'p90')).toHaveAttribute('aria-checked', 'true');
        await expect(marketButton(page, 'p90')).toBeFocused();
        await runAndWait(page);
        await expect(marketButton(page, 'p50')).toHaveAttribute('aria-checked', 'true');
        await expect(scene(page)).toHaveAttribute('data-market', 'p50');
    });

    test('a sign for each life phase and every event, in its year', async ({ plusPage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-employment');
        await set(page, 'employmentMonthlyGross', '9000');
        await set(page, 'employmentEndDate', '2031-06-30');
        await openTab(page, 'tab-phases');
        await set(page, 'slowGoAge', '72');
        const add = async (kind) => {
            await page.locator('#event-kind').selectOption(kind);
            await page.locator('#event-add').click();
        };
        await add('mortgage');
        await set(page, 'eventDate0', '2036-05-01');
        await set(page, 'eventChange0', '-500');
        await add('medicare');
        await add('other');
        await set(page, 'eventName2', 'New roof loan ends, at last');
        await set(page, 'eventDate2', '2040-03-01');
        await set(page, 'eventChange2', '-300');
        // Later-life care (#189) starts on the 85th birthday, in 2054
        await add('care');
        await runAndWait(page);
        await openGame(page);
        await marketButton(page, 'best').click();

        const placed = await page.locator('#game-scene :is([data-sign="phase"], [data-sign="event"])').evaluateAll((nodes) => nodes.map((n) => (
            `${n.dataset.year} ${n.dataset.sign} ${n.dataset.key ?? n.dataset.kind}`)));
        // Born July 7, 1969: working to 2031, slow-go from 72 (2042), later-life care from 85 (2055), Medicare at 65 (2034)
        expect(placed).toEqual([
            '2027 phase working', '2032 phase goGo', '2034 event medicare', '2036 event mortgage', '2040 event other',
            '2042 phase slowGo', '2054 event care', '2055 phase laterLife',
        ]);
        await expect(page.locator('#game-scene [data-kind="care"]')).toContainText(text('en', 'phases.kind.care'));
        await expect(page.locator('#game-scene [data-sign="phase"][data-key="goGo"]')).toContainText(text('en', 'game.phase.goGo'));
        await expect(page.locator('#game-scene [data-kind="mortgage"]')).toContainText(text('en', 'phases.kind.mortgage'));
        // A long name is shortened on the sign and whole in its title
        const own = page.locator('#game-scene [data-kind="other"]');
        await expect(own.locator('title')).toHaveText('New roof loan ends, at last');
        expect((await own.evaluate((n) => n.firstChild.textContent)).endsWith('…')).toBe(true);
    });

    test('Free: three years of the typical market, then the Plus sign', async ({ freePage: page }) => {
        await openRunner(page);
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);

        for (const market of ['worst', 'p10', 'p90', 'best']) await expect(marketButton(page, market)).toBeDisabled();
        await expect(marketButton(page, 'p50')).toBeEnabled();
        await expect(marketButton(page, 'p50')).toHaveAttribute('aria-checked', 'true');
        expect(await markers(page)).toEqual(run.years.slice(0, 3).map((y) => [y.calendarYear, Math.round(y.withdrawal)]));
        // The returns signs are there without figures, and a Free visitor's results hold none
        await expect(sign(page, 'returns')).toHaveCount(3);
        await expect(sign(page, 'returns').first()).toHaveAttribute('data-stocks', '–');
        expect(await page.evaluate(() => view.output.result.runs.some((r) => r.years.some((y) => 'stockReturn' in y)))).toBe(false); // eslint-disable-line no-undef
        await expect(sign(page, 'event')).toHaveCount(0);
        await expect(sign(page, 'phase')).toHaveCount(1);

        for (let i = 0; i < 3; i++) {
            await expect(page.locator('#game-ending')).toBeHidden();
            await page.locator('#game-next').click();
        }
        await expect(scene(page)).toHaveAttribute('data-state', 'preview-end');
        await expect(scene(page)).toHaveAttribute('data-year', String(run.years[2].calendarYear));
        await expect(page.locator('#game-next')).toBeDisabled();
        const offer = page.locator('#game-ending[data-sign="plus"] a');
        await expect(offer).toHaveText(fillIn('game.plus', { tier: 'Plus' }));
        await expect(offer).toHaveAttribute('href', /^\/billing\/subscribe\?tier=plus&return=/);
        await expect(offer).toHaveAttribute('target', '_blank');

        // A code entered in another tab unlocks the Game tab in place; the returns come with the next run
        const unlocked = await page.context().request.post('/api/tier-access', { data: { tier: 'Plus', code: process.env.E2E_PLUS_CODE } });
        expect(unlocked.ok()).toBe(true);
        await page.evaluate(() => window.Paywall.refresh());
        for (const market of ['worst', 'p10', 'p90', 'best']) await expect(marketButton(page, market)).toBeEnabled();
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(sign(page, 'marker')).toHaveCount(marked(run).length);
        await expect(sign(page, 'returns')).toHaveCount(0);
        await runAndWait(page);
        await expect(sign(page, 'returns').first()).toHaveAttribute('data-stocks', /^[+-]\d+\.\d%$/);
    });

    test('Free: a shortfall inside the preview drives on to the Plus sign', async ({ freePage: page }) => {
        await openRunner(page);
        await set(page, 'withdrawal', '90,000');
        await runAndWait(page);
        await openGame(page);
        const run = await expectedRun(page, MARKETS.p50);
        expect(run.failureYears, 'at this spending the money is gone within three years').toBeLessThanOrEqual(3);
        // Social Security is still to come, so there's no wall: three years, with the ages on their markers
        expect(await markers(page)).toEqual(marked(run).slice(0, 3));
        await expect(sign(page, 'marker').first().locator('text').first())
            .toHaveText(fillIn('game.marker.year', { year: run.years[0].calendarYear, age: run.years[0].calendarYear - BIRTH_YEAR }));

        for (const year of run.years.slice(0, 3)) {
            await page.locator('#game-next').click();
            await expect(scene(page), String(year.calendarYear)).toHaveAttribute('data-rough', String(year.short));
        }
        expect(run.years[2].short).toBe(true);
        await expect(scene(page)).toHaveAttribute('data-state', 'preview-end');
        await expect(page.locator('#game-ending')).toHaveAttribute('data-sign', 'plus');
    });

    test('Spanish and dark mode keep the trip where it is', async ({ plusPage: page }) => {
        await openRunner(page);
        await runAndWait(page);
        await openGame(page);
        for (let i = 0; i < 4; i++) await page.locator('#game-next').click();
        const year = await scene(page).getAttribute('data-year');
        const firstMarker = sign(page, 'marker').first().locator('text').nth(1);
        const spent = (lang) => new RegExp(`^${fillIn('game.spent', { amount: '\\$[\\d,]+' }, lang)}$`);
        await expect(firstMarker).toHaveText(spent('en'));
        const firstYear = sign(page, 'marker').first().locator('text').first();
        await expect(firstYear).toHaveText('2027 (58 yrs old)');

        await setLanguage(page, 'es');
        await expect(scene(page)).toHaveAttribute('data-year', year);
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
        await expect(firstMarker).toHaveText(spent('es'));
        await expect(firstYear).toHaveText(fillIn('game.marker.year', { year: '2027', age: '58' }, 'es'));
        await expect(page.locator('#tab-game span').first()).toHaveText(text('es', 'game.tab.game'));
        await expect(marketButton(page, 'worst')).toHaveText(text('es', 'game.market.worst'));
        await expect(page.locator('#game-next')).toHaveText(text('es', 'game.next'));

        await setTheme(page, 'dark');
        await expect(scene(page)).toHaveAttribute('data-year', year);
        await setLanguage(page, 'en');
    });

    test('Hide chart hides both tabs, and Show chart brings back the one that was showing', async ({ plusPage: page }) => {
        await openRunner(page);
        await runAndWait(page);
        await openGame(page);
        await page.locator('#game-next').click();
        await page.locator('#chart-toggle').click();
        await expect(page.locator('#chart-tile')).toBeHidden();
        await page.locator('#chart-toggle').click();
        await expect(page.locator('#panel-game')).toBeVisible();
        await expect(page.locator('#game-scene svg')).toBeVisible();
        await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    });
});

// At a phone's width the tiles stack. The Game tab stays inside its tile and makes the page no wider than it was (the
// Scenario runner already scrolls sideways there: the bar above the inputs is wider than a phone)
test('at a phone\'s width the scene, gauges and controls stay inside the tile', async ({ plusPage: page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openRunner(page);
    await runAndWait(page);
    const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
    const before = await pageWidth();
    await openGame(page);
    await page.locator('#game-next').click();
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');

    expect(await pageWidth(), 'the Game tab makes the page no wider').toBeLessThanOrEqual(before);
    const tile = await page.locator('#chart-tile').boundingBox();
    for (const id of ['game-markets', 'game-scene', 'game-gauges', 'game-previous', 'game-next']) {
        const box = await page.locator(`#${id}`).boundingBox();
        expect(box.x, id).toBeGreaterThanOrEqual(tile.x);
        expect(box.x + box.width, id).toBeLessThanOrEqual(tile.x + tile.width);
    }
    await scene(page).scrollIntoViewIfNeeded();
});

test('a short plan drives to its finish; Pause, Play, Replay and the speed work, by keyboard too', async ({ plusPage: page }) => {
    await openRunner(page);
    // Through age 61: four years of road
    await set(page, 'planThroughAge', '61');
    await openTab(page, 'tab-income');
    await set(page, 'arrivalAmount0', '0');
    await set(page, 'withdrawal', '3,000');
    await runAndWait(page);
    await openGame(page);
    const play = page.locator('#game-play');
    const speed = page.locator('#game-speed');
    await expect(page.locator('#game-next')).toBeHidden();
    await expect(play).toHaveText(text('en', 'game.play'));
    // A trip never starts by itself
    await expect(scene(page)).toHaveAttribute('data-state', 'parked');

    // The trip opens at half speed; the button goes round 0.5, 1, 2, 4
    await expect(speed).toHaveText(fillIn('game.speed', { times: '0.5' }));
    for (const times of ['1', '2', '4', '0.5', '1']) {
        await speed.click();
        await expect(speed).toHaveText(fillIn('game.speed', { times }));
    }
    await speed.press('Enter');
    await speed.press('Enter');
    await expect(speed).toHaveText(fillIn('game.speed', { times: '4' }));
    await play.press('Enter');
    await expect(play).toHaveText(text('en', 'game.pause'));
    await play.press('Enter');
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    await expect(play).toHaveText(text('en', 'game.play'));

    await play.click();
    await expect(scene(page)).toHaveAttribute('data-state', 'finished', { timeout: 20_000 });
    await expect(page.locator('#game-ending')).toHaveAttribute('data-sign', 'finish');
    await expect(play).toHaveText(text('en', 'game.replay'));

    // The progress bar: holding its dot pauses a playing trip, and letting go plays on from where it was put. Replay
    // starts from the first year again.
    const progress = page.locator('#game-progress');
    await speed.click();
    await expect(speed).toHaveText(fillIn('game.speed', { times: '0.5' }));
    await play.click();
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    await expect(page.locator('#game-ending')).toBeHidden();
    await progress.dispatchEvent('pointerdown');
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    await progress.fill('2.5');
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    await expect(scene(page)).toHaveAttribute('data-year', '2029');
    // Paused, it stays paused wherever the dot goes, a part of a year included
    await play.click();
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    await progress.dispatchEvent('pointerdown');
    await progress.fill('1.25');
    await expect(scene(page)).toHaveAttribute('data-state', 'paused');
    await expect(progress).toHaveValue('1.25');
    await expect(scene(page)).toHaveAttribute('data-year', '2028');
    await progress.fill(String(Number(await progress.getAttribute('max'))));
    await expect(scene(page)).toHaveAttribute('data-state', 'finished');
    await speed.click();
    await speed.click();
    await speed.click();

    // Replay starts from the first year again; another market starts its own trip
    await play.click();
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    await expect(page.locator('#game-ending')).toBeHidden();
    await marketButton(page, 'best').click();
    await expect(scene(page)).toHaveAttribute('data-market', 'best');
    await expect(scene(page)).toHaveAttribute('data-state', /driving|finished/);
    // Hide chart stops a trip in progress
    await page.locator('#chart-toggle').click();
    await expect(scene(page)).toHaveAttribute('data-state', /paused|finished/);
});
