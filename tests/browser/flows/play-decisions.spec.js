// Play the game (#190; specs/036-play-the-game), pull request C: decisions made while driving. A visitor with the game
// can spend less or more, stop or go back to work, start Social Security and buy an annuity, each in the year the car
// is in and each changing the plan from the next January 1. The page posts the decisions to /api/game/drive, which
// replays the same market; what the road then shows is compared with that answer, and the years already driven must
// stay as they were. Every test asks for reduced motion, so the trip moves a year at a time and nothing waits on the
// clock. A visitor without the game gets no controls and makes no such request.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { setLanguage } from '../support/pages.js';

const example = () => JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-3-runner.json', import.meta.url), 'utf8'));
const main = (page) => page.locator('main#play');
const scene = (page) => page.locator('#road-scene');
const next = (page) => page.locator('#road-next');
const offer = (page, kind) => page.locator(`#road-offers [data-offer="${kind}"]`);
const sign = (page, kind, year) => page.locator(`#road-scene [data-sign="${kind}"][data-year="${year}"]`);
const decisionNote = (page) => page.locator('#road-decision-note');
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
const dollars = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Math.round(value));
const isDrive = (r) => new URL(r.url()).pathname === '/api/game/drive' && r.request().method() === 'POST';
const allYears = (run) => [...run.years, ...(run.laterYears ?? [])];
const yearOf = (run, calendarYear) => allYears(run).find((year) => year.calendarYear === calendarYear);

// A plan with its balances, its spending and Social Security at 69: no money arriving, no annuity, no events, and a job
// only when asked for. Born in July 1962, so 64 when the plan starts in January 2027.
function plan({ birthdate = '1962-07-07', socialSecurityStart = '2031-07-07', job = null } = {}) {
    const file = example();
    const { shared, runner } = file.inputs;
    Object.assign(shared, { birthdate, planThroughAge: '95', events: [] });
    shared.moneyArriving = [{ amount: '0', years: '10', kind: 'afterTax' }];
    shared.job = job ?? { monthlyPay: '0', startDate: '', lastDay: '' };
    runner.monthlySpending = '5000';
    runner.socialSecurity = { startDate: socialSecurityStart, monthlyAmount: '2500' };
    runner.annuities = [];
    return file;
}

