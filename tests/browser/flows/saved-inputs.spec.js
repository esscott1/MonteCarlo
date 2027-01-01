// Save inputs and Upload inputs on both pages (#174; specs/029-save-load-inputs): a file brings back every input exactly,
// a file that can't be read changes nothing, the other page's file fills what both share, and a Free visitor keeps the
// Free values. The round trip walks the field inventories, so an input added later fails here until the file holds it.
import fs from 'node:fs';
import { test, expect, text } from '../support/fixtures.js';
import { fillInventory, formState } from '../support/fields.js';
import { openOptimizer, openRunner, openTab, runAndWait, runButton, setLanguage } from '../support/pages.js';
import runnerFields from '../fields/runner.js';
import optimizerFields from '../fields/optimizer.js';

const RUNNER = { page: 'runner', open: openRunner, form: '#run-form', inventory: runnerFields };
const OPTIMIZER = { page: 'optimizer', open: openOptimizer, form: '#optimal-form', inventory: optimizerFields };
const PAGES = [RUNNER, OPTIMIZER];
const otherThan = (cfg) => (cfg === RUNNER ? OPTIMIZER : RUNNER);
// Playwright reads which fixture a test needs from its parameters, so each tier names its own
const TIERS = [['Free', (body) => ({ freePage }) => body(freePage)], ['Plus', (body) => ({ plusPage }) => body(plusPage)]];

const SAVED_DAY = '2027-01-15'; // the suite's page clock
const example = (page, version = 2) => JSON.parse(fs.readFileSync(new URL(`../../../tools/inputs-file/version-${version}-${page}.json`, import.meta.url), 'utf8'));

const field = (page, name) => page.locator(`:is(#run-form, #optimal-form) [name="${name}"]`);
const note = (page) => page.locator('#inputs-file-note');
const undo = (page) => page.locator('#inputs-undo');
const upload = (page) => page.locator('#inputs-upload');

async function save(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#inputs-save').click()]);
    const content = fs.readFileSync(await download.path(), 'utf8');
    return { name: download.suggestedFilename(), content, data: JSON.parse(content) };
}

const choose = (page, name, content) => page.locator('#inputs-file').setInputFiles({
    name, mimeType: 'application/json', buffer: Buffer.isBuffer(content) ? content : Buffer.from(content),
});

// Uploads a file that loads, and waits until it has
async function load(page, name, content) {
    await choose(page, name, typeof content === 'string' ? content : JSON.stringify(content));
    await expect(note(page)).toContainText(name);
    await expect(undo(page)).toBeVisible();
}

// The names of the kinds as the note lists them
const listed = (kinds, lang = 'en') => new Intl.ListFormat(lang, { type: 'conjunction' }).format(kinds.map((kind) => text(lang, `inputs.file.kind.${kind}`)));
const sentence = (key, values, lang = 'en') => Object.entries(values).reduce((s, [name, value]) => s.replace(`{${name}}`, () => value), text(lang, key));
const loadedNote = (name, { unused = [], locked = [] } = {}, lang = 'en') => [
    sentence('inputs.file.loaded', { file: name }, lang),
    ...(unused.length ? [sentence('inputs.file.otherPage', { list: listed(unused, lang) }, lang)] : []),
    ...(locked.length ? [sentence('inputs.file.locked', { list: listed(locked, lang) }, lang)] : []),
].join(' ');

// Requests to the app's own API from here on, as paths
function apiRequests(page) {
    const sent = [];
    page.on('request', (r) => {
        const { pathname } = new URL(r.url());
        if (pathname.startsWith('/api/')) sent.push(pathname);
    });
    return sent;
}

async function setField(page, name, value) {
    await field(page, name).fill(value);
    await field(page, name).blur();
}

// --- User Story 1: save, and load again ---

