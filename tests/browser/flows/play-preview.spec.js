// Play the game (#190; specs/036-play-the-game), the preview a visitor without the game feature gets: the set-up in
// full, then the first three years of the 50th percentile market with blank returns signs and no signs for their own
// events, ending at a signpost to unlock Plus. Their browser receives no more than a Free visitor's run holds today, a
// file's paid inputs keep their Free values, and a code entered in another tab opens the whole game in place.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';

const example = () => JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-3-runner.json', import.meta.url), 'utf8'));
const main = (page) => page.locator('main#play');
const scene = (page) => page.locator('#road-scene');
const note = (page) => page.locator('#play-note');
const next = (page) => page.locator('#road-next');
const marketButton = (page, market) => page.locator(`#road-markets [data-market="${market}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
const listed = (kinds) => new Intl.ListFormat('en', { type: 'conjunction' }).format(kinds.map((kind) => text('en', `inputs.file.kind.${kind}`)));
const OTHER_MARKETS = ['worst', 'p10', 'p90', 'best'];
// The example file changes every one of these from its Free value (below)
const LOCKED = ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events', 'annuities'];

// The example with every Plus input changed from its Free value
function plusFile() {
    const file = example();
    file.inputs.shared.assets.stockReturn = '7';
    file.inputs.shared.standardDeduction = '20000';
    return file;
}

async function openPlay(page) {
    await page.goto('/play.html');
    await expect(page.locator('#play-upload')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
}

async function drive(page, file, name = 'plus.json') {
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
    await page.locator('#play-file').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    const response = await answered;
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    return { request: response.request().postDataJSON(), data: await response.json() };
}

// The 50th percentile run, by the results summary's ranking
function typicalRun(data) {
    const severity = (run) => (run.failed ? run.years.length : Number.MAX_SAFE_INTEGER);
    const order = [...data.output.result.runs].sort((a, b) => severity(a) - severity(b) || a.endingBalance - b.endingBalance);
    return order[Math.floor((order.length - 1) * 0.5)];
}

test.beforeEach(async ({ freePage }) => {
    await freePage.emulateMedia({ reducedMotion: 'reduce' });
});

test('Free: the tile carries the Plus badge and still opens the game, which says it is a preview', async ({ freePage: page }) => {
    await page.goto('/');
    const badge = page.locator('.splash-tiles .paid-badge[data-feature="game"]');
    await expect(badge).toBeVisible();
    // The badge sits beside the link, not inside it, and its flyout links to where Plus is unlocked
    await expect(page.locator('#tile-play .paid-badge')).toHaveCount(0);
    await badge.locator('.paid-badge-button').click();
    await expect(badge.locator('a')).toHaveAttribute('href', /^\/billing\/subscribe\?tier=plus&return=/);
    // The flyout stays while the pointer is on it: closed, and the pointer moved off, the tile is there to press
    await page.keyboard.press('Escape');
    await page.mouse.move(0, 0);
    await page.locator('#tile-play').click();
    await expect(main(page)).toHaveAttribute('data-step', 'bank');
    await expect(page.locator('#play-preview-note')).toHaveText(fillIn('play.preview.note', { years: '3', tier: 'Plus' }));
});

test('Free: three years of the 50th percentile, blank returns, no event signs, ending at the Plus signpost', async ({ freePage: page }) => {
    await openPlay(page);
    const { request, data } = await drive(page, plusFile());

    // Inputs Free can't change keep their Free values, and the note names them
    await expect(note(page)).toHaveText(`${fillIn('inputs.file.loaded', { file: 'plus.json' })} ${fillIn('inputs.file.locked', { list: listed(LOCKED) })}`);
    expect(request).toMatchObject({ enableRothConversions: false, annuities: [], spendingEvents: [], annualStandardDeduction: 16000, stockReturn: 0.08 });
    expect(request.moneyArrivals.every((row) => row.amount === 0)).toBe(true);
    expect(request.initialRothBasis + request.initialRothUnrealizedGain).toBe(37500);
    expect(request.initialBrokerageBasis + request.initialBrokerageUnrealizedGain).toBe(450000);

    // What the browser received holds no returns by class, in any year of any run
    expect(data.taxDetail).toBe(false);
    const years = data.output.result.runs.flatMap((run) => [...run.years, ...(run.laterYears ?? [])]);
    expect(years.length).toBeGreaterThan(99);
    for (const name of ['stockReturn', 'bondReturn', 'cashReturn']) expect(years.filter((year) => name in year), name).toEqual([]);

    // Only the 50th percentile; the others are locked, with the badge
    await expect(marketButton(page, 'p50')).toHaveAttribute('aria-checked', 'true');
    for (const market of OTHER_MARKETS) {
        await expect(marketButton(page, market)).toBeDisabled();
        await expect(marketButton(page, market)).toHaveClass(/locked/);
    }
    await expect(page.locator('#road-markets .paid-badge')).toBeVisible();
    await expect(page.locator('#road-note')).toHaveText(fillIn('game.notePreview', { years: '3' }));

    const run = typicalRun(data);
    for (let i = 0; i < 3; i++) {
        const year = run.years[i];
        await next(page).click();
        await expect(scene(page)).toHaveAttribute('data-year', String(year.calendarYear));
        await expect(page.locator(`#road-scene [data-sign="marker"][data-year="${year.calendarYear}"]`)).toHaveAttribute('data-spent', String(Math.round(year.withdrawal)));
        const returns = page.locator(`#road-scene [data-sign="returns"][data-year="${year.calendarYear}"]`);
        for (const name of ['stocks', 'bonds', 'cash']) await expect(returns).toHaveAttribute(`data-${name}`, '–');
        // The third step passes the last marker, to where the preview pulls over
        if (i < 2) await expect(page.locator('#road-ending')).toBeHidden();
    }
    // Both speedometers, on their scales, with no − and +; a phase's sign hangs over the road
    const startMonthly = data.parameters.withdrawal / 12;
    await expect(page.locator('#road-spend-today')).toBeVisible();
    await expect(page.locator('#road-spend-today')).toHaveAttribute('data-max', String(Math.round(2 * startMonthly)));
    await expect(page.locator('#road-spend')).toHaveAttribute('data-max', String(Math.round(4 * startMonthly)));
    await expect(page.locator('#road-spend-change')).toBeHidden();
    expect(await page.locator('#road-scene [data-overhead="true"] [data-sign="phase"]').count()).toBeGreaterThan(0);
    // Three years of road and no more; none of the visitor's own events has a sign
    await expect(page.locator('#road-scene [data-sign="marker"]')).toHaveCount(3);
    await expect(page.locator('#road-scene [data-sign="event"]')).toHaveCount(0);

    await expect(scene(page)).toHaveAttribute('data-state', 'preview-end');
    await expect(next(page)).toBeDisabled();
    await expect(page.locator('#road-ending')).toHaveAttribute('data-sign', 'plus');
    await expect(page.locator('#road-ending-text')).toContainText(fillIn('play.preview.end', { years: '3' }));
    const offer = page.locator('#road-unlock');
    await expect(offer).toHaveText(fillIn('game.plus', { tier: 'Plus' }));
    await expect(offer).toHaveAttribute('href', new RegExp(`^/billing/subscribe\\?tier=plus&return=${encodeURIComponent('/play.html')}`));
    await expect(offer).toHaveAttribute('target', '_blank');
});

