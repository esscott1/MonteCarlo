// Thomas's questions (#190; specs/036-play-the-game): the advisor at the bank in Play the game builds a plan by asking.
// This is the script alone - which questions, in which order, what each fills, and what a right answer is. thomas.js
// draws it and says it; nothing here touches the page, so tools/thomas-script/thomas-script.test.mjs plays it whole.
//
// The plan is the saved inputs file's own { shared, runner } (inputs-file.js), starting as the Scenario runner's
// defaults (DEFAULTS; the test reads index.html to keep them so) held to what the visitor's tier may change
// (PlanRequest.limit). First the essentials, one at a time. Then each default the plan would otherwise use is stated
// for the visitor to keep or change; one whose feature the visitor lacks is only stated. A file the Spending Optimizer
// saved (`base`) has everything but the monthly spend and the Social Security start, so only those are asked.
//
// An answer is an object of field values as the strings a field holds ({ birthdate: '1969-07-07' }), a choice's
// { choice }, or a list's { rows }. Every answer is kept by its question's id, and the plan is always those answers
// played again in order over the defaults, so going back changes nothing until an answer does. A message is
// { key, values }: thomas.js translates it, and formats a value given as { date } or { money }.
//
// THE GUARD: every field of the file's shared and runner parts is in some question's `fills` or in FIXED, which the
// test checks against the file format, so a new input fails CI until Thomas knows about it.
window.ThomasScript = (() => {
    const TABS = ['demographics', 'assetClasses', 'yourMoney', 'otherIncome', 'employment', 'lifePhases', 'annuity'];
    // Deliberately not asked: the job's start follows the day the plan starts, and the game always runs 99 markets
    const FIXED = ['shared.job.startDate', 'runner.iterations'];
    const MAX_ARRIVALS = 3;
    const MAX_EVENTS = 7;
    const MAX_ANNUITIES = 3;
    const MAX_NAME = 40;
    const SOCIAL_SECURITY_AGE = 62;   // the Scenario runner's default start: the 62nd birthday

    const planStartFor = (today) => {
        const { FIRST_PLAN_START } = window.DateFields;
        const first = `${today.slice(0, 7)}-01`;
        return first > FIRST_PLAN_START ? first : FIRST_PLAN_START;
    };

    // The Scenario runner's defaults, as its fields hold them (index.html), on the day given
    function defaults(today) {
        const start = planStartFor(today);
        const birthdate = '1969-07-07';
        return {
            shared: {
                balancesAsOf: start,
                birthdate,
                filingStatus: 'single',
                planThroughAge: '95',
                assets: {
                    stockAllocation: '60', stockReturn: '8', stockStdDev: '19',
                    bondAllocation: '30', bondReturn: '4.5', bondStdDev: '4',
                    cashAllocation: '10', cashReturn: '3.5', cashStdDev: '1',
                    stockBondCorrelation: '0.1',
                },
                taxDeferred: '1000000',
                roth: { basis: '15000', gain: '5000' },
                brokerage: { basis: '100000', gain: '300000' },
                allowRothConversions: true,
                moneyArriving: [{ amount: '1000000', years: '10', kind: 'afterTax' }],
                job: { monthlyPay: '0', startDate: start, lastDay: '' },
                standardDeduction: '16000',
                lifePhases: { slowGoAge: '75', laterLifeAge: '85' },
                events: [],
            },
            runner: {
                monthlySpending: '8000',
                iterations: '99',
                socialSecurity: { startDate: window.DateFields.addYears(birthdate, SOCIAL_SECURITY_AGE), monthlyAmount: '2750' },
                annuities: [],
            },
        };
    }

    // --- Reading answers ---

    const clone = (value) => JSON.parse(JSON.stringify(value));
    const message = (key, values = {}) => ({ key, values });
    const digits = (text) => String(text ?? '').replace(/,/g, '').trim();
    // A whole, non-negative amount, or null
    const amount = (text) => (/^\d+$/.test(digits(text)) ? Number(digits(text)) : null);
    const whole = (text) => (/^\d+$/.test(String(text ?? '').trim()) ? Number(String(text).trim()) : null);
    const numeric = (text) => (/^-?(\d+|\d*\.\d+)$/.test(String(text ?? '').trim()) ? Number(String(text).trim()) : null);
    const signed = (text) => (/^-?\d+$/.test(digits(text)) ? Number(digits(text)) : null);
    const of = (text) => Number(digits(text)) || 0;

    const years = (shared) => {
        const age = whole(shared.planThroughAge);
        return age === null ? null : window.DateFields.yearsToAge(shared.birthdate, shared.balancesAsOf, age);
    };
    const facts = (shared) => ({ birthdate: shared.birthdate, retirementDate: shared.balancesAsOf, years: years(shared) });
    const planEnd = (shared) => (years(shared) > 0 ? window.DateFields.addYears(shared.balancesAsOf, years(shared)) : null);

    function dateError(kind, value, shared, today, extra = {}) {
        const { isPlausible, range, inRange } = window.DateFields;
        if (!isPlausible(value)) return message('inputs.date.incomplete');
        const bounds = range(kind, { ...facts(shared), ...extra }, today);
        return inRange(value, bounds) ? null : message('inputs.date.range', { min: { date: bounds.min }, max: { date: bounds.max } });
    }

    // --- What follows an answer, as on the Scenario runner ---

    // The plan must run at least a year past the age at its start
    function holdPlanAge(shared) {
        const range = window.DateFields.planAgeRange(shared.birthdate, shared.balancesAsOf);
        const age = whole(shared.planThroughAge);
        if (range && (age === null || age < range.low)) shared.planThroughAge = String(Math.min(range.high, Math.max(range.low, 95)));
    }

    // The benefit at 67 behind the plan's claim
    const benefitAt67 = (plan) => Math.round(
        of(plan.runner.socialSecurity.monthlyAmount) / window.SocialSecurityShape.shareOnDate(plan.shared.birthdate, plan.runner.socialSecurity.startDate));

    function claim(plan, at67, age) {
        const { shareAtMonths } = window.SocialSecurityShape;
        plan.runner.socialSecurity = {
            startDate: window.DateFields.addYears(plan.shared.birthdate, age),
            monthlyAmount: String(Math.round(at67 * shareAtMonths(age * 12))),
        };
    }

    const claimAge = (plan) => {
        const { EARLIEST, LATEST } = window.SocialSecurityShape;
        const age = window.DateFields.wholeAge(plan.shared.birthdate, plan.runner.socialSecurity.startDate);
        return Math.min(Math.max(age ?? SOCIAL_SECURITY_AGE, EARLIEST), LATEST);
    };

    // --- The questions ---

    const field = (name, type, label = null) => ({ name, type, label });
    const fields = (...list) => ({ type: 'fields', fields: list });
    const choice = (...options) => ({ type: 'choice', options: options.map(([value, label]) => ({ value, label })) });
    const KEEP_OR_CHANGE = choice(['keep', 'thomas.keep'], ['change', 'thomas.change']);

    function questions({ can, today, base }) {
        const split = can('account-basis-split');
        const account = (id, name, ask, fill) => ({
            id, tab: 'yourMoney', kind: 'essential', fills: [`shared.${name}.basis`, `shared.${name}.gain`, `shared.${name}.total`], names: fill,
            input: split ? fields(field('basis', 'money', 'thomas.label.basis'), field('gain', 'money', 'thomas.label.gain')) : fields(field('total', 'money')),
            says: () => [message(ask)],
            initial: (plan) => (split
                ? { basis: plan.shared[name].basis, gain: plan.shared[name].gain }
                : { total: plan.shared[name].total ?? String(of(plan.shared[name].basis) + of(plan.shared[name].gain)) }),
            check: (answer) => (Object.values(answer).every((text) => amount(text) !== null) ? null : message('thomas.error.amount')),
            apply: (answer, plan) => {
                plan.shared[name] = answer.total !== undefined
                    ? { basis: digits(answer.total), gain: '0', total: digits(answer.total) }
                    : { basis: digits(answer.basis), gain: digits(answer.gain) };
            },
        });

        // A default stated, to keep or change; `edit` is the question "Change it" opens. Without the feature it needs,
        // it's said and not asked.
        const verify = (id, tab, needs, says, edit) => {
            const locked = needs !== null && !can(needs);
            return [
                {
                    id, tab, kind: 'verify', needs, locked, fills: edit.fills, names: edit.names,
                    input: locked ? { type: 'stated' } : KEEP_OR_CHANGE,
                    says: (plan) => [].concat(says(plan)),
                    initial: () => ({ choice: 'keep' }),
                    check: (answer) => (locked || ['keep', 'change'].includes(answer.choice) ? null : message('thomas.error.choose')),
                    apply: () => { },
                },
                { ...edit, id: `${id}Change`, tab, kind: 'verify', needs, when: (plan, answers) => !locked && answers[id]?.choice === 'change' },
            ];
        };

        const arrivalLines = (plan) => {
            const rows = plan.shared.moneyArriving.filter((row) => of(row.amount) > 0);
            if (rows.length === 0) return message('thomas.q.arrivals.none');
            return rows.map((row) => message(row.kind === 'taxDeferred' ? 'thomas.q.arrivals.taxDeferred' : 'thomas.q.arrivals.afterTax',
                { amount: { money: of(row.amount) }, years: of(row.years) }));
        };

        const essentials = [
            {
                id: 'birthdate', tab: 'demographics', kind: 'essential', fills: ['shared.birthdate'], names: ['birthdate'],
                input: fields(field('birthdate', 'date')),
                says: () => [message('thomas.q.birthdate')],
                initial: (plan) => ({ birthdate: plan.shared.birthdate }),
                check: (answer, plan) => dateError('birthdate', answer.birthdate, plan.shared, today),
                apply: (answer, plan) => {
                    const { shared } = plan;
                    const at67 = benefitAt67(plan);
                    const age = claimAge(plan);
                    shared.birthdate = answer.birthdate;
                    // The day the plan starts is after the birthdate, and Social Security keeps its age
                    if (shared.balancesAsOf <= shared.birthdate) {
                        shared.balancesAsOf = window.DateFields.addDays(shared.birthdate, 1);
                        shared.job.startDate = shared.balancesAsOf;
                    }
                    holdPlanAge(shared);
                    claim(plan, at67, age);
                },
            },
            {
                id: 'planStart', tab: 'demographics', kind: 'essential', fills: ['shared.balancesAsOf'], names: ['retirementDate'],
                input: fields(field('planStart', 'date')),
                says: () => [message('thomas.q.planStart')],
                initial: (plan) => ({ planStart: plan.shared.balancesAsOf }),
                check: (answer, plan) => dateError('retirementDate', answer.planStart, plan.shared, today),
                apply: (answer, plan) => {
                    plan.shared.balancesAsOf = answer.planStart;
                    plan.shared.job.startDate = answer.planStart;
                    holdPlanAge(plan.shared);
                },
            },
            {
                id: 'filingStatus', tab: 'demographics', kind: 'essential', fills: ['shared.filingStatus'], names: ['filingStatus'],
                input: choice(['single', 'thomas.a.single'], ['married', 'thomas.a.married']),
                says: () => [message('thomas.q.filingStatus')],
                initial: (plan) => ({ choice: plan.shared.filingStatus }),
                check: (answer) => (['single', 'married'].includes(answer.choice) ? null : message('thomas.error.choose')),
                apply: (answer, plan) => {
                    // The standard deduction follows the status while it still holds the other one's default
                    const standard = window.PlanRequest.FREE.standardDeduction;
                    const other = answer.choice === 'married' ? 'single' : 'married';
                    if (of(plan.shared.standardDeduction) === of(standard[other])) plan.shared.standardDeduction = standard[answer.choice];
                    plan.shared.filingStatus = answer.choice;
                },
            },
            {
                id: 'taxDeferred', tab: 'yourMoney', kind: 'essential', fills: ['shared.taxDeferred'], names: ['initialTaxableBalance'],
                input: fields(field('taxDeferred', 'money')),
                says: (plan) => [message('thomas.q.taxDeferred', { date: { date: plan.shared.balancesAsOf } })],
                initial: (plan) => ({ taxDeferred: plan.shared.taxDeferred }),
                check: (answer) => (amount(answer.taxDeferred) === null ? message('thomas.error.amount') : null),
                apply: (answer, plan) => { plan.shared.taxDeferred = digits(answer.taxDeferred); },
            },
            account('roth', 'roth', split ? 'thomas.q.rothSplit' : 'thomas.q.roth', ['initialRothBasis', 'initialRothUnrealizedGain']),
            account('brokerage', 'brokerage', split ? 'thomas.q.brokerageSplit' : 'thomas.q.brokerage', ['initialBrokerageBasis', 'initialBrokerageUnrealizedGain']),
            {
                id: 'jobPay', tab: 'employment', kind: 'essential', fills: ['shared.job.monthlyPay'], names: ['employment.monthlyGross'],
                input: fields(field('monthlyPay', 'money')),
                says: () => [message('thomas.q.jobPay')],
                initial: (plan) => ({ monthlyPay: plan.shared.job.monthlyPay }),
                check: (answer) => (amount(answer.monthlyPay) === null ? message('thomas.error.amount') : null),
                apply: (answer, plan) => {
                    const { job } = plan.shared;
                    job.monthlyPay = digits(answer.monthlyPay);
                    // A job needs its last day (the next question): until it's given, a year of work, so the plan
                    // with this answer is one the Scenario runner would accept
                    if (of(answer.monthlyPay) === 0) job.lastDay = '';
                    else if (!job.lastDay) job.lastDay = window.DateFields.addDays(window.DateFields.addYears(plan.shared.balancesAsOf, 1), -1);
                },
            },
            {
                id: 'jobLastDay', tab: 'employment', kind: 'essential', fills: ['shared.job.lastDay'], names: ['employment.endDate'],
                when: (plan) => of(plan.shared.job.monthlyPay) > 0,
                input: fields(field('lastDay', 'date')),
                says: () => [message('thomas.q.jobLastDay')],
                initial: (plan) => ({ lastDay: plan.shared.job.lastDay }),
                check: (answer, plan) => dateError('employmentEndDate', answer.lastDay, plan.shared, today),
                apply: (answer, plan) => { plan.shared.job.lastDay = answer.lastDay; },
            },
            {
                id: 'socialSecurityAt67', tab: 'otherIncome', kind: 'essential', fills: ['runner.socialSecurity.monthlyAmount'], names: ['socialSecurityMonthlyAmount'],
                input: fields(field('at67', 'money')),
                says: () => [message('thomas.q.socialSecurityAt67')],
                initial: (plan) => ({ at67: String(benefitAt67(plan)) }),
                check: (answer) => (amount(answer.at67) === null ? message('thomas.error.amount') : null),
                apply: (answer, plan) => claim(plan, of(answer.at67), claimAge(plan)),
            },
        ];

        const claimStart = {
            id: 'socialSecurityStart', tab: 'otherIncome', kind: 'essential',
            fills: ['runner.socialSecurity.startDate', 'runner.socialSecurity.monthlyAmount'], names: ['socialSecurityStartDate'],
            input: fields(field('age', 'age')),
            says: (plan, answers) => {
                const { shareAtMonths, EARLIEST, FULL_AGE, LATEST } = window.SocialSecurityShape;
                const at67 = at67Of(plan, answers);
                const at = (age) => ({ money: Math.round(at67 * shareAtMonths(age * 12)) });
                return [message('thomas.q.socialSecurityStart', { at62: at(EARLIEST), at67: at(FULL_AGE), at70: at(LATEST) })];
            },
            initial: (plan) => ({ age: String(claimAge(plan)) }),
            check: (answer) => {
                const { EARLIEST, LATEST } = window.SocialSecurityShape;
                const age = whole(answer.age);
                return age !== null && age >= EARLIEST && age <= LATEST ? null : message('thomas.error.claimAge', { low: EARLIEST, high: LATEST });
            },
            apply: (answer, plan, answers) => claim(plan, at67Of(plan, answers), whole(answer.age)),
        };
        // The benefit at 67: the answer given, or for an Optimizer file the one it holds
        const at67Of = (plan, answers) => (answers.socialSecurityAt67 ? of(answers.socialSecurityAt67.at67)
            : base?.optimizer ? of(base.optimizer.socialSecurity.at67) : benefitAt67(plan));

        const spend = {
            id: 'spend', tab: null, kind: 'essential', fills: ['runner.monthlySpending'], names: ['withdrawal'],
            input: fields(field('monthly', 'money')),
            says: () => [message('thomas.q.spend')],
            initial: (plan) => ({ monthly: plan.runner.monthlySpending }),
            check: (answer) => (amount(answer.monthly) > 0 ? null : message('thomas.error.spend')),
            apply: (answer, plan) => { plan.runner.monthlySpending = digits(answer.monthly); },
        };

        if (base?.optimizer) return [claimStart, spend];

        const percentNames = ['stockAllocation', 'bondAllocation', 'cashAllocation'];
        const returnNames = ['stockReturn', 'stockStdDev', 'bondReturn', 'bondStdDev', 'cashReturn', 'cashStdDev', 'stockBondCorrelation'];
        const eventOptions = [['mortgage', 'thomas.a.event.mortgage'], ['other', 'thomas.a.event.other'], ['care', 'thomas.a.event.care'], ['medicare', 'thomas.a.event.medicare']];
        const eventKinds = eventOptions.map(([kind]) => kind);

        const defaultsToVerify = [
            ...verify('arrivals', 'otherIncome', 'inheritance', arrivalLines, {
                fills: ['shared.moneyArriving'], names: ['moneyArrivals'],
                input: {
                    type: 'rows', max: MAX_ARRIVALS, none: 'thomas.rows.noArrivals', add: 'thomas.rows.addArrival',
                    columns: [
                        { name: 'amount', type: 'money', label: 'thomas.label.amount' },
                        { name: 'years', type: 'number', label: 'thomas.label.arrivalYears' },
                        { name: 'kind', type: 'select', label: 'thomas.label.arrivalKind', options: [['afterTax', 'thomas.a.afterTax'], ['taxDeferred', 'thomas.a.taxDeferred']] },
                    ],
                    blank: () => ({ amount: '', years: '0', kind: 'afterTax' }),
                },
                says: () => [message('thomas.q.arrivalsChange')],
                initial: (plan) => ({ rows: plan.shared.moneyArriving.filter((row) => of(row.amount) > 0).map((row) => ({ ...row })) }),
                check: (answer, plan) => {
                    const last = years(plan.shared) === null ? null : years(plan.shared) - (plan.shared.balancesAsOf.endsWith('-01-01') ? 1 : 0);
                    for (const [i, row] of answer.rows.entries()) {
                        if (!(amount(row.amount) > 0)) return message('thomas.error.rowAmount', { n: i + 1 });
                        const after = whole(row.years);
                        if (after === null) return message('thomas.error.rowYears', { n: i + 1 });
                        if (last !== null && after > last) return message('inputs.arrivalYearsMax', { n: i + 1, last });
                    }
                    return null;
                },
                apply: (answer, plan) => {
                    plan.shared.moneyArriving = answer.rows.length > 0
                        ? answer.rows.map((row) => ({ amount: digits(row.amount), years: String(whole(row.years)), kind: row.kind === 'taxDeferred' ? 'taxDeferred' : 'afterTax' }))
                        : [{ amount: '0', years: '0', kind: 'afterTax' }];
                },
            }),
            ...verify('planAge', 'demographics', null,
                (plan) => message('thomas.q.planAge', { age: plan.shared.planThroughAge, years: years(plan.shared), end: { date: planEnd(plan.shared) } }), {
                    fills: ['shared.planThroughAge'], names: ['years'],
                    input: fields(field('age', 'age')),
                    says: () => [message('thomas.q.planAgeChange')],
                    initial: (plan) => ({ age: plan.shared.planThroughAge }),
                    check: (answer, plan) => {
                        const range = window.DateFields.planAgeRange(plan.shared.birthdate, plan.shared.balancesAsOf);
                        const age = whole(answer.age);
                        return range && age !== null && age >= range.low && age <= range.high ? null : message('inputs.planAgeRange', range ?? { low: 1, high: 110 });
                    },
                    apply: (answer, plan) => { plan.shared.planThroughAge = String(whole(answer.age)); },
                }),
            ...verify('mix', 'assetClasses', null,
                (plan) => message('thomas.q.mix', { stocks: plan.shared.assets.stockAllocation, bonds: plan.shared.assets.bondAllocation, cash: plan.shared.assets.cashAllocation }), {
                    fills: percentNames.map((name) => `shared.assets.${name}`), names: percentNames,
                    input: fields(...percentNames.map((name) => field(name, 'percent', `field.${name}`))),
                    says: () => [message('thomas.q.mixChange')],
                    initial: (plan) => Object.fromEntries(percentNames.map((name) => [name, plan.shared.assets[name]])),
                    check: (answer) => {
                        const parts = percentNames.map((name) => numeric(answer[name]));
                        if (parts.some((part) => part === null || part < 0 || part > 100)) return message('thomas.error.percent');
                        return Math.abs(parts.reduce((sum, part) => sum + part, 0) - 100) < 1e-9 ? null : message('thomas.error.mixTotal');
                    },
                    apply: (answer, plan) => { percentNames.forEach((name) => { plan.shared.assets[name] = String(numeric(answer[name])); }); },
                }),
            ...verify('returns', 'assetClasses', 'custom-returns',
                (plan) => message('thomas.q.returns', {
                    stocks: plan.shared.assets.stockReturn, stocksSwing: plan.shared.assets.stockStdDev,
                    bonds: plan.shared.assets.bondReturn, bondsSwing: plan.shared.assets.bondStdDev,
                    cash: plan.shared.assets.cashReturn, cashSwing: plan.shared.assets.cashStdDev,
                    correlation: plan.shared.assets.stockBondCorrelation,
                }), {
                    fills: returnNames.map((name) => `shared.assets.${name}`), names: returnNames,
                    input: fields(...returnNames.map((name) => field(name, 'number', `field.${name}`))),
                    says: () => [message('thomas.q.returnsChange')],
                    initial: (plan) => Object.fromEntries(returnNames.map((name) => [name, plan.shared.assets[name]])),
                    check: (answer) => (returnNames.every((name) => numeric(answer[name]) !== null) ? null : message('thomas.error.number')),
                    apply: (answer, plan) => { returnNames.forEach((name) => { plan.shared.assets[name] = String(numeric(answer[name])); }); },
                }),
            ...verify('conversions', 'yourMoney', 'roth-conversions',
                (plan) => message(plan.shared.allowRothConversions ? 'thomas.q.conversions.on' : 'thomas.q.conversions.off'), {
                    fills: ['shared.allowRothConversions'], names: ['enableRothConversions'],
                    input: choice(['on', 'thomas.a.conversionsOn'], ['off', 'thomas.a.conversionsOff']),
                    says: () => [message('thomas.q.conversionsChange')],
                    initial: (plan) => ({ choice: plan.shared.allowRothConversions ? 'on' : 'off' }),
                    check: (answer) => (['on', 'off'].includes(answer.choice) ? null : message('thomas.error.choose')),
                    apply: (answer, plan) => { plan.shared.allowRothConversions = answer.choice === 'on'; },
                }),
            ...verify('deduction', 'otherIncome', 'standard-deduction',
                (plan) => message('thomas.q.deduction', { amount: { money: of(plan.shared.standardDeduction) } }), {
                    fills: ['shared.standardDeduction'], names: ['annualStandardDeduction'],
                    input: fields(field('deduction', 'money')),
                    says: () => [message('thomas.q.deductionChange')],
                    initial: (plan) => ({ deduction: plan.shared.standardDeduction }),
                    check: (answer) => (amount(answer.deduction) === null ? message('thomas.error.amount') : null),
                    apply: (answer, plan) => { plan.shared.standardDeduction = digits(answer.deduction); },
                }),
            ...verify('phaseAges', 'lifePhases', null,
                (plan) => message('thomas.q.phaseAges', { slowGo: plan.shared.lifePhases.slowGoAge, laterLife: plan.shared.lifePhases.laterLifeAge }), {
                    fills: ['shared.lifePhases.slowGoAge', 'shared.lifePhases.laterLifeAge'], names: [],
                    input: fields(field('slowGoAge', 'age', 'thomas.label.slowGo'), field('laterLifeAge', 'age', 'thomas.label.laterLife')),
                    says: () => [message('thomas.q.phaseAgesChange')],
                    initial: (plan) => ({ ...plan.shared.lifePhases }),
                    check: (answer, plan) => {
                        const slow = whole(answer.slowGoAge);
                        const later = whole(answer.laterLifeAge);
                        const range = window.LifePhases.ageRange({ birthdate: plan.shared.birthdate, planStart: plan.shared.balancesAsOf, years: years(plan.shared) });
                        if (slow === null || later === null) return message('thomas.error.age');
                        if (slow >= later) return message('thomas.error.phaseOrder');
                        const { DEFAULT_AGES } = window.LifePhases;
                        const outside = (value, usual) => value !== usual && range && (value < range.low || value > range.high);
                        return outside(slow, DEFAULT_AGES.slowGoAge) || outside(later, DEFAULT_AGES.laterLifeAge) ? message('thomas.error.phaseRange', range) : null;
                    },
                    apply: (answer, plan) => { plan.shared.lifePhases = { slowGoAge: String(whole(answer.slowGoAge)), laterLifeAge: String(whole(answer.laterLifeAge)) }; },
                }),
            ...verify('events', 'lifePhases', 'graduated-withdrawals',
                (plan) => (plan.shared.events.length === 0 ? message('thomas.q.events.none')
                    : message(plan.shared.events.length === 1 ? 'thomas.q.events.one' : 'thomas.q.events.some', { count: plan.shared.events.length })), {
                    fills: ['shared.events'], names: ['spendingEvents'],
                    input: {
                        type: 'rows', max: MAX_EVENTS, none: 'thomas.rows.noEvents', add: 'thomas.rows.addEvent',
                        columns: [
                            { name: 'kind', type: 'select', label: 'thomas.label.eventKind', options: eventOptions },
                            { name: 'name', type: 'text', label: 'thomas.label.eventName', show: (row) => row.kind === 'other' },
                            { name: 'date', type: 'date', label: 'thomas.label.eventDate', show: (row) => row.kind !== 'medicare' },
                            { name: 'monthlyChange', type: 'signed', label: 'thomas.label.eventChange', show: (row) => row.kind !== 'medicare' },
                            { name: 'premium', type: 'money', label: 'thomas.label.eventPremium', show: (row) => row.kind === 'medicare' },
                            { name: 'futureDollars', type: 'check', label: 'thomas.label.eventFuture' },
                        ],
                        blank: (plan) => ({ kind: 'other', name: '', date: plan.shared.balancesAsOf, monthlyChange: '', premium: '0', futureDollars: false }),
                    },
                    says: () => [message('thomas.q.eventsChange')],
                    initial: (plan) => ({
                        rows: plan.shared.events.map((event) => ({
                            kind: event.kind, name: event.name ?? '', date: event.date ?? plan.shared.balancesAsOf,
                            monthlyChange: event.monthlyChange ?? '', premium: event.premium ?? '0', futureDollars: !!event.futureDollars,
                        })),
                    }),
                    check: (answer, plan) => {
                        const { medicareApplies } = window.LifePhases;
                        for (const kind of ['medicare', 'care']) {
                            if (answer.rows.filter((row) => row.kind === kind).length > 1) return message('thomas.error.eventOnce');
                        }
                        for (const [i, row] of answer.rows.entries()) {
                            const n = i + 1;
                            if (!eventKinds.includes(row.kind)) return message('thomas.error.choose');
                            if (row.kind === 'medicare') {
                                if (amount(row.premium) === null) return message('thomas.error.rowAmount', { n });
                                const applies = medicareApplies({ birthdate: plan.shared.birthdate, planStart: plan.shared.balancesAsOf, years: years(plan.shared) });
                                if (!applies) return message('thomas.error.eventMedicare', { n });
                                continue;
                            }
                            if (row.kind === 'other' && (row.name.trim() === '' || row.name.trim().length > MAX_NAME)) return message('thomas.error.eventName', { n, max: MAX_NAME });
                            if (signed(row.monthlyChange) === null || signed(row.monthlyChange) === 0) return message('thomas.error.eventChange', { n });
                            const wrong = dateError('eventDate', row.date, plan.shared, today);
                            if (wrong) return wrong;
                        }
                        return null;
                    },
                    apply: (answer, plan) => {
                        plan.shared.events = answer.rows.map((row) => {
                            const futureDollars = !!row.futureDollars;
                            if (row.kind === 'medicare') return { kind: 'medicare', premium: digits(row.premium), futureDollars };
                            const event = { kind: row.kind, date: row.date, monthlyChange: digits(row.monthlyChange), futureDollars };
                            if (row.kind === 'other') return { kind: 'other', name: row.name.trim(), date: row.date, monthlyChange: event.monthlyChange, futureDollars };
                            return row.kind === 'care' ? { ...event, followsAge: false } : event;
                        });
                    },
                }),
            ...verify('annuities', 'annuity', 'annuity',
                (plan) => (plan.runner.annuities.length === 0 ? message('thomas.q.annuities.none')
                    : message(plan.runner.annuities.length === 1 ? 'thomas.q.annuities.one' : 'thomas.q.annuities.some', { count: plan.runner.annuities.length })), {
                    fills: ['runner.annuities'], names: ['annuities'],
                    input: {
                        type: 'rows', max: MAX_ANNUITIES, none: 'thomas.rows.noAnnuities', add: 'thomas.rows.addAnnuity',
                        columns: [
                            { name: 'price', type: 'money', label: 'thomas.label.annuityPrice' },
                            { name: 'type', type: 'select', label: 'thomas.label.annuityType', options: [['spia', 'thomas.a.spia'], ['dia', 'thomas.a.dia']] },
                            { name: 'paidWith', type: 'select', label: 'thomas.label.annuityPaidWith', options: [['taxDeferred', 'thomas.a.taxDeferred'], ['afterTax', 'thomas.a.afterTax']] },
                            { name: 'purchaseDate', type: 'date', label: 'thomas.label.annuityPurchase' },
                            { name: 'startDate', type: 'date', label: 'thomas.label.annuityStart', show: (row) => row.type === 'dia' },
                            ...(can('annuity-cola') ? [{ name: 'cola', type: 'check', label: 'thomas.label.annuityCola' }] : []),
                        ],
                        blank: (plan) => ({
                            price: '', type: 'spia', paidWith: 'taxDeferred', purchaseDate: plan.shared.balancesAsOf,
                            startDate: window.DateFields.addYears(plan.shared.balancesAsOf, 1), cola: false,
                        }),
                    },
                    says: () => [message('thomas.q.annuitiesChange')],
                    initial: (plan) => ({
                        rows: plan.runner.annuities.map((annuity) => ({
                            price: annuity.price, type: annuity.type, paidWith: annuity.paidWith, purchaseDate: annuity.purchaseDate,
                            startDate: annuity.startDate ?? window.DateFields.addYears(annuity.purchaseDate, 1), cola: !!annuity.cola,
                        })),
                    }),
                    check: (answer, plan) => {
                        for (const [i, row] of answer.rows.entries()) {
                            if (!(amount(row.price) > 0)) return message('thomas.error.rowAmount', { n: i + 1 });
                            const bought = dateError('annuityPurchaseDate', row.purchaseDate, plan.shared, today);
                            if (bought) return bought;
                            const starts = row.type === 'dia' ? dateError('annuityStartDate', row.startDate, plan.shared, today, { purchaseDate: row.purchaseDate }) : null;
                            if (starts) return starts;
                        }
                        return null;
                    },
                    // The payment follows today's rate, as an annuity added on the Scenario runner does
                    apply: (answer, plan) => {
                        plan.runner.annuities = answer.rows.map((row) => ({
                            type: row.type === 'dia' ? 'dia' : 'spia', price: digits(row.price),
                            paidWith: row.paidWith === 'afterTax' ? 'afterTax' : 'taxDeferred', purchaseDate: row.purchaseDate,
                            ...(row.type === 'dia' ? { startDate: row.startDate } : {}),
                            cola: can('annuity-cola') && !!row.cola, ownQuote: false,
                        }));
                    },
                }),
        ];

        return [...essentials, claimStart, spend, ...defaultsToVerify];
    }

    // --- The interview ---

    // can(feature), freeDefaults (Paywall.me's), today (yyyy-mm-dd); base: an Optimizer file's inputs; answers and at:
    // an interview to carry on (state()).
    function create({ can, freeDefaults = null, today, base = null, answers: given = {}, at = null }) {
        const list = questions({ can, today, base });
        const answers = clone(given);
        let cursor = 0;

        const limited = (plan) => window.PlanRequest.limit(plan, { can, freeDefaults }).inputs;

        function start() {
            if (!base?.optimizer) return limited(defaults(today));
            // An Optimizer file: its shared part, with the Scenario runner's own part to be asked for
            const { at67 } = base.optimizer.socialSecurity;
            const plan = { shared: clone(base.shared), runner: { monthlySpending: '', iterations: '99', socialSecurity: { startDate: '', monthlyAmount: '0' }, annuities: [] } };
            claim(plan, of(at67), window.SocialSecurityShape.FULL_AGE);
            return limited(plan);
        }

        const applies = (question, plan) => !question.when || question.when(plan, answers);

        // The plan after the questions before `end` that apply and have an answer, and which those are
        function played(end) {
            let plan = start();
            const asked = [];
            for (let i = 0; i < end; i++) {
                const question = list[i];
                if (!applies(question, plan)) continue;
                asked.push(i);
                if (answers[question.id] === undefined || question.check(answers[question.id], plan, answers)) continue;
                const next = clone(plan);
                question.apply(answers[question.id], next, answers);
                plan = limited(next);
            }
            return { plan, asked };
        }

        // The next question at or after `from` that applies, or the list's length
        function nextFrom(from) {
            for (let i = from; i < list.length; i++) {
                if (applies(list[i], played(i).plan)) return i;
            }
            return list.length;
        }

        const done = () => cursor >= list.length;
        const plan = () => played(done() ? list.length : cursor).plan;

        // How many questions there are as things stand: those asked so far and those still to come
        function count() {
            const before = played(Math.min(cursor, list.length)).asked.length;
            let after = 0;
            for (let i = cursor; i < list.length; i++) if (applies(list[i], played(i).plan)) after++;
            return { number: Math.min(before + 1, before + after), total: before + after };
        }

        function current() {
            if (done()) return { done: true, summary: summary(), plan: plan() };
            const question = list[cursor];
            const now = plan();
            return {
                done: false,
                id: question.id, tab: question.tab, kind: question.kind, fills: question.fills, names: question.names,
                needs: question.needs ?? null, locked: !!question.locked, input: question.input,
                says: question.says(now, answers),
                value: answers[question.id] ?? question.initial(now, answers),
                plan: now,
                first: played(cursor).asked.length === 0,
                ...count(),
            };
        }

        const check = (answer) => (done() ? null : list[cursor].check(answer, plan(), answers));

        // The plan as it would be with this answer, for the server's check; null when the answer is wrong
        function preview(answer) {
            if (done() || check(answer)) return null;
            const next = clone(plan());
            list[cursor].apply(answer, next, { ...answers, [list[cursor].id]: answer });
            return limited(next);
        }

        function answer(value) {
            const wrong = check(value);
            if (wrong) return { error: wrong };
            answers[list[cursor].id] = clone(value);
            cursor = nextFrom(cursor + 1);
            return { error: null };
        }

        function back() {
            const { asked } = played(Math.min(cursor, list.length));
            if (asked.length === 0) return false;
            cursor = asked[asked.length - 1];
            return true;
        }

        // The plan in a few lines
        function summary() {
            const { shared, runner } = played(list.length).plan;
            const lines = [
                message('thomas.sum.who', {
                    birthdate: { date: shared.birthdate }, start: { date: shared.balancesAsOf }, age: shared.planThroughAge,
                }),
                message(shared.filingStatus === 'married' ? 'thomas.sum.married' : 'thomas.sum.single'),
                message('thomas.sum.money', {
                    taxDeferred: { money: of(shared.taxDeferred) },
                    roth: { money: of(shared.roth.basis) + of(shared.roth.gain) },
                    brokerage: { money: of(shared.brokerage.basis) + of(shared.brokerage.gain) },
                }),
                of(shared.job.monthlyPay) > 0
                    ? message('thomas.sum.job', { pay: { money: of(shared.job.monthlyPay) }, lastDay: { date: shared.job.lastDay } })
                    : message('thomas.sum.noJob'),
                message('thomas.sum.socialSecurity', { amount: { money: of(runner.socialSecurity.monthlyAmount) }, start: { date: runner.socialSecurity.startDate } }),
                message('thomas.sum.spend', { amount: { money: of(runner.monthlySpending) } }),
                message('thomas.sum.mix', { stocks: shared.assets.stockAllocation, bonds: shared.assets.bondAllocation, cash: shared.assets.cashAllocation }),
            ];
            const arriving = shared.moneyArriving.filter((row) => of(row.amount) > 0);
            if (arriving.length > 0) lines.push(message('thomas.sum.arriving', { amount: { money: arriving.reduce((sum, row) => sum + of(row.amount), 0) } }));
            if (shared.events.length > 0) lines.push(message(shared.events.length === 1 ? 'thomas.sum.event' : 'thomas.sum.events', { count: shared.events.length }));
            if (runner.annuities.length > 0) {
                lines.push(message(runner.annuities.length === 1 ? 'thomas.sum.annuity' : 'thomas.sum.annuities', {
                    count: runner.annuities.length, amount: { money: runner.annuities.reduce((sum, annuity) => sum + of(annuity.price), 0) },
                }));
            }
            return lines;
        }

        const state = () => ({ answers: clone(answers), at: done() ? null : list[cursor].id, done: done() });

        // Carrying on: at the question named, or the first one without an answer
        cursor = nextFrom(0);
        const wanted = at === null ? -1 : list.findIndex((question) => question.id === at);
        while (!done() && cursor !== wanted && answers[list[cursor].id] !== undefined && !check(answers[list[cursor].id])) cursor = nextFrom(cursor + 1);

        return { current, check, preview, answer, back, plan, state, done, questions: list };
    }

    return { TABS, FIXED, defaults, create };
})();
