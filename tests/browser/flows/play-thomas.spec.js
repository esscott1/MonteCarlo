// Play the game (#190; specs/036-play-the-game), pull request B: inside the bank, Thomas the advisor asks for the plan,
// one question at a time. What he asks and what a right answer is belongs to thomas-script.js and its Node tests; here
// the page is driven as a visitor would: into the bank, through the questions, wrong answers explained, a default
// corrected, the plan driven, and the plan saved and opened on the Scenario runner with each answer in its field.
// Questions are found by the panel's data-question and the answers by their input names, never by their wording.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { openRunner, setLanguage } from '../support/pages.js';

const optimizerExample = () => JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-3-optimizer.json', import.meta.url), 'utf8'));
const runnerExample = () => JSON.parse(fs.readFileSync(new URL('../../../tools/inputs-file/version-3-runner.json', import.meta.url), 'utf8'));

const main = (page) => page.locator('main#play');
const panel = (page) => page.locator('#thomas-panel');
const note = (page) => page.locator('#play-note');
const error = (page) => page.locator('#thomas-error');
const answerInput = (page, name) => page.locator(`#thomas-inputs [name="${name}"]`);
const fillIn = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));

// The questions a Plus visitor with no job is asked, in order
const ESSENTIALS = ['birthdate', 'planStart', 'filingStatus', 'taxDeferred', 'roth', 'brokerage', 'jobPay', 'socialSecurityAt67', 'socialSecurityStart', 'spend'];
const DEFAULTS = ['arrivals', 'planAge', 'mix', 'returns', 'conversions', 'deduction', 'phaseAges', 'events', 'annuities'];

async function openPlay(page, { reducedMotion = true } = {}) {
    if (reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/play.html');
    await expect(page.locator('#play-go-inside')).toBeVisible();
    await page.evaluate(() => window.Paywall.ready);
}

async function goInside(page) {
    await page.locator('#play-go-inside').click();
    await expect(main(page)).toHaveAttribute('data-step', 'advisor');
    await expect(panel(page)).toHaveAttribute('data-question', 'birthdate');
}

const at = (page, question) => expect(panel(page)).toHaveAttribute('data-question', question);
const question = (page) => panel(page).getAttribute('data-question');

// Answers the question on screen: fields by name (those not named keep what they hold), or a choice; with neither,
// the answer already there. Waits for the next question.
async function answer(page, given = {}) {
    const from = await question(page);
    if (given.choice) {
        await page.locator(`#thomas-inputs [data-choice="${given.choice}"]`).click();
    } else {
        for (const [name, value] of Object.entries(given)) await answerInput(page, name).fill(value);
        const pressed = page.locator('#thomas-inputs [aria-pressed="true"]');
        if (await pressed.count() > 0) await pressed.click();
        else await page.locator('#thomas-next').click();
    }
    await expect(panel(page)).not.toHaveAttribute('data-question', from);
}

// Answers from the question on screen to the summary, each with `answers[its id]` or what it already holds; gives the
// questions asked
async function finish(page, answers = {}) {
    const asked = [];
    for (let guard = 0; guard < 40; guard++) {
        const now = await question(page);
        if (now === 'summary') return asked;
        asked.push(now);
        await answer(page, answers[now] ?? {});
    }
    throw new Error(`Thomas never reached the summary: ${asked.join(', ')}`);
}

// Answers, as finish does, until the question `id` is on screen
async function until(page, id, answers = {}) {
    for (let guard = 0; guard < 40; guard++) {
        const now = await question(page);
        if (now === id) return;
        if (now === 'summary') throw new Error(`Thomas never asked ${id}`);
        await answer(page, answers[now] ?? {});
    }
}

// Drives the plan from the summary; gives the request the page posted
async function driveIt(page) {
    const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
    await page.locator('#thomas-drive').click();
    const response = await answered;
    await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    return response.request().postDataJSON();
}

const chooseFile = (page, name, content) => page.locator('#play-file').setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)),
});

