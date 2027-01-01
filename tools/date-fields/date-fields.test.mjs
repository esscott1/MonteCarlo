// Checks the date fields' shared rules (wwwroot/date-fields.js; run by ci.yml: node --test): which dates count as
// plausible (the only kind a following field or lookup acts on), the date arithmetic, and every date field's earliest and
// latest date, with the fallback bounds that keep a year to four digits while a fact it needs isn't a date yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const script = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot', 'date-fields.js');
const context = { window: {} };
vm.runInNewContext(readFileSync(script, 'utf8'), context);
const DateFields = context.window.DateFields;
const { isPlausible, addDays, addMonths, addYears, today, defaultPlanStart, range, inRange, KINDS, EARLIEST, LATEST, FIRST_TAX_YEAR,
    FIRST_PLAN_START, wholeAge, ageOn, yearsToAge, ageAfterYears, planAgeRange } = DateFields;
const plain = (value) => JSON.parse(JSON.stringify(value));

const TODAY = '2026-12-27';
// The pages' defaults: born July 7, 1969, the plan starting January 1, 2027 for 30 years (ending January 1, 2057)
const FACTS = { birthdate: '1969-07-07', retirementDate: '2027-01-01', years: 30 };
const bounds = (kind, facts = FACTS) => plain(range(kind, facts, TODAY));

test('the constants', () => {
    assert.equal(FIRST_TAX_YEAR, 2026);
    assert.equal(FIRST_PLAN_START, '2027-01-01');
    assert.equal(EARLIEST, '1900-01-01');
    assert.equal(LATEST, '2200-12-31');
    assert.deepEqual(plain(KINDS), ['birthdate', 'retirementDate', 'socialSecurityStartDate', 'employmentStartDate',
        'employmentEndDate', 'annuityPurchaseDate', 'annuityStartDate', 'graduatedDate']);
});

test('plausible dates: a real yyyy-mm-dd date from 1900 through 2200', () => {
    for (const value of ['1900-01-01', '2200-12-31', '2030-01-15', '2028-02-29']) assert.equal(isPlausible(value), true, value);
    for (const value of ['1899-12-31', '2201-01-01', '0002-01-15', '0020-01-15', '0203-01-15', '196900-07-07', '2030-02-30',
        '2027-02-29', '2030-13-01', '2030-1-15', '', null, undefined, 20300115]) {
        assert.equal(isPlausible(value), false, String(value));
    }
});

