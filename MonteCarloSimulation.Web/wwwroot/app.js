// The Scenario runner. Text comes from i18n.js (t), so the page reads in English or Spanish.
const form = document.getElementById('run-form');
const results = document.getElementById('results');

// What the page shows, kept so switching language can redraw it without re-running: the results area
// ({ kind: 'loading' | 'errors' | 'failed' | 'results', ... }; results keep the request they came from, for Share
// scenario) and the note about values loaded from the Optimal page or a shared link, which lasts only until the visitor
// runs again themselves (handoffRunPending marks the hand-off's own run).
let view = null;
let handoff = null;
let handoffRunPending = false;
// While Optimize works: { completed, total } of its checks (initOptimize), else null
let optimizing = null;

// The inputs tile's shared code (tabs, money fields, the Asset Classes table, balance totals) is in inputs.js
const { parseNumber, formatWithCommas, formatAllocation, formatAsOf } = Inputs;
const updateAllocation = () => Inputs.updateAllocation(form);
const updateBalanceTotals = () => Inputs.updateBalanceTotals(form);

// One formatter for every amount: toLocaleString with options builds a new one on every call (about 60 times slower),
// and a run's year table formats over a thousand amounts
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function formatCurrency(value) {
    return usdFormat.format(Number(value));
}

function formatPercent(value) {
    return (Number(value) * 100).toFixed(2) + '%';
}

// The date arithmetic (clamped like DateOnly) and the plausible-date check every date follower uses are in date-fields.js:
// a date the visitor is still typing (a year such as 0002) is never followed or looked up
const { addYears, addMonths, addDays, isPlausible } = DateFields;

// The date a household is 59½: six months after the 59th birthday, years first, as Core's Annuity.FiftyNineAndAHalf
function fiftyNineAndAHalf(birthdate) {
    return addMonths(addYears(birthdate, 59), 6);
}

// The Social Security start date defaults to the 62nd birthday and follows the birthdate (a complete, plausible one) until
// the user picks a start date of their own (data-chosen, as the job's start has); left empty, it goes back to the 62nd
// birthday and follows the birthdate again.
function initSocialSecurityDefault() {
    const birthdate = form.elements['birthdate'];
    const startDate = form.elements['socialSecurityStartDate'];
    const followBirthdate = () => {
        if (startDate.dataset.chosen !== 'true' && isPlausible(birthdate.value)) Inputs.setDate(startDate, addYears(birthdate.value, 62));
    };
    startDate.addEventListener('input', () => { startDate.dataset.chosen = 'true'; });
    startDate.addEventListener('focusout', () => {
        if (startDate.value) return;
        delete startDate.dataset.chosen;
        if (isPlausible(birthdate.value)) startDate.value = addYears(birthdate.value, 62);
    });
    birthdate.addEventListener('input', followBirthdate);
    birthdate.addEventListener('change', followBirthdate);
    followBirthdate();
}

// The Employment tab's note when Social Security starts while still working and before 67: the model doesn't hold
// benefits back for earnings (Social Security's earnings test), so the visitor should check the start date with SSA
function updateEarningsTestNote() {
    const note = document.getElementById('employment-ss-note');
    if (!note) return;
    const job = Inputs.readEmployment(form);
    const start = form.elements['socialSecurityStartDate'].value;
    const birthdate = form.elements['birthdate'].value;
    note.hidden = !(isPlausible(job?.endDate) && isPlausible(start) && isPlausible(birthdate) && start <= job.endDate && start < addYears(birthdate, 67));
}

function initEmployment() {
    Inputs.initEmployment(form);
    for (const type of ['input', 'change']) form.addEventListener(type, updateEarningsTestNote);
    updateEarningsTestNote();
}

// The Annuity tab (Plus, its COLA too): up to three annuities, each a row made from #annuity-row-template
// (addAnnuityRow) whose names carry its index (annuityMonthlyAmount0, the radio group annuityType0, ...). Every annuity
// is a purchase (#159): Paid with names the money that buys it on its purchase date - Tax Deferred, or after-tax money
// (Brokerage first, then Roth; money arriving lands in Brokerage or Tax Deferred, which then pays) - and that money sets
// its tax treatment. A DIA starts after its purchase and within two years of it. Add annuity is locked for a Free
// visitor (paywall.js), whose page then holds no rows.
const MAX_ANNUITIES = 3;
const PAID_WITH = ['taxDeferred', 'afterTax'];

const annuityRows = () => [...document.querySelectorAll('#annuity-rows > .annuity-row')];
// A row's field by its name without the index: MonthlyAmount, Investment, PaidWith, PurchaseDate, StartDate, Cola
const annuityInput = (row, field) => row.querySelector(`[name^="annuity${field}"]`);
const annuityType = (row) => row.querySelector('[name^="annuityType"]:checked')?.value ?? 'spia';
const paidWith = (row) => annuityInput(row, 'PaidWith').value || 'taxDeferred';

// The day the row's annuity is bought, its purchase date. Null when it can't be told yet (not a complete, plausible date).
function purchaseDateOf(row) {
    const date = annuityInput(row, 'PurchaseDate').value;
    return isPlausible(date) ? date : null;
}

// What an annuity row's date fields' ranges depend on beyond the form's dates (Inputs.initDateFields): the day it's bought
function annuityDateFacts(row) {
    return { purchaseDate: purchaseDateOf(row) };
}

// The row's Payments start range (DateFields.range): after the purchase and within two years of it
function annuityStartRange(row) {
    const el = form.elements;
    return DateFields.range('annuityStartDate',
        { birthdate: el['birthdate'].value, retirementDate: el['retirementDate'].value, years: Inputs.planYears(form), ...annuityDateFacts(row) },
        DateFields.today());
}

// The plan start date into an empty purchase date, its default
function fillPurchaseDefault(row) {
    const purchase = annuityInput(row, 'PurchaseDate');
    const retire = form.elements['retirementDate'].value;
    if (!purchase.value && isPlausible(retire)) purchase.value = retire;
}

// Each row's names and heading follow its place; Add annuity hides at three, and the "none" line shows at none
function renumberAnnuities() {
    const rows = annuityRows();
    rows.forEach((row, i) => {
        row.querySelectorAll('[name^="annuity"]').forEach((input) => { input.name = input.name.replace(/\d*$/, String(i)); });
        row.querySelector('.annuity-row-title').textContent = t('runner.annuity.rowTitle', { n: i + 1 });
    });
    document.getElementById('annuity-add').hidden = rows.length >= MAX_ANNUITIES;
    document.getElementById('annuity-none').hidden = rows.length > 0;
}

// What a row shows for its Paid with and type:
// - the purchase date (from the plan start date to the day before the plan ends). It's never filled here, since a date
//   being typed is empty for a moment (#149): its default, the plan start date, comes when the row is added or the
//   visitor leaves it empty (fillPurchaseDefault);
// - the tax treatment, set by the money (Tax Deferred money buys it in a tax-deferred account);
// - a DIA's start date, shown and sent only for a DIA: after the purchase and within two years of it (moved inside
//   those bounds when they change, unless the visitor is typing in it). Both date fields' ranges are the shared date
//   behaviour's (Inputs.initDateFields, annuityDateFacts).
function updateAnnuityRow(row) {
    row.querySelector('.annuity-tax-source').checked = paidWith(row) === 'taxDeferred';

    const dia = annuityType(row) === 'dia';
    row.querySelector('.annuity-start').hidden = !dia;
    const start = annuityInput(row, 'StartDate');
    start.disabled = !dia;
    if (dia && isPlausible(start.value) && purchaseDateOf(row)) {
        const { min, max } = annuityStartRange(row);
        if (start.value < min) Inputs.setDate(start, min);
        else if (start.value > max) Inputs.setDate(start, max);
    }
    updateColaRule(row);
}

// A COLA annuity bought with Tax Deferred money that starts paying before 59½ isn't allowed: payments from Tax Deferred
// money before 59½ must stay equal (section 72(t)). It starts paying on its purchase date (a SPIA) or its Payments
// start date (a DIA). The server refuses it too (AnnuityRequest.Validate, the same message); here the COLA box carries
// it as its validity, so Run opens the Annuity tab and points at it, and the row shows it at once.
function updateColaRule(row) {
    const cola = annuityInput(row, 'Cola');
    const hint = row.querySelector('.annuity-cola-rule');
    const taxDeferredMoney = paidWith(row) === 'taxDeferred';
    const start = annuityInput(row, 'StartDate').value;
    const firstPayment = !taxDeferredMoney ? null
        : annuityType(row) === 'dia' ? (isPlausible(start) ? start : null)
        : purchaseDateOf(row);
    const birthdate = form.elements['birthdate'].value;
    const halfway = isPlausible(birthdate) ? fiftyNineAndAHalf(birthdate) : null;
    const refused = cola.checked && !cola.disabled && firstPayment && halfway && firstPayment < halfway;
    const message = refused ? t('runner.annuity.colaBefore59', { date: formatAsOf(halfway) }) : '';
    cola.setCustomValidity(message);
    hint.hidden = !refused;
    hint.textContent = message;
}

// `lookUp`: false while a saved file fills several rows, whose rates are looked up once they're filled
function addAnnuityRow({ lookUp = true } = {}) {
    const row = document.getElementById('annuity-row-template').content.firstElementChild.cloneNode(true);
    I18n.applyStatic(row);
    document.getElementById('annuity-rows').append(row);
    renumberAnnuities();
    // Bought on the plan start date unless changed; a DIA's payments a year later
    fillPurchaseDefault(row);
    const bought = purchaseDateOf(row);
    const start = annuityInput(row, 'StartDate');
    const firstPayment = bought ? addYears(bought, 1) : addYears(DateFields.today(), 1);
    // Also what a lock holds it at (paywall.js)
    start.defaultValue = firstPayment;
    start.value = firstPayment;
    row.querySelectorAll('.money-input').forEach(Inputs.initMoneyInput);
    updateAnnuityRow(row);
    Inputs.refreshDateFields(form);
    // Locked or outlined like every other paid input, for the visitor's tier
    window.Paywall?.applyLocks?.();
    Inputs.sizeInputs(form);
    if (lookUp) refreshAnnuityPayments();
    return row;
}

function clearAnnuities() {
    annuityRows().forEach((row) => row.remove());
    renumberAnnuities();
}

function initAnnuity() {
    const add = document.getElementById('annuity-add');
    add.addEventListener('click', () => {
        if (annuityRows().length >= MAX_ANNUITIES) return;
        const amount = annuityInput(addAnnuityRow(), 'Investment');
        amount.focus();
        amount.select();
    });
    const rows = document.getElementById('annuity-rows');
    rows.addEventListener('click', (e) => {
        const remove = e.target.closest('.annuity-remove');
        if (remove) {
            remove.closest('.annuity-row').remove();
            renumberAnnuities();
            add.focus();
        }
    });
    rows.addEventListener('change', (e) => {
        const row = e.target.closest('.annuity-row');
        const name = e.target.name ?? '';
        // The payment follows whatever its rate or price depends on (syncAnnuityPayment)
        if (!row || !name.startsWith('annuity')) return;
        if (['annuityType', 'annuityPaidWith', 'annuityPurchaseDate'].some((field) => name.startsWith(field))) updateAnnuityRow(row);
        // A Tax Deferred COLA must start paying on or after 59½
        else if (name.startsWith('annuityCola') || name.startsWith('annuityStartDate')) updateColaRule(row);
        refreshAnnuityPayments();
    });
    // A purchase date left empty gets its default, the plan start date
    rows.addEventListener('focusout', (e) => {
        if (!e.target.name?.startsWith('annuityPurchaseDate') || e.target.value) return;
        const row = e.target.closest('.annuity-row');
        fillPurchaseDefault(row);
        updateAnnuityRow(row);
        refreshAnnuityPayments();
    });
    // The birthdate too: it sets the 59½ date a Tax Deferred COLA's payments must wait for (updateColaRule)
    for (const name of ['retirementDate', 'planThroughAge', 'birthdate']) {
        form.elements[name].addEventListener('change', () => annuityRows().forEach(updateAnnuityRow));
    }
    // The payment scales with the price as it's typed; the rate per $100,000 doesn't change
    rows.addEventListener('input', (e) => {
        if (e.target.name?.startsWith('annuityInvestment')) syncAnnuityPayment(e.target.closest('.annuity-row'));
    });
    // A Free visitor sends no annuity (the server would refuse it), so a tier that loses the feature loses its rows
    const dropWhenLocked = () => { if (!Paywall.can('annuity')) clearAnnuities(); };
    document.addEventListener('paywall:change', dropWhenLocked);
    Paywall.ready.then(dropWhenLocked);
    document.addEventListener('i18n:change', () => {
        renumberAnnuities();
        // The 59½ COLA message, in the new language
        annuityRows().forEach(updateColaRule);
    });
    renumberAnnuities();
}

// The Graduated Withdrawals tab (Plus): up to five changes to the withdrawal, each a monthly amount in today's dollars
// and a year after the plan starts, counted like Money arriving's (year N starts on January 1 of the plan's first calendar
// year + N). From its year a change replaces the Monthly Withdrawal until a later one; the server sorts them. Each row
// also shows that January 1 as a date (#153), kept in step with the year count: a plausible date sets the year count, a
// date left on another day moves to January 1 of its year, and the request still sends only the year count. Each row is
// made from #graduated-row-template (addWithdrawalChangeRow), its names carrying its place (graduatedAmount0,
// graduatedDate0, graduatedYear0). Add is locked for a Free visitor (paywall.js), whose page then holds no rows.
const MAX_WITHDRAWAL_CHANGES = 5; // Core's WithdrawalChange.MaxChanges

const withdrawalChangeRows = () => [...document.querySelectorAll('#graduated-rows > .graduated-row')];
// A row's field by its name without the index: Amount, Date, Year
const withdrawalChangeInput = (row, field) => row.querySelector(`[name^="graduated${field}"]`);
// The plan start's calendar year, or null until it's a date
function planStartYear() {
    const retire = form.elements['retirementDate'].value;
    return isPlausible(retire) ? Number(retire.slice(0, 4)) : null;
}
// The date a year count names (January 1 of the plan start's year + it), or '' when there's none to show
function withdrawalChangeDate(years) {
    const first = planStartYear();
    const value = String(years).trim();
    if (first === null || !/^-?\d+$/.test(value)) return '';
    const date = `${first + Number(value)}-01-01`;
    return isPlausible(date) ? date : '';
}

// Each row's names and heading follow its place; Add hides at five, and the "none" line shows at none
function renumberWithdrawalChanges() {
    const rows = withdrawalChangeRows();
    rows.forEach((row, i) => {
        row.querySelectorAll('[name^="graduated"]').forEach((input) => { input.name = input.name.replace(/\d*$/, String(i)); });
        row.querySelector('.graduated-row-title').textContent = t('runner.graduated.rowTitle', { n: i + 1 });
    });
    document.getElementById('graduated-add').hidden = rows.length >= MAX_WITHDRAWAL_CHANGES;
    document.getElementById('graduated-none').hidden = rows.length > 0;
    updateWithdrawalChanges();
}

// Each row's year, checked as the server does (WithdrawalChangeRequest.Validate): from 1 to the plan's last model year
// (as money arriving's, Inputs.lastArrivalYear), and once each - every repeat is flagged. An empty field is left to its
// own required check. A valid row names the calendar year its change starts in.
function updateWithdrawalChanges() {
    const last = Inputs.lastArrivalYear(form);
    const retire = form.elements['retirementDate'].value;
    const first = isPlausible(retire) ? Number(retire.slice(0, 4)) : null;
    const rows = withdrawalChangeRows();
    const years = rows.map((row) => withdrawalChangeInput(row, 'Year').value);
    rows.forEach((row, i) => {
        const input = withdrawalChangeInput(row, 'Year');
        const year = Number(input.value);
        let message = '';
        if (input.value !== '' && Number.isInteger(year)) {
            if (year < 1 || (last !== null && year > last)) message = t('inputs.graduated.yearRange', { n: i + 1, last: last ?? 1 });
            else if (years.filter((y) => y !== '' && Number(y) === year).length > 1) message = t('inputs.graduated.duplicate', { n: i + 1, year });
        }
        input.setCustomValidity(message);
        const valid = input.value !== '' && Number.isInteger(year) && !message;
        // The age on that January 1, when the birthdate is filled in (the date field shows the date)
        const age = valid && first !== null ? ageOnJanuaryFirst(form.elements['birthdate'].value, first + year) : null;
        row.querySelector('.graduated-when').textContent = age !== null ? t('runner.graduated.age', { age }) : '';
    });
}