// Uploads a plan and waits for the road and for the market's first replay, which brings each year's offers
async function drive(page, file) {
    await page.goto('/play.html');
    await expect(page.locator('#play-upload')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
    const ran = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
    const replayed = page.waitForResponse(isDrive);
    await page.locator('#play-file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    const response = await ran;
    const first = await replayed;
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    await expect(page.locator('#road-cockpit')).toHaveAttribute('aria-busy', 'false');
    return { request: response.request().postDataJSON(), data: await response.json(), posted: first.request().postDataJSON(), answer: await first.json() };
}

// Does something that makes a decision; gives the request posted and the answer, once the page has drawn it
async function decided(page, action) {
    const replayed = page.waitForResponse(isDrive);
    await action();
    const response = await replayed;
    await expect(page.locator('#road-cockpit')).toHaveAttribute('aria-busy', 'false');
    return { posted: response.request().postDataJSON(), answer: await response.json() };
}

// Where a speedometer's needle or mark points: -90 at 0 dollars, 0 straight up, 90 at the maximum or more
const angle = async (page, id) => Number(/rotate\((-?[\d.]+) /.exec(await page.locator(`#${id}`).getAttribute('transform'))[1]) + 0;
const DIAL_PARTS = ['road-today-needle', 'road-today-mark', 'road-needle', 'road-desired-mark'];
const angles = async (page) => Promise.all(DIAL_PARTS.map((id) => angle(page, id)));

async function goToYear(page, calendarYear) {
    for (let n = 0; n < 80 && (await scene(page).getAttribute('data-year')) !== String(calendarYear); n++) await next(page).click();
    await expect(scene(page)).toHaveAttribute('data-year', String(calendarYear));
}

async function toTheEnd(page) {
    for (let n = 0; n < 80 && !(await next(page).isDisabled()); n++) await next(page).click();
    await expect(page.locator('#road-ending')).toBeVisible();
}

test.describe('with the game', () => {
    test.beforeEach(async ({ plusPage }) => {
        await plusPage.emulateMedia({ reducedMotion: 'reduce' });
    });

    test('the first replay has no decisions and is the run /api/run gave', async ({ plusPage: page }) => {
        const { request, data, posted, answer } = await drive(page, plan());
        expect(posted.plan).toEqual(request);
        expect(posted.decisions).toEqual([]);
        expect(posted.market.withdrawalStrategy).toBe(data.output.withdrawalStrategy);
        expect(posted.market.years).toHaveLength(allYears(answer.run).length);
        const same = data.output.result.runs.find((run) => run.endingBalance === answer.run.endingBalance);
        expect(same, 'the replay is one of the runs').toBeTruthy();
        expect(answer.run.years).toEqual(same.years);
        expect(answer.leftOut).toEqual([]);
        expect(answer.desiredMonthly).toBe(5000);
        // Nothing decided: no Start over, no note
        await expect(page.locator('#road-start-over')).toBeHidden();
        await expect(decisionNote(page)).toBeEmpty();

        // Without a job there are no ramps; driving past every exit asks for nothing and changes nothing
        const replays = [];
        page.on('request', (r) => { if (isDrive({ url: () => r.url(), request: () => r })) replays.push(r); });
        for (const kind of ['stopWork', 'keepWorking', 'returnToWork']) await expect(offer(page, kind)).toHaveCount(0);
        await expect(page.locator('#road-scene [data-sign="off-ramp"], #road-scene [data-sign="on-ramp"], #road-scene [data-sign="keep-working"]')).toHaveCount(0);
        await toTheEnd(page);
        expect(replays).toHaveLength(0);
        await expect(page.locator('#road-decided')).toBeHidden();
        await expect(page.locator('#road-ending-start-over')).toBeHidden();
        await expect(page.locator('#road-ending-text')).toContainText(dollars(same.endingBalance));
    });

    test('spending more changes the plan from next January, and the years driven stay as they were', async ({ plusPage: page }) => {
        const first = await drive(page, plan());
        await expect(page.locator('#road-spend-change')).toBeVisible();
        await expect(page.locator('#road-desired')).toHaveAttribute('data-monthly', '5000');
        // Between − and +: the amount, and nothing else
        await expect(page.locator('#road-desired')).toHaveText(fillIn('play.spend.desired', { amount: '$5,000' }));
        expect(text('en', 'play.spend.desired')).not.toContain('{year}');
        expect(text('es', 'play.spend.desired')).not.toContain('{year}');
        await expect(page.locator('#road-spend-less')).toBeEnabled();
        await next(page).click();
        const spentBefore = await page.locator('#road-spend').getAttribute('data-spent');

        await decided(page, () => page.locator('#road-spend-more').click());
        const { posted, answer } = await decided(page, () => page.locator('#road-spend-more').click());
        // A year's changes are one decision
        expect(posted.decisions).toEqual([{ year: 2027, kind: 'spend', monthlyChange: 200, name: text('en', 'play.spend.eventName') }]);
        expect(answer.desiredMonthly).toBe(5200);
        await expect(page.locator('#road-desired')).toHaveAttribute('data-monthly', '5200');
        await expect(page.locator('#road-desired')).toHaveText(fillIn('play.spend.desired', { amount: '$5,200' }));
        await expect(decisionNote(page)).toHaveText(fillIn('play.decision.spendNow', { year: '2028', amount: '$5,200' }));
        // 2027 is as it was
        expect(yearOf(answer.run, 2027)).toEqual(yearOf(first.answer.run, 2027));
        await expect(page.locator('#road-spend')).toHaveAttribute('data-spent', spentBefore);
        await expect(scene(page)).toHaveAttribute('data-year', '2027');

        // 2028 spends the new amount, and carries the change's sign
        await goToYear(page, 2028);
        const year = yearOf(answer.run, 2028);
        expect(year.withdrawal).toBeGreaterThan(yearOf(first.answer.run, 2028).withdrawal);
        await expect(page.locator('#road-spend')).toHaveAttribute('data-desired', String(Math.round(year.withdrawal / 12)));
        await expect(page.locator('#road-scene [data-sign="event"][data-year="2028"]')).toHaveCount(1);

        // Spending less, twice, in 2028: back to where it started, then below
        await decided(page, () => page.locator('#road-spend-less').click());
        await decided(page, () => page.locator('#road-spend-less').click());
        const less = await decided(page, () => page.locator('#road-spend-less').click());
        expect(less.posted.decisions.map((each) => [each.year, each.monthlyChange])).toEqual([[2027, 200], [2028, -300]]);
        expect(less.answer.desiredMonthly).toBe(4900);

        // The trip's end lists the decisions beside the plan as set up
        await toTheEnd(page);
        const items = page.locator('#road-decisions li');
        await expect(items).toHaveCount(2);
        await expect(items.nth(0)).toHaveText(fillIn('play.decision.spendMore', { year: '2028', amount: '$200' }));
        await expect(items.nth(1)).toHaveText(fillIn('play.decision.spendLess', { year: '2029', amount: '$300' }));
        await expect(page.locator('#road-as-set-up')).not.toBeEmpty();
        await expect(page.locator('#road-left-out')).toBeHidden();

        // Save and Open in the Scenario runner hold the plan as driven
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#road-save').click()]);
        const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
        expect(saved.inputs.shared.events).toEqual([
            { kind: 'other', name: text('en', 'play.spend.eventName'), date: '2028-01-01', monthlyChange: '200', futureDollars: false },
            { kind: 'other', name: text('en', 'play.spend.eventName'), date: '2029-01-01', monthlyChange: '-300', futureDollars: false },
        ]);
        const href = await page.locator('#road-open-runner').getAttribute('href');
        const decoded = await page.evaluate((hash) => window.ScenarioLink.decode(`#${hash}`), href.split('#')[1]);
        expect(decoded.spendingEvents.map((event) => [event.date, event.monthlyChange])).toEqual([['2028-01-01', 200], ['2029-01-01', -300]]);

        // Years before the last decision are only watched again
        await page.locator('#road-again').click();
        await expect(scene(page)).toHaveAttribute('data-year', '2027');
        await expect(page.locator('#road-spend-change')).toBeHidden();
        await expect(decisionNote(page)).toHaveText(fillIn('play.rewatch', { year: '2028' }));
        await goToYear(page, 2028);
        await expect(page.locator('#road-spend-change')).toBeVisible();

        // Another market would clear them: asked first
        page.once('dialog', (dialog) => dialog.dismiss());
        await page.locator('#road-markets [data-market="p90"]').click();
        await expect(page.locator('#road-markets [data-market="p50"]')).toHaveAttribute('aria-checked', 'true');
        await expect(page.locator('#road-start-over')).toBeVisible();

        // Start over: the same market as set up
        page.once('dialog', (dialog) => {
            expect(dialog.message()).toBe(text('en', 'play.startOver.ask'));
            dialog.accept();
        });
        const again = await decided(page, () => page.locator('#road-start-over').click());
        expect(again.posted.decisions).toEqual([]);
        await expect(page.locator('#road-start-over')).toBeHidden();
        await expect(scene(page)).toHaveAttribute('data-state', 'parked');
        await expect(page.locator('#road-desired')).toHaveAttribute('data-monthly', '5000');
    });

    // #197: the scales never move, so spending less is never further right and spending more never further left, on
    // either speedometer, in the year of the press and in the years after it
    test('minus moves both speedometers left and plus moves them right; their scales stay put', async ({ plusPage: page }) => {
        const first = await drive(page, plan());
        const scale = async () => [
            await page.locator('#road-spend-today').getAttribute('data-max'), await page.locator('#road-spend').getAttribute('data-max'),
            await page.locator('#road-today-max').textContent(), await page.locator('#road-future-max').textContent(),
        ];
        // Where the plan as set up puts the future-dollars mark in a year
        const asSetUp = (calendarYear) => -90 + 180 * Math.min(1, yearOf(first.answer.run, calendarYear).withdrawal / 12 / 20000);
        await next(page).click();
        expect(await scale()).toEqual(['10000', '20000', '10K', '20K']);
        const start = await angles(page);
        expect(start[1]).toBe(0);

        // Less, three times: nothing moves right now, and next year both marks are left of where they were
        for (let n = 0; n < 3; n++) {
            await decided(page, () => page.locator('#road-spend-less').click());
            (await angles(page)).forEach((now, part) => expect(now, DIAL_PARTS[part]).toBeLessThanOrEqual(start[part]));
        }
        expect(await scale()).toEqual(['10000', '20000', '10K', '20K']);
        await goToYear(page, 2028);
        const less = await angles(page);
        expect(less[1]).toBeLessThan(start[1]);
        expect(less[1]).toBeCloseTo(-90 + 180 * 4700 / 10000, 1);
        expect(less[3]).toBeLessThan(asSetUp(2028));
        await expect(page.locator('#road-spend-today')).toHaveAttribute('data-desired', '4700');

        // More, eight times: nothing moves left now, and next year both marks are right of where they were
        for (let n = 0; n < 8; n++) {
            await decided(page, () => page.locator('#road-spend-more').click());
            (await angles(page)).forEach((now, part) => expect(now, DIAL_PARTS[part]).toBeGreaterThanOrEqual(less[part]));
        }
        await goToYear(page, 2029);
        const more = await angles(page);
        expect(more[1]).toBeGreaterThan(start[1]);
        expect(more[1]).toBeCloseTo(-90 + 180 * 5500 / 10000, 1);
        expect(more[3]).toBeGreaterThan(asSetUp(2029));
        expect(await scale()).toEqual(['10000', '20000', '10K', '20K']);

        // The same scales at the trip's last year
        await toTheEnd(page);
        expect(await scale()).toEqual(['10000', '20000', '10K', '20K']);
    });

    // Medicare, a mortgage paid off and the like change what a year plans to spend: the amount between − and + says the
    // same as the speedometer above it in every year, and a press adds to that
    test('the amount between minus and plus includes the plan\'s spending events', async ({ plusPage: page }) => {
        const file = plan();
        file.inputs.shared.events = [
            { kind: 'medicare', premium: '1100', costs: '450', futureDollars: false },
            { kind: 'mortgage', date: '2029-06-01', monthlyChange: '-1800', futureDollars: true },
        ];
        await drive(page, file);
        const between = page.locator('#road-desired');
        const dial = page.locator('#road-spend-today');
        const seen = [];
        for (let year = 2027; year <= 2031; year++) {
            await goToYear(page, year);
            const desired = await dial.getAttribute('data-desired');
            seen.push(Number(desired));
            await expect(between).toHaveAttribute('data-monthly', desired);
            await expect(between).toHaveText(fillIn('play.spend.desired', { amount: dollars(Number(desired)) }));
        }
        // 2028 has Medicare alone for the whole year; the mortgage takes more off from 2029
        expect(seen[1]).toBe(4350);
        expect(seen[2]).toBeLessThan(seen[1]);
        expect(seen[3]).toBeLessThan(seen[2]);

        // A press shows at once, on top of the events, and the speedometer has it next year
        await decided(page, () => page.locator('#road-spend-less').click());
        await expect(between).toHaveAttribute('data-monthly', String(seen[4] - 100));
        await expect(dial).toHaveAttribute('data-desired', String(seen[4]));
        await goToYear(page, 2032);
        const after = await dial.getAttribute('data-desired');
        await expect(between).toHaveAttribute('data-monthly', after);
        expect(Number(after)).toBeLessThan(seen[4]);
    });

    test('the off-ramp stops work at the year\'s end, and the on-ramp goes back to it', async ({ plusPage: page }) => {
        const job = { monthlyPay: '6000', startDate: '2027-01-01', lastDay: '2030-06-30' };
        const first = await drive(page, plan({ birthdate: '1969-07-07', socialSecurityStart: '2036-07-07', job }));
        await expect(sign(page, 'off-ramp', 2027)).toHaveCount(1);
        // The off-ramp names the last day the plan itself has
        await expect(offer(page, 'stopWork')).toHaveText(fillIn('play.offer.stopWork', { year: '2027', date: 'June 30, 2030' }));
        await setLanguage(page, 'es');
        await expect(offer(page, 'stopWork')).toHaveText(fillIn('play.offer.stopWork', { year: '2027', date: '30 de junio de 2030' }, 'es'));
        await setLanguage(page, 'en');
        // The go-go years start after the planned last day
        await expect(page.locator('#road-scene [data-sign="phase"][data-key="goGo"]')).toHaveAttribute('data-year', '2031');
        expect(yearOf(first.answer.run, 2028).wageIncome).toBeGreaterThan(0);

        const stopped = await decided(page, () => offer(page, 'stopWork').click());
        expect(stopped.posted.decisions).toEqual([{ year: 2027, kind: 'stopWork' }]);
        expect(stopped.answer.planAsDriven.employment.endDate).toBe('2027-12-31');
        expect(yearOf(stopped.answer.run, 2027)).toEqual(yearOf(first.answer.run, 2027));
        expect(yearOf(stopped.answer.run, 2028).wageIncome).toBe(0);
        await expect(decisionNote(page)).toHaveText(fillIn('play.decision.stopWork', { year: '2027' }));
        // The phases follow the plan as driven
        await expect(page.locator('#road-scene [data-sign="phase"][data-key="goGo"]')).toHaveAttribute('data-year', '2028');
        // One work decision a year
        await expect(offer(page, 'stopWork')).toHaveCount(0);
        await expect(sign(page, 'off-ramp', 2027)).toHaveCount(0);

        // In 2028, not working: the on-ramp
        await goToYear(page, 2028);
        await expect(sign(page, 'on-ramp', 2028)).toHaveCount(1);
        const back = await decided(page, () => offer(page, 'returnToWork').click());
        expect(back.posted.decisions).toEqual([{ year: 2027, kind: 'stopWork' }, { year: 2028, kind: 'returnToWork' }]);
        expect(yearOf(back.answer.run, 2028).wageIncome).toBe(0);
        expect(yearOf(back.answer.run, 2029).wageIncome).toBeGreaterThan(0);
        // The planner has one job with one last day: said at the trip's end
        expect(back.answer.leftOut).toEqual(['returnToWork']);
        await goToYear(page, 2029);
        await expect(page.locator('#road-recharge')).toContainText(text('en', 'game.source.pay'));
        await expect(offer(page, 'stopWork')).toBeVisible();

        await toTheEnd(page);
        await expect(page.locator('#road-decisions li')).toHaveText([
            fillIn('play.decision.stopWork', { year: '2027' }), fillIn('play.decision.returnToWork', { year: '2029' }),
        ]);
        await expect(page.locator('#road-left-out')).toHaveText(text('en', 'play.leftOut.returnToWork'));
    });

    test('in the year the job ends, keeping on works past its last day', async ({ plusPage: page }) => {
        const job = { monthlyPay: '6000', startDate: '2027-01-01', lastDay: '2030-06-30' };
        const first = await drive(page, plan({ birthdate: '1969-07-07', socialSecurityStart: '2036-07-07', job }));
        expect(yearOf(first.answer.run, 2031).wageIncome).toBe(0);
        await goToYear(page, 2030);
        await expect(offer(page, 'stopWork')).toHaveCount(0);
        await expect(sign(page, 'keep-working', 2030)).toHaveCount(1);
        const kept = await decided(page, () => offer(page, 'keepWorking').click());
        expect(kept.posted.decisions).toEqual([{ year: 2030, kind: 'keepWorking' }]);
        expect(yearOf(kept.answer.run, 2030)).toEqual(yearOf(first.answer.run, 2030));
        expect(yearOf(kept.answer.run, 2031).wageIncome).toBeGreaterThan(0);
        await expect(decisionNote(page)).toHaveText(fillIn('play.decision.keepWorking', { year: '2030' }));
    });

    test('the Social Security turn starts the benefit next January at the amount for that age', async ({ plusPage: page }) => {
        const first = await drive(page, plan());
        const offered = first.answer.offers.find((each) => each.year === 2027).claim;
        expect(offered).toMatchObject({ start: '2028-01-01', age: 65, plannedStart: '2031-07-07', working: false });
        expect(offered.monthly).toBeLessThan(2500);
        expect(offered.waitMonthly).toBeGreaterThan(offered.monthly);
        expect(yearOf(first.answer.run, 2028).socialSecurityIncome).toBe(0);

        const turn = sign(page, 'turn', 2027);
        await expect(turn).toHaveCount(1);
        await expect(turn).toHaveAttribute('data-monthly', String(offered.monthly));
        await expect(offer(page, 'claim')).toHaveText(fillIn('play.offer.claim', { amount: dollars(offered.monthly), year: '2028', age: '65' }));
        await expect(page.locator('#road-turn-note')).toContainText(dollars(offered.waitMonthly));

        const claimed = await decided(page, () => offer(page, 'claim').click());
        expect(claimed.posted.decisions).toEqual([{ year: 2027, kind: 'claim' }]);
        expect(claimed.answer.planAsDriven).toMatchObject({ socialSecurityStartDate: '2028-01-01', socialSecurityMonthlyAmount: offered.monthly });
        expect(yearOf(claimed.answer.run, 2027)).toEqual(yearOf(first.answer.run, 2027));
        expect(yearOf(claimed.answer.run, 2028).socialSecurityMonths).toBe(12);
        await expect(decisionNote(page)).toHaveText(fillIn('play.decision.claim', { year: '2028', amount: dollars(offered.monthly) }));
        // Taken once
        await expect(offer(page, 'claim')).toHaveCount(0);
        await expect(page.locator('#road-scene [data-sign="turn"]')).toHaveCount(0);

        await goToYear(page, 2028);
        await expect(page.locator('#road-recharge')).toContainText(text('en', 'game.source.socialSecurity'));
        await expect(offer(page, 'claim')).toHaveCount(0);
    });

    test('the turn says when the plan itself takes it, warns while working before 67, and is gone once the plan has claimed', async ({ plusPage: page }) => {
        // Born July 1969, working to the end of 2034, the plan claiming in July 2036: the turn opens in 2031 (62 the next January)
        const job = { monthlyPay: '6000', startDate: '2027-01-01', lastDay: '2034-12-31' };
        const first = await drive(page, plan({ birthdate: '1969-07-07', socialSecurityStart: '2036-07-07', job }));
        expect(first.answer.offers.find((each) => each.year === 2030).claim).toBeNull();
        expect(first.answer.claimOffers.map((each) => each.age)).toEqual([62, 63, 64, 65, 66, 67, 68, 69, 70]);
        await goToYear(page, 2030);
        await expect(offer(page, 'claim')).toHaveCount(0);
        await goToYear(page, 2031);
        const early = first.answer.offers.find((each) => each.year === 2031).claim;
        expect(early).toMatchObject({ start: '2032-01-01', age: 62, working: true });
        await expect(offer(page, 'claim')).toBeVisible();
        await expect(page.locator('#road-turn-note')).toContainText(text('en', 'play.turn.working'));
        await expect(page.locator('#road-turn-note')).toContainText(fillIn('play.turn.wait', { amount: dollars(early.waitMonthly), date: 'January 1, 2033' }));

        // Not working any more in 2035, and next year the plan's own claim comes before another turn would
        await goToYear(page, 2035);
        const late = first.answer.offers.find((each) => each.year === 2035).claim;
        expect(late).toMatchObject({ working: false, waitStart: '2036-07-07', plannedStart: '2036-07-07', waitMonthly: 2500 });
        await expect(page.locator('#road-turn-note')).toHaveText(fillIn('play.turn.planned', { amount: '$2,500', date: 'July 7, 2036' }));
        // Once the plan has claimed there is no turn
        expect(first.answer.offers.find((each) => each.year === 2036).claim).toBeNull();
        await goToYear(page, 2036);
        await expect(offer(page, 'claim')).toHaveCount(0);
        await expect(sign(page, 'turn', 2036)).toHaveCount(0);
    });

    test('the annuity station prices a purchase, waits while it is open, and buys it for next January', async ({ plusPage: page }) => {
        const first = await drive(page, plan());
        const station = page.locator('#station');
        await expect(sign(page, 'station', 2027)).toHaveCount(1);
        await expect(station).toBeHidden();

        // Pulling in and leaving buys nothing
        const replays = [];
        page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/game/drive') replays.push(r); });
        const priced = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/spia-rate');
        await offer(page, 'annuity').click();
        await expect(station).toBeVisible();
        await expect(scene(page)).toHaveAttribute('data-state', 'station');
        const rate = await (await priced).json();
        await expect(page.locator('#station-rate')).toHaveText(fillIn('play.station.rate', { amount: dollars(rate.monthlyPer100k) }));
        await expect(page.locator('#station-payment')).toHaveAttribute('data-payment', String(Math.round(rate.monthlyPer100k)));
        const held = yearOf(first.answer.run, 2027);
        await expect(page.locator('#station-holds')).toContainText(dollars(held.taxableBalance));
        await page.locator('#station-leave').click();
        await expect(station).toBeHidden();
        await expect(scene(page)).not.toHaveAttribute('data-state', 'station');
        expect(replays).toHaveLength(0);

        // Too little can't be bought
        await offer(page, 'annuity').click();
        await page.locator('#station-amount').fill('5000');
        await expect(page.locator('#station-payment')).toHaveText(text('en', 'play.station.amountRange'));
        await expect(page.locator('#station-buy')).toBeDisabled();

        // Nor more than the chosen money this market leaves
        await page.locator('#station-amount').fill(String(Math.ceil(held.taxableBalance / 10000) * 10000 + 10000));
        await expect(page.locator('#station-payment')).toHaveText(fillIn('play.station.amountMax', { amount: dollars(held.taxableBalance), year: '2027' }));
        await expect(page.locator('#station-buy')).toBeDisabled();

        // $200,000 of Tax Deferred money, with rising payments (64 when the plan starts: past 59½)
        await page.locator('#station-amount').fill('200000');
        await page.locator('#station-cola').check();
        await expect(page.locator('#station-cola-rule')).toBeHidden();
        const payment = Math.round(rate.monthlyPer100k * 2 * 0.9);
        await expect(page.locator('#station-payment')).toHaveAttribute('data-payment', String(payment));
        const bought = await decided(page, () => page.locator('#station-buy').click());
        await expect(station).toBeHidden();
        expect(bought.posted.decisions).toEqual([{ year: 2027, kind: 'annuity', amount: 200000, paidWith: 'taxDeferred', cola: true }]);
        expect(bought.answer.planAsDriven.annuities).toMatchObject([
            { monthlyAmount: payment, investment: 200000, type: 'spia', cola: true, paidWith: 'taxDeferred', purchaseDate: '2028-01-01' },
        ]);
        expect(yearOf(bought.answer.run, 2028).annuityIncome).toBeGreaterThan(0);
        expect(yearOf(bought.answer.run, 2027).balance).toBe(yearOf(first.answer.run, 2027).balance);
        await expect(decisionNote(page)).toHaveText(fillIn('play.decision.annuityCola', {
            year: '2028', amount: '$200,000', money: text('en', 'optimal.annuity.paidWith.taxDeferred'), payment: dollars(payment),
        }));
        await goToYear(page, 2028);
        await expect(page.locator('#road-recharge')).toContainText(text('en', 'game.source.annuity'));

        // The saved plan holds it as the visitor's own quote
        await toTheEnd(page);
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#road-save').click()]);
        const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
        expect(saved.inputs.runner.annuities).toHaveLength(1);
        expect(saved.inputs.runner.annuities[0]).toMatchObject({ purchaseDate: '2028-01-01' });
    });

    test('a plan that already holds three annuities has no station', async ({ plusPage: page }) => {
        const file = plan();
        const own = { type: 'spia', price: '50000', paidWith: 'taxDeferred', purchaseDate: '2029-01-01', startDate: '', cola: false, ownQuote: true, monthlyPayment: '300' };
        file.inputs.runner.annuities = [own, { ...own, purchaseDate: '2030-01-01' }, { ...own, purchaseDate: '2031-01-01' }];
        const first = await drive(page, file);
        expect(first.answer.offers.every((each) => each.annuity === null)).toBe(true);
        await expect(offer(page, 'annuity')).toHaveCount(0);
        await expect(page.locator('#road-scene [data-sign="station"]')).toHaveCount(0);
        // The plan's own are bought on their dates
        expect(yearOf(first.answer.run, 2029).annuityIncome).toBeGreaterThan(0);
        await expect(page.locator('#road-spend-change')).toBeVisible();
    });

    test('before 59½, rising payments can\'t be bought with Tax Deferred money', async ({ plusPage: page }) => {
        await drive(page, plan({ birthdate: '1969-07-07', socialSecurityStart: '2036-07-07' }));
        await offer(page, 'annuity').click();
        await expect(page.locator('#station-rate')).not.toHaveText(text('en', 'play.station.rateLoading'));
        await expect(page.locator('#station-buy')).toBeEnabled();
        await page.locator('#station-cola').check();
        await expect(page.locator('#station-cola-rule')).toBeVisible();
        await expect(page.locator('#station-buy')).toBeDisabled();
        await page.locator('#station-paid-with').selectOption('afterTax');
        await expect(page.locator('#station-cola-rule')).toBeHidden();
        await expect(page.locator('#station-buy')).toBeEnabled();
        // Esc leaves
        await page.keyboard.press('Escape');
        await expect(page.locator('#station')).toBeHidden();
        await expect(scene(page)).not.toHaveAttribute('data-state', 'station');
    });

    test('a replay that fails drops the decision and says so', async ({ plusPage: page }) => {
        await drive(page, plan());
        await page.route('**/api/game/drive', (route) => route.fulfill({ status: 500, body: '' }));
        const failed = page.waitForResponse(isDrive);
        await page.locator('#road-spend-more').click();
        await failed;
        await expect(decisionNote(page)).toHaveText(text('en', 'play.decide.failed'));
        await expect(page.locator('#road-desired')).toHaveAttribute('data-monthly', '5000');
        await expect(page.locator('#road-start-over')).toBeHidden();
        await page.unroute('**/api/game/drive');
        const { posted } = await decided(page, () => page.locator('#road-spend-more').click());
        expect(posted.decisions).toHaveLength(1);
        await expect(page.locator('#road-desired')).toHaveAttribute('data-monthly', '5100');
    });
});

test('a visitor without the game gets no decisions and asks for no replay', async ({ freePage: page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const replays = [];
    page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/game/drive') replays.push(r); });
    await page.goto('/play.html');
    await expect(page.locator('#play-upload')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
    await page.locator('#play-file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan())) });
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    for (let n = 0; n < 2; n++) {
        await expect(page.locator('#road-spend-change')).toBeHidden();
        await expect(page.locator('#road-offers')).toBeHidden();
        await expect(page.locator('#road-start-over')).toBeHidden();
        await expect(page.locator('#road-scene [data-sign="station"], #road-scene [data-sign="turn"], #road-scene [data-sign="off-ramp"]')).toHaveCount(0);
        await next(page).click();
    }
    expect(replays).toHaveLength(0);
});
