// Play the game (#200; specs/040-game-start-fresh): Start a new plan, at every step. It asks first, then forgets the plan,
// Thomas's answers and the trip's decisions, and nothing brings them back: not a reload, not a later visit, not an answer
// that was on its way.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';

const example = () => JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-3-runner.json', import.meta.url), 'utf8'));
const main = (page) => page.locator('main#play');
const panel = (page) => page.locator('#thomas-panel');
// Above the bank and the desk; on the road, by the driving controls, in view while driving
const button = (page) => page.locator('#play-new-plan:visible, #road-clear-plan:visible');
const scene = (page) => page.locator('#road-scene');
const kept = (page) => page.evaluate(() => sessionStorage.getItem('playPlan'));
const isPost = (path) => (r) => new URL(r.url()).pathname === path && (r.request?.() ?? r).method() === 'POST';

async function openPlay(page, { reducedMotion = true } = {}) {
    if (reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/play.html');
    await expect(page.locator('#play-go-inside')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
}

const choose = (page, content) => page.locator('#play-file').setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });

// Uploads a plan and waits for the road and its first replay, which brings what each year offers
async function drive(page, content = example()) {
    const replayed = page.waitForResponse(isPost('/api/game/drive'));
    await choose(page, content);
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    await replayed;
}

// Presses a button that asks, and answers; gives what it asked
async function press(locator, { accept }) {
    let asked = null;
    locator.page().once('dialog', (dialog) => {
        asked = dialog.message();
        return accept ? dialog.accept() : dialog.dismiss();
    });
    await locator.click();
    return asked;
}

async function expectEmptyBank(page) {
    await expect(main(page)).toHaveAttribute('data-step', 'bank');
    await expect(button(page)).toBeHidden();
    await expect(page.locator('#play-note')).toBeEmpty();
    expect(await kept(page)).toBeNull();
}

test('at Thomas\'s desk: declining keeps the question, confirming forgets the answers for good', async ({ plusPage: page }) => {
    await openPlay(page);
    await expect(button(page)).toBeHidden();
    await page.locator('#play-go-inside').click();
    await expect(panel(page)).toHaveAttribute('data-question', 'birthdate');
    const birthdate = page.locator('#thomas-inputs [name="birthdate"]');
    const first = await birthdate.inputValue();
    await birthdate.fill('1965-03-04');
    await page.locator('#thomas-next').click();
    await expect(panel(page)).toHaveAttribute('data-question', 'planStart');

    await expect(button(page)).toBeVisible();
    expect(await press(button(page), { accept: false })).toBe(text('en', 'play.newPlan.ask'));
    await expect(main(page)).toHaveAttribute('data-step', 'advisor');
    await expect(panel(page)).toHaveAttribute('data-question', 'planStart');
    expect(await kept(page)).toContain('1965-03-04');

    await press(button(page), { accept: true });
    await expectEmptyBank(page);
    await expect(page.locator('#play-go-inside')).toBeFocused();
    await page.reload();
    await page.evaluate(() => window.Paywall.ready);
    await expectEmptyBank(page);
    await page.goto('/');
    await page.locator('#tile-play').click();
    await page.waitForURL('**/play.html');
    await page.evaluate(() => window.Paywall.ready);
    await expectEmptyBank(page);

    await page.locator('#play-go-inside').click();
    await expect(panel(page)).toHaveAttribute('data-question', 'birthdate');
    await expect(birthdate).toHaveValue(first);
});

test('on the road: the plan and its decisions go, by keyboard, from any year and from the ending', async ({ plusPage: page }) => {
    await openPlay(page);
    await drive(page);
    for (let n = 0; n < 3; n++) await page.locator('#road-next').click();
    const replayed = page.waitForResponse(isPost('/api/game/drive'));
    await page.locator('#road-spend-less').click();
    await replayed;
    await expect(page.locator('#road-start-over')).toBeVisible();
    const year = await scene(page).getAttribute('data-year');
    // In view wherever the controls the player drives with are
    await page.locator('#road-next').scrollIntoViewIfNeeded();
    await expect(button(page)).toBeInViewport();

    await press(button(page), { accept: false });
    await expect(scene(page)).toHaveAttribute('data-year', year);
    await expect(page.locator('#road-start-over')).toBeVisible();

    page.once('dialog', (dialog) => dialog.accept());
    await button(page).press('Enter');
    await expectEmptyBank(page);

    // The next plan starts without them; at its end both buttons are there, and the ending's asks too
    await drive(page);
    await expect(page.locator('#road-start-over')).toBeHidden();
    await page.locator('#road-progress').press('End');
    await expect(page.locator('#road-ending')).toBeVisible();
    await expect(page.locator('#road-decided')).toBeHidden();
    await expect(button(page)).toBeVisible();
    expect(await press(page.locator('#road-new-plan'), { accept: false })).toBe(text('en', 'play.newPlan.ask'));
    await expect(page.locator('#road-ending')).toBeVisible();
    await press(page.locator('#road-new-plan'), { accept: true });
    await expectEmptyBank(page);
});

test('a trip being played waits for the answer, and plays on when it\'s no', async ({ plusPage: page }) => {
    await openPlay(page, { reducedMotion: false });
    await drive(page);
    await page.locator('#road-play').click();
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    const states = [];
    page.once('dialog', async (dialog) => { states.push('asked'); await dialog.dismiss(); });
    await button(page).click();
    expect(states).toEqual(['asked']);
    await expect(scene(page)).toHaveAttribute('data-state', 'driving');
    await press(button(page), { accept: true });
    await expectEmptyBank(page);
});

test('the annuity station covers the road; once left, the button works', async ({ plusPage: page }) => {
    const plan = example();
    plan.inputs.runner.annuities = [];
    await openPlay(page);
    await drive(page, plan);
    const station = page.locator('#road-offers [data-offer="annuity"]');
    for (let n = 0; n < 40 && await station.count() === 0; n++) await page.locator('#road-next').click();
    await station.click();
    await expect(page.locator('#station')).toBeVisible();
    await page.locator('#station-leave').click();
    await expect(page.locator('#station')).toBeHidden();
    await press(button(page), { accept: true });
    await expectEmptyBank(page);
});

test('a plan that couldn\'t be run can be cleared at the bank', async ({ plusPage: page }) => {
    await page.route('**/api/run', (route) => route.fulfill({ status: 500, body: '' }));
    await openPlay(page);
    await choose(page, example());
    await expect(page.locator('#play-retry')).toBeVisible();
    await expect(main(page)).toHaveAttribute('data-step', 'bank');
    await press(button(page), { accept: true });
    await expectEmptyBank(page);
    await expect(page.locator('#play-retry')).toBeHidden();
});

// Holds the server's answers to a path until released
async function hold(page, path) {
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    await page.route(`**${path}`, async (route) => {
        const response = await route.fetch();
        await released;
        await route.fulfill({ response });
    });
    return release;
}

for (const path of ['/api/run', '/api/game/drive']) {
    test(`an answer from ${path} that arrives afterwards changes nothing`, async ({ plusPage: page }) => {
        await openPlay(page);
        const release = await hold(page, path);
        const asked = page.waitForRequest(isPost(path));
        await choose(page, example());
        await asked;
        await press(button(page), { accept: true });
        await expectEmptyBank(page);
        const answered = page.waitForResponse(isPost(path));
        release();
        await (await answered).finished();
        // The page has had its turn with the answer
        await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
        await expectEmptyBank(page);
    });
}