// The whole years someone born on this date has lived on January 1 of the year (only a January 1 birthday has passed
// by then), or null without a birthdate
function ageOnJanuaryFirst(birthdate, year) {
    if (!isPlausible(birthdate)) return null;
    const age = year - Number(birthdate.slice(0, 4)) - (birthdate.endsWith('-01-01') ? 0 : 1);
    return age >= 0 ? age : null;
}

// A typed date sets its row's year count (its year less the plan start's), unless the visitor is typing in the years field;
// a typed whole year count sets the date (Inputs.setDate leaves a focused date alone)
function followWithdrawalChange(row, input) {
    const years = withdrawalChangeInput(row, 'Year');
    const date = withdrawalChangeInput(row, 'Date');
    if (input === years) {
        const named = withdrawalChangeDate(years.value);
        if (named) Inputs.setDate(date, named);
    } else if (input === date) {
        const first = planStartYear();
        if (first !== null && isPlausible(input.value) && document.activeElement !== years) {
            years.value = String(Number(input.value.slice(0, 4)) - first);
        }
    }
}

// A moved plan start keeps each change's date and counts its years again from the new start year
function followPlanStart() {
    const first = planStartYear();
    if (first === null) return;
    for (const row of withdrawalChangeRows()) {
        const date = withdrawalChangeInput(row, 'Date').value;
        const years = withdrawalChangeInput(row, 'Year');
        if (isPlausible(date) && document.activeElement !== years) years.value = String(Number(date.slice(0, 4)) - first);
    }
}

// A new row: given values ({ monthly, year }), or the Monthly Withdrawal five years after the latest row
function addWithdrawalChangeRow(values) {
    const row = document.getElementById('graduated-row-template').content.firstElementChild.cloneNode(true);
    I18n.applyStatic(row);
    const amount = withdrawalChangeInput(row, 'Amount');
    const year = withdrawalChangeInput(row, 'Year');
    if (values) {
        amount.value = formatWithCommas(String(values.monthly));
        year.value = values.year;
    } else {
        amount.value = form.elements['withdrawal'].value || amount.value;
        const latest = Math.max(0, ...withdrawalChangeRows().map((r) => Number(withdrawalChangeInput(r, 'Year').value) || 0));
        const last = Inputs.lastArrivalYear(form);
        year.value = last !== null ? Math.max(1, Math.min(latest + 5, last)) : latest + 5;
    }
    withdrawalChangeInput(row, 'Date').value = withdrawalChangeDate(year.value);
    document.getElementById('graduated-rows').append(row);
    Inputs.initMoneyInput(amount);
    renumberWithdrawalChanges();
    // Locked or outlined like every other paid input, for the visitor's tier
    window.Paywall?.applyLocks?.();
    Inputs.sizeInputs(form);
    Inputs.refreshDateFields(form, { quiet: true });
    return row;
}

function clearWithdrawalChanges() {
    withdrawalChangeRows().forEach((row) => row.remove());
    renumberWithdrawalChanges();
}

// The rows as /api/run takes them: annual amounts (monthly × 12), in the page's order
function readWithdrawalChanges() {
    return withdrawalChangeRows().map((row) => ({
        year: Number(withdrawalChangeInput(row, 'Year').value),
        amount: parseNumber(withdrawalChangeInput(row, 'Amount').value) * 12,
    }));
}

// Replaces the rows with these (annual amounts, as a request has them)
function setWithdrawalChanges(changes) {
    clearWithdrawalChanges();
    (changes ?? []).slice(0, MAX_WITHDRAWAL_CHANGES)
        .forEach((change) => addWithdrawalChangeRow({ monthly: Math.round(change.amount / 12 * 100) / 100, year: change.year }));
}

function initGraduatedWithdrawals() {
    const add = document.getElementById('graduated-add');
    add.addEventListener('click', () => {
        if (withdrawalChangeRows().length >= MAX_WITHDRAWAL_CHANGES) return;
        const amount = withdrawalChangeInput(addWithdrawalChangeRow(), 'Amount');
        amount.focus();
        amount.select();
    });
    const rows = document.getElementById('graduated-rows');
    rows.addEventListener('click', (e) => {
        const remove = e.target.closest('.graduated-remove');
        if (!remove) return;
        remove.closest('.graduated-row').remove();
        renumberWithdrawalChanges();
        Inputs.refreshDateFields(form);
        add.focus();
    });
    rows.addEventListener('input', (e) => {
        const row = e.target.closest('.graduated-row');
        if (row) followWithdrawalChange(row, e.target);
        updateWithdrawalChanges();
    });
    // A date left on another day than January 1 moves to January 1 of its year (before the shared date behaviour's own
    // focusout on the form checks it)
    rows.addEventListener('focusout', (e) => {
        const row = e.target.closest('.graduated-row');
        if (!row || e.target !== withdrawalChangeInput(row, 'Date')) return;
        const date = e.target.value;
        if (isPlausible(date) && !date.endsWith('-01-01')) e.target.value = `${date.slice(0, 4)}-01-01`;
    });
    // The plan's last year follows Plan through age and both dates, its first calendar year the plan start date;
    // a moved plan start keeps each date (followPlanStart runs first, so the checks see the new year counts)
    for (const type of ['input', 'change']) form.elements['retirementDate'].addEventListener(type, followPlanStart);
    for (const name of ['retirementDate', 'planThroughAge', 'birthdate']) {
        for (const type of ['input', 'change']) form.elements[name].addEventListener(type, updateWithdrawalChanges);
    }
    // A Free visitor sends no rows (the server would refuse them), so a tier that loses the feature loses its rows
    const dropWhenLocked = () => { if (!Paywall.can('graduated-withdrawals')) clearWithdrawalChanges(); };
    document.addEventListener('paywall:change', dropWhenLocked);
    Paywall.ready.then(dropWhenLocked);
    document.addEventListener('i18n:change', renumberWithdrawalChanges);
    renumberWithdrawalChanges();
}

// The app's one COLA, as Core's Annuity has it (ColaIncrease, ColaFirstYearFactor; PagesTests keeps them equal): 2% each
// January, and a first year's payment 10% below a level annuity's for the same money.
const COLA_RATE = 0.02;

// A row's values, as given (an annuity from a hand-off or a link), into a new row. Its payment already is what was
// paid, COLA or not. Paid with is Tax Deferred or after-tax money: "brokerage" and "roth" (older hand-offs and links)
// open as after-tax money, anything else as Tax Deferred; a missing purchase date is the plan start date's.
function fillAnnuityRow(row, annuity) {
    const set = (field, value) => {
        const input = annuityInput(row, field);
        if (!input.classList.contains('locked')) input.value = formatWithCommas(String(value));
    };
    set('MonthlyAmount', annuity.monthlyAmount ?? 0);
    set('Investment', annuity.investment ?? 0);
    const wanted = ['afterTax', 'brokerage', 'roth'].includes(annuity.paidWith) ? 'afterTax' : 'taxDeferred';
    annuityInput(row, 'PaidWith').value = wanted;
    const purchase = annuityInput(row, 'PurchaseDate');
    purchase.value = annuity.purchaseDate ?? '';
    fillPurchaseDefault(row);
    const dia = annuity.type === 'dia';
    row.querySelector(`[name^="annuityType"][value="${dia ? 'dia' : 'spia'}"]`).checked = true;
    updateAnnuityRow(row);
    if (dia) annuityInput(row, 'StartDate').value = annuity.startDate ?? annuityStartRange(row).min;
    const cola = annuityInput(row, 'Cola');
    if (!cola.classList.contains('locked')) cola.checked = !!annuity.cola;
    updateAnnuityRow(row);
    Inputs.refreshDateFields(form);
}

// The annuities as /api/run takes them. Read from the elements, not FormData: disabled controls aren't in FormData.
function annuityRequest() {
    return {
        annuities: annuityRows().map((row) => {
            const type = annuityType(row);
            const start = annuityInput(row, 'StartDate').value;
            return {
                monthlyAmount: parseNumber(annuityInput(row, 'MonthlyAmount').value),
                investment: parseNumber(annuityInput(row, 'Investment').value),
                type,
                startDate: type === 'dia' && start ? start : null,
                cola: annuityInput(row, 'Cola').checked,
                paidWith: paidWith(row),
                purchaseDate: annuityInput(row, 'PurchaseDate').value || null,
            };
        }),
    };
}

// Each row's monthly payment (#161). Unless the visitor checks "I have my own quote", it isn't typed: it's the best current
// payout per $100,000 for the age on the row's purchase date (and a DIA's wait), times its price, 10% lower with the COLA
// (AnnuityPayment), so it always belongs to the price and dates beside it. The rates come from the LifeAnnuities.us SPIA
// Payout Index by way of /api/spia-rate (Plus; a man's, unless Pro chose otherwise), with the figures' as-of date, and are
// kept for the visit by age, gender and wait. A price or COLA change then needs no request, and while a new rate is on its
// way the payment is empty, never the old one.
const annuityRates = new Map();

function annuityRateKey(row) {
    const birthdate = form.elements['birthdate'].value;
    const bought = purchaseDateOf(row);
    if (!isPlausible(birthdate) || !bought) return null;
    let wait = 0;
    if (annuityType(row) === 'dia') {
        const start = annuityInput(row, 'StartDate').value;
        if (!isPlausible(start)) return null;
        wait = AnnuityPayment.waitMonths(bought, start);
    }
    // Four decimals keep days apart, so the server rounds to the same whole age as the Optimizer does
    const age = AnnuityPayment.age(birthdate, bought).toFixed(4);
    // A row the Optimizer bought keeps the gender its rate was for
    const sex = Paywall.can('annuity-gender') ? row.dataset.rateSex ?? form.elements['annuitySex'].value : 'male';
    return `${age}|${sex}|${wait}`;
}

// Looks a rate up into annuityRates: { pending } (a promise that never rejects), then { rate } or { failed: true }
function fetchAnnuityRate(key) {
    const [age, sex, wait] = key.split('|');
    const pending = (async () => {
        let entry = { failed: true };
        try {
            const response = await fetch(`/api/spia-rate?age=${age}&sex=${sex}&wait=${wait}`);
            if (response.ok) entry = { rate: await response.json() };
        } catch {
            // Offline or cut off: failed, tried again by the next run (annuityPaymentsReady)
        }
        annuityRates.set(key, entry);
        annuityRows().forEach(syncAnnuityPayment);
    })();
    annuityRates.set(key, { pending });
}

const annuityRateOf = (row) => annuityRates.get(annuityRateKey(row)) ?? {};
const hasOwnQuote = (row) => annuityInput(row, 'OwnQuote').checked;

// The payment today's rate gives the row as it stands, or null without a rate or a price
function tablePayment(row) {
    const { rate } = annuityRateOf(row);
    return rate
        ? AnnuityPayment.monthly(rate.monthlyPer100k, parseNumber(annuityInput(row, 'Investment').value), annuityInput(row, 'Cola').checked)
        : null;
}

// A shared link's payment, once the row's rate is known: today's payment follows the rates from here on, and any other
// (or one whose rate can't be loaded) is kept as the visitor's own quote, so the scenario runs as it was shared
function settleLinkPayment(row) {
    const { rate, failed } = annuityRateOf(row);
    if (row.dataset.linkPayment === undefined || !(rate || failed)) return;
    const shared = Number(row.dataset.linkPayment);
    delete row.dataset.linkPayment;
    if (AnnuityPayment.matches(tablePayment(row), shared)) return;
    annuityInput(row, 'OwnQuote').checked = true;
    annuityInput(row, 'MonthlyAmount').value = formatWithCommas(String(shared));
}

// The row's payment and rate line for its inputs as they stand. A visitor's own quote is never written to.
function syncAnnuityPayment(row) {
    settleLinkPayment(row);
    const payment = annuityInput(row, 'MonthlyAmount');
    const own = hasOwnQuote(row);
    if (own) {
        delete payment.dataset.pageReadonly;
    } else {
        // paywall.js leaves it read-only too, when it re-applies the visitor's locks
        payment.dataset.pageReadonly = 'true';
        const amount = tablePayment(row);
        payment.value = amount === null ? '' : formatWithCommas(String(amount));
    }
    payment.readOnly = !own || payment.classList.contains('locked');
    renderAnnuityRate(row);
}

function refreshAnnuityPayments() {
    const rows = annuityRows();
    // Before the visitor's tier is known, and for a tier without annuities, there's no rate to ask for
    if (rows.length === 0 || !Paywall.can('annuity')) {
        rows.forEach((row) => { row.querySelector('.annuity-rate').hidden = true; });
        return;
    }
    new Set(rows.map(annuityRateKey).filter((key) => key && !annuityRates.has(key))).forEach(fetchAnnuityRate);
    rows.forEach(syncAnnuityPayment);
}

// Before anything reads the form for a run: waits until every payment set by the page belongs to its row as it stands
// (the inputs can change meanwhile, so it looks again each time), trying a failed rate once more. Resolves to false, with
// the reason on the row and in the results, when one still can't be loaded.
async function annuityPaymentsReady() {
    const retried = new Set();
    for (;;) {
        refreshAnnuityPayments();
        const rows = Paywall.can('annuity') ? annuityRows().filter((row) => !hasOwnQuote(row)) : [];
        const pending = rows.map((row) => annuityRateOf(row).pending).filter(Boolean);
        if (pending.length > 0) {
            await Promise.all(pending);
            continue;
        }
        const failed = rows.filter((row) => annuityRateOf(row).failed);
        if (failed.length === 0) return true;
        const again = failed.map(annuityRateKey).filter((key) => !retried.has(key));
        if (again.length === 0) {
            reportMissingRate(failed[0]);
            return false;
        }
        again.forEach((key) => {
            retried.add(key);
            annuityRates.delete(key);
        });
    }
}

