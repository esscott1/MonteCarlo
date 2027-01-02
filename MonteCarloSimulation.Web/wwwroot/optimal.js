// The Optimal page: the most you can spend each month in your asset mix, and the best age to start Social Security.
// Its inputs tile is the Scenario runner's (inputs.js); the recommendation fills the tile beside it and the claiming-age
// detail sits below the form. Text comes from i18n.js (t), so the page reads in English or Spanish.
const optimalForm = document.getElementById('optimal-form');
const optimalCard = document.getElementById('optimal-card');
const cardPlaceholder = document.getElementById('card-placeholder');
const optimalResults = document.getElementById('optimal-results');
const optimalSubmit = document.getElementById('optimal-submit');

// The request behind the results on screen, so "Run in Scenario runner" hands over what's shown even if the form has
// changed since.
let lastRequest = null;

// Everything the page shows, so switching language can redraw it - mid-stream included - without re-running.
// view: null before a run; { kind: 'calculating' } until the stream starts; { kind: 'errors', errors } or
// { kind: 'failed' } for a run that never started; { kind: 'stream', start, progress, optimum, done, stopped } after.
let view = null;

// sessionStorage key for handing the result to the Scenario runner (app.js reads it once and runs it).
const SIMULATOR_HANDOFF_KEY = 'simulatorHandoff';

const { parseNumber, formatWithCommas, formatAsOf } = Inputs;

