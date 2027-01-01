// The Life Phases tab, the same on the Scenario Runner and the Spending Optimizer (#167). Its phases are names with dates,
// for every visitor; they never change a result or reach the server. Its events (Plus) are dated changes in monthly
// spending: a mortgage paid off, Medicare starting, later-life care, or one the visitor names, each in today's dollars or
// in the actual dollars of its date. Beside each entered date is the visitor's age on it (#189), a second way to enter the
// same date: it is worked out from the date and the birthdate, and never read, saved or sent. Dates and arithmetic are life-phases.js's; text comes from i18n.js (t).
//
// A row's inputs are named by its place: eventDate0, eventAge0, eventChange0, eventName0, eventPremium1, eventCosts1,
// eventFutureDollars0. Everything shown follows the form through refresh, which Inputs.refreshDateFields calls.
window.SpendingEvents = (() => {
    const MAX_EVENTS = 7; // Core's SpendingEvent.MaxEvents
    const FEATURE = 'graduated-withdrawals';
    const KIND_NAMES = {
        mortgage: () => t('phases.kind.mortgage'),
        medicare: () => t('phases.kind.medicare'),
        care: () => t('phases.kind.care'),
        other: () => t('phases.kind.other'),
    };
    const AGE_FIELDS = ['slowGoAge', 'laterLifeAge'];

    let form = null;
    let textLoaded = false;
    // The phase ages the rows show: the last ones entered that were right
    let ages = { ...LifePhases.DEFAULT_AGES };

    const rows = () => [...form.querySelectorAll('#event-rows > .event-row')];
    const input = (row, field) => row.querySelector(`[name^="event${field}"]`);
    const kindOf = (row) => row.dataset.kind;
    const number = (text) => Inputs.parseNumber(text);
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    const money = (value) => (Number.isInteger(value) ? whole : cents).format(value);
    const signed = (value) => (value === 0 ? money(0) : `${value < 0 ? '−' : '+'}${money(Math.abs(value))}`);

    // Only when it differs, so a link in use isn't replaced and a live line isn't announced again
    const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
    const shownHtml = new WeakMap();
    const setHtml = (element, html) => {
        if (shownHtml.get(element) === html) return;
        shownHtml.set(element, html);
        element.innerHTML = html;
    };

    const people = () => (form.elements['filingStatus'].value === 'married' ? 2 : 1);

    function plan() {
        const el = form.elements;
        const pay = number(el['employmentMonthlyGross'].value);
        return {
            birthdate: el['birthdate'].value,
            planStart: el['retirementDate'].value,
            years: Inputs.planYears(form),
            lastDayOfWork: pay > 0 ? el['employmentEndDate'].value : null,
            ...ages,
        };
    }

    // --- The phases ---

    // The ages as entered, when they're whole numbers, the second above the first, and each either the page's own or
    // inside the plan; else what's wrong with them
    function checkAges(current) {
        const entered = AGE_FIELDS.map((name) => form.elements[name]);
        const values = entered.map((field) => (/^\d{1,3}$/.test(field.value.trim()) ? Number(field.value) : NaN));
        if (values.some(Number.isNaN)) return { message: t('phases.ageWhole') };
        const range = LifePhases.ageRange(current);
        const outside = range && values.some((value, i) => value !== LifePhases.DEFAULT_AGES[AGE_FIELDS[i]] && (value < range.low || value > range.high));
        if (outside) return { message: t('phases.ageRange', range) };
        if (values[0] >= values[1]) return { message: t('phases.ageOrder') };
        return { ages: { slowGoAge: values[0], laterLifeAge: values[1] } };
    }

    function refreshPhases() {
        const checked = checkAges(plan());
        // A wrong age has a message but doesn't stop a run: phases change no result
        if (checked.ages) ages = checked.ages;
        const message = form.querySelector('#phase-message');
        setText(message, checked.message ?? '');
        message.hidden = !checked.message;
        const shown = new Map(LifePhases.phases(plan()).map((phase) => [phase.key, phase]));
        form.querySelectorAll('#phase-rows > [data-phase]').forEach((row) => {
            const phase = shown.get(row.dataset.phase);
            row.hidden = !phase;
            setText(row.querySelector('.phase-span'), !phase ? '' : t(phase.fromAge === phase.toAge ? 'phases.spanOneAge' : 'phases.span', {
                start: Inputs.formatAsOf(phase.start), end: Inputs.formatAsOf(phase.end), from: phase.fromAge, to: phase.toAge,
            }));
        });
    }

    const phaseAges = () => ({ ...ages });

    function setPhaseAges(next) {
        AGE_FIELDS.forEach((name) => { form.elements[name].value = String(next?.[name] ?? LifePhases.DEFAULT_AGES[name]); });
        refreshPhases();
    }

    // --- The events ---

    const followsEstimate = (row) => row.dataset.ownCosts !== 'true';

    function estimate(row) {
        const { partB, partD, supplement } = row.dataset;
        return LifePhases.medicareEstimate({ partB: Number(partB), partD: Number(partD), supplement: Number(supplement) }, people());
    }

    function refreshMedicare(row, current) {
        const { partB, partD, supplement } = row.dataset;
        const estimated = estimate(row);
        const costs = input(row, 'Costs');
        if (followsEstimate(row) && document.activeElement !== costs) costs.value = Inputs.formatWithCommas(String(estimated.total));
        const date = LifePhases.medicareDate(current.birthdate);
        setText(row.querySelector('.event-date'), date ? t('phases.medicare.date', { date: Inputs.formatAsOf(date) }) : '');

        const details = [
            t('phases.medicare.perPerson', {
                partB: cents.format(partB), partD: cents.format(partD), supplement: cents.format(supplement), total: cents.format(estimated.perPerson),
            }),
            people() === 2 ? t('phases.medicare.twoPeople', { total: cents.format(estimated.exact) }) : '',
            t('phases.medicare.estimateNote'),
            t('phases.medicare.surcharge'),
        ].filter(Boolean).map((line) => `<span>${line}</span>`).join('');
        setHtml(row.querySelector('.event-estimate'), t('phases.medicare.estimate', {
            total: `<span class="footnote estimate-note"><a href="#" class="footnote-ref" aria-describedby="medicare-estimate-tip">${money(estimated.total)}</a>`
                + `<span class="footnote-tip" role="tooltip" id="medicare-estimate-tip">${details}</span></span>`,
        }));

        const net = number(costs.value) - number(input(row, 'Premium').value);
        setText(row.querySelector('.event-net'), Number.isFinite(net) ? t('phases.medicare.net', { amount: signed(net) }) : '');

        // Its date isn't an input, so what's wrong with it stops a run through the premium
        const wrong = Inputs.planYears(form) !== null && !LifePhases.medicareApplies(current) ? t('phases.medicare.notApplicable') : '';
        input(row, 'Premium').setCustomValidity(wrong);
        const flag = row.querySelector('.event-flag');
        setText(flag, wrong);
        flag.hidden = !wrong;
    }

    // --- An event's age, beside its date ---

    const birthdate = () => form.elements['birthdate'].value;
    const follows = (row) => row.dataset.follows === 'true';

    // The age the row's date gives, written unless the visitor is typing one (`always`: even then). Without a birthdate
    // there's no age to show or type.
    function showAge(row, always = false) {
        const age = input(row, 'Age');
        if (!age) return;
        const known = DateFields.isPlausible(birthdate());
        if (age.disabled === known) age.disabled = !known;
        if (!always && document.activeElement === age) return;
        const text = String((known ? LifePhases.nearestAge(birthdate(), input(row, 'Date').value) : null) ?? '');
        if (age.value !== text) age.value = text;
    }

    // A typed age's birthday becomes the row's date; anything but a whole number changes nothing
    function applyAge(row) {
        const text = input(row, 'Age').value.trim();
        const date = /^\d{1,3}$/.test(text) ? LifePhases.dateAtAge(birthdate(), Number(text)) : null;
        if (date) input(row, 'Date').value = date;
    }

    // A Later-life care event added from the list starts at the tab's Later-life care age, and goes on following it (and
    // the birthdate) until the visitor types its date or age. Inputs.refreshDateFields calls this first, so the date it
    // checks is the one the row ends up with.
    function follow() {
        if (!form) return;
        const checked = checkAges(plan());
        if (checked.ages) ages = checked.ages;
        const current = plan();
        rows().filter(follows).forEach((row) => {
            const date = LifePhases.careDate(current);
            if (date && document.activeElement !== input(row, 'Age')) Inputs.setDate(input(row, 'Date'), date);
        });
    }

    function titleOf(event) {
        return event.kind === 'other' && event.name?.trim() ? event.name.trim() : KIND_NAMES[event.kind]();
    }

    function refreshEvents() {
        const current = plan();
        const all = rows();
        all.forEach((row, i) => {
            row.querySelectorAll('[name^="event"]').forEach((field) => { field.name = field.name.replace(/\d*$/, String(i)); });
            const name = input(row, 'Name');
            setText(row.querySelector('.event-title'), t('phases.event.title', { n: i + 1, name: titleOf({ kind: kindOf(row), name: name?.value }) }));
            if (name) name.setCustomValidity(name.value !== '' && name.value.trim() === '' ? t('phases.event.nameRequired') : '');
            if (kindOf(row) === 'medicare') refreshMedicare(row, current);
            showAge(row);
        });
        form.querySelector('#event-none').hidden = all.length > 0;
        form.querySelector('#event-adder').hidden = all.length >= MAX_EVENTS;
        // Medicare starts once, and only for someone under 65 when the plan starts; later-life care is added once
        const choice = form.querySelector('#event-kind');
        const once = (kind, applies) => {
            const option = choice.querySelector(`option[value="${kind}"]`);
            option.disabled = all.some((row) => kindOf(row) === kind) || !applies;
            option.hidden = option.disabled;
            if (option.disabled && choice.value === kind) choice.value = 'mortgage';
        };
        once('medicare', LifePhases.medicareApplies(current));
        once('care', true);
    }

    function refresh() {
        if (!form || !textLoaded) return;
        refreshPhases();
        refreshEvents();
    }

    // A new row; values are the saved file's, each a field's own text
    function addRow(kind, values = {}) {
        const row = document.getElementById(`event-${kind}-template`).content.firstElementChild.cloneNode(true);
        I18n.applyStatic(row);
        const fill = (field, text) => { if (text !== undefined) input(row, field).value = text; };
        const fillMoney = (field, text) => fill(field, text === undefined ? undefined : Inputs.formatWithCommas(text));
        fill('Date', kind === 'medicare' ? undefined : values.date);
        fill('Name', values.name);
        fillMoney('Change', values.monthlyChange);
        fillMoney('Premium', values.premium);
        if (values.costs !== undefined) {
            fillMoney('Costs', values.costs);
            row.dataset.ownCosts = 'true';
        }
        if (values.futureDollars !== undefined) input(row, 'FutureDollars').checked = values.futureDollars;
        if (kind === 'care' && values.followsAge) row.dataset.follows = 'true';
        form.querySelector('#event-rows').append(row);
        row.querySelectorAll('.money-input').forEach(Inputs.initMoneyInput);
        refreshEvents();
        // Locked or outlined like every other paid input, for the visitor's tier
        window.Paywall?.applyLocks?.();
        Inputs.sizeInputs(form);
        return row;
    }

    function setRows(events) {
        rows().forEach((row) => row.remove());
        events.slice(0, MAX_EVENTS).forEach((event) => addRow(event.kind, event));
        refreshEvents();
    }

    // The events as the requests take them (contracts/requests.md)
    function read() {
        const birthdate = form.elements['birthdate'].value;
        return rows().map((row) => {
            const kind = kindOf(row);
            const futureDollars = input(row, 'FutureDollars').checked;
            if (kind === 'medicare') {
                return { kind, date: LifePhases.medicareDate(birthdate), premium: number(input(row, 'Premium').value), costs: number(input(row, 'Costs').value), futureDollars };
            }
            const event = { kind, date: input(row, 'Date').value, monthlyChange: number(input(row, 'Change').value), futureDollars };
            return kind === 'other' ? { ...event, name: input(row, 'Name').value.trim() } : event;
        });
    }

    // Replaces the rows with a request's events. Costs equal to the estimate go on following it.
    function fill(events) {
        setRows((events ?? []).map((event) => ({
            ...event,
            ...(event.kind === 'medicare' ? { premium: String(event.premium), costs: String(event.costs) } : { monthlyChange: String(event.monthlyChange) }),
        })));
        rows().filter((row) => kindOf(row) === 'medicare' && number(input(row, 'Costs').value) === estimate(row).total)
            .forEach((row) => { delete row.dataset.ownCosts; });
    }

    // --- The saved inputs file's part: every field's own text, and costs only when they're the visitor's own ---

    const readForFile = () => ({
        lifePhases: Object.fromEntries(AGE_FIELDS.map((name) => [name, form.elements[name].value])),
        events: rows().map((row) => {
            const kind = kindOf(row);
            const futureDollars = input(row, 'FutureDollars').checked;
            const text = (field) => Inputs.plainMoney(input(row, field).value);
            if (kind === 'medicare') return { kind, premium: text('Premium'), ...(followsEstimate(row) ? {} : { costs: text('Costs') }), futureDollars };
            return {
                kind, ...(kind === 'other' ? { name: input(row, 'Name').value } : {}), date: input(row, 'Date').value, monthlyChange: text('Change'), futureDollars,
                ...(kind === 'care' ? { followsAge: follows(row) } : {}),
            };
        }),
    });

    // Returns whether events were left out, for a visitor without them
    function fillFromFile({ lifePhases, events }, allowed) {
        AGE_FIELDS.forEach((name) => { form.elements[name].value = lifePhases[name]; });
        if (allowed) setRows(events);
        return !allowed && events.length > 0;
    }

    // --- In the results: a line per event, from the request a result came from ---

    function lines(events, birthdate) {
        return (events ?? []).map((event) => `<p>${t(event.futureDollars ? 'phases.line.future' : 'phases.line.today', {
            name: escapeHtml(titleOf(event)),
            amount: signed(LifePhases.monthlyChange(event)),
            date: Inputs.formatAsOf(event.date),
            age: DateFields.wholeAge(birthdate, event.date) ?? '',
        })}</p>`).join('');
    }

    // The note when events take a year's spending below 0, which then spends 0
    const belowZero = (year) => (year ? `<p><em>${t('phases.belowZero', { year })}</em></p>` : '');

    function init(pageForm) {
        form = pageForm;
        const choice = form.querySelector('#event-kind');
        const add = form.querySelector('#event-add');
        // Choosing what to add changes no input, so nothing that watches the form for edits hears it
        for (const type of ['input', 'change']) choice.addEventListener(type, (e) => e.stopPropagation());
        add.addEventListener('click', () => {
            if (rows().length >= MAX_EVENTS) return;
            // One added from the list follows the tab's Later-life care age; one from a file, a link or a hand-off keeps its date
            const row = addRow(choice.value, choice.value === 'care' ? { followsAge: true } : {});
            Inputs.refreshDateFields(form, { quiet: true });
            // A date it starts with that's outside the plan says so at once
            const date = input(row, 'Date');
            if (date?.validationMessage && date.value) Inputs.refreshDateFields(form, { left: date });
            row.querySelector('input').focus();
        });
        const list = form.querySelector('#event-rows');
        list.addEventListener('click', (e) => {
            const remove = e.target.closest('.event-remove');
            if (!remove) return;
            remove.closest('.event-row').remove();
            Inputs.refreshDateFields(form);
            add.focus();
        });
        // An age sets the date as it's typed (from its second digit: no plan holds an age under 10) and when it's left,
        // before the form's own listener checks the dates. Either one typed is the visitor's own, so the row stops following.
        const ageRow = (target) => (target.name?.startsWith('eventAge') ? target.closest('.event-row') : null);
        list.addEventListener('input', (e) => {
            const row = e.target.closest('.event-row');
            if (!row || !/^event(Age|Date)/.test(e.target.name ?? '')) return;
            delete row.dataset.follows;
            if (ageRow(e.target) && e.target.value.trim().length > 1) applyAge(row);
        });
        list.addEventListener('change', (e) => { const row = ageRow(e.target); if (row) applyAge(row); });
        list.addEventListener('focusout', (e) => { const row = ageRow(e.target); if (row) showAge(row, true); });
        // Typed costs are the visitor's own; left empty, they go back to the estimate
        const costsRow = (target) => (target.name?.startsWith('eventCosts') ? target.closest('.event-row') : null);
        list.addEventListener('input', (e) => { const row = costsRow(e.target); if (row) row.dataset.ownCosts = 'true'; });
        list.addEventListener('focusout', (e) => {
            const row = costsRow(e.target);
            if (!row || e.target.value !== '') return;
            delete row.dataset.ownCosts;
            e.target.value = Inputs.formatWithCommas(String(estimate(row).total));
            refreshEvents();
        });
        // A visitor without the feature sends no events (the server would refuse them), so losing it clears the rows
        const dropWhenLocked = () => { if (!Paywall.can(FEATURE)) setRows([]); };
        document.addEventListener('paywall:change', dropWhenLocked);
        Paywall.ready.then(dropWhenLocked);
        I18n.ready.then(() => {
            textLoaded = true;
            refresh();
        });
    }

    return { MAX_EVENTS, FEATURE, init, refresh, follow, read, fill, phaseAges, setPhaseAges, readForFile, fillFromFile, lines, belowZero };
})();