test('date arithmetic clamps like DateOnly', () => {
    assert.equal(addYears('2024-02-29', 1), '2025-02-28');
    assert.equal(addYears('1969-07-07', 62), '2031-07-07');
    assert.equal(addMonths('2025-08-31', 6), '2026-02-28');
    assert.equal(addMonths('2028-07-07', 6), '2029-01-07');
    assert.equal(addDays('2030-01-01', -1), '2029-12-31');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test("today is the visitor's local date", () => {
    assert.equal(today(new Date(2026, 11, 27, 23, 59)), '2026-12-27');
    assert.equal(today(new Date(2027, 0, 5, 0, 1)), '2027-01-05');
});

test("the plan start's default: the first of the visitor's month, from January 1, 2027", () => {
    for (const [date, expected] of [
        [new Date(2026, 11, 30), '2027-01-01'],
        [new Date(2027, 0, 31), '2027-01-01'],
        [new Date(2027, 1, 1), '2027-02-01'],
        [new Date(2027, 2, 15), '2027-03-01'],
        [new Date(2027, 2, 31, 23, 59), '2027-03-01'],
        [new Date(2027, 3, 1, 0, 1), '2027-04-01'],
        [new Date(2028, 1, 29), '2028-02-01'],
        [new Date(2031, 11, 20), '2031-12-01'],
        // A computer clock set wrong
        [new Date(1980, 0, 1), '2027-01-01'],
        [new Date(9999, 5, 1), '2027-01-01'],
    ]) assert.equal(defaultPlanStart(date), expected, String(date));
});

test('the birthdate: from 100 years ago to today', () => {
    assert.deepEqual(bounds('birthdate'), { min: '1926-12-27', max: '2026-12-27' });
    assert.deepEqual(bounds('birthdate', {}), { min: '1926-12-27', max: '2026-12-27' });
});

test('the plan start: no earlier than the first tax year and after the birthdate, no later than age 100', () => {
    assert.deepEqual(bounds('retirementDate'), { min: '2026-01-01', max: '2069-07-07' });
    // Born after the first tax year began: the day after the birthdate
    assert.deepEqual(bounds('retirementDate', { birthdate: '2026-03-04' }), { min: '2026-03-05', max: '2126-03-04' });
    assert.deepEqual(bounds('retirementDate', {}), { min: '2026-01-01', max: LATEST });
    assert.deepEqual(bounds('retirementDate', { birthdate: '0002-07-07' }), { min: '2026-01-01', max: LATEST });
});

test('the Social Security start: the 62nd to the 70th birthday', () => {
    assert.deepEqual(bounds('socialSecurityStartDate'), { min: '2031-07-07', max: '2039-07-07' });
    assert.deepEqual(bounds('socialSecurityStartDate', { birthdate: '0196-07-07' }), { min: EARLIEST, max: LATEST });
});

test('the job start: from the birthdate to the day before the plan ends', () => {
    assert.deepEqual(bounds('employmentStartDate'), { min: '1969-07-07', max: '2056-12-31' });
    assert.deepEqual(bounds('employmentStartDate', { birthdate: '1969-07-07', retirementDate: '2027-01-01', years: 0 }), { min: '1969-07-07', max: LATEST });
    assert.deepEqual(bounds('employmentStartDate', { retirementDate: '2027-01-01', years: 30 }), { min: EARLIEST, max: '2056-12-31' });
});

test("the job end: after the plan start, to the plan's end", () => {
    assert.deepEqual(bounds('employmentEndDate'), { min: '2027-01-02', max: '2057-01-01' });
    // A plan start but no horizon: only the lower bound is known
    assert.deepEqual(bounds('employmentEndDate', { retirementDate: '2027-01-01' }), { min: '2027-01-02', max: LATEST });
    assert.deepEqual(bounds('employmentEndDate', {}), { min: EARLIEST, max: LATEST });
});

test('the purchase date: the plan start to the day before the plan ends', () => {
    assert.deepEqual(bounds('annuityPurchaseDate'), { min: '2027-01-01', max: '2056-12-31' });
    assert.deepEqual(bounds('annuityPurchaseDate', { retirementDate: '0002-01-01', years: 30 }), { min: EARLIEST, max: LATEST });
});

test("a withdrawal change's date: January 1 of the plan's second calendar year to January 1 of its last year", () => {
    assert.deepEqual(bounds('graduatedDate', { retirementDate: '2026-07-01', years: 30 }), { min: '2027-01-01', max: '2056-01-01' });
    // A plan that ends on January 1 has no days in that year, so its last year is the one before (MoneyArrival.LastYear)
    assert.deepEqual(bounds('graduatedDate'), { min: '2028-01-01', max: '2056-01-01' });
    assert.deepEqual(bounds('graduatedDate', { retirementDate: '2027-01-01' }), { min: '2028-01-01', max: LATEST });
    assert.deepEqual(bounds('graduatedDate', { retirementDate: '0002-01-01', years: 30 }), { min: EARLIEST, max: LATEST });
});

test("a DIA's start: after its purchase and within two years of it", () => {
    assert.deepEqual(bounds('annuityStartDate', { ...FACTS, purchaseDate: '2030-01-15' }), { min: '2030-01-16', max: '2032-01-15' });
    assert.deepEqual(bounds('annuityStartDate', { ...FACTS, purchaseDate: '0002-01-15' }), { min: EARLIEST, max: LATEST });
    // There is no annuity already owned any more (#159): without a purchase date there's no range to give
    assert.deepEqual(bounds('annuityStartDate', { ...FACTS, owned: true }), { min: EARLIEST, max: LATEST });
});

test('a horizon that runs past 2200 counts as no plan end', () => {
    assert.deepEqual(bounds('annuityPurchaseDate', { retirementDate: '2027-01-01', years: 500 }), { min: '2027-01-01', max: LATEST });
});

test('every bound is plausible, so the year keeps four digits', () => {
    const factSets = [FACTS, {}, { birthdate: '0002-07-07', retirementDate: '196900-07-07', years: -3 },
        { ...FACTS, purchaseDate: '2030-01-15' }];
    for (const kind of KINDS) {
        for (const facts of factSets) {
            const { min, max } = range(kind, facts, TODAY);
            assert.ok(isPlausible(min) && isPlausible(max), `${kind} ${JSON.stringify(facts)}: ${min} to ${max}`);
        }
    }
});

test('an unknown field kind gets the fallback bounds', () => {
    assert.deepEqual(bounds('somethingElse'), { min: EARLIEST, max: LATEST });
});

// Plan through age (#166; specs/028-plan-through-age/data-model.md)
const PLANS = [
    // birthdate, plan start, age at the start, years to 95, the plan's end
    ['1969-07-07', '2027-01-01', 57, 38, '2065-01-01'],
    ['1969-07-07', '2026-12-29', 57, 38, '2064-12-29'],
    ['1969-07-07', '2027-07-06', 57, 38, '2065-07-06'],
    ['1969-07-07', '2027-07-07', 58, 37, '2064-07-07'],
    ['1969-07-07', '2027-07-08', 58, 37, '2064-07-08'],
    ['1960-02-29', '2027-02-27', 66, 29, '2056-02-27'],
    ['1960-02-29', '2027-02-28', 67, 28, '2055-02-28'],
];

test('an age gives the years to the plan\'s anniversary while the visitor is that age, and the years give it back', () => {
    for (const [birth, start, age, years, end] of PLANS) {
        const label = `${birth} ${start}`;
        assert.equal(wholeAge(birth, start), age, label);
        assert.equal(yearsToAge(birth, start, 95), years, label);
        assert.equal(ageAfterYears(birth, start, years), 95, label);
        assert.equal(addYears(start, years), end, label);
        assert.equal(wholeAge(birth, end), 95, label);
    }
});

test('the age on a date, in completed years and months', () => {
    // specs/031-social-security-age/research.md, R1
    for (const [birth, date, years, months] of [
        ['1969-07-07', '2031-07-07', 62, 0],
        ['1969-07-07', '2033-08-07', 64, 1],
        ['1969-07-07', '2033-11-06', 64, 3],
        ['1969-07-07', '2033-11-07', 64, 4],
        ['1969-07-07', '2034-07-06', 64, 11],
        ['1969-07-07', '2039-07-07', 70, 0],
        ['1969-08-31', '2033-02-28', 63, 6],
        ['1972-02-29', '2034-02-28', 62, 0],
        ['1972-02-29', '2034-03-28', 62, 0],
        ['1972-02-29', '2034-03-29', 62, 1],
    ]) assert.deepEqual({ ...ageOn(birth, date) }, { years, months }, `${birth} on ${date}`);

    for (const [birth, date] of [['', '2031-07-07'], ['1969-07-07', ''], ['0002-07-07', '2031-07-07'], ['1969-07-07', '0203-07-07'],
        ['1969-07-07', '1969-07-07'], ['1969-07-07', '1969-07-06']]) assert.equal(ageOn(birth, date), null, `${birth} on ${date}`);
});

test('the ages a plan may run through', () => {
    assert.deepEqual(plain(planAgeRange('1969-07-07', '2027-01-01')), { low: 58, high: 110 });
    assert.deepEqual(plain(planAgeRange('1969-07-07', '2027-01-01', 100)), { low: 58, high: 110 });
    assert.deepEqual(plain(planAgeRange('2021-06-01', '2027-01-01', 100)), { low: 6, high: 105 });
    assert.deepEqual(plain(planAgeRange('2021-06-01', '2027-01-01')), { low: 6, high: 110 });
});

test('no age or years without two plausible dates, the birthdate first', () => {
    for (const [birth, start] of [['', '2027-01-01'], ['1969-07-07', ''], ['0196-07-07', '2027-01-01'], ['1969-07-07', '0002-01-01'],
        ['2027-01-01', '2027-01-01'], ['2027-01-02', '2027-01-01'], [undefined, undefined]]) {
        const label = `${birth} ${start}`;
        assert.equal(wholeAge(birth, start), null, label);
        assert.equal(yearsToAge(birth, start, 95), null, label);
        assert.equal(ageAfterYears(birth, start, 38), null, label);
        assert.equal(planAgeRange(birth, start), null, label);
    }
});

test('in range includes both ends', () => {
    const r = { min: '2027-01-01', max: '2056-12-31' };
    assert.equal(inRange('2027-01-01', r), true);
    assert.equal(inRange('2056-12-31', r), true);
    assert.equal(inRange('2026-12-31', r), false);
    assert.equal(inRange('2057-01-01', r), false);
});