for (const cfg of PAGES) {
    for (const [tier, as] of TIERS) {
        test(`${cfg.page}, ${tier}: every input comes back from its file`, as(async (page) => {
            await cfg.open(page);
            const defaults = await formState(page, cfg);
            const sent = apiRequests(page);
            const filled = await fillInventory(page, cfg, cfg.inventory);
            const before = await formState(page, cfg);
            // Each input was really changed, but for a few whose sample is where the page starts them
            const same = filled.filter((name) => before[name] === defaults[name]);
            expect(same, 'inputs the test left at their defaults').toEqual([]);

            const { name, content, data } = await save(page);
            expect(name).toBe(`financial-freedom-${cfg.page}-inputs-${SAVED_DAY}.json`);
            expect(data).toMatchObject({ format: 'financial-freedom-planner-inputs', version: 3, page: cfg.page, saved: SAVED_DAY });
            expect(Object.keys(data.inputs)).toEqual(['shared', cfg.page]);

            await cfg.open(page);
            expect(await formState(page, cfg)).not.toEqual(before);
            await load(page, name, content);
            await expect.poll(() => formState(page, cfg)).toEqual(before);
            await expect(note(page)).toHaveText(loadedNote(name));
            // Saving what was loaded gives the same file
            expect((await save(page)).content).toBe(content);
            expect(sent.filter((path) => path.startsWith('/api/run') || path === '/api/optimal'), 'no run was started').toEqual([]);
        }));
    }

    test(`${cfg.page}: unfinished and out-of-range inputs come back with their message`, async ({ plusPage: page }) => {
        await cfg.open(page);
        await openTab(page, 'tab-demographics');
        await setField(page, 'birthdate', '1920-01-01');
        await openTab(page, 'tab-money');
        await setField(page, 'initialTaxableBalance', '');
        const { name, content } = await save(page);

        await cfg.open(page);
        await load(page, name, content);
        await expect(field(page, 'initialTaxableBalance')).toHaveValue('');
        await expect(field(page, 'birthdate')).toHaveValue('1920-01-01');
        await openTab(page, 'tab-demographics');
        await expect(field(page, 'birthdate').locator('xpath=following-sibling::*[contains(@class, "date-message")]')).toBeVisible();
    });

    test(`${cfg.page}: loaded dates are the visitor's own, and stop following`, async ({ plusPage: page }) => {
        await cfg.open(page);
        const { name, content } = await save(page);
        await cfg.open(page);
        await load(page, name, content);
        const before = await formState(page, cfg);
        await openTab(page, 'tab-demographics');
        await setField(page, 'retirementDate', '2028-01-01');
        await setField(page, 'birthdate', '1968-03-15');
        expect((await formState(page, cfg)).employmentStartDate).toBe(before.employmentStartDate);
        expect((await formState(page, cfg)).socialSecurityStartDate).toBe(before.socialSecurityStartDate);
    });

    test(`${cfg.page}: Undo puts every input back`, async ({ plusPage: page }) => {
        await cfg.open(page);
        // The visitor's own state: a few edits and an extra row, the job's start still following the plan start
        await openTab(page, 'tab-income');
        await page.locator('.arrival-add').click();
        await setField(page, 'arrivalAmount1', '12345');
        const before = await formState(page, cfg);
        let asked = 0;
        page.on('dialog', (dialog) => { asked++; return dialog.dismiss(); });

        await load(page, 'plan.json', example(cfg.page));
        expect(await formState(page, cfg)).not.toEqual(before);
        await undo(page).click();
        await expect(note(page)).toHaveText(text('en', 'inputs.file.undone'));
        await expect(undo(page)).toBeHidden();
        expect(await formState(page, cfg)).toEqual(before);
        expect(asked, 'no confirmation').toBe(0);

        // Dates that followed others follow again
        await openTab(page, 'tab-demographics');
        await setField(page, 'retirementDate', '2028-02-01');
        await expect(field(page, 'employmentStartDate')).toHaveValue('2028-02-01');
        await expect(note(page)).toBeEmpty();
        if (cfg === RUNNER) {
            await setField(page, 'birthdate', '1968-03-15');
            await expect(field(page, 'socialSecurityStartDate')).toHaveValue('2030-03-15');
        }
    });

    test(`${cfg.page}: Undo goes once the inputs move on, and the same file loads again`, async ({ plusPage: page }) => {
        await cfg.open(page);
        const file = example(cfg.page);
        await openTab(page, 'tab-income');
        const movesOn = [
            () => field(page, 'arrivalAmount0').fill('1'),
            () => page.locator('.arrival-add').click(),
            () => page.locator('.arrival-remove').last().click(),
        ];
        for (const move of movesOn) {
            // The remove needs a second row, so the file has two
            await load(page, 'plan.json', { ...file, inputs: { ...file.inputs, shared: { ...file.inputs.shared, moneyArriving: [
                { amount: '250000', years: '5', kind: 'afterTax' }, { amount: '1000', years: '6', kind: 'taxDeferred' },
            ] } } });
            await expect(field(page, 'arrivalAmount0')).toHaveValue('250,000');
            await expect(page.locator('.arrival-row')).toHaveCount(2);
            await move();
            await expect(undo(page)).toBeHidden();
            await expect(note(page)).toHaveText(loadedNote('plan.json'));
        }

        // A second load's Undo goes back to the first load, not past it
        await load(page, 'first.json', file);
        const first = await formState(page, cfg);
        const second = example(cfg.page);
        second.inputs.shared.taxDeferred = '1';
        await load(page, 'second.json', second);
        await undo(page).click();
        await expect.poll(() => formState(page, cfg)).toEqual(first);
    });
}

