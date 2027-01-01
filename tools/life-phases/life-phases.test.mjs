// Checks the Life Phases tab's dates and arithmetic (wwwroot/life-phases.js; run by ci.yml: node --test): which named
// phases a plan has and when, the ages they may start at, when Medicare starts, its estimate and an event's net change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {} };
for (const script of ['date-fields.js', 'life-phases.js']) vm.runInNewContext(readFileSync(join(wwwroot, script), 'utf8'), context);
const { LifePhases } = context.window;
// Values made inside the VM have their own prototypes, which deepEqual tells apart
const plain = (value) => JSON.parse(JSON.stringify(value));

// Born July 7, 1969, the plan from March 15, 2027 through age 95, working to June 30, 2031
const PLAN = { birthdate: '1969-07-07', planStart: '2027-03-15', years: 38, lastDayOfWork: '2031-06-30', slowGoAge: 75, laterLifeAge: 85 };
const phases = (change = {}) => plain(LifePhases.phases({ ...PLAN, ...change })).map((p) => `${p.key} ${p.start} ${p.end} ${p.fromAge}-${p.toAge}`);

test("a worker's four phases, covering the plan to its last day", () => {
    assert.deepEqual(phases(), [
        'working 2027-03-15 2031-06-30 57-61',
        'goGo 2032-01-01 2044-12-31 62-75',
        'slowGo 2045-01-01 2054-12-31 75-85',
        'laterLife 2055-01-01 2065-03-14 85-95',
    ]);
});

test('without a job there are no working years: the go-go years start with the plan', () => {
    for (const lastDayOfWork of [null, '', '0031-06-30', '2027-03-14']) {
        assert.equal(phases({ lastDayOfWork })[0], 'goGo 2027-03-15 2044-12-31 57-75', String(lastDayOfWork));
    }
});

test('work to December 31 is followed by the go-go years the next day', () => {
    assert.deepEqual(phases({ lastDayOfWork: '2031-12-31' }).slice(0, 2), ['working 2027-03-15 2031-12-31 57-62', 'goGo 2032-01-01 2044-12-31 62-75']);
});

test('a later phase starts at its age even while the person still works, leaving no go-go years', () => {
    assert.deepEqual(phases({ lastDayOfWork: '2046-06-30' }).slice(0, 2), ['working 2027-03-15 2044-12-31 57-75', 'slowGo 2045-01-01 2054-12-31 75-85']);
    // Work ending in the year before it: the go-go years would start the same day
    assert.deepEqual(phases({ lastDayOfWork: '2044-06-30' }).map((p) => p.split(' ')[0]), ['working', 'slowGo', 'laterLife']);
});

test('a phase the plan never reaches, or has already passed, is left out', () => {
    assert.deepEqual(phases({ years: 10 }).map((p) => p.split(' ')[0]), ['working', 'goGo']);
    assert.deepEqual(phases({ birthdate: '1947-07-07', lastDayOfWork: null }).map((p) => p.split(' ')[0]), ['slowGo', 'laterLife']);
    assert.deepEqual(phases({ birthdate: '1937-07-07', lastDayOfWork: null }).map((p) => p.split(' ')[0]), ['laterLife']);
    // The January 1 after the last day of the plan
    assert.deepEqual(phases({ planStart: '2027-01-01', years: 18 }).at(-1).split(' ')[0], 'goGo');
    assert.deepEqual(phases({ planStart: '2027-01-01', years: 19 }).at(-1), 'slowGo 2045-01-01 2045-12-31 75-76');
});

test('phases cover the plan in order without overlapping, whatever the plan', () => {
    for (const birthdate of ['1945-01-01', '1958-02-28', '1969-07-07', '1985-12-31']) {
        for (const planStart of ['2026-01-01', '2027-03-15', '2028-02-29']) {
            for (const years of [1, 9, 38]) {
                for (const lastDayOfWork of [null, '2027-12-31', '2040-06-30']) {
                    const list = plain(LifePhases.phases({ ...PLAN, birthdate, planStart, years, lastDayOfWork }));
                    const what = JSON.stringify([birthdate, planStart, years, lastDayOfWork, list]);
                    assert.ok(list.length > 0 && list[0].start === planStart, what);
                    list.forEach((p, i) => {
                        assert.ok(p.start <= p.end, what);
                        if (i > 0) assert.ok(list[i - 1].end < p.start, what);
                    });
                }
            }
        }
    }
});

test('no phases until the plan is known', () => {
    for (const change of [{ birthdate: '' }, { birthdate: '0069-07-07' }, { planStart: '' }, { years: null }, { years: 0 }, { birthdate: '2030-01-01' }]) {
        assert.deepEqual(phases(change), [], JSON.stringify(change));
        assert.equal(LifePhases.ageRange({ ...PLAN, ...change }), null);
    }
});

test('the first January 1 at an age: a January 1 birthday counts that day', () => {
    assert.equal(LifePhases.januaryAtAge('1969-07-07', 75), '2045-01-01');
    assert.equal(LifePhases.januaryAtAge('1969-01-01', 75), '2044-01-01');
    assert.equal(LifePhases.januaryAtAge('1968-12-31', 75), '2044-01-01');
});