test.describe('Play the game: Thomas the advisor', () => {
    test('Go inside leads to Thomas\'s desk and his first question, with the tab and the input it fills', async ({ plusPage: page }) => {
        await openPlay(page);
        await expect(page.locator('#play-advisor')).toBeHidden();
        await goInside(page);

        await expect(page.locator('#play-bank')).toBeHidden();
        await expect(page.locator('#play-road')).toBeHidden();
        await expect(page.locator('#advisor-scene')).toBeVisible();
        expect(await page.locator('#advisor-scene > *').count()).toBeGreaterThan(0);
        await expect(page.locator('#play-step')).toHaveText(fillIn('play.step.advisor', { step: '1', steps: '2' }));

        // His words, the answer's own input, and what it fills on the Scenario runner
        await expect(page.locator('#thomas-says')).toContainText(text('en', 'thomas.hello'));
        await expect(page.locator('#thomas-says')).toContainText(text('en', 'thomas.q.birthdate'));
        await expect(answerInput(page, 'birthdate')).toHaveAttribute('type', 'date');
        const current = page.locator('#thomas-tabs [aria-current]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAttribute('data-tab', 'demographics');
        await expect(page.locator('#thomas-fills')).toContainText((await current.textContent()).trim());
        await expect(page.locator('#thomas-count')).toHaveText(/1\D+\d+/);

        // Nothing to go back to yet; Drive and Save wait for the summary
        await expect(page.locator('#thomas-back')).toBeHidden();
        await expect(page.locator('#thomas-drive')).toBeHidden();
        await expect(page.locator('#thomas-save')).toBeHidden();
        await expect(page.locator('#thomas-disclaimer')).toBeVisible();
    });

    test('without reduced motion the visitor walks in, then the desk', async ({ plusPage: page }) => {
        await openPlay(page, { reducedMotion: false });
        await page.locator('#play-go-inside').click();
        await expect(main(page)).toHaveAttribute('data-step', 'advisor', { timeout: 15_000 });
        await at(page, 'birthdate');
    });

    test('each right answer is checked as the Scenario runner would check it, then the next question comes', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        const checked = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run/check');
        await answer(page, { birthdate: '1965-03-04' });
        const response = await checked;
        expect(response.status()).toBe(204);
        expect(response.request().postDataJSON()).toMatchObject({ birthdate: '1965-03-04', iterations: 99 });
        await at(page, 'planStart');
        await expect(page.locator('#thomas-back')).toBeVisible();
        await expect(error(page)).toBeEmpty();
    });

    test('a wrong answer is explained and the question stays: a birthdate in the future, a last day of work before the plan starts', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        const checks = [];
        page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/run/check') checks.push(r.url()); });

        await answerInput(page, 'birthdate').fill('2030-01-01');
        await page.locator('#thomas-next').click();
        await expect(error(page)).not.toBeEmpty();
        await at(page, 'birthdate');
        // It never reached the server: the page knew
        expect(checks).toEqual([]);
        await expect(answerInput(page, 'birthdate')).toHaveValue('2030-01-01');

        await answer(page, { birthdate: '1965-03-04' });
        await expect(error(page)).toBeEmpty();
        await until(page, 'jobPay');
        await answer(page, { monthlyPay: '9000' });
        await at(page, 'jobLastDay');
        await expect(page.locator('#thomas-tabs [aria-current]')).toHaveAttribute('data-tab', 'employment');
        await answerInput(page, 'lastDay').fill('2026-06-01');
        await page.locator('#thomas-next').click();
        await expect(error(page)).not.toBeEmpty();
        await at(page, 'jobLastDay');

        await answer(page, { lastDay: '2030-06-28' });
        await at(page, 'socialSecurityAt67');
    });

    test('what the server refuses is explained too, and the question stays', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        await page.route('**/api/run/check', (route) => route.fulfill({
            status: 400, contentType: 'application/problem+json',
            body: JSON.stringify({ errors: { birthdate: ['Must be a valid date.'] } }),
        }));
        await answerInput(page, 'birthdate').fill('1965-03-04');
        await page.locator('#thomas-next').click();
        await expect(error(page)).not.toBeEmpty();
        await at(page, 'birthdate');

        // A check that can't be made lets the answer through: the drive's own run checks the plan again
        await page.unroute('**/api/run/check');
        await page.route('**/api/run/check', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{}' }));
        await page.locator('#thomas-next').click();
        await at(page, 'planStart');
    });

    test('the whole interview: the essentials, each default kept or changed, the summary, and the plan driven', async ({ plusPage: page }) => {
        test.slow();
        await openPlay(page);
        await goInside(page);

        await until(page, 'arrivals', {
            birthdate: { birthdate: '1965-03-04' },
            planStart: { planStart: '2027-03-01' },
            filingStatus: { choice: 'married' },
            taxDeferred: { taxDeferred: '750000' },
            roth: { basis: '60000', gain: '40000' },
            brokerage: { basis: '150000', gain: '50000' },
            jobPay: { monthlyPay: '0' },
            socialSecurityAt67: { at67: '3000' },
            socialSecurityStart: { age: '67' },
            spend: { monthly: '6500' },
        });
        // The money arriving later doesn't apply: "Change it", then every row removed
        await answer(page, { choice: 'change' });
        await at(page, 'arrivalsChange');
        await expect(page.locator('#thomas-tabs [aria-current]')).toHaveAttribute('data-tab', 'otherIncome');
        await expect(page.locator('#thomas-rows .thomas-row')).toHaveCount(1);
        await expect(answerInput(page, 'amount')).toHaveValue('1,000,000');
        await page.locator('#thomas-rows .thomas-remove').click();
        await expect(page.locator('#thomas-rows .thomas-row')).toHaveCount(0);
        await page.locator('#thomas-next').click();
        await at(page, 'planAge');

        // The rest kept as he states them
        expect(await finish(page)).toEqual(DEFAULTS.slice(1));
        await expect(panel(page)).toHaveAttribute('data-kind', 'summary');
        await expect(page.locator('#thomas-summary li').first()).toBeVisible();
        await expect(page.locator('#thomas-tabs [aria-current]')).toHaveCount(0);
        await expect(page.locator('#thomas-next')).toBeHidden();
        await expect(page.locator('#thomas-drive')).toBeVisible();
        await expect(page.locator('#thomas-save')).toBeVisible();

        const request = await driveIt(page);
        expect(request).toMatchObject({
            birthdate: '1965-03-04', retirementDate: '2027-03-01', filingStatus: 'married', iterations: 99,
            initialTaxableBalance: 750000, initialRothBasis: 60000, initialRothUnrealizedGain: 40000,
            initialBrokerageBasis: 150000, initialBrokerageUnrealizedGain: 50000,
            withdrawal: 78000, socialSecurityMonthlyAmount: 3000, socialSecurityStartDate: '2032-03-04',
        });
        expect((request.moneyArrivals ?? []).filter((row) => row.amount > 0)).toEqual([]);
        expect(request.employment ?? null).toBeNull();
        await expect(note(page)).toHaveText(text('en', 'play.plan.thomas'));
        await expect(page.locator('#play-advisor')).toBeHidden();
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('playPlan')).plan.how)).toBe('thomas');
    });

    test('Back returns to an answer as it was given, and Next carries on', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        await answer(page, { birthdate: '1965-03-04' });
        await answer(page, { planStart: '2027-03-01' });
        await at(page, 'filingStatus');
        await page.locator('#thomas-back').click();
        await at(page, 'planStart');
        await expect(answerInput(page, 'planStart')).toHaveValue('2027-03-01');
        await page.locator('#thomas-back').click();
        await at(page, 'birthdate');
        await expect(answerInput(page, 'birthdate')).toHaveValue('1965-03-04');
        await answer(page);
        await at(page, 'planStart');
        await expect(answerInput(page, 'planStart')).toHaveValue('2027-03-01');
    });

    test('the saved plan opens on the Scenario runner with each answer in its field', async ({ plusPage: page }) => {
        test.slow();
        await openPlay(page);
        await goInside(page);
        await finish(page, {
            birthdate: { birthdate: '1965-03-04' },
            planStart: { planStart: '2027-03-01' },
            filingStatus: { choice: 'married' },
            taxDeferred: { taxDeferred: '750000' },
            roth: { basis: '60000', gain: '40000' },
            brokerage: { basis: '150000', gain: '50000' },
            jobPay: { monthlyPay: '9000' },
            jobLastDay: { lastDay: '2030-06-28' },
            socialSecurityAt67: { at67: '3000' },
            socialSecurityStart: { age: '67' },
            spend: { monthly: '6500' },
        });
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#thomas-save').click()]);
        const content = fs.readFileSync(await download.path(), 'utf8');
        expect(JSON.parse(content)).toMatchObject({ format: 'financial-freedom-planner-inputs', version: 3, page: 'runner' });
        // Saving doesn't leave the desk
        await expect(main(page)).toHaveAttribute('data-step', 'advisor');

        await openRunner(page);
        await page.locator('#inputs-file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(content) });
        await expect(page.locator('#inputs-file-note')).not.toBeEmpty();
        const form = page.locator('#run-form');
        const field = (name) => form.locator(`[name="${name}"]`);
        await expect(field('birthdate')).toHaveValue('1965-03-04');
        await expect(field('retirementDate')).toHaveValue('2027-03-01');
        await expect(form.locator('[name="filingStatus"][value="married"]')).toBeChecked();
        await expect(field('initialTaxableBalance')).toHaveValue('750,000');
        await expect(field('initialRothBasis')).toHaveValue('60,000');
        await expect(field('initialRothUnrealizedGain')).toHaveValue('40,000');
        await expect(field('initialBrokerageBasis')).toHaveValue('150,000');
        await expect(field('initialBrokerageUnrealizedGain')).toHaveValue('50,000');
        await expect(field('employmentMonthlyGross')).toHaveValue('9,000');
        await expect(field('employmentStartDate')).toHaveValue('2027-03-01');
        await expect(field('employmentEndDate')).toHaveValue('2030-06-28');
        await expect(field('socialSecurityMonthlyAmount')).toHaveValue('3,000');
        await expect(field('socialSecurityStartDate')).toHaveValue('2032-03-04');
        await expect(field('withdrawal')).toHaveValue('6,500');
        // The defaults he stated and the visitor kept
        await expect(field('planThroughAge')).toHaveValue('95');
        await expect(field('stockAllocation')).toHaveValue('60');
        await expect(field('arrivalAmount0')).toHaveValue('1,000,000');
        await expect(field('annualStandardDeduction')).toHaveValue('32,000');
    });

    test('a Free visitor is told the defaults Plus can change, not asked, and drives the preview', async ({ freePage: page }) => {
        test.slow();
        await openPlay(page);
        await goInside(page);
        expect(await finish(page, { spend: { monthly: '5000' } })).toEqual([...ESSENTIALS, ...DEFAULTS]);
        // Back from the summary, past each default: the locked ones are stated with Next, the others offer two answers
        const locked = ['arrivals', 'returns', 'conversions', 'deduction', 'events', 'annuities'];
        await at(page, 'summary');
        const seen = [];
        for (let guard = 0; guard < 12; guard++) {
            await page.locator('#thomas-back').click();
            const now = await question(page);
            if (!DEFAULTS.includes(now)) break;
            seen.unshift(now);
            const isLocked = locked.includes(now);
            await expect(page.locator('#thomas-inputs [data-choice]')).toHaveCount(isLocked ? 0 : 2);
            await expect(page.locator('#thomas-says .thomas-locked')).toHaveCount(isLocked ? 1 : 0);
            if (isLocked) await expect(page.locator('#thomas-next')).toBeVisible();
        }
        expect(seen).toEqual(DEFAULTS);
        await at(page, 'spend');
        await finish(page);

        const request = await driveIt(page);
        expect(request.enableRothConversions).toBe(false);
        expect((request.moneyArrivals ?? []).filter((row) => row.amount > 0)).toEqual([]);
        expect(request.annuities ?? []).toEqual([]);
        expect(request.withdrawal).toBe(60000);
        await expect(page.locator('#road-scene')).toBeVisible();
    });

    test('switching language rewords Thomas and keeps the answers', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        await answer(page, { birthdate: '1965-03-04' });
        await at(page, 'planStart');
        await answerInput(page, 'planStart').fill('2027-03-01');
        await setLanguage(page, 'es');
        await at(page, 'planStart');
        await expect(page.locator('#thomas-says')).toContainText(text('es', 'thomas.q.planStart'));
        await page.locator('#thomas-back').click();
        await expect(answerInput(page, 'birthdate')).toHaveValue('1965-03-04');
        await expect(page.locator('#thomas-says')).toContainText(text('es', 'thomas.q.birthdate'));
        // A wrong answer is explained in Spanish
        await answerInput(page, 'birthdate').fill('');
        await page.locator('#thomas-next').click();
        await expect(error(page)).toHaveText(text('es', 'inputs.date.incomplete'));
    });

    test('leaving mid-interview and coming back carries on at the same question', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        await answer(page, { birthdate: '1965-03-04' });
        await answer(page, { planStart: '2027-03-01' });
        await at(page, 'filingStatus');
        await page.goto('/');
        await page.goto('/play.html');
        await expect(main(page)).toHaveAttribute('data-step', 'advisor');
        await at(page, 'filingStatus');
        await page.locator('#thomas-back').click();
        await expect(answerInput(page, 'planStart')).toHaveValue('2027-03-01');
        // Only this tab's session holds it
        expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /play|thomas/i.test(key)))).toEqual([]);
    });

    test('a saved file can be uploaded from the desk instead', async ({ plusPage: page }) => {
        await openPlay(page);
        await goInside(page);
        await answer(page, { birthdate: '1965-03-04' });
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#thomas-upload').click()]);
        const answered = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/run' && r.request().method() === 'POST');
        await chooser.setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(runnerExample())) });
        const request = (await answered).request().postDataJSON();
        await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
        // The file's plan, not the interview's
        expect(request.birthdate).toBe(runnerExample().inputs.shared.birthdate);
        const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem('playPlan')));
        expect(kept.plan.how).toBe('file');
        expect(kept.interview).toBeNull();
    });

    test('a Spending Optimizer file leaves two questions: when Social Security starts and the monthly spend', async ({ plusPage: page }) => {
        await openPlay(page);
        const runs = [];
        page.on('request', (r) => { if (new URL(r.url()).pathname === '/api/run') runs.push(r.url()); });
        const file = optimizerExample();
        await chooseFile(page, 'optimizer.json', file);
        await expect(main(page)).toHaveAttribute('data-step', 'advisor');
        await at(page, 'socialSecurityStart');
        await expect(note(page)).toContainText(fillIn('play.file.optimizer', { file: 'optimizer.json' }));
        await expect(page.locator('#thomas-says')).toContainText(text('en', 'thomas.helloFile'));
        expect(runs).toEqual([]);

        await answer(page, { age: '67' });
        await at(page, 'spend');
        // The Optimizer's file has no spend: none is suggested, and none given is wrong
        await expect(answerInput(page, 'monthly')).toHaveValue('');
        await page.locator('#thomas-next').click();
        await expect(error(page)).toHaveText(text('en', 'thomas.error.spend'));
        await answer(page, { monthly: '7000' });
        await at(page, 'summary');

        const request = await driveIt(page);
        expect(request.withdrawal).toBe(84000);
        expect(request.birthdate).toBe(file.inputs.shared.birthdate);
        expect(request.socialSecurityMonthlyAmount).toBe(Number(file.inputs.optimizer.socialSecurity.at67));
    });

    test('the whole visit by keyboard: in, through every question, and onto the road', async ({ plusPage: page }) => {
        test.slow();
        await openPlay(page);
        await page.locator('#play-go-inside').focus();
        await page.keyboard.press('Enter');
        await at(page, 'birthdate');
        // The desk's heading has the focus; Tab reaches the answer. After that each new question takes the focus, so
        // Enter answers it with what it holds
        await expect(page.locator('#play-advisor-title')).toBeFocused();
        await page.keyboard.press('Tab');
        for (let guard = 0; guard < 40 && await question(page) !== 'summary'; guard++) {
            const from = await question(page);
            expect(await page.evaluate(() => document.getElementById('thomas-panel').contains(document.activeElement))).toBe(true);
            await page.keyboard.press('Enter');
            await expect(panel(page)).not.toHaveAttribute('data-question', from);
        }
        await at(page, 'summary');
        await expect(page.locator('#thomas-drive')).toBeFocused();
        const answered = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/run');
        await page.keyboard.press('Enter');
        expect((await answered).postDataJSON().withdrawal).toBe(96000);
        await expect(main(page)).toHaveAttribute('data-step', 'road', { timeout: 30_000 });
    });

    test('Thomas\'s desk fits a phone, and reads in light and dark', async ({ plusPage: page }) => {
        await page.setViewportSize({ width: 390, height: 800 });
        await openPlay(page);
        await goInside(page);
        for (const theme of ['light', 'dark']) {
            await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
            await expect(answerInput(page, 'birthdate')).toBeVisible();
            await expect(page.locator('#thomas-next')).toBeVisible();
            const colours = await page.locator('#thomas-panel').evaluate((node) => {
                const style = getComputedStyle(node);
                return { text: style.color, surface: style.backgroundColor };
            });
            expect(colours.text).not.toBe(colours.surface);
        }
    });
});
