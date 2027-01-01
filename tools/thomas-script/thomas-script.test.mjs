// Checks Thomas's questions (wwwroot/thomas-script.js; run by ci.yml: node --test), the advisor in Play the game: the
// plan default answers give is the Scenario runner's own defaults (read from index.html), each essential writes its
// fields, Back restores, "Change it" opens a default's questions, a default the visitor's tier can't change is said and
// not asked, and a Spending Optimizer file leaves two questions. THE GUARD at the end fails when the inputs file gains a
// field Thomas neither asks, verifies nor deliberately leaves alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const wwwroot = join(here, '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {} };
for (const script of ['date-fields.js', 'life-phases.js', 'annuity-payment.js', 'inputs-file.js', 'plan-request.js', 'social-security-shape.js', 'thomas-script.js']) {
    vm.runInNewContext(readFileSync(join(wwwroot, script), 'utf8'), context);
}
const { ThomasScript, PlanRequest, InputsFile } = context.window;
const plain = (value) => JSON.parse(JSON.stringify(value));
const html = readFileSync(join(wwwroot, 'index.html'), 'utf8');
const en = JSON.parse(readFileSync(join(wwwroot, 'i18n', 'en.json'), 'utf8'));

const TODAY = '2027-01-15';
const SHARES = { brokerageGainShare: 0.75, rothBasisShare: 0.75 };
const everything = () => true;
const nothing = () => false;
const thomas = (options = {}) => ThomasScript.create({ can: everything, freeDefaults: SHARES, today: TODAY, ...options });
const example = (name) => InputsFile.parse(readFileSync(join(here, '..', 'inputs-file', `${name}.json`), 'utf8')).file.inputs;

// Answers every question with what it proposes, or with `answers[id]` when given; returns the ids asked, in order
function play(script, answers = {}) {
    const asked = [];
    for (let guard = 0; !script.done(); guard++) {
        assert.ok(guard < 100, 'the interview never ends');
        const question = script.current();
        asked.push(question.id);
        const result = script.answer(answers[question.id] ?? question.value);
        assert.equal(result.error, null, `${question.id}: ${JSON.stringify(result.error)}`);
    }
    return asked;
}

// A field's default value in the Scenario runner's own HTML, as its field holds it without commas
const field = (name) => {
    const tag = new RegExp(`<input[^>]*\\sname="${name}"[^>]*>`).exec(html);
    assert.ok(tag, `index.html has no input named ${name}`);
    return (/\svalue="([^"]*)"/.exec(tag[0])?.[1] ?? '').replace(/,/g, '');
};
const checked = (name, value) => new RegExp(`<input[^>]*\\sname="${name}"[^>]*value="${value}"[^>]*\\schecked`).test(html);

// --- The defaults ---

test('default answers give the Scenario runner\'s own defaults', () => {
    const script = thomas();
    play(script);
    const { shared, runner } = plain(script.plan());

    assert.equal(shared.birthdate, field('birthdate'));
    assert.equal(shared.balancesAsOf, field('retirementDate'));
    assert.ok(checked('filingStatus', shared.filingStatus));
    assert.equal(shared.planThroughAge, field('planThroughAge'));
    for (const [name, value] of Object.entries(shared.assets)) assert.equal(value, field(name), name);
    assert.equal(shared.taxDeferred, field('initialTaxableBalance'));
    assert.deepEqual(shared.roth, { basis: field('initialRothBasis'), gain: field('initialRothUnrealizedGain') });
    assert.deepEqual(shared.brokerage, { basis: field('initialBrokerageBasis'), gain: field('initialBrokerageUnrealizedGain') });
    assert.equal(shared.allowRothConversions, /<input[^>]*name="enableRothConversions"[^>]*\schecked/.test(html));
    assert.deepEqual(shared.moneyArriving, [{ amount: field('arrivalAmount0'), years: field('arrivalYears0'), kind: 'afterTax' }]);
    assert.deepEqual(shared.job, { monthlyPay: field('employmentMonthlyGross'), startDate: field('employmentStartDate'), lastDay: field('employmentEndDate') });
    assert.equal(shared.standardDeduction, field('annualStandardDeduction'));
    assert.deepEqual(shared.lifePhases, { slowGoAge: field('slowGoAge'), laterLifeAge: field('laterLifeAge') });
    assert.deepEqual(shared.events, []);
    assert.equal(runner.monthlySpending, field('withdrawal'));
    assert.deepEqual(runner.socialSecurity, { startDate: field('socialSecurityStartDate'), monthlyAmount: field('socialSecurityMonthlyAmount') });
    assert.deepEqual(runner.annuities, []);
    // The one default that isn't the page's: the game always runs 99 markets
    assert.equal(runner.iterations, String(PlanRequest.ITERATIONS));
});