// A run stopped for want of a rate: the message goes on the row's own-quote box (a read-only payment can't carry one),
// which opens the Annuity tab, and into the results, where Gordon hears that a run it started ended. It comes off the box at
// the visitor's next click or key, so it never blocks the next Run, which tries again.
function reportMissingRate(row) {
    const box = annuityInput(row, 'OwnQuote');
    const field = `annuities[${annuityRows().indexOf(row)}].monthlyAmount`;
    box.setCustomValidity(t('runner.rate.failed'));
    const clear = () => {
        box.setCustomValidity('');
        ['pointerdown', 'keydown'].forEach((type) => document.removeEventListener(type, clear, true));
    };
    ['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, clear, true));
    clearHandoffNote();
    // A getter, so a language switch words it again
    view = { kind: 'errors', get errors() { return { [field]: t('runner.rate.failed') }; } };
    renderView();
    document.dispatchEvent(new CustomEvent('runner:result', { detail: view }));
    box.reportValidity();
}

// The rate behind the row's payment, or to compare the visitor's own quote with
function renderAnnuityRate(row) {
    const box = row.querySelector('.annuity-rate');
    const text = row.querySelector('.annuity-rate-text');
    const source = row.querySelector('.annuity-rate-source');
    const { rate, failed } = annuityRateOf(row);
    box.hidden = !(rate || failed);
    if (failed) {
        text.textContent = t('runner.rate.failed');
        source.innerHTML = '';
    }
    if (!rate) return;
    const cola = annuityInput(row, 'Cola').checked;
    const key = annuityType(row) === 'dia' ? 'runner.rate.dia' : rate.estimated ? 'runner.rate.estimated' : 'runner.rate.published';
    text.textContent = [
        t(key, {
            who: t(rate.sex === 'female' ? 'runner.rate.woman' : 'runner.rate.man'),
            age: rate.age,
            start: formatAsOf(annuityInput(row, 'StartDate').value),
            asOf: formatAsOf(rate.asOf),
            per: formatCurrency(rate.monthlyPer100k),
            amount: formatCurrency(tablePayment(row) ?? 0),
            investment: formatCurrency(parseNumber(annuityInput(row, 'Investment').value) || 0),
        }),
        rate.reason === 'age' ? t('runner.rate.outsideAges') : '',
        cola ? t('runner.rate.colaNote') : '',
    ].filter(Boolean).join(' ');
    source.innerHTML = t(rate.estimated ? 'runner.rate.sourceEstimated' : 'runner.rate.sourcePublished', {
        index: `<a href="${escapeHtml(rate.sourceUrl)}" target="_blank" rel="noopener">LifeAnnuities.us SPIA Payout Index</a>`,
        license: `<a href="${escapeHtml(rate.licenseUrl)}" target="_blank" rel="noopener">CC BY 4.0</a>`,
    });
}

function initAnnuityPayments() {
    const el = form.elements;
    [...el['annuitySex'], el['birthdate'], el['retirementDate']].forEach((input) => input.addEventListener('change', refreshAnnuityPayments));
    document.addEventListener('paywall:change', refreshAnnuityPayments);
    document.addEventListener('i18n:change', () => annuityRows().forEach(renderAnnuityRate));
    Paywall.ready.then(refreshAnnuityPayments);
}

// User-supplied text is echoed back into the change-request result panel, so it has to be
// escaped rather than interpolated raw.
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Validation errors from the server, which writes them in English: field names and messages are shown in the
// page's language
function errorList(errors) {
    const list = Object.entries(errors)
        .map(([field, messages]) =>
            `<li><strong>${escapeHtml(I18n.fieldName(field))}:</strong> ${escapeHtml([].concat(messages).map(I18n.translateServerMessage).join(' '))}</li>`)
        .join('');
    return `<div class="error-box"><p>${t('common.fixErrors')}</p><ul>${list}</ul></div>`;
}

function bulletList(items) {
    return `<ul class="breakdown-list">${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

// The engine's day-count/365.25 age can land a hair under a whole number on a birthday
// (e.g. 64.9993), so allow ~2 days of slack before flooring to completed years.
function yearWithAge(yd) {
    const partial = yd.yearFraction < 0.9995 ? `<br><small>${t('runner.partial', { months: Math.round(yd.yearFraction * 12) })}</small>` : '';
    return `${t('runner.yearAge', { year: yd.calendarYear, age: Math.floor(yd.ageInYear + 0.005) })}${partial}`;
}

// The Total Balance column: the year-end total and each account
function balanceBreakdown(yd) {
    return bulletList([
        t('runner.money.total', { amount: formatCurrency(yd.balance) }),
        t('runner.money.taxable', { amount: formatCurrency(yd.taxableBalance) }),
        t('runner.money.brokerage', { amount: formatCurrency(yd.brokerageBalance) }),
        t('runner.money.roth', { amount: formatCurrency(yd.rothBalance) }),
    ]);
}

// Everything the year drew before tax: each account's withdrawal, a job's pay, Social Security, the annuity, and the part
// of a Roth conversion withheld from Tax Deferred for its tax
const yearWithdrawals = (yd) => yd.taxableWithdrawal + yd.brokerageWithdrawal + yd.rothWithdrawal
    + (yd.wageIncome ?? 0) + yd.socialSecurityIncome + yd.annuityIncome + (yd.rothConversionTaxWithheld ?? 0);

// Income and capital gains tax, and the payroll tax on any wages
const yearTaxes = (yd) => yd.ordinaryTaxAmount + yd.capitalGainsTaxAmount + (yd.payrollTax ?? 0);

// The Withdrawal column: the year's net after taxes on top, then the total withdrawals it came from and each one.
// Total withdrawals less the Taxes column's total taxes is the net, to the dollar as shown. The net is the year's
// spending, plus any Medicare surcharge, any income beyond spending saved to Brokerage and any Roth IRA contribution
// (a working year's), which it then names.
function withdrawalBreakdown(yd) {
    const net = Math.round(yearWithdrawals(yd)) - Math.round(yearTaxes(yd));
    const irmaa = yd.irmaaSurcharge ?? 0; // not sent without the tax detail
    const saved = yd.incomeSurplusToBrokerage + yd.rmdSurplusToBrokerage;
    const toRoth = yd.rothContribution ?? 0;
    const uses = irmaa > 0.5 || saved > 0.5 || toRoth > 0.5
        ? ` (${[
            t('runner.money.netSpending', { amount: formatCurrency(yd.withdrawal) }),
            ...(irmaa > 0.5 ? [t('runner.money.netIrmaa', { amount: formatCurrency(irmaa) })] : []),
            ...(saved > 0.5 ? [t('runner.money.netSaved', { amount: formatCurrency(saved) })] : []),
            ...(toRoth > 0.5 ? [t('runner.money.netRoth', { amount: formatCurrency(toRoth) })] : []),
        ].join(', ')})`
        : '';
    // Notes in this column are numbered in the order they appear
    let nextNote = 1;
    // Part of the year's Brokerage sales paid for the Roth contribution, when the pay left nothing beyond spending
    const contributionSale = yd.rothContributionFromBrokerage ?? 0;
    const brokerageNote = contributionSale > 0.5
        ? footnote(t('runner.note.rothContribution', { sale: formatCurrency(contributionSale), amount: formatCurrency(toRoth) }), nextNote++)
        : '';

    const pct = ` ${t('runner.money.ofBalance', { pct: formatPercent(yd.taxableWithdrawalPercentOfBalance) })}`;
    // A Brokerage sale is part embedded gain, part tax-free return of basis (average cost)
    const brokerageSplit = yd.realizedGains > 0.5 && yd.brokerageWithdrawal > 0
        ? ` ${t('runner.money.gainsBasis', { gains: formatCurrency(yd.realizedGains), basis: formatCurrency(yd.brokerageWithdrawal - yd.realizedGains) })}`
        : '';
    const parts = [
        t('runner.money.taxable', { amount: formatCurrency(yd.taxableWithdrawal) }) + pct + rmdFootnote(yd),
        t('runner.money.brokerage', { amount: formatCurrency(yd.brokerageWithdrawal) }) + brokerageSplit + brokerageNote,
        t('runner.money.roth', { amount: formatCurrency(yd.rothWithdrawal) }),
    ];
    if (yd.wageIncome > 0) {
        // Its income tax (not sent without the tax detail after the first years) and its payroll tax
        const detail = [
            ...(yd.wageMonths < 12 ? [t('runner.money.months', { months: yd.wageMonths })] : []),
            ...(yd.wageTax === undefined ? [] : [t('runner.money.incomeTax', { tax: formatCurrency(yd.wageTax) })]),
            t('runner.money.payroll', { tax: formatCurrency(yd.payrollTax) }),
        ].join(', ');
        parts.push(t('runner.money.wages', { amount: formatCurrency(yd.wageIncome), detail }));
    }
    if (yd.socialSecurityIncome > 0) {
        const detail = yd.socialSecurityMonths < 12
            ? t('runner.money.ssMonthsTax', { months: yd.socialSecurityMonths, tax: formatCurrency(yd.socialSecurityTax) })
            : t('runner.money.ssTax', { tax: formatCurrency(yd.socialSecurityTax) });
        parts.push(t('runner.money.socialSecurity', { amount: formatCurrency(yd.socialSecurityIncome), detail }));
    }
    if (yd.annuityIncome > 0) {
        const detail = yd.annuityPayments < 12
            ? t('runner.money.ssMonthsTax', { months: yd.annuityPayments, tax: formatCurrency(yd.annuityTax) })
            : t('runner.money.ssTax', { tax: formatCurrency(yd.annuityTax) });
        // Several annuities: their total, with its tax and note, then each one that paid, by its number on the tab
        const several = (view.parameters.annuities?.length ?? 0) > 1;
        const each = several
            ? bulletList((yd.annuityIncomeEach ?? []).flatMap((amount, i) => (amount > 0.5
                ? [t('runner.money.annuityEach', { n: i + 1, amount: formatCurrency(amount) })]
                : [])))
            : '';
        parts.push(t(several ? 'runner.money.annuities' : 'runner.money.annuity', { amount: formatCurrency(yd.annuityIncome), detail })
            + annuityFootnote(yd, nextNote++) + each);
    }
    if (yd.rothConversionTaxWithheld > 0.5) {
        parts.push(t('runner.money.conversionWithheld', { amount: formatCurrency(yd.rothConversionTaxWithheld) }));
    }
    // Money arriving lands at the year's end, after the year's withdrawals: not part of them or of the net
    const arrived = [
        ...(yd.moneyArrivedAfterTax > 0.5 ? [t('runner.money.arrivedBrokerage', { amount: formatCurrency(yd.moneyArrivedAfterTax) })] : []),
        ...(yd.moneyArrivedTaxDeferred > 0.5 ? [t('runner.money.arrivedTaxDeferred', { amount: formatCurrency(yd.moneyArrivedTaxDeferred) })] : []),
    ];
    return bulletList([
        t('runner.money.net', { amount: formatCurrency(net) }) + uses,
        t('runner.money.totalWithdrawals', { amount: formatCurrency(yearWithdrawals(yd)) }) + bulletList(parts),
        ...arrived,
        ...purchaseNotes(yd),
    ]);
}

// What paid for an annuity, in words: "Tax Deferred money" or "after-tax money"
function purchaseSource(purchase) {
    return t(purchase.source === 'TaxDeferred' ? 'runner.purchase.source.taxDeferred' : 'runner.purchase.source.afterTax');
}

// An annuity bought this year: its price is taken from its money outside the year's withdrawals. Bought in part when the
// money fell short: the share and the payment it buys. After-tax money comes from Brokerage, then Roth: what Roth paid.
function purchaseNotes(yd) {
    const annuities = view.parameters.annuities ?? [];
    return (yd.annuityPurchasedEach ?? []).flatMap((amount, i) => {
        const annuity = annuities[i];
        if (!(amount > 0.5) || !annuity?.purchase) return [];
        const share = yd.annuityPurchaseShareEach?.[i] ?? 1;
        const values = { n: i + 1, amount: formatCurrency(amount), source: purchaseSource(annuity.purchase) };
        return [share >= 0.9995
            ? t('runner.money.bought', values)
            : t('runner.money.boughtPart', { ...values, share: formatPercent(share), payment: formatCurrency(annuity.monthlyPayment * share) })];
    }).concat(yd.annuityPurchaseFromRoth > 0.5 ? [t('runner.money.boughtFromRoth', { amount: formatCurrency(yd.annuityPurchaseFromRoth) })] : []);
}

function ratePercent(rate) {
    return `${(rate * 100).toFixed(0)}%`;
}

function hasNextBracket(nextRate) {
    return nextRate !== null && nextRate !== undefined;
}

// The year's own Brokerage sales filled the 0% capital gains band, so more taxable income would have pushed
// those gains to 15% - which is why Tax Deferred draws and Roth conversions stopped short. Not when the year
// harvested gains: harvesting only fills room left over, so extra income would just have meant harvesting less.
function zeroRateBandFilledBySales(yd) {
    const bandFull = yd.capitalGainsBracketRate > 0 || (yd.amountUntilNextCapitalGainsBracket ?? 0) < 1;
    return yd.realizedGains > 0.5 && yd.zeroRateGains > 0.5 && !(yd.harvestedGains > 0.5) && bandFull;
}

// A superscript marker with a hover/focus/tap tooltip. Each note in a cell gets its own number, in the order the
// notes appear; a labelled note (RMD) passes its label and its own aria label instead.
function footnote(text, marker, ariaLabel = t('runner.note.aria', { number: marker })) {
    return `<sup class="footnote"><a href="#" class="footnote-ref" aria-label="${ariaLabel}">${marker}</a><span class="footnote-tip" role="tooltip">${text}</span></sup>`;
}

// A year with a required minimum distribution: what the IRS required from Tax Deferred and why (the age reached this
// year and the table's divisor), then whether the year drew more than that for spending or saved what spending
// didn't need.
function rmdFootnote(yd) {
    if (!(yd.requiredMinimumDistribution > 0.5)) return '';
    const age = yd.calendarYear - Number(view.parameters.birthdate.slice(0, 4));
    const parts = [t('runner.note.rmd', { amount: formatCurrency(yd.requiredMinimumDistribution), age, divisor: yd.rmdDivisor.toFixed(1) })];
    const extra = yd.taxableWithdrawal - yd.requiredMinimumDistribution;
    if (extra > 0.5) {
        parts.push(t('runner.note.rmd.more', { rmd: formatCurrency(yd.requiredMinimumDistribution), extra: formatCurrency(extra) }));
    }
    if (yd.rmdSurplusToBrokerage > 0.5) {
        parts.push(t('runner.note.rmd.surplus', { amount: formatCurrency(yd.rmdSurplusToBrokerage) }));
    }
    return footnote(parts.join(' '), t('runner.note.rmd.marker'), t('runner.note.rmd.aria'));
}

// How the year's annuity payments were taxed: part a tax-free return of basis (the first 26 years of a non-qualified
// annuity), or all ordinary income (in a tax-deferred account, or once the basis has come back). For several
// annuities, the year's total: the engine reports each one's payments, not its taxable part.
function annuityFootnote(yd, marker) {
    const returned = yd.annuityIncome - yd.annuityTaxableIncome;
    let text;
    if ((view.parameters.annuities?.length ?? 0) > 1) {
        text = returned > 0.5
            ? t('runner.note.annuities.basis', { basis: formatCurrency(returned), taxable: formatCurrency(yd.annuityTaxableIncome) })
            : t('runner.note.annuities.taxable');
    } else if (returned > 0.5) {
        text = t('runner.note.annuity.basis', { basis: formatCurrency(returned), taxable: formatCurrency(yd.annuityTaxableIncome) });
    } else if (view.parameters.annuities?.[0]?.basis > 0) {
        text = t('runner.note.annuity.recovered');
    } else {
        text = t('runner.note.annuity.taxDeferred');
    }
    return footnote(text, marker);
}

function zeroRateBandNote(yd, conversionsEnabled) {
    let ending = '';
    if (yd.rothConversionAmount > 0) {
        ending = t('runner.note.zeroRate.conversionStopped', { amount: formatCurrency(yd.rothConversionAmount) });
    } else if (conversionsEnabled) {
        ending = t('runner.note.zeroRate.noConversion');
    }
    return t('runner.note.zeroRate', { gains: formatCurrency(yd.realizedGains), ending });
}

// Which account paid the year's ordinary income tax. The parts add up to the "ord tax paid" line; the conversion's
// capital gains cost is on the LTCG line, not here.
function ordinaryTaxSourcesNote(yd) {
    const parts = [];
    if (yd.wageTax > 0.5) {
        parts.push(t('runner.note.wages', { amount: formatCurrency(yd.wageTax) }));
    }
    if (yd.taxDeferredWithdrawalTax > 0.5) {
        parts.push(t('runner.note.taxDeferred', { amount: formatCurrency(yd.taxDeferredWithdrawalTax) }));
    }
    if (yd.socialSecurityTax > 0.5) {
        parts.push(t('runner.note.socialSecurity', { amount: formatCurrency(yd.socialSecurityTax) }));
    }
    if (yd.annuityTax > 0.5) {
        parts.push(t('runner.note.annuityTax', { amount: formatCurrency(yd.annuityTax) }));
    }
    const fromBrokerage = yd.rothConversionOrdinaryTaxFromBrokerage;
    const fromConversion = yd.rothConversionOrdinaryTaxFromConversion;
    if (fromBrokerage + fromConversion > 0.5) {
        const total = formatCurrency(fromBrokerage + fromConversion);
        if (fromBrokerage > 0.5 && fromConversion > 0.5) {
            parts.push(t('runner.note.conversionSplit', { total, brokerage: formatCurrency(fromBrokerage), conversion: formatCurrency(fromConversion) }));
        } else {
            parts.push(t(fromBrokerage > 0.5 ? 'runner.note.conversionFromBrokerage' : 'runner.note.conversionFromConversion', { total }));
        }
    }
    return `${t('runner.note.whoPaid', { amount: formatCurrency(yd.ordinaryTaxAmount) })}<br>`
        + parts.map((p) => `&bull; ${p}`).join('<br>');
}

function taxesBreakdown(yd, conversionsEnabled) {
    const zeroRateNote = zeroRateBandFilledBySales(yd) ? zeroRateBandNote(yd, conversionsEnabled) : '';
    const zeroRateOnConversion = zeroRateNote && yd.rothConversionAmount > 0;
    const sourcesNote = yd.ordinaryTaxAmount > 0.5 ? ordinaryTaxSourcesNote(yd) : '';

    // Number the notes in the order they appear: LTCG line, then ordinary tax line, then conversion line
    let next = 1;
    const zeroRateOnGainsLine = zeroRateNote && !zeroRateOnConversion ? footnote(zeroRateNote, next++) : '';
    const sourcesMarker = sourcesNote ? footnote(sourcesNote, next++) : '';
    const zeroRateOnConversionLine = zeroRateOnConversion ? footnote(zeroRateNote, next++) : '';

    const items = [
        t('runner.tax.total', { amount: formatCurrency(yearTaxes(yd)) }),
        t('runner.tax.capGains', { amount: formatCurrency(yd.capitalGainsTaxAmount), rate: ratePercent(yd.capitalGainsBracketRate) }) + zeroRateOnGainsLine,
        t('runner.tax.ordinary', { amount: formatCurrency(yd.ordinaryTaxAmount), rate: ratePercent(yd.ordinaryBracketRate) }) + sourcesMarker,
        hasNextBracket(yd.nextBracketRate)
            ? t('runner.tax.untilNext', { amount: formatCurrency(yd.amountUntilNextBracket), rate: ratePercent(yd.nextBracketRate) })
            : t('runner.tax.topBracket'),
    ];
    if (yd.payrollTax > 0.5) {
        items.push(t('runner.tax.payroll', { amount: formatCurrency(yd.payrollTax) }));
    }
    if (yd.harvestedGains > 0) {
        items.push(t('runner.tax.harvested', { amount: formatCurrency(yd.harvestedGains) }));
    }
    if (yd.annuityPurchaseTax > 0.5) {
        // Selling Brokerage to buy a planned annuity realized gains: their tax is part of the capital gains line
        items.push(t('runner.tax.annuityPurchase', { amount: formatCurrency(yd.annuityPurchaseTax) }));
    }
    if (yd.rothConversionAmount > 0) {
        // What was withheld beyond the conversion's own ordinary tax is the capital gains tax it caused, by pushing the
        // year's gains into a higher bracket (the Withdrawal column's withheld line is both)
        const gainsWithheld = (yd.rothConversionTaxWithheld ?? 0) - yd.rothConversionOrdinaryTaxFromConversion;
        const converted = { amount: formatCurrency(yd.rothConversionAmount), tax: formatCurrency(yd.rothConversionTax), gains: formatCurrency(gainsWithheld) };
        items.push(t(gainsWithheld > 0.5 ? 'runner.tax.convertedWithGains' : 'runner.tax.converted', converted) + zeroRateOnConversionLine);
    }
    if (yd.irmaaSurcharge > 0.5) {
        // Medicare premiums surcharge, set by income two years earlier and paid on top of spending
        items.push(t('runner.tax.irmaa', { amount: formatCurrency(yd.irmaaSurcharge), year: yd.calendarYear - 2 }));
    }
    return bulletList(items);
}

// Without the tax-detail feature the server sends only each year's tax totals (FreeRunView)
function taxTotals(yd) {
    return bulletList([
        t('runner.tax.total', { amount: formatCurrency(yearTaxes(yd)) }),
        t('runner.tax.capGainsTotal', { amount: formatCurrency(yd.capitalGainsTaxAmount) }),
        t('runner.tax.ordinaryTotal', { amount: formatCurrency(yd.ordinaryTaxAmount) }),
        ...(yd.payrollTax > 0.5 ? [t('runner.tax.payroll', { amount: formatCurrency(yd.payrollTax) })] : []),
    ]);
}

// Above a year table without the tax detail: that the first years preview it, or, once it's unlocked, that a new run
// shows every year's
function taxDetailNote() {
    return Paywall.can('tax-detail')
        ? `<p class="table-note">${t('runner.tax.runAgain')}</p>`
        : `<p class="table-note">${t('runner.tax.teaserNote', { years: view?.taxDetailYears ?? 0 })}</p>`;
}

// A year's Taxes cell. Without the tax-detail feature the server keeps each run's first years' detail as a preview of
// Plus (FreeRunView): those show greyed with the Plus badge, and later years their totals only.
function taxCell(yd, conversionsEnabled, taxDetail) {
    if (taxDetail) return `<td>${taxesBreakdown(yd, conversionsEnabled)}</td>`;
    if (yd.ordinaryBracketRate === undefined) return `<td>${taxTotals(yd)}</td>`;
    return Paywall.can('tax-detail')
        ? `<td>${taxesBreakdown(yd, conversionsEnabled)}</td>`
        : `<td class="teaser">${taxesBreakdown(yd, conversionsEnabled)} <span class="paid-badge" data-feature="tax-detail" hidden></span></td>`;
}

// A failed run's last word, after its failure year: what that year's pay, Social Security and annuity still paid, after
// tax, against what the year needed (its spending and any Medicare surcharge, in that year's dollars) - or, with no
// income at all, that the money is gone. Plain text, for the failure trace too.
// A failed run's last year: what it needed after tax (spending plus any Medicare surcharge, which isn't sent without the
// tax detail after its first years), the Social Security and annuity it still paid after tax, and how far short that
// falls, in dollars and as a share of the need. Gordon reads the weakest markets' shortfall the same way.
const { yearShortfall } = RunStory;

function stillReceivedText(yd) {
    const s = yearShortfall(yd);
    const shortfall = { short: formatCurrency(s.short), percent: Math.round(s.share * 100) };
    if (!(s.wages > 0.5) && !(s.ss > 0.5) && !(s.annuity > 0.5)) return t('runner.stillReceive.none', shortfall);
    const parts = [];
    if (s.wages > 0.5) parts.push(t('runner.stillReceive.wages', { amount: formatCurrency(s.wages) }));
    if (s.ss > 0.5) parts.push(t('runner.stillReceive.ss', { amount: formatCurrency(s.ss) }));
    if (s.annuity > 0.5) parts.push(t('runner.stillReceive.annuity', { amount: formatCurrency(s.annuity) }));
    return t('runner.stillReceive', { ...shortfall, net: formatCurrency(s.net), income: parts.join(t('runner.stillReceive.and')) });
}

const yearAgeLabel = (yd) => t('runner.yearAge', { year: yd.calendarYear, age: Math.floor(yd.ageInYear + 0.005) });

// failed: the run failed, so the table ends with what its last year still paid (stillReceivedText)
function renderRunDetailTable(yearDetails, conversionsEnabled, taxDetail, failed = false) {
    const rows = yearDetails.map((yd) => {
        return `
        <tr>
            <td>${yearWithAge(yd)}</td>
            <td>${withdrawalBreakdown(yd)}</td>
            ${taxCell(yd, conversionsEnabled, taxDetail)}
            <td>${formatCurrency(yd.returnAmount)} (${formatPercent(yd.rateOfReturn)}) ${yd.returnAmount > yd.withdrawal ? '&uarr;' : '&darr;'}</td>
            <td>${balanceBreakdown(yd)}</td>
        </tr>
    `;
    }).join('');
    const last = yearDetails[yearDetails.length - 1];
    const closing = failed && last
        ? `<tr class="run-income-row"><td colspan="5"><strong>${yearAgeLabel(last)}:</strong> ${stillReceivedText(last)}</td></tr>`
        : '';

    return `${taxDetail ? '' : taxDetailNote()}
        <table class="run-table">
            <thead>
                <tr>${['year', 'withdrawal', 'taxes', 'return', 'totalBalance'].map((key) => `<th>${t(`runner.table.${key}`)}${key === 'taxes' ? ' <span class="paid-badge" data-feature="tax-detail" hidden></span>' : ''}</th>`).join('')}</tr>
            </thead>
            <tbody>${rows}${closing}</tbody>
        </table>
    `;
}

// One line per run. A run's year table is built the first time it's expanded (initRunToggles): building all of them
// up front took seconds for 99 runs, and most are never opened. Each heading is a button that sorts the runs by its
// column (initRunSort, RunSort in run-sort.js); each run's line and year-table row share a tbody, so a re-sort moves them
// together and an open run stays open. `sort` is view.sort: drawn in that order, the sorted heading marked.
function renderPerRunTable(result, sort) {
    const lines = result.runs.map((run, i) => {
        const failureNote = run.failed
            ? `<span class="failure">${t('runner.run.failed', { year: run.failureYear })}</span>`
            : '<span class="success">&mdash;</span>';
        return `<tbody class="run-group" data-run="${i}">
            <tr>
                <td><button type="button" class="run-toggle" data-run="${i}" aria-expanded="false">${i + 1} <span class="run-toggle-icon">&#9656;</span></button></td>
                <td>${formatCurrency(run.endingBalance)}</td>
                <td>${t('runner.run.lowest', { amount: formatCurrency(run.lowestBalanceValue), year: run.lowestBalanceYear })}</td>
                <td>${formatPercent(run.averageAnnualReturn)}</td>
                <td>${formatPercent(run.averageTaxRate)}</td>
                <td>${t('runner.run.yearRate', { year: run.highestReturnYear, rate: formatPercent(run.highestReturnValue) })}</td>
                <td>${t('runner.run.yearRate', { year: run.lowestReturnYear, rate: formatPercent(run.lowestReturnValue) })}</td>
                <td>${failureNote}</td>
            </tr>
            <tr class="run-detail-row" hidden>
                <td colspan="8"></td>
            </tr>
        </tbody>`;
    });

    return `
        <table class="run-table run-results">
            <thead>
                <tr>${RunSort.COLUMNS.map((key) => {
                    const sorted = sort?.column === key;
                    return `<th scope="col" data-column="${key}"${sorted ? ` aria-sort="${sort.direction}"` : ''}>`
                        + `<button type="button" class="sort-button" data-column="${key}">${t(`runner.table.${key}`)}</button>`
                        + (sorted ? sortArrow(sort.direction) : '') + '</th>';
                }).join('')}</tr>
            </thead>
            ${RunSort.order(result.runs, sort).map((i) => lines[i]).join('')}
        </table>
    `;
}

// The sorted heading's arrow: a symbol for sighted visitors, hidden from screen readers, which read the th's aria-sort
function sortArrow(direction) {
    return `<span class="sort-arrow" aria-hidden="true">${direction === 'descending' ? '&#9660;' : '&#9650;'}</span>`;
}

// Which accounts the engine drew from: the order it ran (with Automatic, the one it picked for these inputs) and
// the conversion-tax rule from the parameters the server ran with. The app chooses these, not the user.
function accountChoiceLine(parameters, output) {
    const order = t(`order.${output.withdrawalStrategy ?? parameters.withdrawalStrategy}`);
    const target = output.rothConversionTarget ?? 'None';
    const funding = target !== 'None' ? t('runner.funding', { how: t(`funding.${parameters.conversionTaxFunding}`) }) : '';
    const picked = parameters.withdrawalStrategy === 'Automatic' || parameters.rothConversionTarget === 'Automatic'
        ? t('runner.pickedBest')
        : t('runner.pickedApp');
    return `<p>${t('runner.accounts', { order, conversions: t(`target.phrase.${target}`), funding, picked })} (<a href="model-info.html" class="summary-link">${t('common.why')}</a>)</p>`;
}

// The money the run had arriving after retirement: each amount, the year it lands (at that year's end) and where
function arrivalsLine(parameters) {
    const retired = new Date(`${parameters.retirementDate}T00:00:00Z`).getUTCFullYear();
    return (parameters.moneyArrivals ?? [])
        .filter((arrival) => arrival.amount > 0)
        .map((arrival) => `<p>${t(arrival.kind === 'TaxDeferred' ? 'runner.arrival.taxDeferred' : 'runner.arrival.afterTax', {
            amount: formatCurrency(arrival.amount),
            year: retired + arrival.year,
        })}</p>`)
        .join('');
}

// The job the run included: its pay a month in today's dollars, from its start through its last day worked
function employmentLine(parameters) {
    const job = parameters.employment;
    if (!job) return '';
    return `<p>${t('runner.employmentLine', { amount: formatCurrency(job.monthlyGross), start: formatAsOf(job.start), end: formatAsOf(job.end) })}</p>`;
}

// The run's withdrawal changes, by year: each one's monthly amount in today's dollars, its year and calendar year
function graduatedLine(parameters) {
    const changes = [...(parameters.withdrawalChanges ?? [])].sort((a, b) => a.year - b.year);
    if (!changes.length) return '';
    const retired = new Date(`${parameters.retirementDate}T00:00:00Z`).getUTCFullYear();
    const list = changes.map((change) => t('runner.graduatedLine.change', {
        amount: formatCurrency(change.amount / 12),
        year: change.year,
        calendarYear: retired + change.year,
    })).join('; ');
    return `<p>${t('runner.graduatedLine', { changes: list })}</p>`;
}

// The annuities the run included: when and with what each is bought, what it pays from when, any yearly increase, how
// its payments are taxed, and how many runs bought it in full (else the share they bought on average, and how many fell
// short before its purchase)
function annuityLine(parameters, result) {
    const annuities = parameters.annuities ?? [];
    // One annuity as before; several by their numbers on the Annuity tab
    const several = annuities.length > 1;
    return annuities.map((annuity, i) => {
        const values = {
            n: i + 1,
            amount: formatCurrency(annuity.monthlyPayment),
            start: I18n.monthYear(new Date(`${annuity.firstPayment}T00:00:00Z`)),
            cola: annuity.annualIncrease > 0 ? t('runner.annuityLine.cola', { rate: ratePercent(annuity.annualIncrease) }) : '',
            taxes: annuity.basis > 0
                ? t('runner.annuityLine.basis', { basis: formatCurrency(annuity.basis) })
                : t('runner.annuityLine.taxDeferred'),
        };
        const planned = { ...values, date: formatAsOf(annuity.purchase.date), source: purchaseSource(annuity.purchase) };
        return `<p>${t(several ? 'runner.annuityLine.plannedNumbered' : 'runner.annuityLine.planned', planned)} ${purchaseOutcome(result, i)}</p>`;
    }).join('');
}

// How the runs bought planned annuity i: each run's purchase year says the share it bought
function purchaseOutcome(result, i) {
    const runs = result?.runs ?? [];
    const shares = runs.flatMap((run) => {
        const year = run.years.find((yd) => (yd.annuityPurchasedEach?.[i] ?? 0) > 0.5);
        return year ? [year.annuityPurchaseShareEach?.[i] ?? 1] : [];
    });
    const full = shares.filter((share) => share >= 0.9995).length;
    const partial = shares.filter((share) => share < 0.9995);
    const parts = [t('runner.purchase.full', { full, runs: runs.length })];
    if (partial.length > 0) {
        parts.push(t('runner.purchase.partial', { count: partial.length, share: formatPercent(mean(partial)) }));
    }
    if (shares.length < runs.length) parts.push(t('runner.purchase.notReached', { count: runs.length - shares.length }));
    return `${parts.join('; ')}.`;
}

// The results summary: its first two lines (how many runs survived; the average ending balance and return), then the
// run in plain words, as Gordon tells it (run-story.js), then More detail, a caret that unfolds the rest. Folded at first;
// once opened or closed it stays that way while the page is open, through new runs and language switches (which redraw it).
let summaryExpanded = false;

// outcome: the second line; story: RunStory's messages
function summaryBox(kind, headline, outcome, story, details) {
    return `
        <div class="summary-box ${kind}">
            <p class="summary-headline">${headline}</p>
            <p class="summary-outcome">${outcome}</p>
            <div class="summary-story">${story.map((m) => `<p>${t(m.key, m.values)}</p>`).join('')}</div>
            <details class="summary-details"${summaryExpanded ? ' open' : ''}>
                <summary><span class="summary-caret" aria-hidden="true"></span>${t('runner.moreDetail')}</summary>
                ${details}
            </details>
            <p class="summary-share"><button type="button" class="secondary-button share-scenario">${t('runner.share.button')}</button></p>
        </div>
    `;
}

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const stdDevOf = (values, average) => Math.sqrt(mean(values.map((v) => (v - average) ** 2)));
const percent1 = (value) => `${(value * 100).toFixed(1)}%`;

// The summary's second line: the runs' average ending balance (a failed run's as $0, as the balance chart counts it)
// and every simulated year's average return, each with its standard deviation - the balance's in dollars and as a
// share of the average
function outcomeLine(result, allRates) {
    const endings = result.runs.map((run) => (run.failed ? 0 : run.endingBalance));
    const balance = mean(endings);
    const balanceStdDev = stdDevOf(endings, balance);
    const rate = mean(allRates);
    return t('runner.outcome', {
        balance: formatCurrency(balance),
        balanceStdDev: formatCurrency(balanceStdDev),
        share: balance > 0 ? ` (${(balanceStdDev / balance * 100).toFixed(0)}%)` : '',
        rate: percent1(rate),
        rateStdDev: percent1(stdDevOf(allRates, rate)),
    });
}

// The face before the survival headline: a frown below 60% of runs surviving, a straight face from 60% to under 75%,
// a smile at 75% and above
function survivalFace(survival) {
    if (survival < 0.6) return '🙁';
    if (survival < 0.75) return '😐';
    return '🙂';
}

// The run in plain words, as Gordon says it: a typical market and the weakest 10%, then how the survival compares with
// the 80-85% range (or, for the run an Optimal-page hand-off started, the range the Optimizer aimed for) - left out after
// Optimize, whose spend already aims for it (its note above the results says so)
function storyLines(view) {
    const facts = RunStory.facts(view);
    return [...RunStory.markets(facts), ...(view.fromOptimize ? [] : [RunStory.tip(facts, view.survivalRange)])];
}

function renderSummary(view) {
    const { parameters, output } = view;
    const result = output.result;
    const outcome = outcomeLine(result, output.allRates);
    const story = storyLines(view);
    const avgLifetimeTax = result.runs.reduce((a, run) => a + run.lifetimeTaxesPaid, 0) / result.runs.length;
    // Not sent without the tax-detail feature
    const avgLifetimeIrmaa = result.runs.reduce((a, run) => a + (run.lifetimeIrmaaSurcharges ?? 0), 0) / result.runs.length;
    const irmaaLine = avgLifetimeIrmaa > 0.5 ? `<p>${t('runner.irmaaLine', { amount: formatCurrency(avgLifetimeIrmaa) })}</p>` : '';
    const lifetimeTaxLine = `<p>${t('runner.lifetimeTax', {
        amount: formatCurrency(avgLifetimeTax),
        through: result.outOfMoneyCount > 0 ? t('runner.lifetimeTax.through') : '',
    })}</p>${irmaaLine}`;
    const mix = parameters.assetMix;
    const scenarioLine = `<p>${t('runner.mixLine', {
        stocks: formatAllocation(mix.stockWeight * 100),
        bonds: formatAllocation(mix.bondWeight * 100),
        cash: formatAllocation(mix.cashWeight * 100),
        mean: formatPercent(parameters.mean),
        stdDev: formatPercent(parameters.stdDev),
    })}</p>${parameters.filingStatus === 'MarriedJoint' ? `<p>${t('runner.filingMarried')}</p>` : ''}${graduatedLine(parameters)}${employmentLine(parameters)}${arrivalsLine(parameters)}${annuityLine(parameters, result)}`;

    if (result.outOfMoneyCount > 0) {
        const survival = 1 - (result.outOfMoneyCount / parameters.iterations);
        const avgFailureYear = result.yearsOutOfMoney.reduce((a, b) => a + b, 0) / result.yearsOutOfMoney.length;
        const avgFailureReturn = result.failedScenarioAverages.reduce((a, b) => a + b, 0) / result.failedScenarioAverages.length;
        return summaryBox(
            survival > 0.8 ? 'ok' : 'warn',
            `<strong>${survivalFace(survival)} ${t('runner.failedCount', { failed: result.outOfMoneyCount, total: parameters.iterations, years: parameters.years })}</strong> ${t('runner.survivalRate', { rate: formatPercent(survival) })}`,
            outcome,
            story,
            `${scenarioLine}
                <p>${t('runner.avgFailure', { year: avgFailureYear.toFixed(0), rate: formatPercent(avgFailureReturn) })}</p>
                ${lifetimeTaxLine}
                ${accountChoiceLine(parameters, output)}`);
    }

    return summaryBox(
        'ok',
        `<strong>${survivalFace(1)} ${t('runner.allSurvived')}</strong>`,
        outcome,
        story,
        `${scenarioLine}
            ${lifetimeTaxLine}
            ${accountChoiceLine(parameters, output)}`);
}

// Remembers the summary's folded or unfolded state (toggle doesn't bubble, so it's caught on the way down)
function initSummaryToggle() {
    results.addEventListener('toggle', (e) => {
        if (e.target.classList?.contains('summary-details')) summaryExpanded = e.target.open;
    }, true);
}

// Every failed run's years, as plain text. Built here from the run data (rather than the server's own trace) so it reads
// in the page's language, with US dollar and percent formatting wherever the server runs.
function failureTrace(runs) {
    const percent = (value) => `${(value * 100).toFixed(2)}%`;
    return runs.filter((run) => run.failed).map((run) => run.years.map((y) => [
        t('runner.trace.year', { year: y.year }),
        t('runner.trace.rate', { rate: percent(y.rateOfReturn) }),
        t('runner.trace.withdrawal', {
            total: formatCurrency(y.withdrawal), taxable: formatCurrency(y.taxableWithdrawal),
            brokerage: formatCurrency(y.brokerageWithdrawal), roth: formatCurrency(y.rothWithdrawal),
        }),
        t('runner.trace.taxRate', { rate: percent(y.taxRate) }),
        t('runner.trace.balance', {
            total: formatCurrency(y.balance), taxable: formatCurrency(y.taxableBalance),
            brokerage: formatCurrency(y.brokerageBalance), roth: formatCurrency(y.rothBalance),
        }),
    ].join('\n')).concat(`${yearAgeLabel(run.years[run.years.length - 1])}: ${stillReceivedText(run.years[run.years.length - 1])}`)
        .join('\n\n')).join('\n\n\n');
}

function renderDetail(output, conversionsEnabled, taxDetail) {
    if (output.result.outOfMoneyCount > 0) {
        return `
            <details>
                <summary>${t('runner.detail.failed')}</summary>
                <pre>${escapeHtml(failureTrace(output.result.runs))}</pre>
            </details>
        `;
    }

    if (!output.lastSuccessfulRun) return '';

    return `
        <details>
            <summary>${t('runner.detail.lastSuccess')}</summary>
            ${renderRunDetailTable(output.lastSuccessfulRun.slice(1), conversionsEnabled, taxDetail)}
        </details>
    `;
}

// The results area from `view` - after each run, and whenever the language changes
function renderView() {
    if (!view) {
        results.innerHTML = '';
    } else if (view.kind === 'loading') {
        results.innerHTML = `<p class="loading">${t('runner.running')}</p>`;
    } else if (view.kind === 'errors') {
        results.innerHTML = errorList(view.errors);
    } else if (view.kind === 'failed') {
        results.innerHTML = `<div class="error-box"><p>${t('common.requestFailedWith', { message: escapeHtml(view.message) })}</p></div>`;
    } else {
        const { parameters, output, taxDetail } = view;
        results.innerHTML =
            renderSummary(view) +
            renderPerRunTable(output.result, view.sort) +
            renderDetail(output, parameters.enableRothConversions, taxDetail);
        Paywall.decorate(results);
    }
    renderRunStatus();
}

// Beside Run, which sits above the inputs while the results come below them: "Running simulation…" during a run, then a
// link down to what it produced - the survival summary, or the errors when it didn't run
function renderRunStatus() {
    const status = document.getElementById('run-status');
    if (optimizing?.socialSecurity) {
        status.innerHTML = `<span class="loading">${t('runner.optimizingSs')}</span>`;
        return;
    }
    if (optimizing) {
        status.innerHTML = `<span class="loading">${optimizing.total > 0
            ? t('runner.optimizing', { completed: optimizing.completed, total: optimizing.total })
            : t('runner.optimizing.start')}</span>`;
        return;
    }
    if (view?.kind === 'loading') status.innerHTML = `<span class="loading">${t('runner.running')}</span>`;
    else if (view?.kind === 'results') status.innerHTML = `<a href="#results" class="see-results">${t('runner.seeResults')}</a>`;
    else if (view) status.innerHTML = `<a href="#results" class="see-results">${t('runner.seeProblem')}</a>`;
    else status.innerHTML = '';
    document.getElementById('share-scenario').hidden = view?.kind !== 'results';
}

// Share scenario (beside Run, and in the results summary): a link to this page holding the inputs of the run on screen
// (scenario-link.js), copied to the clipboard; where the clipboard can't be used, shown to copy by hand
function initShareScenario() {
    document.addEventListener('click', async (e) => {
        const button = e.target.closest('.share-scenario');
        if (!button || view?.kind !== 'results') return;
        const url = `${location.origin}/index.html#${ScenarioLink.encode(view.request)}`;
        try {
            await navigator.clipboard.writeText(url);
        } catch {
            window.prompt(t('runner.share.copyManually'), url);
            return;
        }
        const label = button.textContent;
        button.textContent = t('runner.share.copied');
        setTimeout(() => { button.textContent = label; }, 2000);
    });
}