test('Free: a plan that hits the wall inside three years ends at the wall', async ({ freePage: page }) => {
    const file = example();
    const { shared, runner } = file.inputs;
    Object.assign(shared, { birthdate: '1962-07-07', events: [] });
    shared.moneyArriving = [{ amount: '0', years: '10', kind: 'afterTax' }];
    shared.job = { monthlyPay: '0', startDate: '', lastDay: '' };
    Object.assign(runner, { monthlySpending: '90000', annuities: [] });
    runner.socialSecurity = { startDate: '2031-07-07', monthlyAmount: '0' };
    await openPlay(page);
    const { data } = await drive(page, file);
    const run = typicalRun(data);
    expect(run.failed && run.years.length, 'the year the money ran out').toBe(1);

    await next(page).click();
    await expect(page.locator('#road-scene [data-sign="marker"]')).toHaveCount(1);
    await next(page).click();
    await expect(scene(page)).toHaveAttribute('data-state', 'wall');
    await expect(page.locator('#road-ending')).toHaveAttribute('data-sign', 'wall');
    await expect(page.locator('#road-unlock')).toHaveCount(0);
});

test('Free: a code entered in another tab opens the whole game in place, the plan kept', async ({ freePage: page }) => {
    await openPlay(page);
    await drive(page, plusFile());
    await next(page).click();
    await expect(marketButton(page, 'worst')).toBeDisabled();

    const again = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
    const unlocked = await page.context().request.post('/api/tier-access', { data: { tier: 'Plus', code: process.env.E2E_PLUS_CODE } });
    expect(unlocked.ok()).toBe(true);
    await page.evaluate(() => window.Paywall.refresh());
    const response = await again;
    const request = response.request().postDataJSON();
    const data = await response.json();

    // The plan as uploaded, no longer held to the Free values
    expect(request).toMatchObject({ enableRothConversions: true, annualStandardDeduction: 20000, stockReturn: 0.07 });
    expect(request.annuities).toHaveLength(1);
    expect(request.spendingEvents).toHaveLength(4);
    await expect(note(page)).toHaveText(fillIn('inputs.file.loaded', { file: 'plus.json' }));
    await expect(main(page)).toHaveAttribute('data-step', 'road');
    for (const market of OTHER_MARKETS) await expect(marketButton(page, market)).toBeEnabled();
    await expect(page.locator('#play-preview-note')).toBeHidden();
    await expect(page.locator('#road-note')).toHaveText(fillIn('game.note', { runs: '99' }));

    // The whole trip, with its returns and the visitor's own events
    const run = typicalRun(data);
    await next(page).click();
    await expect(page.locator(`#road-scene [data-sign="returns"][data-year="${run.years[0].calendarYear}"]`)).toHaveAttribute('data-stocks', /^[+-]\d+\.\d%$/);
    expect(await page.locator('#road-scene [data-sign="marker"]').count()).toBeGreaterThan(3);
    expect(await page.locator('#road-scene [data-sign="event"]').count()).toBeGreaterThan(0);
});

test('while no paid tier is offered the preview shows no badge and no offer', async ({ freePage: page }) => {
    // The site with both paid tiers switched off, as /api/me reports it
    await page.route('**/api/me', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...(await response.json()), mode: 'FreeOnly', tier: 'Free', offers: [] } });
    });
    await page.goto('/');
    await expect(page.locator('#tile-play')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
    await expect(page.locator('.splash-tiles .paid-badge')).toBeHidden();

    await openPlay(page);
    await expect(page.locator('#play-preview-note')).toHaveText(fillIn('play.preview.noteFree', { years: '3' }));
    await drive(page, example());
    await expect(page.locator('#road-markets .paid-badge')).toBeHidden();
    for (const market of OTHER_MARKETS) await expect(marketButton(page, market)).toBeDisabled();
    for (let i = 0; i < 3; i++) await next(page).click();
    await expect(scene(page)).toHaveAttribute('data-state', 'preview-end');
    await expect(page.locator('#road-ending-text')).toHaveText(fillIn('play.preview.end', { years: '3' }));
    await expect(page.locator('#road-unlock')).toHaveCount(0);
    await expect(page.locator('#play a[href*="/billing/"]')).toHaveCount(0);
});