test('the plan default answers give is one the file format holds and the game can run', async () => {
    const script = thomas();
    play(script);
    const inputs = plain(script.plan());
    const file = InputsFile.parse(InputsFile.build('runner', TODAY, inputs));
    assert.deepEqual(plain(file.file.inputs), inputs);
    const made = await PlanRequest.toRequest(inputs, { can: everything, rate: async () => ({ monthlyPer100k: 650 }) });
    assert.equal(made.failed, undefined);
    assert.equal(made.request.years, 38);
    assert.equal(made.request.withdrawal, 96000);
});

test('the plan starts on the first of the visitor\'s month, never before the pages\' earliest', () => {
    assert.equal(thomas({ today: '2026-11-20' }).plan().shared.balancesAsOf, '2027-01-01');
    assert.equal(thomas({ today: '2028-03-09' }).plan().shared.balancesAsOf, '2028-03-01');
    assert.equal(thomas({ today: '2028-03-09' }).plan().shared.job.startDate, '2028-03-01');
});

// --- The questions, in order ---

const ESSENTIALS = ['birthdate', 'planStart', 'filingStatus', 'taxDeferred', 'roth', 'brokerage', 'jobPay', 'socialSecurityAt67', 'socialSecurityStart', 'spend'];
const VERIFIED = ['arrivals', 'planAge', 'mix', 'returns', 'conversions', 'deduction', 'phaseAges', 'events', 'annuities'];

test('the essentials come first, then each default to verify; no job, no last day of work', () => {
    assert.deepEqual(play(thomas()), [...ESSENTIALS, ...VERIFIED]);
});

test('with pay, the last day of work is asked', () => {
    const asked = play(thomas(), { jobPay: { monthlyPay: '9,000' }, jobLastDay: { lastDay: '2030-06-30' } });
    assert.deepEqual(asked, [...ESSENTIALS.slice(0, 7), 'jobLastDay', ...ESSENTIALS.slice(7), ...VERIFIED]);
});

test('every question says something, names its tab and counts itself', () => {
    const script = thomas();
    let number = 0;
    while (!script.done()) {
        const question = script.current();
        number++;
        assert.equal(question.number, number, question.id);
        assert.equal(question.total, ESSENTIALS.length + VERIFIED.length, question.id);
        assert.ok(question.tab === null || ThomasScript.TABS.includes(question.tab), question.id);
        assert.ok(question.says.length > 0, question.id);
        for (const said of question.says) assert.ok(en[said.key], `${question.id}: ${said.key} has no English`);
        assert.equal(question.first, number === 1);
        script.answer(question.value);
    }
    assert.equal(thomas().current().id, 'birthdate');
    assert.equal(ESSENTIALS.includes('spend') && thomas().questions.find((q) => q.id === 'spend').tab, null);
});

// --- Each essential writes its fields ---