// Scrolls the survival summary (or the errors) to the middle of the window and moves focus to it, so a keyboard or
// screen reader lands there too
function initSeeResults() {
    document.getElementById('run-status').addEventListener('click', (e) => {
        if (!e.target.closest('.see-results')) return;
        e.preventDefault();
        const target = results.querySelector('.summary-box, .error-box') ?? results;
        const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        const focusable = target.querySelector('summary') ?? target;
        if (focusable === target) target.tabIndex = -1;
        focusable.focus({ preventScroll: true });
    });
}

function initFootnotes() {
    results.addEventListener('click', (e) => {
        const ref = e.target.closest('.footnote-ref');
        if (!ref) return;
        e.preventDefault();
        ref.parentElement.classList.toggle('open');
    });
}

function initRunToggles() {
    results.addEventListener('click', (e) => {
        const button = e.target.closest('.run-toggle');
        if (!button) return;

        const detailRow = button.closest('tr').nextElementSibling;
        const expanded = button.getAttribute('aria-expanded') === 'true';

        // The run's year table, built on its first expand since the results were drawn (renderView starts over,
        // collapsed, after a language or tier change, so a table built later always reads the current ones)
        if (!expanded && !detailRow.dataset.built) {
            const run = view.output.result.runs[Number(button.dataset.run)];
            const cell = detailRow.firstElementChild;
            cell.innerHTML = renderRunDetailTable(run.years, view.parameters.enableRothConversions, view.taxDetail, run.failed);
            Paywall.decorate(cell);
            detailRow.dataset.built = 'true';
        }

        detailRow.hidden = expanded;
        button.setAttribute('aria-expanded', String(!expanded));
        button.querySelector('.run-toggle-icon').innerHTML = expanded ? '&#9656;' : '&#9662;';
    });
}

