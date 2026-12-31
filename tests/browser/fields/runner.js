// Every named input of the Scenario runner's form (#run-form), for the field tests (flows/fields-runner.spec.js) and the
// coverage guard (flows/guards.spec.js). Reviewed against master on 2026-12-28 (after #151, #153 and #156). The shape is
// data-model.md's "Field inventory", described in support/fields.js. A new input on the page fails the coverage guard
// until it has an entry here.
//
// Samples are chosen so they stay valid whatever today's date is: they sit inside ranges set by the page's own defaults
// (the plan starting 2027-01-01, the default at the suite's fixed page clock, born 1969-07-07, to age 95), never by today.
import { ROWS } from '../support/fields.js';

const rows = {
    ...ROWS,
    annuity: { add: '#annuity-add', row: '#annuity-rows .annuity-row', remove: '.annuity-remove', max: 3, initial: 0, tab: 'panel-annuity', label: 'annuities' },
};

export default [
    // Above the tabs, beside Run
    { name: 'withdrawal', tab: null, kind: 'money', valid: { value: '9500', shows: '9,500' }, invalid: { value: '', validity: 'valueMissing' } },

    // Demographics
    {
        name: 'retirementDate', tab: 'panel-demographics', kind: 'date',
        valid: { value: '2028-01-01' }, dependent: { employmentStartDate: '2028-01-01' },
        invalid: { value: '2025-06-01', key: 'inputs.date.range' },
    },
    {
        name: 'birthdate', tab: 'panel-demographics', kind: 'date',
        valid: { value: '1965-03-15' }, dependent: { socialSecurityStartDate: '2027-03-15' },
        invalid: { value: '1920-01-01', key: 'inputs.date.range' },
    },
    { name: 'filingStatus', tab: 'panel-demographics', kind: 'radio', valid: { value: 'married' }, dependent: { annualStandardDeduction: '32,000' } },
    { name: 'planThroughAge', tab: 'panel-demographics', kind: 'number', valid: { value: '90' }, invalid: { value: '57', key: 'inputs.planAgePast' } },
    { name: 'iterations', tab: 'panel-demographics', kind: 'number', valid: { value: '50' }, invalid: { value: '100', validity: 'rangeOverflow' } },

    // Asset Classes: the allocation must total 100%, so a valid sample moves another class with it
    {
        name: 'stockAllocation', tab: 'panel-assets', kind: 'percent',
        valid: { value: '50', with: [['bondAllocation', '40']] }, invalid: { value: '70', key: 'runner.allocation.mustTotal' },
    },
    {
        name: 'bondAllocation', tab: 'panel-assets', kind: 'percent',
        valid: { value: '20', with: [['stockAllocation', '70']] }, invalid: { value: '50', key: 'runner.allocation.mustTotal' },
    },
    {
        name: 'cashAllocation', tab: 'panel-assets', kind: 'percent',
        valid: { value: '20', with: [['stockAllocation', '50']] }, invalid: { value: '30', key: 'runner.allocation.mustTotal' },
    },
    { name: 'stockReturn', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '7' }, invalid: { value: '101', validity: 'rangeOverflow' } },
    { name: 'stockStdDev', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '15' }, invalid: { value: '-1', validity: 'rangeUnderflow' } },
    { name: 'bondReturn', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '4' }, invalid: { value: '-101', validity: 'rangeUnderflow' } },
    { name: 'bondStdDev', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '5' }, invalid: { value: '101', validity: 'rangeOverflow' } },
    { name: 'cashReturn', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '3' }, invalid: { value: '101', validity: 'rangeOverflow' } },
    { name: 'cashStdDev', tab: 'panel-assets', kind: 'percent', requires: 'custom-returns', valid: { value: '2' }, invalid: { value: '-1', validity: 'rangeUnderflow' } },
    { name: 'stockBondCorrelation', tab: 'panel-assets', kind: 'number', requires: 'custom-returns', valid: { value: '0.3' }, invalid: { value: '1.5', validity: 'rangeOverflow' } },

    // Your Money. A Free visitor enters one Total per account, split by the Free shares; Plus enters basis and gain.
    { name: 'initialTaxableBalance', tab: 'panel-money', kind: 'money', valid: { value: '750000', shows: '750,000' }, invalid: { value: '', validity: 'valueMissing' } },
    { name: 'enableRothConversions', tab: 'panel-money', kind: 'checkbox', requires: 'roth-conversions', valid: { value: false } },
    {
        name: 'rothTotal', tab: 'panel-money', kind: 'money', tier: 'free',
        valid: { value: '100000', shows: '100,000' }, sums: ['initialRothBasis', 'initialRothUnrealizedGain'],
        invalid: { value: '', validity: 'valueMissing' },
    },
    { name: 'initialRothBasis', tab: 'panel-money', kind: 'money', valid: { value: '30000', shows: '30,000' }, invalid: { value: '', validity: 'valueMissing' } },
    { name: 'initialRothUnrealizedGain', tab: 'panel-money', kind: 'money', valid: { value: '7500', shows: '7,500' }, invalid: { value: '', validity: 'valueMissing' } },
    {
        name: 'brokerageTotal', tab: 'panel-money', kind: 'money', tier: 'free',
        valid: { value: '500000', shows: '500,000' }, sums: ['initialBrokerageBasis', 'initialBrokerageUnrealizedGain'],
        invalid: { value: '', validity: 'valueMissing' },
    },
    { name: 'initialBrokerageBasis', tab: 'panel-money', kind: 'money', valid: { value: '200000', shows: '200,000' }, invalid: { value: '', validity: 'valueMissing' } },
    { name: 'initialBrokerageUnrealizedGain', tab: 'panel-money', kind: 'money', valid: { value: '250000', shows: '250,000' }, invalid: { value: '', validity: 'valueMissing' } },

    // Other Income
    { name: 'socialSecurityMonthlyAmount', tab: 'panel-income', kind: 'money', valid: { value: '3100', shows: '3,100' }, invalid: { value: '', validity: 'valueMissing' } },
    { name: 'socialSecurityStartDate', tab: 'panel-income', kind: 'date', valid: { value: '2034-07-07' }, invalid: { value: '2029-01-01', key: 'inputs.date.range' } },
    { name: 'arrivalAmount{i}', tab: 'panel-income', kind: 'money', requires: 'inheritance', rows: rows.arrival, valid: { value: '250000', shows: '250,000' }, invalid: { value: '', validity: 'valueMissing' } },
    { name: 'arrivalYears{i}', tab: 'panel-income', kind: 'number', requires: 'inheritance', rows: rows.arrival, valid: { value: '5' }, invalid: { value: '45', key: 'inputs.arrivalYearsMax' } },
    { name: 'arrivalKind{i}', tab: 'panel-income', kind: 'select', requires: 'inheritance', rows: rows.arrival, valid: { value: 'taxDeferred' } },
    { name: 'annualStandardDeduction', tab: 'panel-income', kind: 'money', requires: 'standard-deduction', valid: { value: '20000', shows: '20,000' }, invalid: { value: '', validity: 'valueMissing' } },

    // Employment. With pay, the end date is required.
    {
        name: 'employmentMonthlyGross', tab: 'panel-employment', kind: 'money',
        valid: { value: '5000', shows: '5,000' }, messages: { employmentEndDate: 'inputs.employmentEndRequired' },
        invalid: { value: '', validity: 'valueMissing' },
    },
    { name: 'employmentStartDate', tab: 'panel-employment', kind: 'date', valid: { value: '2027-06-01' }, invalid: { value: '1960-01-01', key: 'inputs.date.range' } },
    { name: 'employmentEndDate', tab: 'panel-employment', kind: 'date', valid: { value: '2030-06-30' }, invalid: { value: '2026-06-01', key: 'inputs.date.range' } },

    // Graduated Withdrawals: each row's date and year count follow each other
    {
        name: 'graduatedAmount{i}', tab: 'panel-graduated', kind: 'money', requires: 'graduated-withdrawals', rows: rows.graduated,
        valid: { value: '6000', shows: '6,000' }, invalid: { value: '', validity: 'valueMissing' },
    },
    {
        name: 'graduatedDate{i}', tab: 'panel-graduated', kind: 'date', requires: 'graduated-withdrawals', rows: rows.graduated,
        valid: { value: '2031-01-01' }, dependent: { graduatedYear0: '4' },
        invalid: { value: '2027-06-01', key: 'inputs.date.range' },
    },
    {
        name: 'graduatedYear{i}', tab: 'panel-graduated', kind: 'number', requires: 'graduated-withdrawals', rows: rows.graduated,
        valid: { value: '6' }, dependent: { graduatedDate0: '2033-01-01' },
        invalid: { value: '0', key: 'inputs.graduated.yearRange' },
    },

    // Annuity. The Gender radios are Pro's and hidden on this page, so a Plus visitor finds them locked.
    { name: 'annuitySex', tab: 'panel-annuity', kind: 'radio', requires: 'annuity-gender', valid: { value: 'female' } },
    { name: 'annuityMonthlyAmount{i}', tab: 'panel-annuity', kind: 'money', requires: 'annuity', rows: rows.annuity, with: [['annuityOwnQuote{i}', true]], valid: { value: '3000', shows: '3,000' }, invalid: { value: '', validity: 'valueMissing' } },
    // Unchecked, the payment is set from the current rates (flows/annuity-payment.spec.js)
    { name: 'annuityOwnQuote{i}', tab: 'panel-annuity', kind: 'checkbox', requires: 'annuity', rows: rows.annuity, valid: { value: true } },
    { name: 'annuityInvestment{i}', tab: 'panel-annuity', kind: 'money', requires: 'annuity', rows: rows.annuity, valid: { value: '500000', shows: '500,000' }, invalid: { value: '', validity: 'valueMissing' } },
    // Every annuity is bought: Tax Deferred (the default) or after-tax money, on its purchase date, which defaults to the plan start date
    { name: 'annuityPaidWith{i}', tab: 'panel-annuity', kind: 'select', requires: 'annuity', rows: rows.annuity, valid: { value: 'afterTax' }, dependent: { annuityPurchaseDate0: '2027-01-01' } },
    {
        name: 'annuityPurchaseDate{i}', tab: 'panel-annuity', kind: 'date', requires: 'annuity', rows: rows.annuity,
        valid: { value: '2030-01-01' }, invalid: { value: '2026-06-01', key: 'inputs.date.range' },
    },
    { name: 'annuityType{i}', tab: 'panel-annuity', kind: 'radio', requires: 'annuity', rows: rows.annuity, valid: { value: 'dia' }, enables: ['annuityStartDate0'] },
    // A DIA starts paying within 2 years after its purchase (here the plan start date)
    {
        name: 'annuityStartDate{i}', tab: 'panel-annuity', kind: 'date', requires: 'annuity', rows: rows.annuity,
        with: [['annuityType{i}', 'dia']],
        valid: { value: '2028-01-01' }, invalid: { value: '2030-01-01', key: 'inputs.date.range' },
    },
    // The COLA's payment is checked in flows/annuity-payment.spec.js; bought with Tax Deferred money before 59½ it isn't allowed
    {
        name: 'annuityCola{i}', tab: 'panel-annuity', kind: 'checkbox', requires: 'annuity-cola', rows: rows.annuity,
        valid: { value: true, with: [['annuityPaidWith{i}', 'afterTax']] },
        invalid: { value: true, with: [['annuityPaidWith{i}', 'taxDeferred']], key: 'runner.annuity.colaBefore59' },
    },
];