test('each essential writes its fields', () => {
    const script = thomas();
    play(script, {
        birthdate: { birthdate: '1965-03-15' },
        planStart: { planStart: '2027-06-01' },
        filingStatus: { choice: 'married' },
        taxDeferred: { taxDeferred: '750,000' },
        roth: { basis: '40,000', gain: '10,000' },
        brokerage: { basis: '120,000', gain: '80,000' },
        jobPay: { monthlyPay: '9,000' },
        jobLastDay: { lastDay: '2030-06-30' },
        socialSecurityAt67: { at67: '3,000' },
        socialSecurityStart: { age: '70' },
        spend: { monthly: '7,500' },
    });
    const { shared, runner } = plain(script.plan());

    assert.equal(shared.birthdate, '1965-03-15');
    assert.equal(shared.balancesAsOf, '2027-06-01');
    assert.equal(shared.filingStatus, 'married');
    assert.equal(shared.standardDeduction, '32000'); // it follows the status, as on the Scenario runner
    assert.equal(shared.taxDeferred, '750000');
    assert.deepEqual(shared.roth, { basis: '40000', gain: '10000' });
    assert.deepEqual(shared.brokerage, { basis: '120000', gain: '80000' });
    assert.deepEqual(shared.job, { monthlyPay: '9000', startDate: '2027-06-01', lastDay: '2030-06-30' });
    assert.deepEqual(runner.socialSecurity, { startDate: '2035-03-15', monthlyAmount: '3720' }); // 24% more at 70
    assert.equal(runner.monthlySpending, '7500');
});

test('the Social Security start moves the benefit at 67 along SSA\'s shape', () => {
    for (const [age, monthly, start] of [['62', '2100', '2031-07-07'], ['67', '3000', '2036-07-07'], ['70', '3720', '2039-07-07'], ['65', '2600', '2034-07-07']]) {
        const script = thomas();
        play(script, { socialSecurityAt67: { at67: '3000' }, socialSecurityStart: { age } });
        assert.deepEqual(plain(script.plan().runner.socialSecurity), { startDate: start, monthlyAmount: monthly }, age);
    }
});

test('a Free visitor gives each account one total, split by the Free shares', () => {
    const script = thomas({ can: nothing });
    const roth = script.questions.find((q) => q.id === 'roth');
    assert.deepEqual(plain(roth.input.fields.map((f) => f.name)), ['total']);
    play(script, { roth: { total: '40,000' }, brokerage: { total: '200,000' } });
    const { shared } = plain(script.plan());
    assert.deepEqual(shared.roth, { basis: '30000', gain: '10000', total: '40000' });
    assert.deepEqual(shared.brokerage, { basis: '50000', gain: '150000', total: '200000' });
});

// --- Wrong answers ---

test('a wrong answer is refused with why, and the question stays', () => {
    const script = thomas();
    const refused = (answer, key) => {
        const before = script.current().id;
        const result = script.answer(answer);
        assert.equal(result.error?.key, key, before);
        assert.equal(script.current().id, before);
        assert.equal(script.preview(answer), null);
    };
    refused({ birthdate: '2030-01-01' }, 'inputs.date.range');          // in the future
    refused({ birthdate: '1969-02-30' }, 'inputs.date.incomplete');
    refused({ birthdate: '' }, 'inputs.date.incomplete');
    script.answer({ birthdate: '1969-07-07' });
    refused({ planStart: '2025-06-01' }, 'inputs.date.range');          // before the first tax year
    script.answer({ planStart: '2027-01-01' });
    refused({ choice: 'widowed' }, 'thomas.error.choose');
    script.answer({ choice: 'single' });
    refused({ taxDeferred: '-5' }, 'thomas.error.amount');
    refused({ taxDeferred: 'lots' }, 'thomas.error.amount');
    refused({ taxDeferred: '1000.50' }, 'thomas.error.amount');
    script.answer({ taxDeferred: '0' });
    script.answer(script.current().value);
    script.answer(script.current().value);
    script.answer({ monthlyPay: '9000' });
    refused({ lastDay: '2026-12-31' }, 'inputs.date.range');            // before the plan starts
    refused({ lastDay: '2027-01-01' }, 'inputs.date.range');            // on it: the last day is after the start
    script.answer({ lastDay: '2030-06-30' });
    script.answer(script.current().value);
    refused({ age: '61' }, 'thomas.error.claimAge');
    refused({ age: '71' }, 'thomas.error.claimAge');
    refused({ age: '66.5' }, 'thomas.error.claimAge');
    script.answer({ age: '67' });
    refused({ monthly: '0' }, 'thomas.error.spend');
});

test('the date range\'s ends are dates for the page to format', () => {
    const { error } = thomas().answer({ birthdate: '2030-01-01' });
    assert.deepEqual(plain(error.values), { min: { date: '1927-01-15' }, max: { date: TODAY } });
});