// A results-table heading click (or Enter/Space on its button): the next sort goes on view, so a language or tier redraw
// keeps it and new results start without one. The run groups move in place and only the headings' aria-sort and arrow
// change: open runs, built year tables and the focused button are left as they are. Only the groups out of place move
// (RunSort.moves), open ones last of all: a moved open run's year table is laid out again, most of a re-sort's time.
function initRunSort() {
    results.addEventListener('click', (e) => {
        const button = e.target.closest('.sort-button');
        if (!button || view?.kind !== 'results') return;
        view.sort = RunSort.next(view.sort, button.dataset.column);
        applyRunSort(button.closest('table'));
    });
}

function applyRunSort(table) {
    const groups = [...table.querySelectorAll(':scope > tbody.run-group')];
    const byRun = new Map(groups.map((group) => [Number(group.dataset.run), group]));
    const current = groups.map((group) => Number(group.dataset.run));
    const open = (run) => !byRun.get(run).querySelector(':scope > .run-detail-row').hidden;
    for (const [run, before] of RunSort.moves(current, RunSort.order(view.output.result.runs, view.sort), open)) {
        table.insertBefore(byRun.get(run), before === null ? null : byRun.get(before));
    }
    for (const th of table.querySelectorAll(':scope > thead th[data-column]')) {
        th.querySelector('.sort-arrow')?.remove();
        if (th.dataset.column === view.sort.column) {
            th.setAttribute('aria-sort', view.sort.direction);
            th.insertAdjacentHTML('beforeend', sortArrow(view.sort.direction));
        } else {
            th.removeAttribute('aria-sort');
        }
    }
}

