// Play the game from the planner pages (#200; specs/040-game-start-fresh): the button on the Scenario runner and the
// Spending Optimizer opens the game in a new tab with the inputs on that page. What the game drives is checked by the
// request it posts: the one it posts for the page's own saved file, or the one Run in Scenario runner posts.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { fillInventory } from '../support/fields.js';
import { openRunner, openOptimizer, openTab, runAndWait, runButton, setLanguage } from '../support/pages.js';
import runnerFields from '../fields/runner.js';

const main = (page) => page.locator('main#play');
const playGame = (page) => page.locator('#play-game');
const blockedNote = (page) => page.locator('#play-game-note');
const note = (page) => page.locator('#play-note');
const isRun = (r) => new URL(r.url()).pathname === '/api/run' && r.method() === 'POST';
const spending = (page) => page.locator('#withdrawal-input');
const kept = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('playPlan')));

// Presses Play the game and gives the new tab; the request it posts is caught from its first moment
async function launch(page, { posts = true, press = () => playGame(page).click() } = {}) {
    const posted = posts ? page.context().waitForEvent('request', { predicate: isRun, timeout: 30_000 }) : null;
    const [game] = await Promise.all([page.context().waitForEvent('page'), press()]);
    await game.emulateMedia({ reducedMotion: 'reduce' });
    const request = posted ? (await posted).postDataJSON() : null;
    await expect(main(game)).toHaveAttribute('data-step', posts ? 'road' : 'advisor', { timeout: 30_000 });
    return { game, request };
}

async function savedFile(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#inputs-save').click()]);
    return fs.readFileSync(await download.path(), 'utf8');
}