test('a birthdate after the plan\'s start moves the start and keeps Social Security at its age', () => {
    const script = thomas();
    script.answer({ birthdate: '2027-01-10' });
    const { shared, runner } = plain(script.plan());
    assert.equal(shared.balancesAsOf, '2027-01-11');
    assert.equal(shared.job.startDate, '2027-01-11');
    assert.equal(runner.socialSecurity.startDate, '2089-01-10');
});

test('someone older than the plan\'s default age gets a plan a year long at least', () => {
    const script = thomas();
    script.answer({ birthdate: '1928-06-01' });
    assert.equal(script.plan().shared.planThroughAge, '99');
});

// --- Back ---

test('Back returns to the answer given, and changes nothing until an answer does', () => {
    const script = thomas();
    script.answer({ birthdate: '1965-03-15' });
    script.answer({ planStart: '2027-06-01' });
    assert.equal(script.current().id, 'filingStatus');

    assert.equal(script.back(), true);
    assert.equal(script.current().id, 'planStart');
    assert.deepEqual(plain(script.current().value), { planStart: '2027-06-01' });
    assert.equal(script.back(), true);
    assert.deepEqual(plain(script.current().value), { birthdate: '1965-03-15' });
    assert.equal(script.back(), false); // the first question

    // Forward again with the same answers: the same plan
    script.answer(script.current().value);
    script.answer(script.current().value);
    assert.equal(script.plan().shared.birthdate, '1965-03-15');
    assert.equal(script.plan().shared.balancesAsOf, '2027-06-01');
});

test('Back from the summary returns to the last question', () => {
    const script = thomas();
    play(script);
    assert.equal(script.current().done, true);
    assert.ok(script.current().summary.length >= 6);
    for (const line of script.current().summary) assert.ok(en[line.key], `${line.key} has no English`);
    script.back();
    assert.equal(script.current().id, 'annuities');
});

test('an interview carries on where it was left', () => {
    const first = thomas();
    first.answer({ birthdate: '1965-03-15' });
    first.answer({ planStart: '2027-06-01' });
    first.answer({ choice: 'married' });
    first.back();
    const state = plain(first.state());
    assert.equal(state.at, 'filingStatus');

    const second = thomas(state);
    assert.equal(second.current().id, 'filingStatus');
    assert.deepEqual(plain(second.current().value), { choice: 'married' });
    assert.equal(second.plan().shared.birthdate, '1965-03-15');

    const finished = thomas();
    play(finished);
    assert.equal(thomas(plain(finished.state())).done(), true);
});

// --- The defaults to verify ---

test('"Change it" opens a default\'s questions; "That\'s right" doesn\'t', () => {
    for (const id of VERIFIED) {
        const script = thomas();
        const asked = play(script, { [id]: { choice: 'change' } });
        assert.ok(asked.includes(`${id}Change`), id);
        assert.equal(asked.length, ESSENTIALS.length + VERIFIED.length + 1, id);
    }
});

test('changing the money arriving to none leaves one empty row; to three, three', () => {
    const none = thomas();
    play(none, { arrivals: { choice: 'change' }, arrivalsChange: { rows: [] } });
    assert.deepEqual(plain(none.plan().shared.moneyArriving), [{ amount: '0', years: '0', kind: 'afterTax' }]);

    const three = thomas();
    const rows = [{ amount: '50,000', years: '2', kind: 'afterTax' }, { amount: '300000', years: '5', kind: 'taxDeferred' }, { amount: '1', years: '37', kind: 'afterTax' }];
    play(three, { arrivals: { choice: 'change' }, arrivalsChange: { rows } });
    assert.deepEqual(plain(three.plan().shared.moneyArriving),
        [{ amount: '50000', years: '2', kind: 'afterTax' }, { amount: '300000', years: '5', kind: 'taxDeferred' }, { amount: '1', years: '37', kind: 'afterTax' }]);

    const late = thomas();
    play(late, {}, 0);
    const script = thomas();
    while (script.current().id !== 'arrivals') script.answer(script.current().value);
    script.answer({ choice: 'change' });
    assert.equal(script.answer({ rows: [{ amount: '5000', years: '38', kind: 'afterTax' }] }).error.key, 'inputs.arrivalYearsMax');
    assert.equal(script.answer({ rows: [{ amount: '', years: '3', kind: 'afterTax' }] }).error.key, 'thomas.error.rowAmount');
});