function initEditFlyout() {
    const toggle = document.getElementById('edit-toggle');
    const flyout = document.getElementById('edit-flyout');
    const cancel = document.getElementById('edit-cancel');
    const header = toggle.closest('.page-header');
    const editResult = document.getElementById('edit-result');
    const submitButton = flyout.querySelector('button[type="submit"]');
    const closeButton = document.getElementById('edit-close');
    const quota = window.QuotaNotice.create({
        storageKey: 'quota:change-request',
        notice: document.getElementById('edit-quota'),
        submitButton,
        blockedText: (limit, clock, minutes) => t('quota.changeRequests.blocked', {
            limit, clock, relative: minutes < 1 ? t('quota.relative.soon') : t('quota.relative.minutes', { minutes }),
        }),
        remainingText: (remaining, limit) => t('quota.changeRequests.remaining', { remaining, limit }),
    });

    const AUTO_CLOSE_MS = 5000;
    let autoCloseTimer = null;

    function cancelAutoClose() {
        if (autoCloseTimer === null) return;
        clearTimeout(autoCloseTimer);
        autoCloseTimer = null;
    }

    // Restarted from scratch on each call, so any interaction inside the flyout
    // gives the reader another full 5 seconds.
    function startAutoClose() {
        cancelAutoClose();
        autoCloseTimer = setTimeout(closeFlyout, AUTO_CLOSE_MS);
    }

    // Only extends a countdown that is already running - it never starts one, so
    // interacting with the form before submitting can't arm the timer.
    function noteActivity() {
        if (autoCloseTimer !== null) startAutoClose();
    }

    function openFlyout() {
        flyout.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        flyout.querySelector('input, textarea').focus();
        quota.restore();
    }

    function closeFlyout() {
        cancelAutoClose();
        flyout.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        flyout.reset();
        editResult.innerHTML = '';
        toggle.focus();
    }

    toggle.addEventListener('click', () => {
        if (flyout.hidden) openFlyout(); else closeFlyout();
    });

    // A countdown on screen re-words itself in the new language
    document.addEventListener('i18n:change', () => quota.restore());

    cancel.addEventListener('click', closeFlyout);
    closeButton.addEventListener('click', closeFlyout);

    // Fires after the button handlers above, so a click that closed the flyout
    // finds the timer already cancelled and doesn't resurrect it.
    flyout.addEventListener('click', noteActivity);
    flyout.addEventListener('keydown', noteActivity);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !flyout.hidden) closeFlyout();
    });

    document.addEventListener('click', (e) => {
        if (flyout.hidden) return;
        if (!header.contains(e.target)) closeFlyout();
    });

    function renderAgentResult(data) {
        const verdict = data.serverCorrected ? t('flyout.verdict.corrected') : t('flyout.verdict.passed');
        const link = `<a href="${escapeHtml(data.issueUrl)}" target="_blank" rel="noopener">${escapeHtml(data.issueKey)}</a>`;

        editResult.innerHTML = `
            <div class="summary-box ok">
                <p>${t('flyout.created', { link })}</p>
            </div>
            <details class="agent-trace">
                <summary>${t('flyout.whatAgentDid')}</summary>
                <p>${t('flyout.forcedTool')}</p>
                <p><strong>summary:</strong> ${escapeHtml(data.summary)}</p>
                <p><strong>description:</strong> ${escapeHtml(data.description)}</p>
                <p class="agent-note">${verdict}</p>
            </details>
        `;

        // The <details> toggle event doesn't bubble, so it needs its own listener
        // rather than relying on the delegated handlers above.
        const trace = editResult.querySelector('.agent-trace');
        if (trace) trace.addEventListener('toggle', noteActivity);

        startAutoClose();
    }

    flyout.addEventListener('submit', async (e) => {
        e.preventDefault();

        const payload = {
            summary: flyout.elements.summary.value,
            description: flyout.elements.description.value,
            passphrase: flyout.elements.passphrase.value
        };

        // Still refused: say until when, without spending a request
        if (quota.isBlocked()) {
            quota.restore();
            return;
        }

        submitButton.disabled = true;
        editResult.innerHTML = `<p class="loading">${t('flyout.asking')}</p>`;

        try {
            const response = await fetch('/api/change-request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await response.json().catch(() => ({}));
            // Every response says how many requests are left; a 429 says when the next one is allowed
            quota.update(response, data);
            if (response.status === 429) {
                editResult.innerHTML = '';
                return;
            }

            if (!response.ok) {
                editResult.innerHTML = data.errors
                    ? errorList(data.errors)
                    : `<div class="error-box"><p>${escapeHtml(I18n.translateServerMessage(data.message || 'The request failed.'))}</p></div>`;
                return;
            }

            renderAgentResult(data);
        } catch (err) {
            editResult.innerHTML = `<div class="error-box"><p>${t('common.requestFailedWith', { message: escapeHtml(err.message) })}</p></div>`;
        } finally {
            submitButton.disabled = quota.isBlocked();
        }
    });
}

// The form as /api/run (and /api/run/optimize) takes it
function runRequest() {
    const formData = new FormData(form);
    return {
        years: Inputs.planYears(form) ?? 0,
        iterations: Number(formData.get('iterations')),
        // Entered per month; the model and API work in annual amounts.
        withdrawal: parseNumber(formData.get('withdrawal')) * 12,
        // The Graduated Withdrawals tab's changes (none for a Free visitor, whose rows are cleared)
        withdrawalChanges: readWithdrawalChanges(),
        birthdate: formData.get('birthdate'),
        retirementDate: formData.get('retirementDate'),
        initialTaxableBalance: parseNumber(formData.get('initialTaxableBalance')),
        initialRothBasis: parseNumber(formData.get('initialRothBasis')),
        initialRothUnrealizedGain: parseNumber(formData.get('initialRothUnrealizedGain')),
        initialBrokerageBasis: parseNumber(formData.get('initialBrokerageBasis')),
        initialBrokerageUnrealizedGain: parseNumber(formData.get('initialBrokerageUnrealizedGain')),
        moneyArrivals: Inputs.readMoneyArrivals(form),
        employment: Inputs.readEmployment(form),
        socialSecurityStartDate: formData.get('socialSecurityStartDate'),
        socialSecurityMonthlyAmount: parseNumber(formData.get('socialSecurityMonthlyAmount')),
        annualStandardDeduction: parseNumber(formData.get('annualStandardDeduction')),
        filingStatus: formData.get('filingStatus'),
        enableRothConversions: form.elements['enableRothConversions'].checked,
        ...annuityRequest(),
        ...Inputs.readAssetMix(form)
    };
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // Only the hand-off's own run (from the Optimal page, a shared link or Optimize) explains its values; any later run
    // is the visitor's, so its note goes
    if (!handoffRunPending) clearHandoffNote();
    // From here a saved file waits until the run is done, so it can't land between Optimize's answer and its run
    setRunning(1);
    // A Free visitor's locked inputs hold their Free values once /api/me has answered (paywall.js)
    await Paywall.ready;
    // Every annuity's payment belongs to its price and dates as they stand, or the run stops here
    if (!await annuityPaymentsReady()) {
        setRunning(-1);
        return;
    }

    const payload = runRequest();
    view = { kind: 'loading' };
    renderView();

    try {
        const response = await fetch('/api/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const problem = await response.json();
            view = { kind: 'errors', errors: problem.errors || {} };
        } else {
            const data = await response.json();
            // taxDetail is false when the server left out the year-by-year tax detail (FreeRunView)
            // fromOptimize: the run Optimize started (its hand-off note is still up)
            // survivalRange: the run an Optimal-page hand-off started (its handoff has no kind) compares its survival with
            // the range the Optimizer aimed for; every other run with 80-85
            view = {
                kind: 'results', parameters: data.parameters, output: data.output, taxDetail: data.taxDetail !== false,
                taxDetailYears: data.taxDetailYears ?? 0, request: payload,
                fromOptimize: handoff?.kind === 'optimized' || handoff?.kind === 'optimizedTeaser',
                survivalRange: handoff && !handoff.kind ? Inputs.survivalRange(handoff) : null,
            };
            chartData = { points: data.output.balanceBands, runs: data.output.result.runs.length };
        }
    } catch (err) {
        view = { kind: 'failed', message: err.message };
    }
    renderView();
    renderChart();
    setRunning(-1);
    // For Gordon (gordon.js), which explains a run it started
    document.dispatchEvent(new CustomEvent('runner:result', { detail: view }));
});

// The chart beside the inputs: the latest run's balances (90th percentile, median, 10th percentile), or until the
// first run an example - 30 years from this January, $1M growing to $10M / $3M / staying at $1M. A run that fails
// validation or the request keeps the last chart.
const chartBox = document.getElementById('balance-chart');
let chartData = null;

function exampleBands() {
    const year = new Date().getFullYear();
    return Array.from({ length: 31 }, (_, i) => ({
        date: `${year + i}-01-01`,
        upper: 1e6 * 10 ** (i / 30),
        middle: 1e6 * 3 ** (i / 30),
        lower: 1e6,
    }));
}

function renderChart() {
    const points = chartData ? chartData.points : exampleBands();
    const end = points[points.length - 1];
    document.getElementById('chart-note').textContent = chartData
        ? t('runner.chart.actual', { runs: chartData.runs })
        : t('runner.chart.example');
    BalanceChart.render(chartBox, points, {
        ariaLabel: t('runner.chart.aria', {
            year: end.date.slice(0, 4),
            upper: formatCurrency(end.upper),
            middle: formatCurrency(end.middle),
            lower: formatCurrency(end.lower),
        }),
        names: { upper: t('runner.chart.tipUpper'), middle: t('runner.chart.tipMiddle'), lower: t('runner.chart.tipLower') },
        formatDate: (iso) => I18n.monthYear(new Date(`${iso}T00:00:00Z`)),
        formatMoney: formatCurrency,
    });
}

function initChart() {
    // Drawn once the page's text has loaded; redrawn when the inputs section reopens, since it has no width while closed
    I18n.ready.then(renderChart);
    document.getElementById('inputs-section').addEventListener('toggle', (e) => { if (e.target.open) renderChart(); });
}

function initChartToggle() {
    // Hide chart gives the inputs the whole width; Show chart redraws it for its tile's width, since chart.js sizes from
    // the box and the box had none. Nothing is stored, so each load starts shown.
    const button = document.getElementById('chart-toggle');
    const tile = document.getElementById('chart-tile');
    const layout = tile.parentElement;
    const hideLabel = button.querySelector('[data-i18n="runner.graph.hide"]');
    const showLabel = button.querySelector('[data-i18n="runner.graph.show"]');
    button.addEventListener('click', () => {
        const hide = !tile.hidden;
        tile.hidden = hide;
        layout.classList.toggle('chart-hidden', hide);
        button.setAttribute('aria-expanded', String(!hide));
        hideLabel.hidden = hide;
        showLabel.hidden = !hide;
        if (!hide) renderChart();
    });
}

// "Run in Scenario runner" on the Optimal page: it leaves its recommendation and the inputs behind it (the asset mix
// included) in sessionStorage. Read it once (so a reload doesn't re-run), fill the form, explain where the values came from, and run.
const SIMULATOR_HANDOFF_KEY = 'simulatorHandoff';

// The money arriving a hand-off or shared link carries: its moneyArrivals (hand-off version 3), or an older one's single
// inheritance (newMoney in yearNewMoney), which was always after-tax
function arrivalsOf(source) {
    if (Array.isArray(source.moneyArrivals)) return source.moneyArrivals;
    return source.newMoney > 0 ? [{ amount: source.newMoney, years: source.yearNewMoney ?? 0, kind: 'afterTax' }] : [];
}

// The annuities of a request or a link: a list, or version 1's flat fields (includeAnnuity and one annuity's values)
function annuitiesOf(source) {
    if (Array.isArray(source.annuities)) return source.annuities;
    if (!source.includeAnnuity) return [];
    return [{
        monthlyAmount: source.annuityMonthlyAmount,
        investment: source.annuityInvestment,
        type: source.annuityType,
        startDate: source.annuityStartDate,
        paidWith: source.annuityTaxDeferred ? 'taxDeferred' : 'afterTax',
        purchaseDate: source.retirementDate,
        cola: source.annuityCola,
    }];
}

function readSimulatorHandoff() {
    try {
        const raw = sessionStorage.getItem(SIMULATOR_HANDOFF_KEY);
        sessionStorage.removeItem(SIMULATOR_HANDOFF_KEY);
        const handoff = raw ? JSON.parse(raw) : null;
        return handoff && (handoff.version === 2 || handoff.version === 3) ? handoff : null;
    } catch {
        return null;
    }
}

function applySimulatorHandoff() {
    const h = readSimulatorHandoff();
    if (!h) return;
    // What the Optimizer bought, as a list of planned purchases (paidWith taxDeferred or afterTax, on purchaseDate): the
    // one on the plan start date first, then each one bought after money arrives (arrival, the row it follows). The note
    // reads the plan-start one.
    h.annuities = h.annuities ?? [];
    h.annuity = h.annuities.find((a) => !a.arrival) ?? null;

    const set = (name, value) => { form.elements[name].value = value; };
    const setMoney = (name, value) => set(name, formatWithCommas(String(value)));

    set('iterations', h.iterations);
    setMoney('withdrawal', h.withdrawalMonthly);
    set('retirementDate', h.retirementDate);
    // Birthdate first, then the Social Security start date - marked as the user's own, so the page's
    // follow-the-62nd-birthday default doesn't overwrite it if the birthdate changes later
    set('birthdate', h.birthdate);
    // The age that gives the hand-off's years, now that both dates are in
    Inputs.setPlanYears(form, h.years);
    set('socialSecurityStartDate', h.socialSecurityStartDate);
    form.elements['socialSecurityStartDate'].dispatchEvent(new Event('input'));
    setMoney('socialSecurityMonthlyAmount', h.socialSecurityMonthlyAmount);
    // The status first: it moves the deduction to its default, which the hand-off's own amount then replaces
    Inputs.setFilingStatus(form, h.filingStatus ?? 'single');
    setMoney('annualStandardDeduction', h.annualStandardDeduction);
    ['initialTaxableBalance', 'initialRothBasis', 'initialRothUnrealizedGain', 'initialBrokerageBasis', 'initialBrokerageUnrealizedGain']
        .forEach((name) => setMoney(name, h[name]));
    Inputs.setMoneyArrivals(form, arrivalsOf(h));
    // A job, if the Optimizer's inputs had one (missing in an older hand-off: none)
    Inputs.setEmployment(form, h.employment ?? null);
    updateEarningsTestNote();
    form.elements['enableRothConversions'].checked = h.enableRothConversions;
    clearAnnuities();
    addHandoffAnnuities(h.annuities);
    // The Optimal page's withdrawal changes, as the runner's monthly totals (missing in older hand-offs and without changes:
    // none); a tier without the feature keeps none
    if (!document.getElementById('graduated-add').classList.contains('locked')) setWithdrawalChanges(h.withdrawalChanges ?? []);
    else clearWithdrawalChanges();
    Inputs.setAssetMix(form, h.assetMix);
    updateBalanceTotals();
    Inputs.refreshAccountTotals(form);

    handoff = h;
    renderHandoffNote();
    // The submit handler reads the flag before its first await, while requestSubmit is still dispatching; reset after,
    // in case the form doesn't submit
    handoffRunPending = true;
    // A page fill sets dates without events: their ranges and messages first, so the run checks them
    Inputs.refreshDateFields(form);
    form.requestSubmit();
    handoffRunPending = false;
    document.getElementById('handoff-note').scrollIntoView({ block: 'start' });
}

// The annuities the Optimizer decided to buy, each as a row after those already there: SPIAs, with the app's COLA when
// it chose one (its payment is then the COLA's first year), each a planned purchase with Tax Deferred or after-tax money
// (paidWith taxDeferred or afterTax) on purchaseDate - the plan start date, or January 1 after money arrives. The
// balances stay as entered: the engine pays each purchase from them in each market on its date.
function addHandoffAnnuities(annuities) {
    (annuities ?? []).slice(0, MAX_ANNUITIES - annuityRows().length).forEach((annuity) => {
        const row = addAnnuityRow();
        // Whose rate the Optimizer priced it with (Pro may choose a woman's), so its payment stays the Optimizer's
        if (annuity.sex) row.dataset.rateSex = annuity.sex;
        fillAnnuityRow(row, {
            monthlyAmount: annuity.monthlyPayment,
            investment: annuity.investment,
            type: annuity.type ?? 'spia',
            cola: !!annuity.cola,
            paidWith: annuity.paidWith,
            purchaseDate: annuity.purchaseDate,
        });
    });
    refreshAnnuityPayments();
}

// A decision's funding ('TaxDeferred' or 'AfterTax') as a row's Paid with
function paidWithOf(funding) {
    return funding === 'AfterTax' ? 'afterTax' : 'taxDeferred';
}

// The hand-off entries for what a result bought after money arrives (optimum.arrivalPurchases), in date order: a planned
// purchase with the kind of money that arrived (after-tax money, or Tax Deferred money for a Tax Deferred row) on its
// purchase date, and arrival, the money-arriving row it follows (1-3, for the note)
function arrivalHandoffAnnuities(optimum) {
    return (optimum.arrivalPurchases ?? []).map((purchase) => ({
        investment: purchase.amount,
        monthlyPayment: purchase.monthlyPayment,
        cola: purchase.annualIncrease > 0,
        type: 'spia',
        paidWith: paidWithOf(purchase.funding),
        purchaseDate: purchase.purchaseDate,
        arrival: purchase.arrivalIndex + 1,
    }));
}

// The hand-off note's sentences for annuities bought after money arrives, then `afterPurchases` (the sentences about the
// planned purchases they replace, after every purchase is named), and once that their rate is today's
function arrivalAnnuitiesText(annuities, afterPurchases = '') {
    const planned = (annuities ?? []).filter((a) => a.arrival);
    if (!planned.length) return afterPurchases;
    return planned.map((a) => ` ${t('runner.handoff.arrivalAnnuity', {
        amount: formatCurrency(a.investment),
        account: t(PURCHASE_SOURCE_KEYS[a.paidWith] ?? PURCHASE_SOURCE_KEYS.taxDeferred),
        date: Inputs.formatAsOf(a.purchaseDate),
        n: a.arrival,
        payment: formatCurrency(a.monthlyPayment),
        cola: a.cola ? t('runner.optimized.cola') : '',
    })}`).join('') + afterPurchases + ` ${t('runner.handoff.futureRate')}`;
}