function formatCurrency(value) {
    return Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

// The optimizer works in annual spend; the page shows it per month.
function perMonth(annual) {
    return formatCurrency(annual / 12);
}

function formatPercent(value, digits = 1) {
    return (Number(value) * 100).toFixed(digits) + '%';
}

function formatMonthYear(isoDate) {
    const [y, m] = isoDate.split('-').map(Number);
    return I18n.monthYear(new Date(Date.UTC(y, m - 1, 1)));
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The annuities the last result bought, shown on the Annuity tab: { decision, arrivals } (decision: the purchase on the
// plan start date; arrivals: the purchases after money arrives), or null before a result that weighed a purchase. Each is
// a planned purchase, paid from the balances in each market on its date, so the balances entered stay as they are.
let bought = null;

// True once Remove took the last result's purchase out of the inputs, until the next result: the Annuity tab says so
let removed = false;

// While the allocation fields show a mix the Optimizer chose: { user, chosen } (each { stockAllocation, bondAllocation,
// cashAllocation }, fractions), so the next run sends the user's own mix.
// Null otherwise: editing an allocation field, unticking the box or a result that kept the user's mix ends it.
let mixShown = null;

function readRequest() {
    const data = new FormData(optimalForm);
    return {
        years: Inputs.planYears(optimalForm) ?? 0,
        birthdate: data.get('birthdate'),
        retirementDate: data.get('retirementDate'),
        initialTaxableBalance: parseNumber(data.get('initialTaxableBalance')),
        initialRothBasis: parseNumber(data.get('initialRothBasis')),
        initialRothUnrealizedGain: parseNumber(data.get('initialRothUnrealizedGain')),
        initialBrokerageBasis: parseNumber(data.get('initialBrokerageBasis')),
        initialBrokerageUnrealizedGain: parseNumber(data.get('initialBrokerageUnrealizedGain')),
        moneyArrivals: Inputs.readMoneyArrivals(optimalForm),
        // The job (null with no pay): its after-tax pay covers spending while it lasts, and the Optimizer weighs only the
        // Social Security starts after it ends, or at 67 or later
        employment: Inputs.readEmployment(optimalForm),
        socialSecurityAt62: parseNumber(data.get('socialSecurityAt62')),
        socialSecurityAt67: parseNumber(data.get('socialSecurityAt67')),
        socialSecurityAt70: parseNumber(data.get('socialSecurityAt70')),
        annualStandardDeduction: parseNumber(data.get('annualStandardDeduction')),
        filingStatus: data.get('filingStatus'),
        enableRothConversions: data.get('enableRothConversions') === 'on',
        paths: Number(data.get('paths')),
        // The rate a suggested annuity is bought at: a man's unless a Pro visitor chose Female (a disabled radio
        // isn't in FormData, so it's read from the element)
        annuitySex: Paywall.can('annuity-gender') ? optimalForm.elements['annuitySex'].value : 'male',
        // Unticked (Plus), the Optimizer skips the purchase search; a Free visitor's stays ticked
        considerAnnuities: optimalForm.elements['considerAnnuities'].checked,
        // The survival range aimed for (a Free visitor's fields are locked at 80 and 85, and still sent)
        survivalMin: Number(data.get('survivalMin')),
        survivalMax: Number(data.get('survivalMax')),
        ...Inputs.readAssetMix(optimalForm),
        // The user's own mix, not the one the last result chose and the fields show
        ...(mixShown ? mixShown.user : {}),
        // Plus: let the Optimizer choose the allocation too (a Free visitor's box is locked unticked)
        optimizeMix: Paywall.can('optimizer-full') && optimalForm.elements['optimizeMix'].checked,
        // Plus: the Life Phases tab's events (none for a visitor without the feature, whose rows are cleared)
        spendingEvents: SpendingEvents.read(),
    };
}

const allocationsOf = (source) => ({
    stockAllocation: source.stockAllocation,
    bondAllocation: source.bondAllocation,
    cashAllocation: source.cashAllocation,
});

const allocationsOfWeights = (weights) => ({ stockAllocation: weights.stocks, bondAllocation: weights.bonds, cashAllocation: weights.cash });

// A result's mix decision, put into the allocation fields: a mix the Optimizer chose shows there, with a note giving the
// user's own (the request's); a result that kept the user's mix, or had no decision, puts the user's back if a chosen one
// was showing
function applyMix(mix, request) {
    if (mix && !mix.kept) {
        mixShown = { user: allocationsOf(request), chosen: allocationsOfWeights(mix.chosen) };
        Inputs.setAllocation(optimalForm, mixShown.chosen);
        renderMixNote();
    } else {
        restoreUserMix();
    }
}

// The user's own mix back in the fields (unticking the box, or a result that kept it)
function restoreUserMix() {
    if (!mixShown) return;
    Inputs.setAllocation(optimalForm, mixShown.user);
    mixShown = null;
    renderMixNote();
}

// Under the Asset Classes table: the user's own mix, while the fields show a chosen one
function renderMixNote() {
    const note = document.getElementById('mix-note');
    note.hidden = !mixShown;
    note.textContent = mixShown ? t('optimal.mixNote', Inputs.mixPercents(mixShown.user)) : '';
}

function initOptimizeMix() {
    // An edit makes the fields as they now stand the user's own mix
    ['stockAllocation', 'bondAllocation', 'cashAllocation'].forEach((name) => optimalForm.elements[name].addEventListener('input', () => {
        if (!mixShown) return;
        mixShown = null;
        renderMixNote();
    }));
    optimalForm.elements['optimizeMix'].addEventListener('change', (e) => {
        if (!e.target.checked) restoreUserMix();
    });
}

// A result's annuity decisions, shown on the Annuity tab: the purchase on the plan start date (its amount, payment, what
// paid for it, its date and COLA), and the purchases after money arrives listed under it. Without one (none helped, or
// none was weighed) the tab is empty. The balances and money-arriving rows keep what was entered: each purchase is a
// planned one, paid from them in each market on its date. `arrivals`: the result's purchases after money arrives.
function applyPurchase(decision, arrivals = []) {
    bought = decision || arrivals.length ? { decision, arrivals } : null;
    removed = false;
    renderPurchaseFields();
    renderPurchaseNotes();
}

// The Annuity tab's display fields for the purchase on the plan start date, in the page's language (Paid with and the
// date are words), or zeros and blanks without one
function renderPurchaseFields() {
    const el = optimalForm.elements;
    const decision = bought?.decision;
    const amount = decision?.amount > 0 ? decision.amount : 0;
    el['annuityInvestment'].value = formatWithCommas(String(amount));
    el['annuityMonthlyAmount'].value = formatWithCommas(String(amount > 0 ? decision.monthlyPayment : 0));
    el['annuityPaidWith'].value = amount > 0 ? t(isAfterTax(decision) ? 'optimal.annuity.paidWith.afterTax' : 'optimal.annuity.paidWith.taxDeferred') : '';
    el['annuityPurchaseDate'].value = amount > 0 && lastRequest?.retirementDate ? formatAsOf(lastRequest.retirementDate) : '';
    el['boughtCola'].checked = amount > 0 && decision.annualIncrease > 0;
    // Ticked for a qualified annuity, bought with Tax Deferred money; unticked for one bought with after-tax money
    el['annuityTaxDeferred'].checked = !isAfterTax(decision);
}

// Remove (Annuity tab): takes the last result's purchases off the tab, so Find optimal decides afresh. The balances were
// never changed; the result card, table and curve stay as they were.
function removePurchase() {
    if (!bought) return;
    applyPurchase(null);
    removed = true;
    renderPurchaseNotes();
}

const isAfterTax = (decision) => decision?.amount > 0 && decision.funding === 'AfterTax';

// One purchase after money arrives, with the kind of money that arrived (after-tax money, or Tax Deferred money for a
// Tax Deferred row), in words: the card's line and the Annuity tab's list item. It always says the payment uses today's rate for the
// household's age then, which may differ by the time it's bought.
function arrivalPurchaseText(purchase) {
    const values = {
        amount: formatCurrency(purchase.amount),
        date: formatAsOf(purchase.purchaseDate),
        n: purchase.arrivalIndex + 1,
        payment: formatCurrency(purchase.monthlyPayment),
        asOf: formatAsOf(purchase.rateAsOf),
        without: perMonth(purchase.spendWithout),
        with: perMonth(purchase.spendWith),
    };
    return t(purchase.funding === 'TaxDeferred' ? 'optimal.purchase.arrivalTaxDeferred' : 'optimal.purchase.arrival', values)
        + (purchase.annualIncrease > 0 ? ` ${t('optimal.purchase.cola')}` : '')
        + ` ${t('optimal.purchase.futureRate')}`;
}

// The Annuity tab's status line and its list of purchases after money arrives, in the page's language
function renderPurchaseNotes() {
    const status = document.getElementById('annuity-status');
    const decision = bought?.decision;
    const arrivals = bought?.arrivals ?? [];
    const result = !!view?.optimum || !!view?.teaser;
    const off = !optimalForm.elements['considerAnnuities'].checked;
    document.getElementById('annuity-not-yet').hidden = result || off;
    document.getElementById('annuity-off').hidden = result || !off;
    status.hidden = !result;
    const list = document.getElementById('bought-arrivals');
    list.hidden = arrivals.length === 0;
    list.querySelector('ul').innerHTML = arrivals.map((a) => `<li>${arrivalPurchaseText(a)}</li>`).join('');
    // Remove shows while the inputs hold a purchase from the last result: at the plan start or after money arrives
    document.getElementById('annuity-remove').hidden = !(decision?.amount > 0 || arrivals.length > 0);
    if (removed && result) {
        status.innerHTML = t('optimal.annuity.removed');
        return;
    }
    if (view?.teaser) {
        status.innerHTML = annuityTeaserLine(view.teaser);
        Paywall.decorate(status);
        return;
    }
    if (!decision) {
        status.hidden = !result || arrivals.length > 0;
        status.innerHTML = t('optimal.annuity.notConsidered');
        return;
    }
    const asOf = formatAsOf(decision.rateAsOf);
    if (decision.amount > 0) {
        const values = {
            amount: formatCurrency(decision.amount),
            payment: formatCurrency(decision.monthlyPayment),
            per: formatCurrency(decision.monthlyPer100k),
            asOf,
        };
        status.innerHTML = t(isAfterTax(decision) ? 'optimal.annuity.statusAfterTax' : 'optimal.annuity.statusBought', values)
            + (decision.annualIncrease > 0 ? ` ${t('optimal.annuity.statusCola')}` : '');
    } else {
        // With a purchase after money arrives below, this says only that none at retirement helped
        status.innerHTML = t(arrivals.length ? 'optimal.annuity.statusNoneAtRetirement' : 'optimal.annuity.statusNone',
            { count: decision.amountsConsidered, asOf });
    }
}

function renderErrors(errors) {
    const items = Object.entries(errors)
        .map(([field, messages]) => `<li><strong>${escapeHtml(I18n.fieldName(field))}:</strong> ${escapeHtml([].concat(messages).map(I18n.translateServerMessage).join(' '))}</li>`)
        .join('');
    return `<div class="error-box"><p>${t('common.fixErrors')}</p><ul>${items}</ul></div>`;
}

function renderClaimingTable(optimum) {
    // The ages not weighed while working (before 67 and before the job ends) keep their row, saying so
    const skipped = (optimum.notWeighed ?? []).map((c) => ({ ...c, notWeighed: true }));
    const ages = [...optimum.claimingAges, ...skipped].sort((a, b) => a.age - b.age);
    const rows = ages.map((c) => {
        if (c.notWeighed) {
            return `
            <tr class="not-weighed-row">
                <td>${c.age}</td>
                <td>${formatMonthYear(c.startDate)}</td>
                <td>${formatCurrency(c.monthlyBenefit)}</td>
                <td colspan="6"><em>${t('optimal.table.notWeighed')}</em></td>
            </tr>`;
        }
        const isRecommended = c.age === optimum.recommended.age;
        return `
            <tr${isRecommended ? ' class="recommended-row"' : ''}>
                <td>${c.age}${isRecommended ? ' &#9733;' : ''}</td>
                <td>${formatMonthYear(c.startDate)}</td>
                <td>${formatCurrency(c.monthlyBenefit)}</td>
                <td>${formatCurrency(c.totalSocialSecurity)}</td>
                <td>${perMonth(c.spendAt85)}</td>
                <td>${perMonth(c.spendAtMidpoint)}</td>
                <td>${perMonth(c.spendAt80)}</td>
                <td>${t(`order.${c.withdrawalStrategy}`)}</td>
                <td>${t(`target.short.${c.rothConversionTarget}`)}</td>
            </tr>`;
    }).join('');
    // The three spends are read at the range the result was found with: its maximum, midpoint and minimum
    const range = Inputs.survivalRange(lastRequest);
    const values = { max: range.max, mid: Inputs.survivalTarget(range), min: range.min };
    const headings = ['startAt', 'firstPayment', 'monthlyBenefit', 'totalSs', 'spend85', 'spend825', 'spend80', 'order', 'convertsTo']
        .map((key) => `<th>${t(`optimal.table.${key}`, values)}</th>`).join('');
    return `
        <div class="table-scroll">
            <table class="run-table">
                <thead><tr>${headings}</tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
}

// The Free Optimizer's card: the recommended spend as a $500 range, and what the full Optimizer adds - or, once it's
// unlocked in another tab, that running again shows it
function renderTeaser(teaser) {
    const more = Paywall.can('optimizer-full')
        ? `<p><em>${t('optimal.teaserRunAgain')}</em></p>`
        : `<p>${t('optimal.teaserMore')} <span class="paid-badge" data-feature="optimizer-full" hidden></span></p>`;
    return `
        <div class="summary-box ok">
            <p>${t('optimal.teaser', { low: formatCurrency(teaser.monthlyLow), high: formatCurrency(teaser.monthlyHigh) })}</p>
            <p>${annuityTeaserLine(teaser)}</p>
            ${more}
        </div>`;
}

// The Free teaser's nudge toward annuities (Plus), always shown: with the gain when buying one would add $100 a month or
// more (the server rounds it down to $100), else just the suggestion
function annuityTeaserLine(teaser) {
    const text = teaser.annuityGainMonthly
        ? t('optimal.teaserAnnuityGain', { gain: formatCurrency(teaser.annuityGainMonthly) })
        : t('optimal.teaserAnnuity');
    return `${text} <span class="paid-badge" data-feature="annuity" hidden></span>`;
}

// The recommendation card in the tile beside the inputs, judged against the range the result was found with (the
// request behind it), not the fields as edited since
function renderCard(optimum) {
    const r = optimum.recommended;
    const range = Inputs.survivalRange(lastRequest);
    const inBand = optimum.verifiedSurvivalRate >= range.min / 100 && optimum.verifiedSurvivalRate <= range.max / 100;
    const bandNote = inBand ? '' : `<p><em>${t('optimal.bandNote', range)}</em></p>`;
    return `
        <div class="summary-box ${inBand ? 'ok' : 'warn'}">
            <p>${t('optimal.spendAbout', { amount: perMonth(r.spendAtMidpoint), atMax: perMonth(r.spendAt85), atMin: perMonth(r.spendAt80), max: range.max, min: range.min })}</p>
            ${SpendingEvents.lines(lastRequest.spendingEvents, lastRequest.birthdate)}
            ${SpendingEvents.belowZero(optimum.spendingBelowZeroYear)}
            ${mixLines(view?.mix)}
            ${purchaseLine(optimum.purchase, optimum.arrivalPurchases?.length > 0)}
            ${(optimum.arrivalPurchases ?? []).map((a) => `<p>${arrivalPurchaseText(a)}</p>`).join('')}
            <p>${t('optimal.startSs', { age: r.age, date: formatMonthYear(r.startDate), benefit: formatCurrency(r.monthlyBenefit), total: formatCurrency(r.totalSocialSecurity) })}</p>
            <p>${t('optimal.accounts', { order: t(`order.${r.withdrawalStrategy}`), conversions: t(`target.phrase.${r.rothConversionTarget}`) })} (<a href="model-info.html" class="summary-link">${t('common.why')}</a>)</p>
            ${bandNote}
            <p class="simulator-actions">
                <button type="button" class="run-in-simulator">${t('optimal.runInScenarioRunner')}</button>
                <span class="simulator-message" role="alert"></span>
            </p>
        </div>`;
}

// What choosing the mix decided, when the box was ticked: the chosen mix and its blend with the spend at the user's own mix
// beside it (each with its own annuity decision), or that the user's mix was kept; then how the recommended plan did on
// as many markets again that the search never saw. That figure doesn't change the card's colour or its note.
function mixLines(mix) {
    if (!mix) return '';
    const user = Inputs.mixPercents(mix.userMix);
    const lines = mix.kept
        ? [t('optimal.mix.kept', user)]
        : [
            t('optimal.mix.chosen', { ...Inputs.mixPercents(mix.chosen), mean: formatPercent(mix.expectedReturn, 2), stdDev: formatPercent(mix.stdDev, 2) }),
            t('optimal.mix.compare', {
                userStocks: user.stocks, userBonds: user.bonds, userCash: user.cash,
                yours: perMonth(mix.spendAtUserMix), chosen: perMonth(mix.spendAtChosenMix),
            }),
        ];
    lines.push(`${t('optimal.mix.fresh', { paths: mix.freshPaths, rate: Math.round(mix.freshSurvivalRate * 100) })}`
        + `<sup class="footnote"><a href="#" class="footnote-ref" aria-label="${escapeHtml(t('optimal.mix.freshAria'))}">*</a>`
        + `<span class="footnote-tip" role="tooltip">${t('optimal.mix.freshNote')}</span></sup>`);
    return lines.map((line) => `<p>${line}</p>`).join('');
}

// What the Optimizer decided about buying an annuity at retirement (Plus), with Tax Deferred or after-tax money, when it
// weighed one. `laterPurchases`: it bought one after money arrives, so "none" is said of retirement only.
function purchaseLine(purchase, laterPurchases = false) {
    if (!purchase) return '';
    const asOf = formatAsOf(purchase.rateAsOf);
    if (!(purchase.amount > 0)) {
        return `<p>${t(laterPurchases ? 'optimal.purchaseNoneAtRetirement' : 'optimal.purchaseNone', { count: purchase.amountsConsidered, asOf })}</p>`;
    }
    const values = {
        amount: formatCurrency(purchase.amount),
        payment: formatCurrency(purchase.monthlyPayment),
        asOf,
        without: perMonth(purchase.spendWithout),
        with: perMonth(purchase.spendWith),
    };
    return `<p>${t(isAfterTax(purchase) ? 'optimal.purchase.afterTax' : 'optimal.purchase', values)}${purchase.annualIncrease > 0 ? ` ${t('optimal.purchase.cola')}` : ''}</p>`;
}

function renderBenefitCurve(benefits) {
    const cells = benefits.map((b) => `<td>${formatCurrency(b.monthlyBenefit)}</td>`).join('');
    const ages = benefits.map((b) => `<th>${b.age}</th>`).join('');
    return `
        <details>
            <summary>${t('optimal.benefitCurve')}</summary>
            <div class="table-scroll">
                <table class="run-table"><thead><tr>${ages}</tr></thead><tbody><tr>${cells}</tr></tbody></table>
            </div>
        </details>`;
}

// Results stream in (newline-delimited JSON from /api/optimal): `start`, a `progress` per claiming age, the
// `result`, then `done` - or `error`.
function progressText(completed, total) {
    return t('optimal.progress', { completed, total });
}

// The card and the detail below the form, from `view`: after each event, and whenever the language changes
function render() {
    let card = '';
    let detail = '';
    if (view?.kind === 'calculating') {
        card = `<p class="optimal-progress">${t('optimal.calculating')}</p>`;
    } else if (view?.kind === 'errors') {
        detail = renderErrors(view.errors);
    } else if (view?.kind === 'failed') {
        detail = `<div class="error-box"><p>${t('common.somethingWrong')}</p></div>`;
    } else if (view?.kind === 'stream') {
        const { start, progress, optimum, teaser, stopped } = view;
        if (optimum) card = renderCard(optimum);
        else if (teaser) card = renderTeaser(teaser);
        else if (stopped) card = `<div class="error-box"><p>${t('optimal.streamStopped')}</p></div>`;
        else card = `<p class="optimal-progress" id="optimal-progress">${progressText(progress.completed, progress.total)}</p>`;
        // The claiming-age comparison and the benefit curve are the full Optimizer's
        detail = `
            <p class="page-intro">${t('optimal.basedOn', { paths: start.paths })}${lastRequest?.filingStatus === 'married' ? ` ${t('runner.filingMarried')}` : ''}</p>
            ${optimum ? `<details open><summary>${t('optimal.compareAges')} <span class="paid-badge" data-feature="optimizer-full" hidden></span></summary>${renderClaimingTable(optimum)}</details>` : ''}
            ${teaser ? '' : renderBenefitCurve(start.benefitByAge)}`;
    }
    cardPlaceholder.hidden = card !== '';
    optimalCard.innerHTML = card;
    optimalResults.innerHTML = detail;
    Paywall.decorate(optimalCard);
    Paywall.decorate(optimalResults);
}

function renderProgress(progress) {
    view.progress = progress;
    const line = document.getElementById('optimal-progress');
    if (line) line.innerHTML = progressText(progress.completed, progress.total);
}

optimalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    optimalSubmit.disabled = true;
    // A saved file waits: this search's answer goes into the form
    setSearching(true);
    // A Free visitor's locked inputs hold their Free values once /api/me has answered (paywall.js)
    await Paywall.ready;
    view = { kind: 'calculating' };
    render();
    const request = readRequest();
    let started = false;
    let finished = false;
    const stop = () => {
        if (started) { view.stopped = true; render(); }
        else { view = { kind: 'failed' }; render(); }
    };
    try {
        const response = await fetch('/api/optimal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(request),
        });
        if (!response.ok) {
            const body = await response.json();
            view = { kind: 'errors', errors: body.errors ?? { request: body.title ?? 'The request failed.' } };
            render();
            return;
        }
        await Inputs.readEvents(response, (event) => {
            switch (event.type) {
                case 'start':
                    started = true;
                    lastRequest = request;
                    view = { kind: 'stream', start: event, progress: { completed: 0, total: event.totalSteps }, optimum: null, teaser: null, done: false, stopped: false };
                    render();
                    break;
                case 'progress':
                    renderProgress(event);
                    break;
                case 'result':
                    view.optimum = event.optimum;
                    // Present only when the box was ticked
                    view.mix = event.mix ?? null;
                    applyMix(view.mix, request);
                    applyPurchase(event.optimum.purchase ?? null, event.optimum.arrivalPurchases ?? []);
                    render();
                    break;
                case 'teaser':
                    view.teaser = event;
                    applyPurchase(null);
                    applyMix(null, request);
                    render();
                    break;
                case 'done':
                    finished = true;
                    view.done = true;
                    break;
            }
        });
        if (!finished || !(view.optimum || view.teaser)) stop();
    } catch (err) {
        stop();
    } finally {
        optimalSubmit.disabled = false;
        setSearching(false);
    }
});

// The survival range (Plus): whole percents from 50 to 99, the minimum below the maximum. The fields say what's wrong in
// the page's language (a locked field is readonly, so the browser never checks it), and the introduction and the
// Simulated markets hint name the range as entered: the last valid one while a field isn't.
const SURVIVAL_LOWEST = 50;
const SURVIVAL_HIGHEST = 99;
let lastValidRange = { min: 80, max: 85 };

function checkSurvivalRange() {
    const minField = optimalForm.elements['survivalMin'];
    const maxField = optimalForm.elements['survivalMax'];
    const whole = (field) => {
        const value = field.value.trim() === '' ? NaN : Number(field.value);
        return Number.isInteger(value) && value >= SURVIVAL_LOWEST && value <= SURVIVAL_HIGHEST ? value : null;
    };
    const min = whole(minField);
    const max = whole(maxField);
    const message = (field, ok) => (field.readOnly || ok ? '' : t('optimal.survivalInvalid'));
    minField.setCustomValidity(message(minField, min !== null));
    maxField.setCustomValidity(message(maxField, max !== null));
    if (min !== null && max !== null) {
        if (min < max) lastValidRange = { min, max };
        else if (!minField.readOnly) minField.setCustomValidity(t('optimal.survivalOrder'));
    }
    renderRangeText();
}

function renderRangeText() {
    document.getElementById('optimal-intro').innerHTML = t('optimal.intro', lastValidRange);
    document.getElementById('paths-hint').innerHTML = t('optimal.pathsHint', lastValidRange);
}

function initSurvivalRange() {
    ['survivalMin', 'survivalMax'].forEach((name) => optimalForm.elements[name].addEventListener('input', checkSurvivalRange));
    // Once the page's text has loaded, so the introduction is in its language; a lock or unlock changes readOnly
    I18n.ready.then(checkSurvivalRange);
    document.addEventListener('paywall:change', checkSurvivalRange);
}

// "Run in Scenario runner": hand the recommendation and the inputs behind it (the asset mix included) to the Scenario
// runner (index.html), which fills its form and runs. It re-picks the withdrawal order and conversion line with its own test.
// With a mix decision, the runner gets the mix the result was found at, and the user's own as userMix when it differs.
function simulatorHandoff(optimum, mix) {
    const r = optimum.recommended;
    const q = lastRequest;
    const allocations = mix ? allocationsOfWeights(mix.chosen) : allocationsOf(q);
    // The annuity bought on the plan start date, a planned purchase there too: the runner gets the balances as entered
    const bought = optimum.purchase?.amount > 0 ? optimum.purchase : null;
    const range = Inputs.survivalRange(q);
    return {
        version: 4,
        recommendedAge: r.age,
        iterations: 99,
        withdrawalMonthly: Math.round(r.spendAtMidpoint / 12),
        socialSecurityStartDate: r.startDate,
        socialSecurityMonthlyAmount: Math.round(r.monthlyBenefit),
        years: q.years,
        birthdate: q.birthdate,
        retirementDate: q.retirementDate,
        initialTaxableBalance: q.initialTaxableBalance,
        initialRothBasis: q.initialRothBasis,
        initialRothUnrealizedGain: q.initialRothUnrealizedGain,
        initialBrokerageBasis: q.initialBrokerageBasis,
        initialBrokerageUnrealizedGain: q.initialBrokerageUnrealizedGain,
        moneyArrivals: q.moneyArrivals,
        // The job, when there's one (missing means none)
        ...(q.employment ? { employment: q.employment } : {}),
        // The Life Phases tab: the events the result was found with, and the phase ages, which change nothing
        spendingEvents: q.spendingEvents,
        lifePhases: SpendingEvents.phaseAges(),
        annualStandardDeduction: q.annualStandardDeduction,
        filingStatus: q.filingStatus,
        enableRothConversions: q.enableRothConversions,
        // The survival range the result was found with (missing in older hand-offs, meaning 80-85): the runner's note names
        // its midpoint, and the run it starts compares its survival with it
        survivalMin: range.min,
        survivalMax: range.max,
        // Every annuity bought, each a planned purchase with Tax Deferred or after-tax money (paidWith taxDeferred or
        // afterTax) on purchaseDate: the one on the plan start date first, then each one bought after money arrives, with
        // arrival, the money-arriving row it follows (for the note). cola: bought with the app's COLA (its monthlyPayment
        // is the first year's). sex: whose rate priced it, so the runner's row keeps it (#161). The balances and
        // money-arriving rows above keep their full amounts.
        annuities: [
            ...(bought ? [{
                investment: bought.amount,
                monthlyPayment: bought.monthlyPayment,
                cola: bought.annualIncrease > 0,
                type: 'spia',
                sex: q.annuitySex,
                paidWith: isAfterTax(bought) ? 'afterTax' : 'taxDeferred',
                purchaseDate: q.retirementDate,
            }] : []),
            ...(optimum.arrivalPurchases ?? []).map((purchase) => ({
                investment: purchase.amount,
                monthlyPayment: purchase.monthlyPayment,
                cola: purchase.annualIncrease > 0,
                type: 'spia',
                sex: q.annuitySex,
                paidWith: purchase.funding === 'AfterTax' ? 'afterTax' : 'taxDeferred',
                purchaseDate: purchase.purchaseDate,
                arrival: purchase.arrivalIndex + 1,
            })),
        ],
        // The mix the Optimizer chose, with the user's own (missing when it kept it, and in older hand-offs)
        ...(mix && !mix.kept ? { userMix: allocationsOf(q) } : {}),
        assetMix: {
            ...allocations,
            stockReturn: q.stockReturn,
            stockStdDev: q.stockStdDev,
            bondReturn: q.bondReturn,
            bondStdDev: q.bondStdDev,
            cashReturn: q.cashReturn,
            cashStdDev: q.cashStdDev,
            stockBondCorrelation: q.stockBondCorrelation,
        },
    };
}

function initRunInSimulator() {
    optimalCard.addEventListener('click', (e) => {
        const button = e.target.closest('.run-in-simulator');
        if (!button || !lastRequest || !view?.optimum) return;
        try {
            sessionStorage.setItem(SIMULATOR_HANDOFF_KEY, JSON.stringify(simulatorHandoff(view.optimum, view.mix)));
        } catch {
            button.parentElement.querySelector('.simulator-message').textContent = t('optimal.handoffFailed');
            return;
        }
        window.location.href = 'index.html';
    });
}

// --- Saved inputs (#174; saved-inputs.js, inputs-file.js): this page's own inputs, as the file's `optimizer` part. The
// annuities the Optimizer bought are its answer, not inputs, so they're never saved. ---

const { plainMoney } = Inputs;

// The shared inputs, with the visitor's own mix while the fields show one the Optimizer chose
function readSharedInputs() {
    const shared = Inputs.readShared(optimalForm);
    if (mixShown) {
        const own = Object.entries(mixShown.user).map(([name, share]) => [name, String(Number((share * 100).toFixed(4)))]);
        Object.assign(shared.assets, Object.fromEntries(own));
    }
    return shared;
}

function readOptimizerInputs() {
    const el = optimalForm.elements;
    return {
        simulatedMarkets: el['paths'].value,
        minimumConfidence: el['survivalMin'].value,
        maximumConfidence: el['survivalMax'].value,
        chooseMix: el['optimizeMix'].checked,
        socialSecurity: {
            at62: plainMoney(el['socialSecurityAt62'].value),
            at67: plainMoney(el['socialSecurityAt67'].value),
            at70: plainMoney(el['socialSecurityAt70'].value),
        },
        considerAnnuities: el['considerAnnuities'].checked,
        annuityGender: el['annuitySex'].value,
    };
}

// Fills this page's own inputs, returning the kinds the visitor's tier left out (as Inputs.fillShared)
function fillOptimizerInputs(own) {
    const el = optimalForm.elements;
    const left = [];
    const { at62, at67, at70 } = own.socialSecurity;
    el['socialSecurityAt62'].value = formatWithCommas(at62);
    el['socialSecurityAt67'].value = formatWithCommas(at67);
    el['socialSecurityAt70'].value = formatWithCommas(at70);

    if (Paywall.can('optimizer-full')) {
        el['paths'].value = own.simulatedMarkets;
        el['survivalMin'].value = own.minimumConfidence;
        el['survivalMax'].value = own.maximumConfidence;
        el['optimizeMix'].checked = own.chooseMix;
    } else if (el['paths'].value !== own.simulatedMarkets || !Inputs.sameValue(el['survivalMin'].value, own.minimumConfidence)
        || !Inputs.sameValue(el['survivalMax'].value, own.maximumConfidence) || el['optimizeMix'].checked !== own.chooseMix) {
        left.push('optimizerSettings');
    }

    if (Paywall.can('annuity')) el['considerAnnuities'].checked = own.considerAnnuities;
    if (Paywall.can('annuity-gender')) el['annuitySex'].value = own.annuityGender;
    if (el['considerAnnuities'].checked !== own.considerAnnuities || el['annuitySex'].value !== own.annuityGender) left.push('annuityChoice');
    return left;
}

const savedInputs = SavedInputs.init({
    form: optimalForm,
    page: 'optimizer',
    read: () => ({ shared: readSharedInputs(), optimizer: readOptimizerInputs() }),
    fill: ({ shared, optimizer }) => {
        // The file's allocation is the visitor's own, so a chosen mix no longer shows
        mixShown = null;
        const left = Inputs.fillShared(optimalForm, shared, Paywall.can);
        if (optimizer) left.push(...fillOptimizerInputs(optimizer));
        Inputs.refreshFilled(optimalForm);
        renderMixNote();
        checkSurvivalRange();
        renderPurchaseNotes();
        return left;
    },
    // Whether the job's start follows the plan start, and a mix the Optimizer chose
    keep: () => {
        const start = optimalForm.elements['employmentStartDate'];
        const { chosen } = start.dataset;
        const mix = mixShown;
        return () => {
            if (chosen === undefined) delete start.dataset.chosen;
            else start.dataset.chosen = chosen;
            if (!mix) return;
            mixShown = mix;
            Inputs.setAllocation(optimalForm, mix.chosen);
            renderMixNote();
        };
    },
});

// A search under way: a saved file waits for it, and so does Play the game
function setSearching(on) {
    savedInputs.busy(on);
    document.getElementById('play-game').disabled = on;
}

// The recommendation on screen, when it's complete and was found for the inputs as they are now: the request they'd send
// is the one behind it (readRequest gives the visitor's own mix while the fields show a chosen one)
const currentRecommendation = () => (view?.done && view.optimum && JSON.stringify(readRequest()) === JSON.stringify(lastRequest) ? view : null);

// Play the game (#200): the game in a new tab, driving the whole recommended plan. With no recommendation, or one the
// inputs have moved on from, Thomas asks there for what this page doesn't: the spend and the Social Security start.
function initPlayGame() {
    const note = document.getElementById('play-game-note');
    document.getElementById('play-game').addEventListener('click', async () => {
        note.textContent = '';
        await Paywall.ready;
        if (!optimalForm.reportValidity()) return;
        const shared = readSharedInputs();
        const found = currentRecommendation();
        const plan = found
            ? { page: 'runner', inputs: GameLaunch.recommended({ shared, optimum: found.optimum, mix: found.mix, rateSex: lastRequest.annuitySex }) }
            : { page: 'optimizer', inputs: { shared, optimizer: readOptimizerInputs() } };
        if (!GameLaunch.open({ from: 'optimizer', day: DateFields.today(), ...plan })) note.textContent = t('inputs.playGame.blocked');
    });
}

// Access changed in another tab (paywall.js): the teaser card's note follows
document.addEventListener('paywall:change', render);

// Switching language redraws what's on screen; nothing re-runs
document.addEventListener('i18n:change', () => {
    Inputs.updateAllocation(optimalForm);
    checkSurvivalRange();
    renderMixNote();
    Inputs.updateBalanceTotals(optimalForm);
    render();
    renderPurchaseFields();
    renderPurchaseNotes();
});

// The plan start's default first: everything below that follows it starts from it
Inputs.initPlanStart(optimalForm);
Inputs.initTabs(optimalForm, 'optimalTab');
Inputs.initAllocation(optimalForm);
Inputs.initMoneyInputs();
Inputs.initBalanceTotals(optimalForm);
Inputs.initAccountTotals(optimalForm);
Inputs.initFilingStatus(optimalForm);
Inputs.initMoneyArrivals(optimalForm);
Inputs.initEmployment(optimalForm);
// Every date field's range and message (inputs.js)
SpendingEvents.init(optimalForm);
Inputs.initDateFields(optimalForm);
Inputs.sizeInputs(optimalForm);
Inputs.initCollapsibleInputs(optimalForm);
Inputs.initFormFootnotes(optimalForm);
optimalForm.elements['considerAnnuities'].addEventListener('change', renderPurchaseNotes);
document.getElementById('annuity-remove').addEventListener('click', removePurchase);
initRunInSimulator();
initPlayGame();
initSurvivalRange();
initOptimizeMix();