test('each default\'s change writes its fields', () => {
    const script = thomas();
    play(script, {
        planAge: { choice: 'change' }, planAgeChange: { age: '90' },
        mix: { choice: 'change' }, mixChange: { stockAllocation: '40', bondAllocation: '40', cashAllocation: '20' },
        returns: { choice: 'change' },
        returnsChange: { stockReturn: '7', stockStdDev: '18', bondReturn: '4', bondStdDev: '5', cashReturn: '3', cashStdDev: '1', stockBondCorrelation: '0.2' },
        conversions: { choice: 'change' }, conversionsChange: { choice: 'off' },
        deduction: { choice: 'change' }, deductionChange: { deduction: '18,500' },
        phaseAges: { choice: 'change' }, phaseAgesChange: { slowGoAge: '72', laterLifeAge: '88' },
        events: { choice: 'change' },
        eventsChange: {
            rows: [
                { kind: 'mortgage', name: '', date: '2036-05-01', monthlyChange: '-1,500', premium: '0', futureDollars: true },
                { kind: 'other', name: ' Travel ', date: '2030-01-01', monthlyChange: '300', premium: '0', futureDollars: false },
                { kind: 'medicare', name: '', date: '', monthlyChange: '', premium: '900', futureDollars: false },
                { kind: 'care', name: '', date: '2054-07-07', monthlyChange: '1000', premium: '0', futureDollars: true },
            ],
        },
        annuities: { choice: 'change' },
        annuitiesChange: {
            rows: [
                { price: '200,000', type: 'spia', paidWith: 'taxDeferred', purchaseDate: '2030-01-01', startDate: '2031-01-01', cola: false },
                { price: '100000', type: 'dia', paidWith: 'afterTax', purchaseDate: '2030-01-01', startDate: '2031-06-01', cola: true },
            ],
        },
    });
    const { shared, runner } = plain(script.plan());

    assert.equal(shared.planThroughAge, '90');
    assert.deepEqual(shared.assets, {
        stockAllocation: '40', stockReturn: '7', stockStdDev: '18', bondAllocation: '40', bondReturn: '4', bondStdDev: '5',
        cashAllocation: '20', cashReturn: '3', cashStdDev: '1', stockBondCorrelation: '0.2',
    });
    assert.equal(shared.allowRothConversions, false);
    assert.equal(shared.standardDeduction, '18500');
    assert.deepEqual(shared.lifePhases, { slowGoAge: '72', laterLifeAge: '88' });
    assert.deepEqual(shared.events, [
        { kind: 'mortgage', date: '2036-05-01', monthlyChange: '-1500', futureDollars: true },
        { kind: 'other', name: 'Travel', date: '2030-01-01', monthlyChange: '300', futureDollars: false },
        { kind: 'medicare', premium: '900', futureDollars: false },
        { kind: 'care', date: '2054-07-07', monthlyChange: '1000', futureDollars: true, followsAge: false },
    ]);
    assert.deepEqual(runner.annuities, [
        { type: 'spia', price: '200000', paidWith: 'taxDeferred', purchaseDate: '2030-01-01', cola: false, ownQuote: false },
        { type: 'dia', price: '100000', paidWith: 'afterTax', purchaseDate: '2030-01-01', startDate: '2031-06-01', cola: true, ownQuote: false },
    ]);
    // And the file format still holds it
    assert.deepEqual(plain(InputsFile.parse(InputsFile.build('runner', TODAY, { shared, runner })).file.inputs), { shared, runner });
});