// Optimize's sentences about the planned purchases it replaced (#151), one each, after the sentences naming what it
// bought, so those purchases are described once: they replace it (with the reason when the plan keeping it rarely bought
// it in full, QE), or, when it bought nothing, it was removed because the plan spends more without it or because it was
// rarely bought
const PURCHASE_SOURCE_KEYS = { taxDeferred: 'runner.purchase.source.taxDeferred', afterTax: 'runner.purchase.source.afterTax' };

function replacedText(replaced, annuities) {
    if (!replaced?.length) return '';
    const bought = (annuities ?? []).length;
    return replaced.map((r) => {
        const values = {
            price: formatCurrency(r.price),
            account: t(PURCHASE_SOURCE_KEYS[r.account] ?? PURCHASE_SOURCE_KEYS.taxDeferred),
            date: Inputs.formatAsOf(r.date),
        };
        const percent = percent1(r.boughtInFull ?? 0);
        // "in none of its markets" rather than "in only 0.0%" when no market bought it in full
        const none = percent === percent1(0);
        if (!bought) {
            if (!r.unbought) return ` ${t('runner.handoff.removed', values)}`;
            return ` ${none ? t('runner.handoff.removedUnboughtNone', values) : t('runner.handoff.removedUnbought', { ...values, percent })}`;
        }
        const why = !r.unbought ? '' : none ? t('runner.handoff.unboughtWhyNone') : t('runner.handoff.unboughtWhy', { percent });
        return ` ${t(bought > 1 ? 'runner.handoff.replaced' : 'runner.handoff.replacedOne', { ...values, why })}`;
    }).join('');
}

// Optimize's sentence about the withdrawal changes it scaled with the starting amount, or kept when that was 0
function scaledText(scaled) {
    if (!scaled) return '';
    return ` ${scaled.startOnly ? t('runner.handoff.startOnly') : t('runner.handoff.scaled', { percent: percent1(scaled.factor) })}`;
}

function handoffText() {
    if (handoff.kind === 'shared')
        return [t('runner.shared'), handoff.reset ? t('runner.shared.reset') : ''].filter(Boolean).join(' ');
    if (handoff.kind === 'socialSecurity') {
        const { best, current, paths } = handoff.choice;
        const values = { paths, spend: formatCurrency(handoff.spendMonthly), rate: percent1(best.survivalRate) };
        return handoff.choice.improves
            ? t('runner.ssOptimized', {
                ...values,
                age: best.age,
                amount: formatCurrency(best.monthlyBenefit),
                currentAge: current.age,
                currentRate: percent1(current.survivalRate),
            })
            : t('runner.ssOptimized.already', { ...values, age: current.age, rate: percent1(current.survivalRate) });
    }
    if (handoff.kind === 'optimizedTeaser')
        return `${t('runner.optimized.teaser', { low: formatCurrency(handoff.low), high: formatCurrency(handoff.high) })} <span class="paid-badge" data-feature="optimizer-full" hidden></span>`;
    if (handoff.kind === 'optimized') {
        return t('runner.optimized', { amount: formatCurrency(handoff.withdrawalMonthly), age: handoff.recommendedAge })
            + planStartAnnuityText(handoff.annuity)
            + arrivalAnnuitiesText(handoff.annuities, replacedText(handoff.replaced, handoff.annuities))
            + scaledText(handoff.scaled);
    }
    // The Optimal page's hand-off: the spend survived the midpoint of the range it was found with (82.5% without one)
    return t('runner.handoff', {
        age: handoff.recommendedAge,
        amount: formatCurrency(handoff.withdrawalMonthly),
        iterations: handoff.iterations,
        target: Inputs.survivalTarget(Inputs.survivalRange(handoff)),
    }) + chosenMixText(handoff) + planStartAnnuityText(handoff.annuity) + arrivalAnnuitiesText(handoff.annuities);
}

// The sentence naming the annuity Optimize or the Optimal page bought on the plan start date, a planned purchase like any
// other (none: empty)
function planStartAnnuityText(a) {
    if (!a) return '';
    return ` ${t('runner.optimized.annuity', {
        amount: formatCurrency(a.investment),
        account: t(PURCHASE_SOURCE_KEYS[a.paidWith] ?? PURCHASE_SOURCE_KEYS.taxDeferred),
        payment: formatCurrency(a.monthlyPayment),
        cola: a.cola ? t('runner.optimized.cola') : '',
    })}`;
}

// The Optimal page's hand-off of a mix the Optimizer chose (userMix: the visitor's own, missing when it kept theirs and in
// older hand-offs): the sentence naming both
function chosenMixText(handoff) {
    if (!handoff.userMix || !handoff.assetMix) return '';
    const user = Inputs.mixPercents(handoff.userMix);
    return ` ${t('runner.handoff.chosenMix', { ...Inputs.mixPercents(handoff.assetMix), userStocks: user.stocks, userBonds: user.bonds, userCash: user.cash })}`;
}

function renderHandoffNote() {
    if (!handoff) return;
    document.getElementById('handoff-note')?.remove();
    results.insertAdjacentHTML('beforebegin', `<div id="handoff-note" class="handoff-note">${handoffText()}</div>`);
    Paywall.decorate(document.getElementById('handoff-note'));
}

// Optimize (beside the Monthly Withdrawal): the Optimizer on these inputs (POST /api/run/optimize: 167 simulated markets,
// every claiming age through the entered Social Security claim, and annuity purchases while the plan holds fewer than
// three annuities). Its answer goes into the form - the 82.5% spend, the best Social Security start and its amount, and
// each annuity bought, added after the rows already there as a planned purchase (on the plan start date, or after money
// arrives), the balances left as entered - and then runs, with a note. Free gets the teaser: the low end of its $500 range,
// and a note that the rest is Plus. Run and Optimize wait while it works; its progress shows beside Run (`optimizing`).

function setOptimizing(state) {
    optimizing = state;
    refreshUpload();
    document.getElementById('optimize-run').disabled = !!state;
    form.querySelector('button[type="submit"]').disabled = !!state;
    refreshOptimizeSocialSecurity();
    renderRunStatus();
    notifyOptimizing();
}

// For Gordon (gordon.js), which shows Optimize's progress in its panel: { completed, total }, or null once it's done
function notifyOptimizing() {
    document.dispatchEvent(new CustomEvent('runner:optimizing', { detail: optimizing ? { ...optimizing } : null }));
}

function initOptimize() {
    document.getElementById('optimize-run').addEventListener('click', async () => {
        if (optimizing || !form.reportValidity()) return;
        await Paywall.ready;
        if (!await annuityPaymentsReady() || optimizing) return;
        clearHandoffNote();
        const request = runRequest();
        setOptimizing({ completed: 0, total: 0 });
        let optimum = null;
        let teaser = null;
        let errors = null;
        let failure = null;
        try {
            const response = await fetch('/api/run/optimize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request),
            });
            if (!response.ok) {
                errors = (await response.json().catch(() => ({}))).errors ?? {};
            } else {
                await Inputs.readEvents(response, (event) => {
                    if (event.type === 'start') optimizing.total = event.totalSteps;
                    else if (event.type === 'progress') Object.assign(optimizing, { completed: event.completed, total: event.total });
                    else if (event.type === 'result') optimum = event.optimum;
                    else if (event.type === 'teaser') teaser = event;
                    else if (event.type === 'error') failure = event.message;
                    renderRunStatus();
                    notifyOptimizing();
                });
            }
        } catch (err) {
            failure = err.message;
        }
        setOptimizing(null);

        if (errors) view = { kind: 'errors', errors };
        else if (!optimum && !teaser) view = { kind: 'failed', message: failure ?? t('runner.optimize.stopped') };
        if (errors || (!optimum && !teaser)) {
            renderView();
            // No run follows, so Gordon hears it ended here
            document.dispatchEvent(new CustomEvent('runner:result', { detail: view }));
            return;
        }
        if (optimum) applyOptimized(optimum, request);
        else applyOptimizedTeaser(teaser);
        renderHandoffNote();
        // For Gordon: what Optimize put into the form (the note's handoff), before the run it starts
        document.dispatchEvent(new CustomEvent('runner:optimized', { detail: { ...handoff } }));
        // As the hand-off: the submit handler reads the flag before its first await
        handoffRunPending = true;
        // A page fill sets dates without events: their ranges and messages first, so the run checks them
        Inputs.refreshDateFields(form);
        form.requestSubmit();
        handoffRunPending = false;
        document.getElementById('handoff-note').scrollIntoView({ block: 'start' });
    });
}

// A full result into the form. `request`: what it was optimized from, the balances before any purchase. The planned
// purchases Optimize replaced (optimum.replacedPurchases, #151) leave the Annuity tab first, before its own purchases are
// added; the rest of the rows stay as entered.
function applyOptimized(optimum, request) {
    const el = form.elements;
    const r = optimum.recommended;
    const monthly = Math.round(r.spendAtMidpoint / 12);
    el['withdrawal'].value = formatWithCommas(String(monthly));
    // The start date counts as the visitor's own, so it no longer follows the birthdate
    el['socialSecurityStartDate'].value = r.startDate;
    el['socialSecurityStartDate'].dispatchEvent(new Event('input'));
    el['socialSecurityMonthlyAmount'].value = formatWithCommas(String(Math.round(r.monthlyBenefit)));

    // The purchase on the plan start date, a planned purchase like any other: the balances stay as entered
    const purchase = optimum.purchase?.amount > 0 ? optimum.purchase : null;
    const annuity = purchase ? {
        investment: purchase.amount,
        monthlyPayment: purchase.monthlyPayment,
        cola: purchase.annualIncrease > 0,
        type: 'spia',
        paidWith: paidWithOf(purchase.funding),
        purchaseDate: request.retirementDate,
    } : null;
    const { replaced } = HandoffAnnuities.kept(request.annuities, optimum);
    const rows = annuityRows();
    replaced.map((r) => r.n - 1).sort((a, b) => b - a).forEach((i) => rows[i]?.remove());
    if (replaced.length) renumberAnnuities();
    // Every purchase, added after the rows already there (the Optimizer counted them toward its cap of 3); none lowers a
    // balance entered here: each is paid from it in each market on its date
    const annuities = [...(annuity ? [annuity] : []), ...arrivalHandoffAnnuities(optimum)];
    addHandoffAnnuities(annuities);
    // Withdrawal changes: Optimize found one factor for the starting amount and every change (PathSimulator), so each
    // change is the one entered times the starting amount's factor, years kept. With a starting amount of 0 it found the
    // start alone and the changes stay as entered.
    const changes = request.withdrawalChanges ?? [];
    let scaled = null;
    if (changes.length > 0 && request.withdrawal > 0) {
        const factor = r.spendAtMidpoint / request.withdrawal;
        setWithdrawalChanges(changes.map((change) => ({ year: change.year, amount: Math.round(change.amount / 12 * factor) * 12 })));
        scaled = { factor };
    } else if (changes.length > 0) {
        scaled = { startOnly: true };
    }
    handoff = { kind: 'optimized', withdrawalMonthly: monthly, recommendedAge: r.age, annuity, annuities, scaled, replaced };
}

// Optimize Social Security (Other Income, Plus: the full Optimizer's choice of claiming age). Its flyout holds the
// Optimal page's three estimates, prefilled from the claim entered (by SSA's rules, as SocialSecurityCurve.FromClaim
// does), for the visitor to adjust. Run sends them with the scenario (POST /api/run/optimize-social-security): with the
// spend and everything else held, each birthday 62-70 is tried on 167 simulated markets, and the start that survives the
// most replaces the entered one (unless the entered one already does best), then the scenario runs with a note.

// The share of the benefit at full retirement age (67) a claim at this age in months gets: 5/9% less a month for the
// first 36 months early, 5/12% after (30% less at 62), and 2/3% more a month to 70 (24% more) - SocialSecurityCurve's
function ssShareAtMonths(months) {
    const early = Math.min(Math.max(67 * 12 - months, 0), 60);
    if (early > 0) return 1 - (5 / 9 * Math.min(early, 36) + 5 / 12 * Math.max(0, early - 36)) / 100;
    return 1 + 0.24 * Math.min(Math.max(months - 67 * 12, 0), 36) / 36;
}

// The share of the full-retirement-age benefit a claim starting on this date gets (yyyy-mm-dd dates): the age in whole
// months on it, held to 62-70. Gordon uses it too, to move a benefit at 67 to the start age chosen.
function ssShareOnDate(birth, start) {
    const [by, bm, bd] = birth.split('-').map(Number);
    const [sy, sm, sd] = start.split('-').map(Number);
    const months = Math.min(Math.max((sy - by) * 12 + sm - bm - (sd < bd ? 1 : 0), 62 * 12), 70 * 12);
    return ssShareAtMonths(months);
}

// The 62/67/70 estimates through the entered claim
function ssEstimatesFromClaim() {
    const el = form.elements;
    const birth = el['birthdate'].value;
    const start = el['socialSecurityStartDate'].value;
    const amount = parseNumber(el['socialSecurityMonthlyAmount'].value) || 0;
    if (!birth || !start) return null;
    const at67 = amount / ssShareOnDate(birth, start);
    return { at62: at67 * 0.7, at67, at70: at67 * 1.24 };
}

function refreshOptimizeSocialSecurity() {
    document.getElementById('optimize-ss').disabled = !!optimizing || !Paywall.can('optimizer-full');
}

function initOptimizeSocialSecurity() {
    const button = document.getElementById('optimize-ss');
    const flyout = document.getElementById('ss-flyout');
    const fields = flyout.elements;

    function open() {
        const estimates = ssEstimatesFromClaim();
        if (estimates) {
            fields['ssAt62'].value = formatWithCommas(String(Math.round(estimates.at62)));
            fields['ssAt67'].value = formatWithCommas(String(Math.round(estimates.at67)));
            fields['ssAt70'].value = formatWithCommas(String(Math.round(estimates.at70)));
        }
        flyout.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        // Under its button, kept inside the window
        const r = button.getBoundingClientRect();
        const left = Math.min(r.left, document.documentElement.clientWidth - flyout.offsetWidth - 16);
        flyout.style.top = `${r.bottom + window.scrollY + 4}px`;
        flyout.style.left = `${Math.max(16, left) + window.scrollX}px`;
        fields['ssAt67'].focus();
    }

    function close() {
        flyout.hidden = true;
        button.setAttribute('aria-expanded', 'false');
    }

    button.addEventListener('click', () => (flyout.hidden ? open() : close()));
    document.getElementById('ss-close').addEventListener('click', close);
    document.getElementById('ss-cancel').addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !flyout.hidden) close();
    });
    document.addEventListener('click', (e) => {
        if (!flyout.hidden && !flyout.contains(e.target) && !button.contains(e.target)) close();
    });
    flyout.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!flyout.reportValidity() || !form.reportValidity()) return;
        const estimates = {
            socialSecurityAt62: parseNumber(fields['ssAt62'].value),
            socialSecurityAt67: parseNumber(fields['ssAt67'].value),
            socialSecurityAt70: parseNumber(fields['ssAt70'].value),
        };
        close();
        optimizeSocialSecurity(estimates);
    });
    Paywall.ready.then(refreshOptimizeSocialSecurity);
    document.addEventListener('paywall:change', refreshOptimizeSocialSecurity);
}