test('runner: results stay when a file loads, and a run ends Undo', async ({ plusPage: page }) => {
    await openRunner(page);
    await runAndWait(page);
    const results = await page.locator('#results').innerText();
    await load(page, 'plan.json', example('runner'));
    expect(await page.locator('#results').innerText()).toBe(results);
    await runButton(page).click();
    await expect(undo(page)).toBeHidden();
    await expect(page.locator('#results .summary-box')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#results .error-box')).toHaveCount(0);
});

test('runner: an annuity without its own quote is priced from today\'s rates', async ({ plusPage: page }) => {
    const file = example('runner');
    Object.assign(file.inputs.runner.annuities[0], { type: 'spia', ownQuote: false });
    delete file.inputs.runner.annuities[0].startDate;
    delete file.inputs.runner.annuities[0].monthlyPayment;
    await openRunner(page);
    await load(page, 'plan.json', file);
    await openTab(page, 'tab-annuity');
    await expect(field(page, 'annuityMonthlyAmount0')).toHaveValue(/^[\d,]+$/);
    await expect(field(page, 'annuityMonthlyAmount0')).toHaveAttribute('readonly', '');
    const { data } = await save(page);
    expect(data.inputs.runner.annuities[0]).toEqual(file.inputs.runner.annuities[0]);
});

// Holds a request until release(), so the page stays busy
async function hold(page, url) {
    let release;
    const released = new Promise((resolve) => { release = resolve; });
    const asked = page.waitForRequest(url);
    await page.route(url, async (route) => {
        await released;
        await route.fallback();
    });
    return { release, asked };
}

test('runner: a file chosen as Optimize starts waits for its run to end', async ({ freePage: page }) => {
    await openRunner(page);
    const optimize = await hold(page, '**/api/run/optimize');
    const run = await hold(page, '**/api/run');
    await page.locator('#optimize-run').click();
    await optimize.asked;
    await expect(upload(page)).toBeDisabled();
    // The file dialog was already open when it started
    await choose(page, 'plan.json', JSON.stringify(example('runner')));
    optimize.release();
    // Optimize's own run follows at once, with its spend; the file still waits
    const body = (await run.asked).postDataJSON();
    expect(body.withdrawal).not.toBe(8000 * 12);
    await expect(upload(page)).toBeDisabled();
    await expect(note(page)).toBeEmpty();
    run.release();
    await expect(note(page)).toContainText('plan.json');
    await expect(upload(page)).toBeEnabled();
    await expect(field(page, 'withdrawal')).toHaveValue('8,000');
    await expect(page.locator('#results .summary-box')).toBeVisible();
});

test('optimizer: the file holds the visitor\'s mix and no annuity the Optimizer bought', async ({ plusPage: page }) => {
    await openOptimizer(page);
    await page.locator('input[name="paths"][value="167"]').check();
    await openTab(page, 'tab-assets');
    await field(page, 'optimizeMix').check();
    const mixOf = async () => Promise.all(['stockAllocation', 'bondAllocation', 'cashAllocation'].map((name) => field(page, name).inputValue()));
    const own = await mixOf();
    const search = await hold(page, '**/api/optimal');
    await page.locator('#optimal-submit').click();
    await search.asked;
    await expect(upload(page)).toBeDisabled();
    search.release();
    await expect(page.locator('#optimal-card .run-in-simulator')).toBeVisible({ timeout: 60_000 });
    await expect(upload(page)).toBeEnabled();
    const chosen = await mixOf();
    expect(chosen, 'the Optimizer chose another mix').not.toEqual(own);
    await expect(page.locator('#annuity-remove'), 'and bought an annuity').not.toHaveAttribute('hidden', '');

    const { data } = await save(page);
    const { stockAllocation, bondAllocation, cashAllocation } = data.inputs.shared.assets;
    expect([stockAllocation, bondAllocation, cashAllocation]).toEqual(own);
    expect(Object.keys(data.inputs.optimizer).sort()).toEqual(Object.keys(example('optimizer').inputs.optimizer).sort());

    // Loading ends the chosen mix, and Undo brings it back
    await expect(page.locator('#mix-note')).toBeVisible();
    await load(page, 'plan.json', example('optimizer'));
    await expect(page.locator('#mix-note')).toBeHidden();
    await undo(page).click();
    await expect(page.locator('#mix-note')).toBeVisible();
    expect(await mixOf()).toEqual(chosen);
    expect((await save(page)).data).toEqual(data);
});

// --- Later-life care (#189, version 3): a file keeps whether its date still follows the tab's age ---

for (const cfg of PAGES) {
    test(`${cfg.page}: a Later-life care event comes back still following the Later-life care age`, async ({ plusPage: page }) => {
        await cfg.open(page);
        await openTab(page, 'tab-phases');
        await page.locator('#event-kind').selectOption('care');
        await page.locator('#event-add').click();
        await expect(field(page, 'eventDate0')).toHaveValue('2054-07-07');
        const { name, content, data } = await save(page);
        expect(data.inputs.shared.events).toEqual([{ kind: 'care', date: '2054-07-07', monthlyChange: '1000', futureDollars: true, followsAge: true }]);

        await cfg.open(page);
        await load(page, name, content);
        await openTab(page, 'tab-phases');
        await expect(field(page, 'eventAge0')).toHaveValue('85');
        await setField(page, 'laterLifeAge', '88');
        await expect(field(page, 'eventDate0')).toHaveValue('2057-07-07');

        // Once its own age is typed it stays, and the file says so
        await setField(page, 'eventAge0', '86');
        const own = await save(page);
        expect(own.data.inputs.shared.events[0]).toMatchObject({ date: '2055-07-07', followsAge: false });
        await cfg.open(page);
        await load(page, own.name, own.content);
        await openTab(page, 'tab-phases');
        await setField(page, 'laterLifeAge', '90');
        await expect(field(page, 'eventDate0')).toHaveValue('2055-07-07');
    });

    test(`${cfg.page}: a version 3 example file opens with its Later-life care event`, async ({ plusPage: page }) => {
        await cfg.open(page);
        await load(page, 'plan.json', example(cfg.page, 3));
        await openTab(page, 'tab-phases');
        await expect(page.locator('#event-rows .event-row[data-kind="care"]')).toHaveCount(1);
        await expect(page.locator('#event-kind option[value="care"]')).toBeDisabled();
    });
}

// --- A file from before the events (version 1) ---

for (const cfg of PAGES) {
    test(`${cfg.page}: a version 1 file still opens, saying its spending changes were left out`, async ({ plusPage: page }) => {
        await cfg.open(page);
        await openTab(page, 'tab-phases');
        await setField(page, 'slowGoAge', '70');
        await load(page, 'old.json', example(cfg.page, 1));
        await expect(note(page)).toHaveText(`${loadedNote('old.json')} ${text('en', 'inputs.file.oldChanges')}`);
        await expect(field(page, 'initialTaxableBalance')).toHaveValue('500,000');
        await expect(field(page, 'slowGoAge')).toHaveValue('75');
        await expect(page.locator('.event-row')).toHaveCount(0);
    });
}

// --- User Story 2: a file that can't be read ---

for (const cfg of PAGES) {
    test(`${cfg.page}: a file that can't be read is refused and changes nothing`, async ({ plusPage: page }) => {
        await cfg.open(page);
        await openTab(page, 'tab-money');
        await setField(page, 'initialTaxableBalance', '123456');
        const before = await formState(page, cfg);
        const good = JSON.stringify(example(cfg.page));
        const bad = [
            ['photo.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'notInputs'],
            ['empty.json', '', 'notInputs'],
            ['other.json', '{"name":"something else"}', 'notInputs'],
            ['big.json', Buffer.alloc(1024 * 1024 + 1, ' '), 'notInputs'],
            ['cut.json', good.slice(0, good.length / 2), 'damaged'],
            ['missing.json', JSON.stringify({ ...example(cfg.page), inputs: {} }), 'damaged'],
            ['later.json', JSON.stringify({ ...example(cfg.page), version: 4 }), 'newer'],
            ['<img src=x onerror=alert(1)>.json', '[]', 'notInputs'],
        ];
        for (const [name, content, reason] of bad) {
            await choose(page, name, content);
            await expect(note(page)).toHaveText(sentence(`inputs.file.${reason}`, { file: name }));
            await expect(undo(page)).toBeHidden();
            expect(await formState(page, cfg), name).toEqual(before);
        }
        await expect(note(page).locator('img')).toHaveCount(0);

        // Markup in a value is only ever text in a field
        const file = example(cfg.page);
        file.inputs.shared.taxDeferred = '<b>1</b>';
        await load(page, 'good.json', file);
        await expect(note(page)).toHaveText(loadedNote('good.json'));
        await expect(field(page, 'initialTaxableBalance')).toHaveValue('<b>1</b>');
    });
}

// --- User Story 3: the other page's file ---

const SHARED_FIELDS = runnerFields.map((e) => e.name.replace('{i}', '0')).filter((name) =>
    optimizerFields.some((e) => e.name.replace('{i}', '0') === name) && !/^annuity/.test(name));
const pick = (state, names) => Object.fromEntries(names.map((name) => [name, state[name]]));
const OWN_KINDS = {
    runner: ['spending', 'iterations', 'ssClaim', 'annuities'],
    optimizer: ['ssEstimates', 'optimizerSettings', 'annuityChoice'],
};

for (const cfg of PAGES) {
    test(`${cfg.page}: the other page's file fills what both share and names the rest`, async ({ plusPage: page }) => {
        const other = otherThan(cfg);
        await other.open(page);
        await fillInventory(page, other, other.inventory);
        const theirs = await formState(page, other);
        const { name, content } = await save(page);

        // This page's own inputs changed too, rows included, so keeping them shows
        await cfg.open(page);
        await fillInventory(page, cfg, cfg.inventory);
        const before = await formState(page, cfg);
        await load(page, name, content);
        const after = await formState(page, cfg);
        expect(SHARED_FIELDS.length).toBeGreaterThan(20);
        expect(pick(after, SHARED_FIELDS)).toEqual(pick(theirs, SHARED_FIELDS));
        expect(pick(after, ['arrivalAmount2', 'arrivalYears2', 'arrivalKind2'])).toEqual(pick(theirs, ['arrivalAmount2', 'arrivalYears2', 'arrivalKind2']));
        // Every event, whichever inputs its kind has
        const events = Object.keys(theirs).filter((n) => n.startsWith('event'));
        expect(events.length).toBeGreaterThan(20);
        expect(pick(after, events)).toEqual(pick(theirs, events));
        const own = Object.keys(before).filter((n) => !SHARED_FIELDS.includes(n) && !/^(arrival|event)/.test(n));
        expect(own.length).toBeGreaterThan(5);
        expect(pick(after, own)).toEqual(pick(before, own));
        await expect(note(page)).toHaveText(loadedNote(name, { unused: OWN_KINDS[other.page] }));

        // Saved here, it's this page's file
        const { data } = await save(page);
        expect(data.page).toBe(cfg.page);
        expect(Object.keys(data.inputs)).toEqual(['shared', cfg.page]);

        // Rows are named only when the file has some
        const bare = JSON.parse(content);
        if (other === RUNNER) bare.inputs.runner.annuities = [];
        await load(page, 'bare.json', bare);
        await expect(note(page)).toHaveText(loadedNote('bare.json', {
            unused: OWN_KINDS[other.page].filter((kind) => kind !== 'annuities'),
        }));
    });
}

// --- User Story 4: a Free visitor and a Plus file ---

const PLUS_SHARED = ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events'];
const PLUS_OWN = { runner: ['annuities'], optimizer: ['optimizerSettings', 'annuityChoice'] };

// The page's example with every Plus input changed from its Free value
function plusFile(page) {
    const file = example(page);
    const { shared, optimizer } = file.inputs;
    shared.assets.stockReturn = '7';
    shared.standardDeduction = '20000';
    if (optimizer) Object.assign(optimizer, { minimumConfidence: '75', chooseMix: true, considerAnnuities: false });
    return file;
}

for (const cfg of PAGES) {
    test(`${cfg.page}: a Plus file on Free keeps the Free values, names them, and runs`, async ({ freePage: page }) => {
        await cfg.open(page);
        const before = await formState(page, cfg);
        await load(page, 'plus.json', plusFile(cfg.page));
        const after = await formState(page, cfg);
        await expect(note(page)).toHaveText(loadedNote('plus.json', { locked: [...PLUS_SHARED, ...PLUS_OWN[cfg.page]] }));
        for (const name of ['stockReturn', 'enableRothConversions', 'arrivalAmount0', 'annualStandardDeduction']) expect(after[name], name).toBe(before[name]);
        expect(after.rothTotal).toBe('37,500');
        expect(after.brokerageTotal).toBe('450,000');
        expect(after.initialTaxableBalance).toBe('500,000');
        await expect(page.locator('.annuity-row, .event-row')).toHaveCount(0);

        const path = cfg === RUNNER ? '/api/run' : '/api/optimal';
        const answer = page.waitForResponse((r) => new URL(r.url()).pathname === path);
        await page.locator(`${cfg.form} button[type="submit"]`).click();
        expect((await answer).status()).toBe(200);
    });

    test(`${cfg.page}: a Free visitor's own file, an empty total included, has nothing to name`, async ({ freePage: page }) => {
        await cfg.open(page);
        await openTab(page, 'tab-demographics');
        await field(page, 'filingStatus').nth(1).check();
        await openTab(page, 'tab-money');
        await setField(page, 'rothTotal', '');
        const before = await formState(page, cfg);
        const { name, content } = await save(page);
        await cfg.open(page);
        await load(page, name, content);
        expect(await formState(page, cfg)).toEqual(before);
        await expect(note(page)).toHaveText(loadedNote(name));
    });

    test(`${cfg.page}: the other page's Plus file on Free gives both lists, no kind in both`, async ({ freePage: page }) => {
        const other = otherThan(cfg);
        await cfg.open(page);
        await load(page, 'plus.json', plusFile(other.page));
        await expect(note(page)).toHaveText(loadedNote('plus.json', { unused: OWN_KINDS[other.page], locked: PLUS_SHARED }));
    });
}

test('a change of tier ends Undo and leaves the inputs', async ({ plusPage: page }) => {
    await openRunner(page);
    await load(page, 'plan.json', example('runner'));
    // Back to Free, as the access page in another tab does; focus makes this one look again
    await page.request.delete('/api/tier-access');
    await page.evaluate(() => window.Paywall.refresh());
    await expect(undo(page)).toBeHidden();
    await expect(field(page, 'initialTaxableBalance')).toHaveValue('500,000');
});

// --- Language, keyboard, privacy ---

for (const cfg of PAGES) {
    test(`${cfg.page}: a file saved in Spanish loads in English, and the note follows the language`, async ({ plusPage: page }) => {
        const other = otherThan(cfg);
        await other.open(page);
        await setLanguage(page, 'es');
        const { name, content } = await save(page);
        await cfg.open(page);
        await setLanguage(page, 'en');
        await load(page, name, content);
        const unused = OWN_KINDS[other.page].filter((kind) => kind !== 'annuities');
        await expect(note(page)).toHaveText(loadedNote(name, { unused }));
        await setLanguage(page, 'es');
        await expect(note(page)).toHaveText(loadedNote(name, { unused }, 'es'));
        await expect(undo(page)).toHaveText(text('es', 'inputs.file.undo'));
    });

    test(`${cfg.page}: saving, loading and Undo work from the keyboard and send nothing`, async ({ plusPage: page }) => {
        await cfg.open(page);
        const before = await formState(page, cfg);
        const sent = apiRequests(page);
        await page.locator('#inputs-save').focus();
        const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
        expect(download.suggestedFilename()).toContain(cfg.page);
        await page.keyboard.press('Tab');
        await expect(upload(page)).toBeFocused();
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
        await chooser.setFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(example(cfg.page))) });
        await expect(undo(page)).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(undo(page)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(upload(page)).toBeFocused();
        expect(await formState(page, cfg)).toEqual(before);
        // The runner looks up the rate of any annuity on the form, by age: nothing from the file
        expect(sent.filter((path) => path !== '/api/spia-rate' && path !== '/api/me')).toEqual([]);
    });
}