test('a default\'s wrong change is refused', () => {
    const at = (id) => {
        const script = thomas();
        while (script.current().id !== id) script.answer(script.current().value);
        script.answer({ choice: 'change' });
        return script;
    };
    assert.equal(at('planAge').answer({ age: '57' }).error.key, 'inputs.planAgeRange');
    assert.equal(at('planAge').answer({ age: '111' }).error.key, 'inputs.planAgeRange');
    assert.equal(at('mix').answer({ stockAllocation: '50', bondAllocation: '30', cashAllocation: '10' }).error.key, 'thomas.error.mixTotal');
    assert.equal(at('mix').answer({ stockAllocation: '120', bondAllocation: '-30', cashAllocation: '10' }).error.key, 'thomas.error.percent');
    assert.equal(at('returns').answer({ stockReturn: 'x' }).error.key, 'thomas.error.number');
    assert.equal(at('phaseAges').answer({ slowGoAge: '85', laterLifeAge: '80' }).error.key, 'thomas.error.phaseOrder');
    assert.equal(at('phaseAges').answer({ slowGoAge: '40', laterLifeAge: '80' }).error.key, 'thomas.error.phaseRange');
    const event = (row) => ({ rows: [{ kind: 'other', name: 'Travel', date: '2030-01-01', monthlyChange: '300', premium: '0', futureDollars: false, ...row }] });
    assert.equal(at('events').answer(event({ name: '  ' })).error.key, 'thomas.error.eventName');
    assert.equal(at('events').answer(event({ monthlyChange: '0' })).error.key, 'thomas.error.eventChange');
    assert.equal(at('events').answer(event({ date: '2026-01-01' })).error.key, 'inputs.date.range');
    assert.equal(at('events').answer({ rows: [event({ kind: 'care' }).rows[0], event({ kind: 'care' }).rows[0]] }).error.key, 'thomas.error.eventOnce');
    const annuity = (row) => ({ rows: [{ price: '100000', type: 'dia', paidWith: 'afterTax', purchaseDate: '2030-01-01', startDate: '2031-01-01', cola: false, ...row }] });
    assert.equal(at('annuities').answer(annuity({ price: '0' })).error.key, 'thomas.error.rowAmount');
    assert.equal(at('annuities').answer(annuity({ purchaseDate: '2026-01-01' })).error.key, 'inputs.date.range');
    assert.equal(at('annuities').answer(annuity({ startDate: '2033-01-01' })).error.key, 'inputs.date.range'); // more than 2 years on
});

test('Medicare is offered only to a household that turns 65 during the plan', () => {
    const script = thomas();
    script.answer({ birthdate: '1955-01-01' }); // 72 when the plan starts
    while (script.current().id !== 'events') script.answer(script.current().value);
    script.answer({ choice: 'change' });
    const medicare = { rows: [{ kind: 'medicare', name: '', date: '', monthlyChange: '', premium: '900', futureDollars: false }] };
    assert.equal(script.answer(medicare).error.key, 'thomas.error.eventMedicare');
});

// --- A tier's limits ---

test('a default the visitor\'s tier can\'t change is said, not asked, at its Free value', () => {
    const script = thomas({ can: nothing });
    const asked = play(script);
    assert.deepEqual(asked, [...ESSENTIALS, ...VERIFIED]);

    const locked = Array.from(script.questions).filter((q) => q.locked).map((q) => q.id);
    assert.deepEqual(locked, ['arrivals', 'returns', 'conversions', 'deduction', 'events', 'annuities']);
    for (const question of script.questions.filter((q) => q.locked)) assert.equal(question.input.type, 'stated', question.id);

    const { shared, runner } = plain(script.plan());
    assert.deepEqual(shared.moneyArriving, [{ amount: '0', years: '10', kind: 'afterTax' }]);
    assert.equal(shared.allowRothConversions, false);
    assert.equal(shared.standardDeduction, '16000');
    assert.deepEqual(runner.annuities, []);

    // What he says is the plan's own: no money arriving, conversions off
    const said = (id) => {
        const again = thomas({ can: nothing });
        while (again.current().id !== id) again.answer(again.current().value);
        return Array.from(again.current().says, (line) => line.key);
    };
    assert.deepEqual(said('arrivals'), ['thomas.q.arrivals.none']);
    assert.deepEqual(said('conversions'), ['thomas.q.conversions.off']);
});

test('a locked default can\'t be changed even when asked to', () => {
    const script = thomas({ can: nothing });
    const asked = play(script, { arrivals: { choice: 'change' }, annuities: { choice: 'change' } });
    assert.ok(!asked.includes('arrivalsChange') && !asked.includes('annuitiesChange'));
});