test('the ages a phase may start at each give a phase inside the plan', () => {
    const range = plain(LifePhases.ageRange(PLAN));
    assert.deepEqual(range, { low: 57, high: 95 });
    for (let age = range.low; age <= range.high; age++) {
        assert.ok(phases({ lastDayOfWork: null, slowGoAge: age, laterLifeAge: 120 }).some((p) => p.startsWith('slowGo')), String(age));
    }
    assert.ok(!phases({ slowGoAge: range.high + 1, laterLifeAge: 120 }).some((p) => p.startsWith('slowGo')));
});

test('Medicare starts on the first day of the month someone turns 65', () => {
    assert.equal(LifePhases.medicareDate('1969-07-07'), '2034-07-01');
    assert.equal(LifePhases.medicareDate('1969-07-01'), '2034-07-01');
    assert.equal(LifePhases.medicareDate('1968-02-29'), '2033-02-01');
    assert.equal(LifePhases.medicareDate(''), null);
});

test('Medicare applies to someone under 65 when the plan starts, if it starts before the plan ends', () => {
    const applies = (change) => LifePhases.medicareApplies({ ...PLAN, ...change });
    assert.equal(applies({}), true);
    assert.equal(applies({ birthdate: '1962-03-15' }), false, '65 on the plan start');
    assert.equal(applies({ birthdate: '1962-03-16' }), true, 'the day before turning 65');
    assert.equal(applies({ birthdate: '1950-01-01' }), false);
    assert.equal(applies({ years: 7 }), false, 'the plan ends March 15, 2034');
    assert.equal(applies({ years: 8 }), true);
    assert.equal(applies({ birthdate: '' }), false);
});

test('the Medicare estimate: one person and two, in whole dollars', () => {
    const costs = { partB: 202.9, partD: 38.99, supplement: 190 };
    assert.deepEqual(plain(LifePhases.medicareEstimate(costs, 1)), { perPerson: 431.89, exact: 431.89, total: 432 });
    assert.deepEqual(plain(LifePhases.medicareEstimate(costs, 2)), { perPerson: 431.89, exact: 863.78, total: 864 });
});

test("an event's monthly change: Medicare's is its costs less the premium that ends", () => {
    assert.equal(LifePhases.monthlyChange({ kind: 'mortgage', monthlyChange: -500 }), -500);
    assert.equal(LifePhases.monthlyChange({ kind: 'medicare', premium: 1400, costs: 432 }), -968);
    assert.equal(LifePhases.monthlyChange({ kind: 'medicare', premium: 0, costs: 432 }), 432);
    assert.equal(LifePhases.monthlyChange({ kind: 'other', monthlyChange: 300 }), 300);
});

// --- An event's age beside its date (#189) ---

test('an age gives the birthday at that age', () => {
    assert.equal(LifePhases.dateAtAge('1969-07-07', 72), '2041-07-07');
    assert.equal(LifePhases.dateAtAge('1968-02-29', 73), '2041-02-28');
    assert.equal(LifePhases.dateAtAge('1968-02-29', 76), '2044-02-29');
    for (const [birthdate, age] of [['', 72], ['0069-07-07', 72], ['1969-07-07', 72.5], ['1969-07-07', -1], ['1969-07-07', NaN]]) {
        assert.equal(LifePhases.dateAtAge(birthdate, age), null, `${birthdate} ${age}`);
    }
});

test('a date gives the nearest whole age', () => {
    const age = (date) => LifePhases.nearestAge('1969-07-07', date);
    assert.equal(age('2041-07-07'), 72, 'the birthday itself');
    assert.equal(age('2041-07-06'), 72, 'the day before it');
    assert.equal(age('2041-07-08'), 72, 'the day after it');
    assert.equal(age('2041-03-01'), 72, 'nearer the next birthday');
    assert.equal(age('2040-10-01'), 71, 'nearer the last birthday');
    assert.equal(age('2041-01-04'), 71, 'just short of halfway');
    assert.equal(age('2041-01-07'), 72, 'just past halfway');
});

test('the age a date shows gives back that age', () => {
    for (const date of ['2041-07-07', '2041-03-01', '2040-10-01', '2054-12-31', '2027-03-15']) {
        const age = LifePhases.nearestAge('1969-07-07', date);
        assert.equal(LifePhases.nearestAge('1969-07-07', LifePhases.dateAtAge('1969-07-07', age)), age, date);
    }
});

test('there is no age without two plausible dates, the birthdate first', () => {
    for (const [birthdate, date] of [['', '2041-07-07'], ['1969-07-07', ''], ['1969-07-07', '0041-07-07'], ['1969-07-07', '1969-07-07'], ['1969-07-07', '1960-01-01']]) {
        assert.equal(LifePhases.nearestAge(birthdate, date), null, `${birthdate} ${date}`);
    }
});

test("a Later-life care event starts on the birthday at the tab's age, or with the plan for someone past it", () => {
    assert.equal(LifePhases.careDate(PLAN), '2054-07-07');
    assert.equal(LifePhases.careDate({ ...PLAN, laterLifeAge: 88 }), '2057-07-07');
    assert.equal(LifePhases.careDate({ ...PLAN, birthdate: '1940-07-07' }), '2027-03-15');
    assert.equal(LifePhases.careDate({ ...PLAN, birthdate: '' }), null);
});
