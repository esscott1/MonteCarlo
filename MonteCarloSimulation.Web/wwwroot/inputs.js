// The inputs tile both the Scenario runner (app.js) and the Optimal page (optimal.js) use: money fields, the tabs,
// the Asset Classes table (allocation total and blended line) and the balance totals. Each takes the page's form, so
// the pages share the same markup ids. Text comes from i18n.js (t).
window.Inputs = (() => {
    const formatCurrency = (value) =>
        Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const formatPercent = (value) => (Number(value) * 100).toFixed(2) + '%';

    // --- Money fields: "1,000,000" in the box, a number to the API ---

    function parseNumber(value) {
        const stripped = String(value).replace(/,/g, '');
        return stripped === '' ? NaN : Number(stripped);
    }

    function formatWithCommas(value) {
        const num = parseNumber(value);
        return Number.isNaN(num) ? String(value) : num.toLocaleString('en-US', { maximumFractionDigits: 2 });
    }

    function countDigits(str) {
        return (str.match(/[0-9]/g) || []).length;
    }

    // Reformats a money input with thousands separators as the user types, keeping
    // the cursor sitting after the same digit it followed before reformatting.
    // Tracks which side of the decimal point the cursor is on, since a plain
    // digit-count-before-cursor can't tell "just before the dot" apart from
    // "just after it" and would otherwise misplace the next typed character. A field marked data-signed (a Life
    // Phases event's change) keeps a leading minus; every other money field drops it, as before.
    function formatMoneyInputLive(input) {
        const value = input.value;
        const cursorPos = input.selectionStart ?? value.length;
        const sign = input.dataset.signed !== undefined && /^\s*-/.test(value) ? '-' : '';

        const dotIndexOriginal = value.indexOf('.');
        const cursorInDecimal = dotIndexOriginal !== -1 && cursorPos > dotIndexOriginal;
        const digitsBeforeCursor = cursorInDecimal
            ? countDigits(value.slice(dotIndexOriginal + 1, cursorPos))
            : countDigits(value.slice(0, cursorPos));

        let raw = value.replace(/[^0-9.]/g, '');
        const firstDot = raw.indexOf('.');
        if (firstDot !== -1) {
            raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
        }

        const hasDot = raw.includes('.');
        const [intPart, decPart] = raw.split('.');
        const formattedInt = intPart ? Number(intPart).toLocaleString('en-US') : '';
        const formatted = hasDot ? `${formattedInt}.${decPart ?? ''}` : formattedInt;

        input.value = sign + formatted;

        let newPos;
        if (cursorInDecimal) {
            const dotIndexFormatted = formatted.indexOf('.');
            newPos = dotIndexFormatted + 1 + digitsBeforeCursor;
        } else {
            let seen = 0;
            newPos = formatted.length;
            for (let i = 0; i < formatted.length; i++) {
                if (formatted[i] === '.') break;
                if (/[0-9]/.test(formatted[i])) {
                    seen++;
                    if (seen === digitsBeforeCursor) {
                        newPos = i + 1;
                        break;
                    }
                }
            }
            if (digitsBeforeCursor === 0) newPos = 0;
        }
        newPos += sign.length;
        input.setSelectionRange(newPos, newPos);
    }

    function initMoneyInput(input) {
        input.addEventListener('keyup', () => formatMoneyInputLive(input));
        input.addEventListener('blur', () => {
            input.value = formatWithCommas(input.value);
        });
    }

    function initMoneyInputs() {
        document.querySelectorAll('.money-input').forEach(initMoneyInput);
    }

    // --- Plan through age (Demographics, both pages; #166): the visitor gives an age, and everything that needs the plan's
    // years reads them here. A page with a longest plan gives it in the field's data-max-years. ---

    const planAgeInput = (form) => form.elements['planThroughAge'];

    function planAgeRange(form) {
        const maxYears = Number(planAgeInput(form).dataset.maxYears ?? Infinity);
        return window.DateFields.planAgeRange(form.elements['birthdate'].value, form.elements['retirementDate'].value, maxYears);
    }

    // The plan's whole years, or null until both dates are plausible and the age is a whole number the page allows
    function planYears(form) {
        const range = planAgeRange(form);
        const value = planAgeInput(form).value;
        const age = Number(value);
        if (!range || value === '' || !Number.isInteger(age) || age < range.low || age > range.high) return null;
        return window.DateFields.yearsToAge(form.elements['birthdate'].value, form.elements['retirementDate'].value, age);
    }

    // Sets the age that gives this many years, for a plan that comes with years (a link, the hand-off, Gordon). Its
    // birthdate and plan start must be in the form already.
    function setPlanYears(form, years) {
        const age = window.DateFields.ageAfterYears(form.elements['birthdate'].value, form.elements['retirementDate'].value, Number(years));
        if (age !== null) planAgeInput(form).value = String(age);
    }

    // --- Money arriving (Other Income, both pages): up to 3 rows of an amount, the years after the plan starts it arrives
    // and its kind, After-tax (into Brokerage) or Tax Deferred (into Tax Deferred). The first row is always there (0 for
    // none); rows after it come from Add and have their own Remove, and are hidden while the inheritance feature is
    // locked, so a Free visitor sees the one locked row. Inputs are named by row: arrivalAmount0, arrivalYears0, ... ---

    const MAX_ARRIVALS = 3;
    const ARRIVAL_FIELDS = ['Amount', 'Years', 'Kind'];
    let arrivalTemplate = null;

    const arrivalRows = (form) => [...form.querySelectorAll('.arrival-row')];
    const arrivalInput = (row, field) => row.querySelector(`[name^="arrival${field}"]`);

    // The last model year money can arrive in, as MoneyArrival.LastYear: the plan's last calendar year, one less when
    // the window ends on January 1 (a January 1 plan start date). Null until the plan's years are known.
    function lastArrivalYear(form) {
        const years = planYears(form);
        if (years === null) return null;
        return years - (form.elements['retirementDate'].value.endsWith('-01-01') ? 1 : 0);
    }

    // Money after the horizon ends is refused, as the server does; a row of 0 is no money, so its year isn't checked
    // (a Free visitor's locked row keeps its default year whatever the horizon)
    function checkArrivalYears(form) {
        const last = lastArrivalYear(form);
        arrivalRows(form).forEach((row, i) => {
            const years = arrivalInput(row, 'Years');
            const amount = parseNumber(arrivalInput(row, 'Amount').value) || 0;
            years.setCustomValidity(last !== null && amount > 0 && Number(years.value) > last
                ? t('inputs.arrivalYearsMax', { n: i + 1, last }) : '');
        });
    }

    // Names each row's inputs by its place, shows Remove on every row but the first, and Add while there's room
    function renumberArrivals(form) {
        const rows = arrivalRows(form);
        rows.forEach((row, i) => {
            ARRIVAL_FIELDS.forEach((field) => { arrivalInput(row, field).name = `arrival${field}${i}`; });
            row.querySelector('.arrival-remove').hidden = i === 0;
        });
        const add = form.querySelector('.arrival-add');
        if (add) add.disabled = rows.length >= MAX_ARRIVALS;
        checkArrivalYears(form);
    }

    function addArrivalRow(form) {
        const row = arrivalTemplate.cloneNode(true);
        form.querySelector('.arrival-rows').append(row);
        initMoneyInput(arrivalInput(row, 'Amount'));
        renumberArrivals(form);
        // Locked or outlined like the first row, for the visitor's tier
        window.Paywall?.applyLocks?.();
        sizeInputs(form);
        return row;
    }

    function initMoneyArrivals(form) {
        const first = arrivalRows(form)[0];
        if (!first) return;
        // A new row is the first as the page drew it, at 0 in year 0, hidden while the feature is locked
        arrivalTemplate = first.cloneNode(true);
        arrivalTemplate.dataset.requires = 'inheritance';
        arrivalTemplate.dataset.locked = 'hide';
        arrivalTemplate.querySelectorAll('input, select').forEach((input) => {
            input.classList.remove('locked');
            input.readOnly = false;
            input.disabled = false;
            delete input.dataset.lockedTier;
            delete input.dataset.enabledTier;
            input.removeAttribute('style');
        });
        arrivalInput(arrivalTemplate, 'Amount').setAttribute('value', '0');
        arrivalInput(arrivalTemplate, 'Years').setAttribute('value', '0');

        form.querySelector('.arrival-add')?.addEventListener('click', () => {
            if (arrivalRows(form).length >= MAX_ARRIVALS) return;
            const amount = arrivalInput(addArrivalRow(form), 'Amount');
            amount.focus();
            amount.select();
        });
        const container = form.querySelector('.arrival-rows');
        container.addEventListener('click', (e) => {
            const remove = e.target.closest('.arrival-remove');
            if (!remove) return;
            remove.closest('.arrival-row').remove();
            renumberArrivals(form);
            form.querySelector('.arrival-add')?.focus();
        });
        container.addEventListener('input', () => checkArrivalYears(form));
        // The message is in the page's language
        document.addEventListener('i18n:change', () => checkArrivalYears(form));
        // The plan's years follow all three
        for (const name of ['planThroughAge', 'retirementDate', 'birthdate']) {
            for (const type of ['input', 'change']) form.elements[name]?.addEventListener(type, () => checkArrivalYears(form));
        }
        renumberArrivals(form);
    }

    // The rows as /api/run and /api/optimal take them. Read from the elements: a locked select is disabled, so it isn't
    // in FormData.
    function readMoneyArrivals(form) {
        return arrivalRows(form).map((row) => ({
            amount: parseNumber(arrivalInput(row, 'Amount').value),
            years: Number(arrivalInput(row, 'Years').value),
            kind: arrivalInput(row, 'Kind').value === 'taxDeferred' ? 'taxDeferred' : 'afterTax',
        }));
    }

    // Fills the rows from a hand-off, a shared link or Gordon: one row per arrival (the first set to 0 when there are
    // none), skipping locked inputs so a Free visitor's keep their Free values
    function setMoneyArrivals(form, arrivals) {
        const rows = arrivalRows(form);
        // A Free visitor's one locked row keeps its Free values, and gets no more rows
        const locked = arrivalInput(rows[0], 'Amount').classList.contains('locked');
        const list = locked ? [] : (arrivals ?? []).slice(0, MAX_ARRIVALS);
        while (rows.length > Math.max(1, list.length)) rows.pop().remove();
        while (rows.length < list.length) rows.push(addArrivalRow(form));
        const set = (input, value) => {
            if (!input.classList.contains('locked')) input.value = value;
        };
        rows.forEach((row, i) => {
            const arrival = list[i];
            set(arrivalInput(row, 'Amount'), formatWithCommas(String(arrival?.amount ?? 0)));
            if (arrival) set(arrivalInput(row, 'Years'), String(arrival.years ?? 0));
            set(arrivalInput(row, 'Kind'), arrival?.kind === 'taxDeferred' ? 'taxDeferred' : 'afterTax');
        });
        renumberArrivals(form);
    }

    // --- Employment (both pages, every tier): one W-2 job's gross pay a month (0 for none), its start date, which follows
    // the plan start date until it's edited, and its last day worked, required while there's pay ---

    const employmentInput = (form, field) => form.elements[`employment${field}`];

    // The checks the server makes on the job's dates, in the page's language, while there's pay: each date field's own
    // rule in the shared date behaviour (initDateFields), after its range
    const employmentPay = (form) => parseNumber(employmentInput(form, 'MonthlyGross').value) || 0;

    function employmentStartRule(form) {
        return employmentPay(form) > 0 && !employmentInput(form, 'StartDate').value ? t('inputs.employmentStartRequired') : '';
    }

    function employmentEndRule(form) {
        const start = employmentInput(form, 'StartDate').value;
        const end = employmentInput(form, 'EndDate').value;
        const planStart = form.elements['retirementDate']?.value ?? '';
        return employmentPay(form) <= 0 ? ''
            : !end ? t('inputs.employmentEndRequired')
            : start && end <= start ? t('inputs.employmentEndAfterStart')
            : planStart && end <= planStart ? t('inputs.employmentEndAfterPlanStart')
            : '';
    }

    // The Balances as of date (the plan start) both pages open with (DateFields.defaultPlanStart). It's the field's default,
    // not its value, so a date the browser restored on Back or reload stays; links and hand-offs set the value later. Called
    // before anything that follows the plan start is set up, which then starts from it.
    function initPlanStart(form) {
        form.elements['retirementDate'].defaultValue = window.DateFields.defaultPlanStart();
    }

    // The start date follows the plan start date (a complete, plausible one) until the visitor types a date of their own;
    // left empty, it goes back to the plan start date and follows it again
    function initEmployment(form) {
        const start = employmentInput(form, 'StartDate');
        if (!start) return;
        const planStart = form.elements['retirementDate'];
        const follow = () => {
            if (start.dataset.chosen !== 'true' && window.DateFields.isPlausible(planStart.value)) setDate(start, planStart.value);
        };
        start.addEventListener('input', () => { start.dataset.chosen = 'true'; });
        start.addEventListener('focusout', () => {
            if (start.value) return;
            delete start.dataset.chosen;
            if (window.DateFields.isPlausible(planStart.value)) start.value = planStart.value;
        });
        for (const type of ['input', 'change']) planStart.addEventListener(type, follow);
        addDateRule(form, 'employmentStartDate', () => employmentStartRule(form));
        addDateRule(form, 'employmentEndDate', () => employmentEndRule(form));
        follow();
    }

    // The job as /api/run and /api/optimal take it, or null for none (0 pay)
    function readEmployment(form) {
        const pay = employmentInput(form, 'MonthlyGross');
        const monthlyGross = pay ? parseNumber(pay.value) || 0 : 0;
        if (!(monthlyGross > 0)) return null;
        return {
            monthlyGross,
            startDate: employmentInput(form, 'StartDate').value || null,
            endDate: employmentInput(form, 'EndDate').value || null,
        };
    }

    // Fills the tab from a hand-off, a shared link or Gordon (after the plan start date): null or 0 pay is no job, which
    // puts the start back on the plan start date
    function setEmployment(form, job) {
        const pay = employmentInput(form, 'MonthlyGross');
        if (!pay) return;
        const start = employmentInput(form, 'StartDate');
        const end = employmentInput(form, 'EndDate');
        const planStart = form.elements['retirementDate']?.value ?? '';
        if (job && job.monthlyGross > 0) {
            pay.value = formatWithCommas(String(job.monthlyGross));
            start.value = job.startDate || planStart;
            start.dataset.chosen = String(start.value !== planStart);
            end.value = job.endDate || '';
        } else {
            pay.value = '0';
            start.value = planStart;
            delete start.dataset.chosen;
            end.value = '';
        }
        refreshDateFields(form);
    }

    // --- Date fields (both pages): one behaviour for every <input type="date">. Each gets its earliest and latest date from
    // DateFields.range (date-fields.js), which keeps the year to four digits and opens the calendar within range, and a
    // message in the page's language when its date is incomplete, out of range or breaks the field's own rule. The message
    // is the field's validity, so a run stops on it and opens its tab (initTabs), and it shows on a line under the field
    // once the visitor leaves the field, never while they're typing in it. Nothing here writes a field's value; followers
    // and defaults write through setDate, which leaves a field the visitor is typing in alone. ---

    const dateOptions = new WeakMap();
    const dateOptionsFor = (form) => {
        if (!dateOptions.has(form)) dateOptions.set(form, { facts: null, rules: {}, messages: new WeakMap() });
        return dateOptions.get(form);
    };
    const dateKind = (input) => input.name.replace(/\d+$/, '');
    const dateInputs = (form) => [...form.querySelectorAll('input[type="date"]')];

    // Writes a date into a field unless the visitor is typing in it (it has focus). Returns whether it wrote.
    function setDate(input, value) {
        if (document.activeElement === input) return false;
        if (input.value !== value) input.value = value;
        return true;
    }

    // A field's own rule, after its range: (input) => message, or ''
    function addDateRule(form, kind, rule) {
        dateOptionsFor(form).rules[kind] = rule;
    }

    function dateFacts(form, input) {
        const el = form.elements;
        return {
            birthdate: el['birthdate']?.value,
            retirementDate: el['retirementDate']?.value,
            years: planYears(form),
            ...(dateOptionsFor(form).facts?.(input) ?? {}),
        };
    }

    // The line under a field that shows its message: inside its label (a column), announced when it changes
    function dateMessageLine(input) {
        const next = input.nextElementSibling;
        if (next?.classList.contains('date-message')) return next;
        const line = document.createElement('span');
        line.className = 'date-message';
        line.setAttribute('aria-live', 'polite');
        line.hidden = true;
        input.after(line);
        return line;
    }

    function dateMessage(form, input, bounds) {
        if (input.validity.badInput) return t('inputs.date.incomplete');
        if (input.value && !window.DateFields.inRange(input.value, bounds)) {
            // An event is often placed by age, which is easy to type past the plan's last year
            if (dateKind(input) === 'eventDate' && input.value > bounds.max) return t('inputs.eventBeyondPlan');
            return t('inputs.date.range', { min: formatAsOf(bounds.min), max: formatAsOf(bounds.max) });
        }
        return dateOptionsFor(form).rules[dateKind(input)]?.(input) ?? '';
    }

    // Your Money's line naming the day its balances are for: the Balances as of date, hidden while that's empty, half typed
    // or out of range, and until the page's text has loaded
    let textLoaded = false;
    function updateBalancesAsOf(form, input, bounds) {
        const line = form.querySelector('[data-balances-as-of]');
        if (!line) return;
        const shown = textLoaded && window.DateFields.isPlausible(input.value) && window.DateFields.inRange(input.value, bounds);
        line.hidden = !shown;
        line.textContent = shown ? t('inputs.balancesAsOf', { date: formatAsOf(input.value) }) : '';
    }

    // Makes a message (or '') a field's validity and shows it on the line under it. `left` is a field the visitor just left
    // (or a run stopped on): its line shows its message, or hides. Every other field's line shows when its message is new
    // (another input pushed it out of range) and hides once it's valid; a field with focus keeps its line as it is (only
    // its language changes). `quiet` (the first pass) shows nothing new: a field the visitor hasn't left shows its message
    // only when a run stops on it or another input moves it. `language`: the page's language changed, so shown lines are
    // rewritten.
    function showMessage(input, message, messages, { left, quiet, language }) {
        const before = messages.get(input) ?? '';
        messages.set(input, message);
        input.setCustomValidity(message);
        const line = dateMessageLine(input);
        if (input.disabled || !message) {
            if (document.activeElement !== input || input.disabled) line.hidden = true;
            return;
        }
        if (document.activeElement === input) {
            if (language && !line.hidden) line.textContent = message;
            return;
        }
        if (input === left || (!quiet && !before) || !line.hidden) {
            line.textContent = message;
            line.hidden = false;
        }
    }

    // Plan through age: its range, its message, and the line under it saying when the plan ends and how long it is. While
    // the birthdate or the plan start is wrong, only that date has a message, and there's no line. Runs after the dates.
    function refreshPlanAge(form, messages, how) {
        const input = planAgeInput(form);
        const { birthdate, retirementDate } = form.elements;
        const range = [birthdate, retirementDate].every((date) => date.value && date.validity.valid) ? planAgeRange(form) : null;
        input.min = String(range?.low ?? 1);
        if (range) input.max = String(range.high);
        const years = range ? planYears(form) : null;
        let message = '';
        if (range && years === null) {
            const age = Number(input.value);
            message = input.value !== '' && Number.isInteger(age) && age < range.low
                ? t('inputs.planAgePast') : t('inputs.planAgeRange', range);
        }
        showMessage(input, message, messages, how);

        const line = form.querySelector('#plan-end');
        const shown = textLoaded && years !== null;
        line.hidden = !shown;
        line.textContent = shown
            ? t(years === 1 ? 'inputs.planEndsOne' : 'inputs.planEnds',
                { date: formatAsOf(window.DateFields.addYears(retirementDate.value, years)), age: Number(input.value), years })
            : '';
    }

    // The visitor's age on the Social Security start date, beside it (the Scenario runner only), hidden while either date
    // is empty, half typed or out of range. Runs after the dates' own checks.
    function updateSocialSecurityAge(form) {
        const line = form.querySelector('#ss-age');
        if (!line) return;
        const { birthdate, socialSecurityStartDate: start } = form.elements;
        const age = textLoaded && [birthdate, start].every((date) => date.value && date.validity.valid)
            ? window.DateFields.ageOn(birthdate.value, start.value) : null;
        line.hidden = age === null;
        if (age === null) line.textContent = '';
        else if (age.months === 0) line.textContent = t('runner.ssAge', { years: age.years });
        else line.textContent = t(age.months === 1 ? 'runner.ssAgeMonth' : 'runner.ssAgeMonths', age);
    }

    // Recomputes every date field's bounds and message, Your Money's line, the age at the Social Security start, and Plan
    // through age (showMessage's options)
    function refreshDateFields(form, { left = null, quiet = false, language = false } = {}) {
        const options = dateOptionsFor(form);
        const how = { left, quiet, language };
        const todayDate = window.DateFields.today();
        // A Later-life care event's date follows the tab's age: set first, so it's checked like a typed one
        window.SpendingEvents?.follow();
        for (const input of dateInputs(form)) {
            const bounds = window.DateFields.range(dateKind(input), dateFacts(form, input), todayDate);
            if (input.min !== bounds.min) input.min = bounds.min;
            if (input.max !== bounds.max) input.max = bounds.max;
            if (input.name === 'retirementDate') updateBalancesAsOf(form, input, bounds);
            showMessage(input, dateMessage(form, input, bounds), options.messages, how);
        }
        updateSocialSecurityAge(form);
        refreshPlanAge(form, options.messages, how);
        // The Life Phases tab follows the same dates, the job and the filing status
        window.SpendingEvents?.refresh();
    }

    // options.facts(input): an annuity row's facts for its date fields ({ owned, purchaseDate }); options.rules: more
    // fields' own rules by kind (initEmployment adds the job's). Works for date fields added later (annuity rows).
    function initDateFields(form, options = {}) {
        const state = dateOptionsFor(form);
        state.facts = options.facts ?? null;
        Object.assign(state.rules, options.rules ?? {});
        // The fields with a message line: the dates and Plan through age
        const hasMessage = (target) => target instanceof HTMLInputElement && (target.type === 'date' || target === planAgeInput(form));
        for (const type of ['input', 'change']) form.addEventListener(type, () => refreshDateFields(form));
        form.addEventListener('focusout', (e) => { if (hasMessage(e.target)) refreshDateFields(form, { left: e.target }); });
        // Before Run's (or Optimize's) own check: a page fill may have set dates without an event
        form.addEventListener('click', () => refreshDateFields(form), true);
        // A run stopped on it: show its line too (the browser's bubble may go away before it's read)
        form.addEventListener('invalid', (e) => { if (hasMessage(e.target)) refreshDateFields(form, { left: e.target }); }, true);
        // The messages are in the page's language
        document.addEventListener('i18n:change', () => refreshDateFields(form, { language: true }));
        refreshDateFields(form, { quiet: true });
        I18n.ready.then(() => {
            textLoaded = true;
            refreshDateFields(form, { quiet: true });
        });
    }


    // --- The tabs: click or arrow keys to switch, the choice remembered (per page) for the next visit ---

    // The inputs tile's tabs only (.tabs-tile): the Scenario runner's chart tile, inside the same form, has its own two
    function selectTab(form, storageKey, tab, focus) {
        form.querySelectorAll('.tabs-tile [role="tab"]').forEach((other) => {
            const selected = other === tab;
            other.setAttribute('aria-selected', String(selected));
            other.tabIndex = selected ? 0 : -1;
            document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
        });
        if (focus) tab.focus();
        try { localStorage.setItem(storageKey, tab.id); } catch { }
    }

    function initTabs(form, storageKey) {
        const tabs = [...form.querySelectorAll('.tabs-tile [role="tab"]')];
        tabs.forEach((tab, i) => {
            tab.addEventListener('click', () => selectTab(form, storageKey, tab, false));
            tab.addEventListener('keydown', (e) => {
                const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
                if (next === undefined) return;
                e.preventDefault();
                selectTab(form, storageKey, tabs[(next + tabs.length) % tabs.length], true);
            });
        });

        let saved = null;
        try { saved = localStorage.getItem(storageKey); } catch { }
        const remembered = tabs.find((tab) => tab.id === saved);
        if (remembered) selectTab(form, storageKey, remembered, false);

        // A field that fails validation on a hidden tab can't show its message, so open the tab of the first one
        let opened = false;
        form.addEventListener('invalid', (e) => {
            if (opened) return;
            opened = true;
            setTimeout(() => { opened = false; });
            const panel = e.target.closest('[role="tabpanel"]');
            if (panel?.hidden) selectTab(form, storageKey, document.getElementById(panel.getAttribute('aria-labelledby')), false);
        }, true);
    }

    // A required input hidden inside the collapsed inputs section can't show its validation message, so open the
    // section whenever any field fails validation on submit.
    function initCollapsibleInputs(form) {
        const section = document.getElementById('inputs-section');
        form.addEventListener('invalid', () => { section.open = true; }, true);
    }

    // --- The Asset Classes table ---

    const ALLOCATIONS = ['stockAllocation', 'bondAllocation', 'cashAllocation'];
    const MIX_FIELDS = ['stockAllocation', 'bondAllocation', 'cashAllocation', 'stockReturn', 'stockStdDev',
        'bondReturn', 'bondStdDev', 'cashReturn', 'cashStdDev'];

    const percentField = (form, name) => Number(form.elements[name].value);

    function formatAllocation(percent) {
        return `${Number(percent.toFixed(2))}%`;
    }

    // The allocation must total 100%: say so on the total line, flag the Asset Classes tab, and block submitting
    // until it does. While it does, show what the mix blends to.
    function updateAllocation(form) {
        const values = ALLOCATIONS.map((name) => percentField(form, name));
        const total = values.reduce((a, b) => a + b, 0);
        const valid = values.every(Number.isFinite) && Math.abs(total - 100) < 0.005;
        const message = valid ? '' : t('runner.allocation.mustTotal', { total: formatAllocation(total) });
        ALLOCATIONS.forEach((name) => form.elements[name].setCustomValidity(message));

        const totalLine = document.getElementById('allocation-total');
        totalLine.textContent = valid ? t('runner.allocation.total', { total: formatAllocation(total) }) : message;
        totalLine.classList.toggle('invalid', !valid);
        document.getElementById('tab-assets').classList.toggle('has-error', !valid);

        const mix = readAssetMix(form);
        const s = mix.stockAllocation * mix.stockStdDev;
        const b = mix.bondAllocation * mix.bondStdDev;
        const c = mix.cashAllocation * mix.cashStdDev;
        const mean = mix.stockAllocation * mix.stockReturn + mix.bondAllocation * mix.bondReturn + mix.cashAllocation * mix.cashReturn;
        const stdDev = Math.sqrt(s * s + b * b + c * c + 2 * mix.stockBondCorrelation * s * b);
        document.getElementById('blended-line').textContent = valid && Number.isFinite(mean) && Number.isFinite(stdDev)
            ? t('runner.allocation.blended', { mean: formatPercent(mean), stdDev: formatPercent(stdDev) })
            : '';
    }

    function initAllocation(form) {
        form.querySelectorAll('#panel-assets input').forEach((input) => input.addEventListener('input', () => updateAllocation(form)));
        // Once the page's text has loaded, so the lines never show untranslated keys
        I18n.ready.then(() => updateAllocation(form));
    }

    // The mix as the API takes it: fractions (entered as percentages); the correlation is already -1 to 1.
    function readAssetMix(form) {
        const mix = { stockBondCorrelation: percentField(form, 'stockBondCorrelation') };
        MIX_FIELDS.forEach((name) => { mix[name] = percentField(form, name) / 100; });
        return mix;
    }

    // Fills the table from a mix in API form (fractions).
    function setAssetMix(form, mix) {
        MIX_FIELDS.forEach((name) => { form.elements[name].value = String(Number((mix[name] * 100).toFixed(4))); });
        form.elements['stockBondCorrelation'].value = String(mix.stockBondCorrelation);
        updateAllocation(form);
    }

    // Fills just the three allocation fields from fractions ({ stockAllocation, bondAllocation, cashAllocation }), written as
    // setAssetMix writes them, and redraws the total and blended lines. The Optimal page shows a mix the Optimizer chose.
    function setAllocation(form, weights) {
        ALLOCATIONS.forEach((name) => { form.elements[name].value = String(Number((weights[name] * 100).toFixed(4))); });
        updateAllocation(form);
    }

    // A mix's three shares as percent text for a sentence ("75", "62.5"): { stocks, bonds, cash }. Takes the API's
    // fractions under either name: { stockAllocation, ... } (a request) or { stocks, ... } (the Optimizer's decision).
    function mixPercents(weights) {
        const percent = (fraction) => String(Number((fraction * 100).toFixed(2)));
        return {
            stocks: percent(weights.stocks ?? weights.stockAllocation),
            bonds: percent(weights.bonds ?? weights.bondAllocation),
            cash: percent(weights.cash ?? weights.cashAllocation),
        };
    }

    // --- Balance totals under Your Money ---

    function updateBalanceTotals(form) {
        const value = (name) => parseNumber(form.elements[name].value) || 0;
        const taxDeferred = value('initialTaxableBalance');
        const rothBasis = value('initialRothBasis');
        const rothGain = value('initialRothUnrealizedGain');
        const basis = value('initialBrokerageBasis');
        const gain = value('initialBrokerageUnrealizedGain');

        document.getElementById('roth-total').textContent = t('runner.totalRoth', { amount: formatCurrency(rothBasis + rothGain) });
        document.getElementById('brokerage-total').textContent = t('runner.totalBrokerage', { amount: formatCurrency(basis + gain) });
        document.getElementById('grand-total').textContent =
            t('runner.totalMoney', { amount: formatCurrency(taxDeferred + rothBasis + rothGain + basis + gain) });

        // A Free visitor's accounts: how each total is split for taxes
        const shares = window.Paywall?.me.freeDefaults;
        if (shares) {
            const percent = (fraction) => `${Math.round(fraction * 100)}%`;
            document.getElementById('roth-split-hint').textContent = t('runner.split.roth', { basis: percent(shares.rothBasisShare) });
            document.getElementById('brokerage-split-hint').textContent = t('runner.split.brokerage', {
                gains: percent(shares.brokerageGainShare), basis: percent(1 - shares.brokerageGainShare),
            });
        }
    }

    function initBalanceTotals(form) {
        ['initialTaxableBalance', 'initialRothBasis', 'initialRothUnrealizedGain', 'initialBrokerageBasis', 'initialBrokerageUnrealizedGain']
            .forEach((name) => form.elements[name].addEventListener('input', () => updateBalanceTotals(form)));
        // Once the page's text has loaded, so the totals never show untranslated keys
        I18n.ready.then(() => updateBalanceTotals(form));
    }

    // --- A Free visitor's accounts: one total each, split by the shares GET /api/me reports (paywall.js), which are
    // the shares the server splits by too. Plus sees and sends the basis and gain fields themselves. ---

    const ACCOUNTS = [
        { total: 'rothTotal', basis: 'initialRothBasis', gain: 'initialRothUnrealizedGain', gainShare: (shares) => 1 - shares.rothBasisShare },
        { total: 'brokerageTotal', basis: 'initialBrokerageBasis', gain: 'initialBrokerageUnrealizedGain', gainShare: (shares) => shares.brokerageGainShare },
    ];

    const splitsTotals = () => !Paywall.can('account-basis-split') && Paywall.me.freeDefaults;
    const cents = (value) => Math.round(value * 100) / 100;

    // Each total into the (hidden) basis and gain fields the request is built from
    function splitTotals(form) {
        const shares = Paywall.me.freeDefaults;
        ACCOUNTS.forEach((account) => {
            const total = parseNumber(form.elements[account.total].value) || 0;
            const gain = cents(total * account.gainShare(shares));
            form.elements[account.gain].value = formatWithCommas(gain);
            form.elements[account.basis].value = formatWithCommas(cents(total - gain));
        });
        updateBalanceTotals(form);
    }

    // Free: show each account's total, whatever split it had (the defaults, a hand-off, a Plus visitor's own), and split
    // it by the shares. Plus: nothing to do, the basis and gain fields already hold the split.
    function refreshAccountTotals(form) {
        if (!splitsTotals()) return;
        const value = (name) => parseNumber(form.elements[name].value) || 0;
        ACCOUNTS.forEach((account) => {
            form.elements[account.total].value = formatWithCommas(cents(value(account.basis) + value(account.gain)));
        });
        splitTotals(form);
    }

    function initAccountTotals(form) {
        ACCOUNTS.forEach((account) => form.elements[account.total].addEventListener('input', () => {
            if (splitsTotals()) splitTotals(form);
        }));
        Paywall.ready.then(() => refreshAccountTotals(form));
        document.addEventListener('paywall:change', () => refreshAccountTotals(form));
    }

    // The filing status (Demographics). Married shows its hint and moves the standard deduction to the married default
    // (the field's data-married-value) when it still holds the single one, and back, so a Plus visitor's own amount
    // stays. The field's Free value follows the status, so a Free visitor's locked field holds that status's default.
    function initFilingStatus(form) {
        const deduction = form.elements['annualStandardDeduction'];
        const hint = form.querySelector('[data-filing-hint]');
        const defaults = { single: deduction.defaultValue, married: deduction.dataset.marriedValue };
        let current = 'single';
        const update = () => {
            const status = form.elements['filingStatus'].value === 'married' ? 'married' : 'single';
            hint.hidden = status !== 'married';
            if (status === current) return;
            if (deduction.classList.contains('locked') || parseNumber(deduction.value) === parseNumber(defaults[current])) {
                deduction.value = defaults[status];
                deduction.dispatchEvent(new Event('input', { bubbles: true }));
            }
            deduction.dataset.freeValue = defaults[status];
            current = status;
        };
        form.querySelectorAll('input[name="filingStatus"]').forEach((radio) => radio.addEventListener('change', update));
        update(); // a restored form (back button) may already say Married
    }

    // --- Saved inputs (#174): the inputs both pages have, as the saved file's `shared` part (inputs-file.js). Values are
    // the fields' own text, money without its commas, so an empty or out-of-range field comes back just as it was. ---

    const plainMoney = (value) => value.replace(/,/g, '');
    // Two field values that mean the same: "8,000" and "8000", "8" and "8.0"
    const sameValue = (a, b) => a === b || (a !== '' && b !== '' && parseNumber(a) === parseNumber(b));
    const ASSET_FIELDS = [...MIX_FIELDS, 'stockBondCorrelation'];

    function readShared(form) {
        const el = form.elements;
        const money = (name) => plainMoney(el[name].value);
        // The total too for a Free visitor, who enters only that
        const account = ({ total, basis, gain }) => ({
            basis: money(basis), gain: money(gain), ...(splitsTotals() ? { total: money(total) } : {}),
        });
        return {
            balancesAsOf: el['retirementDate'].value,
            birthdate: el['birthdate'].value,
            filingStatus: el['filingStatus'].value === 'married' ? 'married' : 'single',
            planThroughAge: planAgeInput(form).value,
            assets: Object.fromEntries(ASSET_FIELDS.map((name) => [name, el[name].value])),
            taxDeferred: money('initialTaxableBalance'),
            roth: account(ACCOUNTS[0]),
            brokerage: account(ACCOUNTS[1]),
            allowRothConversions: el['enableRothConversions'].checked,
            moneyArriving: arrivalRows(form).map((row) => ({
                amount: plainMoney(arrivalInput(row, 'Amount').value),
                years: arrivalInput(row, 'Years').value,
                kind: arrivalInput(row, 'Kind').value === 'taxDeferred' ? 'taxDeferred' : 'afterTax',
            })),
            job: {
                monthlyPay: plainMoney(employmentInput(form, 'MonthlyGross').value),
                startDate: employmentInput(form, 'StartDate').value,
                lastDay: employmentInput(form, 'EndDate').value,
            },
            standardDeduction: money('annualStandardDeduction'),
            ...window.SpendingEvents.readForFile(),
        };
    }

    // One account from a file. Plus has the split itself; a Free visitor has the total, split by the Free shares. Returns
    // whether the file's own split was lost.
    function fillAccount(form, { total, basis, gain }, saved) {
        const el = form.elements;
        const set = (name, value) => { el[name].value = formatWithCommas(value); };
        const number = (value) => parseNumber(value) || 0;
        set(basis, saved.basis);
        set(gain, saved.gain);
        if (!splitsTotals()) return false;
        const empty = saved.basis === '' && saved.gain === '';
        set(total, saved.total ?? (empty ? '' : String(cents(number(saved.basis) + number(saved.gain)))));
        splitTotals(form);
        return number(el[basis].value) !== number(saved.basis) || number(el[gain].value) !== number(saved.gain);
    }

    // The money-arriving rows as saved. A visitor without the feature keeps the one locked row; returns whether the file
    // had money arriving that it couldn't hold.
    function fillArrivals(form, saved, allowed) {
        const rows = arrivalRows(form);
        if (!allowed) return saved.some((arrival) => parseNumber(arrival.amount) > 0);
        while (rows.length > saved.length) rows.pop().remove();
        while (rows.length < saved.length) rows.push(addArrivalRow(form));
        rows.forEach((row, i) => {
            arrivalInput(row, 'Amount').value = formatWithCommas(saved[i].amount);
            arrivalInput(row, 'Years').value = saved[i].years;
            arrivalInput(row, 'Kind').value = saved[i].kind;
        });
        renumberArrivals(form);
        return false;
    }

    // Fills the shared inputs from a saved file, leaving those `can(feature)` says the visitor can't change, and returns
    // the kinds left whose value in the file differs from the field's. In data-model.md's order: the filing status moves
    // the standard deduction. The page fills its own inputs next, then calls refreshFilled once.
    function fillShared(form, shared, can) {
        const el = form.elements;
        const left = [];
        el['retirementDate'].value = shared.balancesAsOf;
        el['birthdate'].value = shared.birthdate;
        planAgeInput(form).value = shared.planThroughAge;

        setFilingStatus(form, shared.filingStatus);
        const deduction = el['annualStandardDeduction'];
        if (can('standard-deduction')) deduction.value = formatWithCommas(shared.standardDeduction);
        else if (!sameValue(deduction.value, shared.standardDeduction)) left.push('standardDeduction');

        el['initialTaxableBalance'].value = formatWithCommas(shared.taxDeferred);
        const split = [fillAccount(form, ACCOUNTS[0], shared.roth), fillAccount(form, ACCOUNTS[1], shared.brokerage)];
        if (split.includes(true)) left.push('accountSplit');
        const conversions = el['enableRothConversions'];
        if (can('roth-conversions')) conversions.checked = shared.allowRothConversions;
        else if (conversions.checked !== shared.allowRothConversions) left.push('rothConversions');

        ASSET_FIELDS.forEach((name) => {
            if (ALLOCATIONS.includes(name) || can('custom-returns')) el[name].value = shared.assets[name];
            else if (!sameValue(el[name].value, shared.assets[name]) && !left.includes('assetReturns')) left.push('assetReturns');
        });

        if (fillArrivals(form, shared.moneyArriving, can('inheritance'))) left.push('moneyArriving');

        employmentInput(form, 'MonthlyGross').value = formatWithCommas(shared.job.monthlyPay);
        const start = employmentInput(form, 'StartDate');
        start.value = shared.job.startDate;
        // The visitor's own, so it no longer follows the plan start
        start.dataset.chosen = 'true';
        employmentInput(form, 'EndDate').value = shared.job.lastDay;

        if (window.SpendingEvents.fillFromFile(shared, can(window.SpendingEvents.FEATURE))) left.push('events');
        return left;
    }

    // The lines, ranges and messages that follow the fields, after a fill that fires no events
    function refreshFilled(form) {
        updateAllocation(form);
        updateBalanceTotals(form);
        checkArrivalYears(form);
        refreshDateFields(form);
    }

    // Fits each text and number field on the input tabs to its default value plus two more digits: 110% of that text's
    // width in the field's own font, plus its padding and borders (and the arrows, on a number field). A field the page
    // fills in itself, or one whose default is only a starting 0 (a money-arriving amount, whose added rows start at 0),
    // has data-size-as="1,000,000" and is sized for that text instead. Longer values still fit; they scroll
    // inside the field. The Asset Classes table's fields share the widest, so its columns line
    // up. Date fields keep their own width.
    const NUMBER_ARROWS = 20; // px
    let measure;

    function textWidth(text, style) {
        measure ??= document.createElement('canvas').getContext('2d');
        measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return measure.measureText(text).width;
    }

    function fittedWidth(input) {
        const style = getComputedStyle(input);
        const px = (name) => parseFloat(style[name]) || 0;
        return Math.ceil(1.1 * textWidth(`${input.dataset.sizeAs ?? input.defaultValue}00`, style))
            + px('paddingLeft') + px('paddingRight') + px('borderLeftWidth') + px('borderRightWidth')
            + (input.type === 'number' ? NUMBER_ARROWS : 0);
    }

    function sizeInputs(form) {
        const size = () => {
            const inputs = [...form.querySelectorAll('.tabs-tile input[type="text"], .tabs-tile input[type="number"]')];
            const table = inputs.filter((input) => input.classList.contains('percent-input'));
            const tableWidth = Math.max(0, ...table.map(fittedWidth));
            inputs.forEach((input) => {
                input.style.width = `${table.includes(input) ? tableWidth : fittedWidth(input)}px`;
            });
        };
        size();
        document.fonts?.ready.then(size);
    }

    // Checks a filing status ("single" or "married") as if chosen
    function setFilingStatus(form, status) {
        const radio = form.querySelector(`input[name="filingStatus"][value="${status === 'married' ? 'married' : 'single'}"]`);
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // The Annuity tab's footnotes, like the year tables': hover or focus shows a note, a tap toggles it, and a note that
    // would run past the window's right edge moves left to fit. Cancelling the click also stops a footnote inside a label
    // from ticking its checkbox or radio.
    function initFormFootnotes(form) {
        form.addEventListener('click', (e) => {
            const ref = e.target.closest('.footnote-ref');
            if (!ref) return;
            e.preventDefault();
            const note = ref.parentElement;
            const open = !note.classList.contains('open');
            note.classList.add('open');
            placeFootnoteTip(note);
            note.classList.toggle('open', open);
        });
        ['mouseover', 'focusin'].forEach((type) => form.addEventListener(type, (e) => {
            const note = e.target.closest?.('.footnote');
            if (note) placeFootnoteTip(note);
        }));
    }

    // Measured while the tip shows (hover, focus or open): a tip that would run past the window's right edge moves left
    // just enough to fit, but never past the left edge
    function placeFootnoteTip(note) {
        const tip = note.querySelector('.footnote-tip');
        if (!tip) return;
        tip.style.left = '';
        const box = tip.getBoundingClientRect();
        const overflow = box.right - (document.documentElement.clientWidth - 4);
        if (overflow > 0) tip.style.left = `${-Math.min(overflow, box.left - 4)}px`;
    }

    // --- The Optimizer's answers, shared by the Optimal page and the Scenario runner's Optimize ---

    // Calls onEvent with each JSON line of a streamed response (/api/optimal, /api/run/optimize) as it arrives.
    async function readEvents(response, onEvent) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffered = '';
        for (;;) {
            const { value, done } = await reader.read();
            buffered += decoder.decode(value, { stream: !done });
            let newline;
            while ((newline = buffered.indexOf('\n')) >= 0) {
                const line = buffered.slice(0, newline).trim();
                buffered = buffered.slice(newline + 1);
                if (line) onEvent(JSON.parse(line));
            }
            if (done) break;
        }
        if (buffered.trim()) onEvent(JSON.parse(buffered));
    }

    // "2026-10-01" as "Oct 1, 2026" (a month-only "2026-10" as "Oct 2026")
    function formatAsOf(asOf) {
        const monthOnly = /^\d{4}-\d{2}$/.test(asOf);
        const date = new Date(`${monthOnly ? `${asOf}-01` : asOf.slice(0, 10)}T00:00:00Z`);
        if (Number.isNaN(date.getTime())) return asOf;
        return monthOnly
            ? I18n.monthYear(date)
            : date.toLocaleDateString(I18n.language === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    }

    // The survival range the Optimizer aimed for (whole percents), from a request or a hand-off: 80-85 when it has none
    function survivalRange(source) {
        return { min: source?.survivalMin ?? 80, max: source?.survivalMax ?? 85 };
    }

    // The range's midpoint as text, the target the Optimizer maximizes: "82.5" for 80-85, "90" for 85-95
    function survivalTarget(range) {
        const mid = (range.min + range.max) / 2;
        return Number.isInteger(mid) ? String(mid) : mid.toFixed(1);
    }

    return {
        parseNumber,
        formatWithCommas,
        initMoneyInput,
        initMoneyInputs,
        initTabs,
        initCollapsibleInputs,
        formatAllocation,
        updateAllocation,
        initAllocation,
        readAssetMix,
        setAssetMix,
        setAllocation,
        mixPercents,
        updateBalanceTotals,
        initBalanceTotals,
        initAccountTotals,
        refreshAccountTotals,
        initFilingStatus,
        setFilingStatus,
        planYears,
        setPlanYears,
        initMoneyArrivals,
        lastArrivalYear,
        readMoneyArrivals,
        setMoneyArrivals,
        initPlanStart,
        initEmployment,
        readEmployment,
        setEmployment,
        readShared,
        fillShared,
        refreshFilled,
        plainMoney,
        sameValue,
        setDate,
        addDateRule,
        initDateFields,
        refreshDateFields,
        sizeInputs,
        formatAsOf,
        initFormFootnotes,
        readEvents,
        survivalRange,
        survivalTarget,
    };
})();