test('a married Free visitor\'s standard deduction is the married Free value', () => {
    const script = thomas({ can: nothing });
    play(script, { filingStatus: { choice: 'married' } });
    assert.equal(script.plan().shared.standardDeduction, '32000');
});

test('without the rising payment, an annuity row has no such box and none is saved', () => {
    const script = thomas({ can: (feature) => feature !== 'annuity-cola' });
    const edit = script.questions.find((q) => q.id === 'annuitiesChange');
    assert.ok(!edit.input.columns.some((column) => column.name === 'cola'));
    play(script, {
        annuities: { choice: 'change' },
        annuitiesChange: { rows: [{ price: '100000', type: 'spia', paidWith: 'afterTax', purchaseDate: '2030-01-01', startDate: '', cola: true }] },
    });
    assert.equal(script.plan().runner.annuities[0].cola, false);
});

// --- A Spending Optimizer file ---

test('a Spending Optimizer file leaves two questions: the Social Security start and the spend', () => {
    const base = example('version-3-optimizer');
    const script = thomas({ base });
    assert.equal(script.current().total, 2);
    const asked = play(script, { socialSecurityStart: { age: '70' }, spend: { monthly: '6,000' } });
    assert.deepEqual(asked, ['socialSecurityStart', 'spend']);

    const { shared, runner } = plain(script.plan());
    assert.deepEqual(shared, plain(base.shared));
    // The file's own benefit at 67, moved to the start chosen
    assert.deepEqual(runner.socialSecurity, { startDate: '2039-07-07', monthlyAmount: String(Math.round(3600 * 1.24)) });
    assert.equal(runner.monthlySpending, '6000');
    assert.deepEqual(runner.annuities, []);
    assert.equal(PlanRequest.complete({ shared, runner }), true);
});

test('with an Optimizer file the spend has no default and must be given', () => {
    const script = thomas({ base: example('version-3-optimizer') });
    script.answer(script.current().value);
    assert.deepEqual(plain(script.current().value), { monthly: '' });
    assert.equal(script.answer({ monthly: '' }).error.key, 'thomas.error.spend');
});

// --- THE GUARD ---

// Every field the file format's shared and runner parts hold, as dotted paths; a list is one field
function paths(value, prefix) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
    return Object.entries(value).flatMap(([name, part]) => paths(part, `${prefix}.${name}`));
}

test('THE GUARD: every field of the inputs file is asked, verified or deliberately left at its default', () => {
    const script = thomas();
    const known = new Set([...script.questions.flatMap((question) => question.fills), ...ThomasScript.FIXED]);
    // The format's own idea of a file: what it writes for a plan holding every optional part
    const full = plain(script.plan());
    full.shared.roth.total = '20000';
    full.shared.brokerage.total = '400000';
    const written = JSON.parse(InputsFile.build('runner', TODAY, full)).inputs;
    const fields = [...paths(written.shared, 'shared'), ...paths(written.runner, 'runner'),
        ...paths(example('version-3-runner').shared, 'shared'), ...paths(example('version-3-runner').runner, 'runner')];
    for (const path of new Set(fields)) {
        assert.ok(known.has(path), `${path} is an input Thomas doesn't know: ask it, verify it, or add it to ThomasScript.FIXED`);
    }
    // And nothing he claims to fill is made up
    for (const path of known) assert.ok(fields.includes(path), `${path} isn't a field of the inputs file`);
});

test('every question\'s tab, labels and choices have English', () => {
    const keys = new Set();
    for (const can of [everything, nothing]) {
        for (const question of thomas({ can }).questions) {
            const { input } = question;
            (input.options ?? []).forEach((option) => keys.add(option.label));
            (input.fields ?? []).forEach((f) => f.label && keys.add(f.label));
            (input.columns ?? []).forEach((column) => {
                keys.add(column.label);
                (column.options ?? []).forEach(([, label]) => keys.add(label));
            });
            if (input.type === 'rows') [input.none, input.add].forEach((key) => keys.add(key));
        }
    }
    for (const key of keys) assert.ok(en[key], `${key} has no English`);
});