// What the game posts for a file
async function uploaded(page, content) {
    const game = await page.context().newPage();
    await game.goto('/play.html');
    await game.evaluate(() => window.Paywall.ready);
    const posted = game.waitForRequest(isRun, { timeout: 30_000 });
    await game.locator('#play-file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(content) });
    const request = (await posted).postDataJSON();
    await game.close();
    return request;
}

test.describe('from the Scenario runner', () => {
    test('every input arrives as the page\'s saved file would bring it', async ({ plusPage: page }) => {
        await openRunner(page);
        await fillInventory(page, { page: 'runner', open: openRunner, form: '#run-form', inventory: runnerFields }, runnerFields);
        // The samples are each valid alone; together the allocation must still total 100%
        await openTab(page, 'tab-assets');
        const held = async (name) => Number(await page.locator(`#run-form [name="${name}"]`).inputValue());
        const stocks = page.locator('#run-form [name="stockAllocation"]');
        await stocks.fill(String(100 - await held('bondAllocation') - await held('cashAllocation')));
        await stocks.blur();
        expect(await page.evaluate(() => document.getElementById('run-form').checkValidity()), 'the samples run together').toBe(true);

        const content = await savedFile(page);
        const { request } = await launch(page);
        expect(request).toEqual(await uploaded(page, content));
    });

    test('a plan never run opens in its own tab, by keyboard; the page and other games stay as they were', async ({ plusPage: page }) => {
        // A game played earlier in this very tab leaves its plan in the session the new tab copies
        await openRunner(page);
        await spending(page).fill('4,000');
        const content = await savedFile(page);
        await page.goto('/play.html');
        await page.evaluate(() => window.Paywall.ready);
        await page.locator('#play-file').setInputFiles({ name: 'older.json', mimeType: 'application/json', buffer: Buffer.from(content) });
        await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });

        await openRunner(page);
        await runAndWait(page);
        const results = await page.locator('#results .summary-box').innerText();
        await spending(page).fill('5,200');
        const first = await launch(page, { press: () => playGame(page).press('Enter') });
        expect(first.request.withdrawal).toBe(62400);
        await expect(note(first.game)).toHaveText(text('en', 'play.plan.runner'));
        await expect(first.game).toHaveURL(/\/play\.html$/);

        // The runner as it was, with nothing of the launch left
        await expect(spending(page)).toHaveValue('5,200');
        expect(await page.locator('#results .summary-box').innerText()).toBe(results);
        expect(await page.evaluate(() => sessionStorage.getItem('playLaunch'))).toBeNull();
        expect((await kept(page)).plan.name).toBe('older.json');

        // A second launch has its own plan; the first tab's trip goes on
        await first.game.locator('#road-next').click();
        const year = await first.game.locator('#road-scene').getAttribute('data-year');
        await spending(page).fill('6,000');
        const second = await launch(page);
        expect(second.request.withdrawal).toBe(72000);
        await expect(first.game.locator('#road-scene')).toHaveAttribute('data-year', year);
        expect((await kept(first.game)).plan.inputs.runner.monthlySpending).toBe('5200');

        // A reload drives the same plan
        const again = first.game.waitForRequest(isRun);
        await first.game.reload();
        expect((await again).postDataJSON()).toEqual(first.request);
        await expect(note(first.game)).toHaveText(text('en', 'play.plan.runner'));
    });

    test('an invalid input is explained and opens nothing; so is a blocked tab, in both languages', async ({ plusPage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-money');
        await page.locator('#run-form [name="birthdate"]').evaluate((input) => { input.value = ''; });
        await playGame(page).click();
        await expect(page.locator('#tab-demographics')).toHaveAttribute('aria-selected', 'true');
        expect(page.context().pages()).toHaveLength(1);

        await openRunner(page);
        await page.evaluate(() => { window.open = () => null; });
        await playGame(page).click();
        await expect(blockedNote(page)).toHaveText(text('en', 'inputs.playGame.blocked'));
        await setLanguage(page, 'es');
        await playGame(page).click();
        await expect(blockedNote(page)).toHaveText(text('es', 'inputs.playGame.blocked'));
        expect(page.context().pages()).toHaveLength(1);
    });

    test('the button waits while a run works', async ({ plusPage: page }) => {
        await openRunner(page);
        let release;
        const released = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/run', async (route) => { await released; await route.continue(); });
        await runButton(page).click();
        await expect(playGame(page)).toBeDisabled();
        release();
        await expect(playGame(page)).toBeEnabled({ timeout: 30_000 });
    });

    test('a Free visitor gets the preview', async ({ freePage: page }) => {
        await openRunner(page);
        await spending(page).fill('5,000');
        const { game, request } = await launch(page);
        expect(request.withdrawal).toBe(60000);
        await expect(game.locator('#road-markets [data-market="worst"]')).toBeDisabled();
    });

    test('an annuity whose rate can\'t be had is tried again in the game', async ({ plusPage: page }) => {
        await openRunner(page);
        await openTab(page, 'tab-annuity');
        await page.locator('#annuity-add').click();
        await page.context().route('**/api/spia-rate*', (route) => route.fulfill({ status: 503, body: '' }));
        const [game] = await Promise.all([page.context().waitForEvent('page'), playGame(page).click()]);
        await expect(game.locator('#play-retry')).toBeVisible();
        await page.context().unroute('**/api/spia-rate*');
        await game.locator('#play-retry').click();
        await expect(main(game)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    });
});

test('a plan that didn\'t arrive is said, and an older one isn\'t shown in its place', async ({ plusPage: page }) => {
    await page.goto('/');
    await page.evaluate(() => sessionStorage.setItem('playPlan', JSON.stringify({ version: 2, plan: null, interview: { answers: {}, at: null } })));
    await page.goto('/play.html#launch');
    await expect(note(page)).toHaveText(text('en', 'play.launch.missing'));
    await expect(main(page)).toHaveAttribute('data-step', 'bank');
    await expect(page).toHaveURL(/\/play\.html$/);
    expect(await page.evaluate(() => sessionStorage.getItem('playPlan'))).toBeNull();
    await page.reload();
    await page.evaluate(() => window.Paywall.ready);
    await expect(note(page)).toBeEmpty();
});

test.describe('from the Spending Optimizer', () => {
    async function findOptimal(page) {
        await page.locator('#optimal-submit').click();
        await expect(playGame(page)).toBeDisabled();
        await expect(page.locator('#optimal-card .run-in-simulator')).toBeVisible({ timeout: 60_000 });
        await expect(playGame(page)).toBeEnabled();
    }

    // Thomas's questions from here to the summary, each answered with what it holds
    async function questions(game) {
        const panel = game.locator('#thomas-panel');
        const asked = [];
        for (let guard = 0; guard < 10; guard++) {
            const now = await panel.getAttribute('data-question');
            if (now === 'summary') return asked;
            asked.push(now);
            // This page's inputs have no spend, so none is suggested
            if (now === 'spend') await game.locator('#thomas-inputs [name="monthly"]').fill('7000');
            await game.locator('#thomas-next').click();
            await expect(panel).not.toHaveAttribute('data-question', now);
        }
        throw new Error(`Thomas asked more than expected: ${asked.join(', ')}`);
    }

    test('the whole recommended plan is the one Run in Scenario runner runs; once the inputs change, Thomas asks', async ({ plusPage: page }) => {
        await openOptimizer(page);
        await page.locator('input[name="paths"][value="167"]').check();
        await openTab(page, 'tab-assets');
        await page.locator('[name="optimizeMix"]').check();
        await findOptimal(page);

        const found = await launch(page);
        await expect(note(found.game)).toHaveText(text('en', 'play.plan.optimizer'));
        // The defaults buy annuities and choose another mix, so the comparison below covers both
        expect(found.request.annuities.length).toBeGreaterThan(0);
        expect(found.request.stockAllocation).not.toBe(0.6);
        await found.game.close();

        // Changed: the inputs on the page now, and two questions
        await openTab(page, 'tab-money');
        const balance = page.locator('#optimal-form [name="initialTaxableBalance"]');
        const before = await balance.inputValue();
        await balance.fill('1,234,000');
        const changed = await launch(page, { posts: false });
        await expect(note(changed.game)).toHaveText(text('en', 'play.launch.optimizer'));
        expect((await kept(changed.game)).interview.base.shared.taxDeferred).toBe('1234000');
        // Kept through a reload
        await changed.game.reload();
        await expect(note(changed.game)).toHaveText(text('en', 'play.launch.optimizer'));
        expect(await questions(changed.game)).toEqual(['socialSecurityStart', 'spend']);
        const posted = changed.game.waitForRequest(isRun);
        await changed.game.locator('#thomas-drive').click();
        expect((await posted).postDataJSON()).toMatchObject({ initialTaxableBalance: 1234000, annuities: [], stockAllocation: 0.6 });
        await expect(note(changed.game)).toHaveText(text('en', 'play.plan.optimizerThomas'));
        await changed.game.close();

        // Changed back: the recommendation again
        await balance.fill(before);
        const back = await launch(page);
        expect(back.request).toEqual(found.request);
        await back.game.close();

        const handedOver = page.waitForRequest(isRun, { timeout: 30_000 });
        await page.locator('#optimal-card .run-in-simulator').click();
        expect(found.request).toEqual((await handedOver).postDataJSON());
    });

    test('with no result, Thomas asks the two questions; an invalid input opens nothing', async ({ plusPage: page }) => {
        await openOptimizer(page);
        const { game } = await launch(page, { posts: false, press: () => playGame(page).press('Enter') });
        expect(await questions(game)).toEqual(['socialSecurityStart', 'spend']);
        await game.close();

        await page.locator('#optimal-form [name="birthdate"]').evaluate((input) => { input.value = ''; });
        await playGame(page).click();
        await expect(page.locator('#optimal-form [name="birthdate"]')).toBeFocused();
        expect(page.context().pages()).toHaveLength(1);
    });

    test('a Free visitor\'s range isn\'t a plan: Thomas asks the two questions', async ({ freePage: page }) => {
        await openOptimizer(page);
        await page.locator('#optimal-submit').click();
        await expect(playGame(page)).toBeDisabled();
        await expect(playGame(page)).toBeEnabled({ timeout: 60_000 });
        const { game } = await launch(page, { posts: false });
        expect(await questions(game)).toEqual(['socialSecurityStart', 'spend']);
    });
});