async function optimizeSocialSecurity(estimates) {
    if (optimizing) return;
    await Paywall.ready;
    if (!await annuityPaymentsReady() || optimizing) return;
    clearHandoffNote();
    const request = { ...runRequest(), ...estimates };
    setOptimizing({ socialSecurity: true });
    let choice = null;
    let errors = null;
    let failure = null;
    try {
        const response = await fetch('/api/run/optimize-social-security', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request),
        });
        const body = await response.json().catch(() => ({}));
        if (response.ok) choice = body;
        else errors = body.errors ?? {};
    } catch (err) {
        failure = err.message;
    }
    setOptimizing(null);

    if (!choice) {
        view = errors ? { kind: 'errors', errors } : { kind: 'failed', message: failure ?? t('runner.optimize.stopped') };
        renderView();
        return;
    }
    if (choice.improves) {
        const el = form.elements;
        el['socialSecurityStartDate'].value = choice.best.startDate;
        // The start date counts as the visitor's own, so it no longer follows the birthdate
        el['socialSecurityStartDate'].dispatchEvent(new Event('input'));
        el['socialSecurityMonthlyAmount'].value = formatWithCommas(String(Math.round(choice.best.monthlyBenefit)));
    }
    handoff = { kind: 'socialSecurity', choice, spendMonthly: request.withdrawal / 12 };
    renderHandoffNote();
    handoffRunPending = true;
    // A page fill sets dates without events: their ranges and messages first, so the run checks them
    Inputs.refreshDateFields(form);
    form.requestSubmit();
    handoffRunPending = false;
    document.getElementById('handoff-note').scrollIntoView({ block: 'start' });
}

// The teaser into the form: the low end of its range (the exact amount, the best age and any purchase are Plus)
function applyOptimizedTeaser(teaser) {
    form.elements['withdrawal'].value = formatWithCommas(String(teaser.monthlyLow));
    handoff = { kind: 'optimizedTeaser', low: teaser.monthlyLow, high: teaser.monthlyHigh };
}

function clearHandoffNote() {
    handoff = null;
    document.getElementById('handoff-note')?.remove();
}

// A shared link (Share scenario): index.html#s=1.… holds a run's inputs (scenario-link.js). Opened by a visitor whose
// tier lacks some of the paid features they use, it goes first to the access page (shared=1), which comes back here
// with a code entered or without one; sessionStorage remembers the detour, so coming back never sends them round again.
// Then it fills the form - except the inputs locked for this visitor, which keep their Free values (paywall.js) - takes
// the link out of the address bar, explains where the values came from, and runs.
const SHARED_DETOUR_KEY = 'sharedScenarioDetour';

// The page's own defaults, which say whether a link's inputs need a paid feature (PagesTests keeps them the server's)
function sharedLinkDefaults() {
    const el = form.elements;
    const deduction = el['annualStandardDeduction'];
    const assetMix = { stockBondCorrelation: Number(el['stockBondCorrelation'].defaultValue) };
    ['stockReturn', 'stockStdDev', 'bondReturn', 'bondStdDev', 'cashReturn', 'cashStdDev']
        .forEach((name) => { assetMix[name] = Number(el[name].defaultValue) / 100; });
    return {
        standardDeduction: { single: parseNumber(deduction.defaultValue), married: parseNumber(deduction.dataset.marriedValue) },
        assetMix,
        shares: Paywall.me.freeDefaults ?? null,
    };
}

// The access page to unlock a link's missing features first: the tier offering the most of them (offers come cheapest
// first), or null to run it here as it is - nothing missing, nothing on offer, already been, or no sessionStorage to
// remember the detour by
function sharedDetour(hash, missing) {
    try {
        const been = sessionStorage.getItem(SHARED_DETOUR_KEY) === hash;
        sessionStorage.removeItem(SHARED_DETOUR_KEY);
        if (been || missing.length === 0) return null;
        const covered = (offer) => missing.filter((feature) => offer.features.includes(feature)).length;
        const offer = Paywall.me.offers.reduce((best, o) => (covered(o) > (best ? covered(best) : 0) ? o : best), null);
        if (!offer) return null;
        sessionStorage.setItem(SHARED_DETOUR_KEY, hash);
        return `/access.html?tier=${encodeURIComponent(offer.tier.toLowerCase())}&shared=1&return=${encodeURIComponent(location.pathname + hash)}`;
    } catch {
        return null;
    }
}

function applySharedScenario() {
    const request = ScenarioLink.decode(location.hash);
    if (!request) return;
    const missing = ScenarioLink.featuresNeeded(request, sharedLinkDefaults()).filter((feature) => !Paywall.can(feature));
    const detour = sharedDetour(location.hash, missing);
    if (detour) {
        // A new history entry, not a replacement: the access page then never takes the visitor's only page with it
        location.href = detour;
        return;
    }

    applyScenarioRequest(request);
    history.replaceState(null, '', location.pathname + location.search);
    handoff = { kind: 'shared', reset: missing.length > 0 };
    renderHandoffNote();
    handoffRunPending = true;
    // A page fill sets dates without events: their ranges and messages first, so the run checks them
    Inputs.refreshDateFields(form);
    form.requestSubmit();
    handoffRunPending = false;
    document.getElementById('handoff-note').scrollIntoView({ block: 'start' });
}

// Fills the form from a request as /api/run takes it, leaving locked inputs alone.
function applyScenarioRequest(r) {
    const el = form.elements;
    const open = (name) => !(el[name] instanceof RadioNodeList ? el[name][0] : el[name]).classList.contains('locked');
    const set = (name, value) => { if (open(name)) el[name].value = value; };
    const setMoney = (name, value) => set(name, formatWithCommas(String(value)));
    const check = (name, value) => { if (open(name)) el[name].checked = value; };

    set('iterations', r.iterations);
    setMoney('withdrawal', Math.round(r.withdrawal / 12 * 100) / 100);
    set('retirementDate', r.retirementDate);
    // As in the hand-off: the Social Security start date counts as the visitor's own, so it no longer follows the birthdate
    set('birthdate', r.birthdate);
    // The age that gives the link's years, now that both dates are in
    Inputs.setPlanYears(form, r.years);
    set('socialSecurityStartDate', r.socialSecurityStartDate);
    el['socialSecurityStartDate'].dispatchEvent(new Event('input'));
    setMoney('socialSecurityMonthlyAmount', r.socialSecurityMonthlyAmount);
    // The status first: it moves the deduction to its default, which the link's own amount then replaces
    Inputs.setFilingStatus(form, r.filingStatus);
    setMoney('annualStandardDeduction', r.annualStandardDeduction);
    ['initialTaxableBalance', 'initialRothBasis', 'initialRothUnrealizedGain', 'initialBrokerageBasis', 'initialBrokerageUnrealizedGain']
        .forEach((name) => setMoney(name, r[name]));
    Inputs.setMoneyArrivals(form, arrivalsOf(r));
    // A job (version 3 links; older ones have none)
    Inputs.setEmployment(form, r.employment ?? null);
    updateEarningsTestNote();
    check('enableRothConversions', r.enableRothConversions);

    // The annuities, each in its own row, unless they're locked (a Free visitor's page holds none). The app's one COLA
    // rate: an older link's 1% or 3% opens as 2%. Each payment is already what was paid.
    if (!document.getElementById('annuity-add').classList.contains('locked')) {
        clearAnnuities();
        annuitiesOf(r).slice(0, MAX_ANNUITIES).forEach((annuity) => {
            const row = addAnnuityRow();
            fillAnnuityRow(row, annuity);
            // Kept as the visitor's own quote unless it's today's payment (settleLinkPayment)
            row.dataset.linkPayment = String(annuity.monthlyAmount ?? 0);
        });
        refreshAnnuityPayments();
    }

    // The withdrawal changes (version 4 links; older ones have none), unless they're locked
    if (!document.getElementById('graduated-add').classList.contains('locked')) setWithdrawalChanges(r.withdrawalChanges ?? []);

    // Field by field rather than Inputs.setAssetMix, which would also fill a Free visitor's locked returns
    ['stockAllocation', 'bondAllocation', 'cashAllocation', 'stockReturn', 'stockStdDev', 'bondReturn', 'bondStdDev', 'cashReturn', 'cashStdDev']
        .forEach((name) => set(name, String(Number((r[name] * 100).toFixed(4)))));
    set('stockBondCorrelation', String(r.stockBondCorrelation));
    updateAllocation();
    updateBalanceTotals();
    Inputs.refreshAccountTotals(form);
}

// --- Saved inputs (#174; saved-inputs.js, inputs-file.js): this page's own inputs, as the file's `runner` part ---

// Runs under way. A file isn't loaded during one, or while Optimize works, whose answer goes into the form.
let running = 0;

function setRunning(change) {
    running += change;
    refreshUpload();
}

function refreshUpload() {
    savedInputs.busy(running > 0 || !!optimizing);
}

const { plainMoney } = Inputs;

function readRunnerInputs() {
    const el = form.elements;
    return {
        monthlySpending: plainMoney(el['withdrawal'].value),
        iterations: el['iterations'].value,
        socialSecurity: { startDate: el['socialSecurityStartDate'].value, monthlyAmount: plainMoney(el['socialSecurityMonthlyAmount'].value) },
        annuities: annuityRows().map((row) => {
            const type = annuityType(row);
            // A shared link's payment still waiting for its rate (settleLinkPayment) is kept as the link gave it
            const own = hasOwnQuote(row) ? annuityInput(row, 'MonthlyAmount').value : row.dataset.linkPayment;
            return {
                type,
                price: plainMoney(annuityInput(row, 'Investment').value),
                paidWith: paidWith(row),
                purchaseDate: annuityInput(row, 'PurchaseDate').value,
                ...(type === 'dia' ? { startDate: annuityInput(row, 'StartDate').value } : {}),
                cola: annuityInput(row, 'Cola').checked,
                ownQuote: own !== undefined,
                ...(own !== undefined ? { monthlyPayment: plainMoney(own) } : {}),
                ...(row.dataset.rateSex ? { rateSex: row.dataset.rateSex } : {}),
            };
        }),
        lifePhases: withdrawalChangeRows().map((row) => ({
            monthlyAmount: plainMoney(withdrawalChangeInput(row, 'Amount').value),
            year: withdrawalChangeInput(row, 'Year').value,
            date: withdrawalChangeInput(row, 'Date').value,
        })),
    };
}

// Fills this page's own inputs, returning the kinds the visitor's tier left out (as Inputs.fillShared)
function fillRunnerInputs(own) {
    const el = form.elements;
    const left = [];
    el['withdrawal'].value = formatWithCommas(own.monthlySpending);
    el['iterations'].value = own.iterations;
    el['socialSecurityStartDate'].value = own.socialSecurity.startDate;
    // The visitor's own, so it no longer follows the birthdate
    el['socialSecurityStartDate'].dataset.chosen = 'true';
    el['socialSecurityMonthlyAmount'].value = formatWithCommas(own.socialSecurity.monthlyAmount);

    if (Paywall.can('annuity')) {
        clearAnnuities();
        own.annuities.forEach((annuity) => { if (!fillSavedAnnuity(annuity)) left.push('annuityCola'); });
    } else if (own.annuities.length > 0) {
        left.push('annuities');
    }

    if (Paywall.can('graduated-withdrawals')) {
        clearWithdrawalChanges();
        own.lifePhases.forEach((phase) => {
            const row = addWithdrawalChangeRow({ monthly: phase.monthlyAmount, year: phase.year });
            withdrawalChangeInput(row, 'Date').value = phase.date;
        });
    } else if (own.lifePhases.length > 0) {
        left.push('lifePhaseTotals');
    }
    return left;
}

// One saved annuity in a new row, its fields as they were, out-of-range ones included. Its payment comes from today's rates
// unless it was the visitor's own quote. Returns false when it had a COLA the visitor's tier can't have.
function fillSavedAnnuity(annuity) {
    const row = addAnnuityRow({ lookUp: false });
    row.querySelector(`[name^="annuityType"][value="${annuity.type}"]`).checked = true;
    annuityInput(row, 'Investment').value = formatWithCommas(annuity.price);
    annuityInput(row, 'PaidWith').value = annuity.paidWith;
    annuityInput(row, 'PurchaseDate').value = annuity.purchaseDate;
    const cola = Paywall.can('annuity-cola');
    if (cola) annuityInput(row, 'Cola').checked = annuity.cola;
    annuityInput(row, 'OwnQuote').checked = annuity.ownQuote;
    if (annuity.ownQuote) annuityInput(row, 'MonthlyAmount').value = formatWithCommas(annuity.monthlyPayment);
    if (annuity.rateSex) row.dataset.rateSex = annuity.rateSex;
    // It moves a DIA's start inside its range, so the saved start goes in after it, with its message if it's out of range
    updateAnnuityRow(row);
    if (annuity.type === 'dia') annuityInput(row, 'StartDate').value = annuity.startDate;
    updateColaRule(row);
    return cola || !annuity.cola;
}

const savedInputs = SavedInputs.init({
    form,
    page: 'runner',
    read: () => ({ shared: Inputs.readShared(form), runner: readRunnerInputs() }),
    fill: ({ shared, runner }) => {
        const left = Inputs.fillShared(form, shared, Paywall.can);
        if (runner) left.push(...fillRunnerInputs(runner));
        Inputs.refreshFilled(form);
        annuityRows().forEach(updateColaRule);
        updateWithdrawalChanges();
        refreshAnnuityPayments();
        updateEarningsTestNote();
        return left;
    },
    // Which dates follow others, and shared links' payments still waiting for their rates
    keep: () => {
        const dates = ['employmentStartDate', 'socialSecurityStartDate'].map((name) => form.elements[name]);
        const chosen = dates.map((input) => input.dataset.chosen);
        const payments = annuityRows().map((row) => row.dataset.linkPayment);
        return () => {
            dates.forEach((input, i) => {
                if (chosen[i] === undefined) delete input.dataset.chosen;
                else input.dataset.chosen = chosen[i];
            });
            annuityRows().forEach((row, i) => {
                if (payments[i] === undefined) return;
                annuityInput(row, 'OwnQuote').checked = false;
                row.dataset.linkPayment = payments[i];
            });
            refreshAnnuityPayments();
        };
    },
});

// Access changed in another tab (paywall.js): the results' notes about the tax detail follow
document.addEventListener('paywall:change', renderView);

// Switching language redraws everything the page shows; nothing re-runs
document.addEventListener('i18n:change', () => {
    updateBalanceTotals();
    updateAllocation();
    renderHandoffNote();
    renderView();
    renderChart();
});

I18n.ready.then(applySimulatorHandoff);
// Once a Free visitor's locks are on (Paywall.ready follows I18n.ready). A link pasted into this tab arrives as a new
// hash, and Back from the access page may restore this page as it was left, before the link was applied.
Paywall.ready.then(applySharedScenario);
window.addEventListener('hashchange', () => Paywall.ready.then(applySharedScenario));
window.addEventListener('pageshow', (e) => { if (e.persisted) Paywall.ready.then(applySharedScenario); });
// The plan start's default first: everything below that follows it starts from it
Inputs.initPlanStart(form);
Inputs.initTabs(form, 'runnerTab');
Inputs.initAllocation(form);
initChart();
initChartToggle();
Inputs.initMoneyInputs();
Inputs.initBalanceTotals(form);
Inputs.initAccountTotals(form);
Inputs.initFilingStatus(form);
Inputs.initMoneyArrivals(form);
Inputs.sizeInputs(form);
initSocialSecurityDefault();
initEmployment();
// Every date field's range and message (inputs.js); an annuity row's ranges also depend on the row
Inputs.initDateFields(form, { facts: (input) => { const row = input.closest('.annuity-row'); return row ? annuityDateFacts(row) : {}; } });
initGraduatedWithdrawals();
initAnnuity();
initAnnuityPayments();
Inputs.initCollapsibleInputs(form);
initRunToggles();
initRunSort();
initFootnotes();
Inputs.initFormFootnotes(form);
initSummaryToggle();
initSeeResults();
initShareScenario();
initOptimize();
initOptimizeSocialSecurity();
initEditFlyout();
