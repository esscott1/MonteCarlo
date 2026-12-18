// Gordon on the Scenario runner and the Optimizer: a chat panel for Plus and Pro visitors (the gordon feature), shown
// while the Observe page's "Enable Gordon" switch is on (GET /api/me's gordon, read by paywall.js). One conversation
// carries across both pages in the tab's session (gordon-ai.js).
//
// Two engines behind one panel: the AI conversation (gordon-ai.js) while Observe's AI switch is on (/api/me's gordonAi),
// else - or when the AI can't be reached - the scripted guided setup (gordon-script.js). Its parts:
// - page: the actions that read and fill the inputs and run the plan, each showing its field (the script's), and
//   page.tools, the AI's tools built on them (the Optimizer's in gordon-optimizer.js)
// - digest: what a finished run means, as plain facts (the results summary's, and what Gordon is told about results)
// - the panel: launcher, messages, quick-reply buttons and the text box, talking to an engine
window.Gordon = (() => {
    // The Scenario runner's form, or the Optimizer's: the panel, the AI conversation and the fields they share are the
    // same on both; the script and the runner's tools are the Scenario runner's
    const form = document.getElementById('run-form') ?? document.getElementById('optimal-form');
    const pageName = form.id === 'run-form' ? 'runner' : 'optimizer';
    const { parseNumber, formatWithCommas } = Inputs;
    const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion() ? Math.min(ms, 120) : ms));

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // --- page: reading and filling the Scenario runner's inputs ---

    const el = form.elements;
    const num = (name) => parseNumber(el[name].value) || 0;
    const cents = (value) => Math.round(value * 100) / 100;
    const locked = (input) => input.classList.contains('locked');

    // Sets a field as typing would (its input and change events run the page's own updates), unless it's locked for this
    // visitor; the field it set, to show
    function setValue(name, value) {
        const input = el[name];
        if (locked(input)) return null;
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return input;
    }
    const setMoney = (name, value) => setValue(name, formatWithCommas(String(cents(value))));

    // Roth and Brokerage: a Free visitor's one total (the page splits it), or a Plus visitor's basis and gain fields,
    // split the way a Free total is (GET /api/me's freeDefaults), which the Your Money tab then shows
    function setAccount(account, amount) {
        const shares = Paywall.me.freeDefaults ?? { rothBasisShare: 1, brokerageGainShare: 0.5 };
        const [total, basis, gain, gainShare] = account === 'roth'
            ? ['rothTotal', 'initialRothBasis', 'initialRothUnrealizedGain', 1 - shares.rothBasisShare]
            : ['brokerageTotal', 'initialBrokerageBasis', 'initialBrokerageUnrealizedGain', shares.brokerageGainShare];
        if (!Paywall.can('account-basis-split')) return setMoney(total, amount);
        const gainAmount = cents(amount * gainShare);
        setMoney(gain, gainAmount);
        return setMoney(basis, amount - gainAmount);
    }

    // Gordon's Plus offer was answered in this tab's session, so it isn't asked again
    const PLUS_OFFER_KEY = 'gordonPlusOffer';
    const plusOfferAnswered = () => {
        try { return sessionStorage.getItem(PLUS_OFFER_KEY) === 'answered'; } catch { return false; }
    };

    const page = {
        can: (feature) => Paywall.can(feature),
        // A Free visitor, while Plus is on offer, who hasn't answered the offer yet
        offersPlus: () => Paywall.me.tier === 'Free' && Paywall.me.offers.some((offer) => offer.tier === 'Plus') && !plusOfferAnswered(),
        plusOfferAnswered() {
            try { sessionStorage.setItem(PLUS_OFFER_KEY, 'answered'); } catch { /* asked again next time */ }
        },
        // The access page for a Plus code, as the Plus badges link to it (it comes back here once a code is entered)
        plusHref: () => Paywall.subscribeHref('Plus'),
        monthYear: (isoDate) => I18n.monthYear(new Date(`${isoDate}T00:00:00Z`)),
        // The share of the benefit at full retirement age (67) a claim starting on this date gets, by SSA's shape (app.js,
        // the same as Optimize and Optimize Social Security read a claim)
        socialSecurityShare: (birthdate, startDate) => ssShareOnDate(birthdate, startDate),

        get() {
            return {
                birthdate: el['birthdate'].value,
                retirementDate: el['retirementDate'].value,
                filingStatus: form.querySelector('input[name="filingStatus"]:checked')?.value ?? 'single',
                taxDeferred: num('initialTaxableBalance'),
                roth: num('initialRothBasis') + num('initialRothUnrealizedGain'),
                brokerage: num('initialBrokerageBasis') + num('initialBrokerageUnrealizedGain'),
                // The first money-arriving row (Inputs.initMoneyArrivals), which Gordon fills as an after-tax inheritance
                inheritance: num('arrivalAmount0'),
                inheritanceYears: Number(el['arrivalYears0'].value),
                // The Employment tab's job: its gross monthly pay (0 for none) and last day worked
                jobPay: num('employmentMonthlyGross'),
                jobEnd: el['employmentEndDate'].value,
                socialSecurityMonthly: num('socialSecurityMonthlyAmount'),
                socialSecurityStart: el['socialSecurityStartDate'].value,
                mix: { stocks: Number(el['stockAllocation'].value), bonds: Number(el['bondAllocation'].value), cash: Number(el['cashAllocation'].value) },
                spending: num('withdrawal'),
                years: Number(el['years'].value),
                iterations: Number(el['iterations'].value),
            };
        },

        // One action ({ name, value }); the element it filled, to show, or null
        apply({ name, value }) {
            switch (name) {
                case 'setBirthdate': return setValue('birthdate', value);
                case 'setRetirementDate': return setValue('retirementDate', value);
                case 'setHorizon': return setValue('years', value);
                case 'setRuns': return setValue('iterations', value);
                case 'setFilingStatus':
                    Inputs.setFilingStatus(form, value);
                    return form.querySelector('fieldset.filing-status');
                case 'setTaxDeferred': return setMoney('initialTaxableBalance', value);
                case 'setRoth': return setAccount('roth', value);
                case 'setBrokerage': return setAccount('brokerage', value);
                case 'setInheritance':
                    setValue('arrivalKind0', 'afterTax');
                    setValue('arrivalYears0', value.years);
                    return setMoney('arrivalAmount0', value.amount);
                // The job's pay, starting on the plan start date (0: no job); its end date follows
                case 'setJobPay':
                    Inputs.setEmployment(form, value > 0 ? { monthlyGross: value, startDate: el['retirementDate'].value, endDate: el['employmentEndDate'].value } : null);
                    return el['employmentMonthlyGross'];
                case 'setJobEnd': return setValue('employmentEndDate', value);
                case 'setSocialSecurityAmount': return setMoney('socialSecurityMonthlyAmount', value);
                // Its input event marks the date as chosen, so it no longer follows the birthdate
                case 'setSocialSecurityStart': return setValue('socialSecurityStartDate', value);
                case 'setMix':
                    setValue('stockAllocation', value.stocks);
                    setValue('bondAllocation', value.bonds);
                    setValue('cashAllocation', value.cash);
                    Inputs.updateAllocation(form);
                    return el['stockAllocation'].closest('fieldset');
                case 'setSpending': return setMoney('withdrawal', value);
                case 'showResults':
                    document.querySelector('#run-status .see-results')?.click();
                    return null;
                case 'run':
                    form.requestSubmit();
                    return null;
                // The page's Optimize (app.js initOptimize): it fills in its answer, then runs
                case 'optimize':
                    document.getElementById('optimize-run').click();
                    return null;
                default: return null;
            }
        },
    };

    // Brings a filled field into view - opening the inputs and its tab - and flashes it
    function reveal(target) {
        const section = document.getElementById('inputs-section');
        if (!section.open) section.open = true;
        const panel = target.closest('.tab-panel');
        if (panel?.hidden) document.querySelector(`[role="tab"][aria-controls="${panel.id}"]`)?.click();
        target.classList.remove('gordon-filled');
        void target.offsetWidth;
        target.classList.add('gordon-filled');
        setTimeout(() => target.classList.remove('gordon-filled'), 1800);
        if (matchMedia('(min-width: 901px)').matches) target.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
    }

    // --- digest: a finished run, as facts (run-story.js, which the results summary reads too) ---

    const digest = (view) => RunStory.facts(view);

    // --- tools: what the AI Gordon may do on this page (contracts/gordon-turn.md, offered by the server per feature). Each
    // uses the page's own controls, so a run Gordon starts is the visitor's own button press, with its validation and its
    // results on the page. The fields and set_inputs are shared with the Optimizer's tools (gordon-optimizer.js). ---

    const nextEvent = (type) => new Promise((resolve) => document.addEventListener(type, (e) => resolve(e.detail), { once: true }));

    // The validation messages of the fields that would stop a run, by field name
    function invalidFields(inputs = [...form.elements]) {
        const invalid = {};
        for (const input of inputs) {
            if (input?.willValidate && !input.checkValidity() && input.name) invalid[input.name] = input.validationMessage;
        }
        return invalid;
    }

    // The inputs each tool field fills on both pages (a page adds its own), and the feature a field needs (a field the
    // visitor's tier lacks is locked)
    const COMMON_FIELDS = {
        birthdate: ['birthdate'],
        planStartDate: ['retirementDate'],
        filingStatus: [],
        horizonYears: ['years'],
        taxDeferred: ['initialTaxableBalance'],
        roth: ['rothTotal', 'initialRothBasis'],
        brokerage: ['brokerageTotal', 'initialBrokerageBasis'],
        moneyArriving: ['arrivalAmount0'],
        job: ['employmentMonthlyGross'],
        mix: ['stockAllocation', 'bondAllocation', 'cashAllocation'],
        rothConversions: ['enableRothConversions'],
    };
    const FIELD_FEATURES = { moneyArriving: 'inheritance', rothConversions: 'roth-conversions' };

    function isLocked(field, fields) {
        if (FIELD_FEATURES[field] && !Paywall.can(FIELD_FEATURES[field])) return true;
        // A radio group (the Optimizer's simulated markets) by its first radio
        const inputs = (fields[field] ?? []).map((name) => (el[name] instanceof RadioNodeList ? el[name][0] : el[name])).filter(Boolean);
        // An account's total (Free) or its basis field (Plus): locked only if the one shown is
        if (field === 'roth' || field === 'brokerage') return inputs.every((input) => locked(input) || input.closest('[hidden]'));
        return inputs.some((input) => locked(input) || input.disabled);
    }

    // Fills one of the fields both pages have; the element to show, or null
    function setCommonField(field, value) {
        switch (field) {
            case 'birthdate': return page.apply({ name: 'setBirthdate', value });
            case 'planStartDate': return page.apply({ name: 'setRetirementDate', value });
            case 'filingStatus': return page.apply({ name: 'setFilingStatus', value });
            case 'horizonYears': return page.apply({ name: 'setHorizon', value });
            case 'taxDeferred': return page.apply({ name: 'setTaxDeferred', value });
            case 'roth': return page.apply({ name: 'setRoth', value });
            case 'brokerage': return page.apply({ name: 'setBrokerage', value });
            case 'moneyArriving':
                Inputs.setMoneyArrivals(form, (value ?? []).map((a) => ({ amount: a.amount, years: a.yearsAfterStart, kind: a.kind })));
                form.querySelectorAll('[name^="arrivalAmount"], [name^="arrivalYears"]')
                    .forEach((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
                return el['arrivalAmount0'];
            case 'job':
                Inputs.setEmployment(form, value && value.monthlyGross > 0
                    ? { monthlyGross: value.monthlyGross, startDate: el['retirementDate'].value, endDate: value.endDate } : null);
                return el['employmentMonthlyGross'];
            case 'mix': return page.apply({ name: 'setMix', value });
            case 'rothConversions': {
                const box = el['enableRothConversions'];
                box.checked = !!value;
                box.dispatchEvent(new Event('change', { bubbles: true }));
                return box;
            }
            default: return null;
        }
    }

    // set_inputs on either page: fields (the page's field map) and setField (fills one, returning what to show)
    function setInputs(input, fields, setField) {
        const set = [];
        const lockedFields = [];
        const invalid = {};
        // The birthdate and plan start before what's read from them (a job's start, a claim's age)
        const order = ['birthdate', 'planStartDate', ...Object.keys(input).filter((k) => k !== 'birthdate' && k !== 'planStartDate')];
        for (const field of order) {
            if (!(field in input)) continue;
            if (!(field in fields)) {
                invalid[field] = 'Not a field on this page.';
                continue;
            }
            if (isLocked(field, fields)) {
                lockedFields.push(field);
                continue;
            }
            const target = setField(field, input[field]);
            set.push(field);
            if (target) reveal(target);
        }
        Inputs.updateAllocation(form);
        Object.assign(invalid, invalidFields());
        return { set, locked: lockedFields, invalid };
    }

    // The page's inputs both pages have, in the tools' own names (balances: from a page's request, which on the Optimizer
    // adds back what the last purchase took)
    function commonState(request) {
        return {
            birthdate: request.birthdate,
            planStartDate: request.retirementDate,
            filingStatus: request.filingStatus ?? 'single',
            horizonYears: request.years,
            taxDeferred: request.initialTaxableBalance,
            roth: request.initialRothBasis + request.initialRothUnrealizedGain,
            brokerage: request.initialBrokerageBasis + request.initialBrokerageUnrealizedGain,
            moneyArriving: (request.moneyArrivals ?? []).filter((a) => a.amount > 0)
                .map((a) => ({ amount: a.amount, yearsAfterStart: a.years, kind: a.kind })),
            job: request.employment ? { monthlyGross: request.employment.monthlyGross, endDate: request.employment.endDate } : null,
            mix: { stocks: Number(el['stockAllocation'].value), bonds: Number(el['bondAllocation'].value), cash: Number(el['cashAllocation'].value) },
            rothConversions: el['enableRothConversions'].checked,
        };
    }

    const shared = { form, el, num, reveal, nextEvent, invalidFields, isLocked, setCommonField, setInputs, commonState, COMMON_FIELDS };

    // The Scenario runner's tools
    function runnerTools() {
        // A run's digest for Gordon: the results summary's facts plus the order and conversion line the engine chose
        function runDigest(view) {
            const facts = digest(view);
            if (!facts.ok) return facts;
            return { ...facts, withdrawalOrder: view.output.withdrawalStrategy, rothConversionLine: view.output.rothConversionTarget ?? null };
        }

        // The digest of a finished run, also for the Optimizer's hand-off, whose result is sent from this page
        page.digestOf = runDigest;

        // The latest result on the page (whoever ran it): the previous digest a new run is compared with
        let lastDigest = null;
        document.addEventListener('runner:result', (e) => { lastDigest = runDigest(e.detail); });

        // A run or Optimize in progress, whoever started it: a tool waits for it, so runs never overlap
        let running = false;
        let optimizingNow = false;
        form.addEventListener('submit', () => { running = true; });
        document.addEventListener('runner:result', () => { running = false; });
        document.addEventListener('runner:optimizing', (e) => { optimizingNow = !!e.detail; });
        async function idle() {
            while (running || optimizingNow) await nextEvent('runner:result');
        }

        const changes = GordonAi.changes;

        const FIELDS = {
            ...COMMON_FIELDS,
            iterations: ['iterations'],
            socialSecurity: ['socialSecurityMonthlyAmount', 'socialSecurityStartDate'],
            monthlySpending: ['withdrawal'],
        };

        // The date a claim starts at this age (whole months), from the birthdate
        function dateAtAge(birthdate, age) {
            const [y, m, d] = birthdate.split('-').map(Number);
            const total = (m - 1) + Math.round(age * 12);
            const year = y + Math.floor(total / 12);
            const month = (total % 12) + 1;
            const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
            return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
        }

        // Social Security as the tool gives it: the amount and first payment date, or the benefit at 67 and the age to
        // start, moved along SSA's shape like the scripted guide and Optimize read a claim (what's not given stays)
        function setSocialSecurity(value) {
            const birthdate = el['birthdate'].value;
            if (value.at67 !== undefined || value.startAge !== undefined) {
                const currentStart = el['socialSecurityStartDate'].value;
                const at67 = value.at67 ?? num('socialSecurityMonthlyAmount') / ssShareOnDate(birthdate, currentStart);
                const start = value.startAge !== undefined ? dateAtAge(birthdate, value.startAge) : currentStart;
                setValue('socialSecurityStartDate', start);
                return setMoney('socialSecurityMonthlyAmount', Math.round(at67 * ssShareOnDate(birthdate, start)));
            }
            if (value.startDate) setValue('socialSecurityStartDate', value.startDate);
            return value.monthly !== undefined ? setMoney('socialSecurityMonthlyAmount', value.monthly) : el['socialSecurityStartDate'];
        }

        function setField(field, value) {
            switch (field) {
                case 'iterations': return page.apply({ name: 'setRuns', value });
                case 'socialSecurity': return setSocialSecurity(value ?? {});
                case 'monthlySpending': return page.apply({ name: 'setSpending', value });
                default: return setCommonField(field, value);
            }
        }

        // What Optimize or Optimize Social Security chose (app.js's runner:optimized), around the run it starts
        async function pressAndWait(press) {
            let decided = null;
            const onOptimized = (e) => { decided = e.detail; };
            document.addEventListener('runner:optimized', onOptimized);
            const result = nextEvent('runner:result');
            press();
            const after = runDigest(await result);
            document.removeEventListener('runner:optimized', onOptimized);
            return { decided, after };
        }

        return {
            get_page_state: async () => ({
                page: 'runner',
                inputs: {
                    ...commonState(runRequest()),
                    iterations: Number(el['iterations'].value),
                    socialSecurity: { monthly: num('socialSecurityMonthlyAmount'), startDate: el['socialSecurityStartDate'].value },
                    monthlySpending: num('withdrawal'),
                    annuities: annuityRequest().annuities ?? [],
                },
                locked: Object.keys(FIELDS).filter((field) => isLocked(field, FIELDS)),
                allowed: Paywall.me.features ?? [],
                lastResult: lastDigest,
            }),

            set_inputs: async (input) => {
                await idle();
                return setInputs(input, FIELDS, setField);
            },

            run_scenario: async () => {
                await idle();
                const invalid = invalidFields();
                if (Object.keys(invalid).length) return { ok: false, errors: invalid };
                const previous = lastDigest;
                const result = nextEvent('runner:result');
                page.apply({ name: 'run' });
                const after = runDigest(await result);
                return after.ok ? { ok: true, digest: after, previous, changes: changes(previous, after) } : { ok: false, errors: after.message, previous };
            },

            optimize: async () => {
                await idle();
                const invalid = invalidFields();
                if (Object.keys(invalid).length) return { ok: false, errors: invalid };
                const previous = lastDigest;
                const { decided, after } = await pressAndWait(() => page.apply({ name: 'optimize' }));
                if (!decided) return { ok: false, errors: after.message ?? 'Optimize stopped before an answer.', previous };
                const decision = decided.kind === 'optimizedTeaser'
                    ? { monthlyLow: decided.low, monthlyHigh: decided.high }
                    : {
                        monthlySpend: decided.withdrawalMonthly,
                        socialSecurityAge: decided.recommendedAge,
                        socialSecurityStart: el['socialSecurityStartDate'].value,
                        socialSecurityMonthly: num('socialSecurityMonthlyAmount'),
                        annuities: decided.annuities ?? [],
                    };
                return { ok: after.ok, decision, digest: after.ok ? after : null, errors: after.ok ? undefined : after.message, previous, changes: changes(previous, after) };
            },

            optimize_social_security: async (input) => {
                await idle();
                if (!Paywall.can('optimizer-full')) return { ok: false, errors: 'Optimize Social Security is part of Plus.' };
                const invalid = invalidFields();
                if (Object.keys(invalid).length) return { ok: false, errors: invalid };
                const previous = lastDigest;
                const flyout = document.getElementById('ss-flyout');
                // Opening it fills the estimates from the claim entered; Gordon's own replace them
                if (flyout.hidden) document.getElementById('optimize-ss').click();
                for (const [age, name] of [['at62', 'ssAt62'], ['at67', 'ssAt67'], ['at70', 'ssAt70']]) {
                    if (input[age] !== undefined) flyout.elements[name].value = formatWithCommas(String(Math.round(input[age])));
                }
                if (!flyout.checkValidity()) return { ok: false, errors: invalidFields([...flyout.elements]) };
                const { decided, after } = await pressAndWait(() => flyout.requestSubmit());
                const choice = decided?.choice;
                if (!choice) return { ok: false, errors: after.message ?? 'Optimize Social Security stopped before an answer.', previous };
                return {
                    ok: after.ok,
                    chosenStart: choice.best.startDate,
                    chosenAge: choice.best.age,
                    changed: choice.improves,
                    survivorsBefore: choice.current.survivors,
                    survivorsAfter: choice.best.survivors,
                    markets: choice.paths,
                    digest: after.ok ? after : null,
                    previous,
                    changes: changes(previous, after),
                };
            },
        };
    }

    page.tools = pageName === 'runner' ? runnerTools() : GordonOptimizerPage.create(shared);

    // --- the panel ---

    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'gordon-launcher';
    launcher.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'gordon-panel');

    const panel = document.createElement('section');
    panel.className = 'gordon-panel';
    panel.id = 'gordon-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'gordon-title');
    panel.innerHTML = `
        <div class="gordon-header">
            <span class="gordon-avatar" aria-hidden="true">G</span>
            <div class="gordon-heading" tabindex="0">
                <h2 id="gordon-title">Gordon</h2>
                <p class="gordon-subtitle"></p>
            </div>
            <button type="button" class="gordon-restart secondary-button"></button>
            <button type="button" class="flyout-close gordon-minimize" aria-expanded="true">&minus;</button>
            <button type="button" class="flyout-close gordon-close">&times;</button>
        </div>
        <div class="gordon-log" role="log" aria-live="polite"></div>
        <div class="gordon-choices"></div>
        <form class="gordon-input">
            <input type="text" autocomplete="off" enterkeyhint="send">
            <button type="submit"></button>
        </form>`;

    const log = panel.querySelector('.gordon-log');
    const choiceBox = panel.querySelector('.gordon-choices');
    const inputForm = panel.querySelector('.gordon-input');
    const textBox = inputForm.querySelector('input');
    const header = panel.querySelector('.gordon-header');
    const heading = panel.querySelector('.gordon-heading');
    const minimizeButton = panel.querySelector('.gordon-minimize');

    let engine = null;         // the scripted engine, while the panel is on it
    let ai = null;             // the AI engine (gordon-ai.js), made on first use
    let aiMode = false;        // the panel is on the AI conversation
    let aiThinking = false;    // waiting for Gordon's reply: "typing" dots
    let aiTool = null;         // the tool Gordon is running, if any
    let entries = [];          // what's been said: { who: 'gordon', message } (fixed text), { who: 'gordon', text } (the AI's
                               // reply) or { who: 'visitor', text }
    let choices = [];
    let busy = false;
    let awaitingRun = false;
    let awaitingOptimize = false;
    let quietRun = false;      // the example's run: only "typing" dots until its one report
    let progress = null;       // Optimize's { completed, total } while it works, shown as a live message
    let session = 0;           // a restart or a close ends what was playing
    let playing = Promise.resolve();
    let minimized = false;     // folded to its header bar, so the page shows; the conversation carries on

    // Turns play one after another: Optimize's answer and the run that follows it can arrive close together
    const enqueue = (next) => { playing = playing.then(() => play(next)); };

    function renderText(message) {
        const values = message.values ? Object.fromEntries(Object.entries(message.values).map(([k, v]) => [k, escapeHtml(v)])) : undefined;
        return t(message.key, values);
    }

    function entryHtml(entry) {
        if (entry.who === 'visitor') return `<div class="gordon-message visitor">${escapeHtml(entry.text)}</div>`;
        if (typeof entry.text === 'string') return `<div class="gordon-message gordon-ai-message">${GordonAi.format(entry.text)}</div>`;
        const m = entry.message;
        if (m.kind === 'summary') {
            const bullets = m.lines.map((line) => `<li>${renderText(line)}</li>`).join('');
            if (!m.lead && !m.after) return `<ul class="gordon-message gordon-summary">${bullets}</ul>`;
            // One message: its lead line, the bullets, and a closing line
            return `<div class="gordon-message">${m.lead ? `<p>${renderText({ key: m.lead })}</p>` : ''}`
                + `<ul class="gordon-list">${bullets}</ul>${m.after ? `<p>${renderText({ key: m.after })}</p>` : ''}</div>`;
        }
        return `<div class="gordon-message">${renderText(m)}</div>`;
    }

    const scrollLog = () => { log.scrollTop = log.scrollHeight; };

    function addEntry(entry) {
        // A summary reads the form when it's shown; kept as it was then, so a redraw shows the same
        if (typeof entry.message?.lines === 'function') entry = { ...entry, message: { ...entry.message, lines: entry.message.lines() } };
        entries.push(entry);
        log.insertAdjacentHTML('beforeend', entryHtml(entry));
        renderProgress();
        scrollLog();
        if (entry.who === 'gordon') markUnread();
        if (aiMode) ai.saveEntries(entries);
    }

    // A message said while the panel is folded puts a dot on its bar
    function markUnread() {
        if (!minimized) return;
        panel.classList.add('unread');
        renderMinimizeLabel();
    }

    // A choice with an href is a link to another tab (Unlock Plus), which also answers
    function renderChoices() {
        choiceBox.innerHTML = choices.map((c, i) => (c.href
            ? `<a class="gordon-choice" href="${escapeHtml(c.href)}" target="_blank" rel="noopener" data-i="${i}">${renderText(c)}</a>`
            : `<button type="button" class="gordon-choice" data-i="${i}">${renderText(c)}</button>`)).join('');
        choiceBox.hidden = choices.length === 0;
        scrollLog();
    }

    function setBusy(on) {
        busy = on;
        textBox.disabled = on;
        inputForm.querySelector('button').disabled = on;
    }

    // The fixed text: re-applied when the language changes, along with everything already said
    function renderStatic() {
        // "Ask Gordon" while the AI is on, "Set up with Gordon" for the guided setup
        const launcherKey = Paywall.me?.gordonAi && !(ai && ai.mode === 'script') ? 'gordon.ai.launcher' : 'gordon.launcher';
        launcher.innerHTML = `<span class="gordon-avatar" aria-hidden="true">G</span><span>${escapeHtml(t(launcherKey))}</span>`;
        panel.querySelector('.gordon-subtitle').textContent = t(aiMode ? 'gordon.ai.subtitle' : 'gordon.subtitle');
        panel.querySelector('.gordon-restart').textContent = t('gordon.restart');
        panel.querySelector('.gordon-close').setAttribute('aria-label', t('gordon.close'));
        heading.title = t('gordon.moveHint');
        heading.setAttribute('aria-label', `Gordon. ${t('gordon.moveHint')}`);
        renderMinimizeLabel();
        textBox.placeholder = t(aiMode ? 'gordon.ai.placeholder' : 'gordon.placeholder');
        textBox.setAttribute('aria-label', textBox.placeholder);
        inputForm.querySelector('button').textContent = t('gordon.send');
        log.innerHTML = entries.map(entryHtml).join('');
        renderProgress();
        renderChoices();
    }

    // Optimize's progress, one live message at the end of the conversation while it works; for the example's quiet run,
    // and while the AI Gordon thinks or runs a tool, "typing" dots
    function renderProgress() {
        let line = log.querySelector('.gordon-progress');
        const optimizingNow = (awaitingOptimize || PROGRESS_TOOLS.includes(aiTool)) && progress;
        const dots = !optimizingNow && ((quietRun && awaitingRun) || aiThinking || !!aiTool);
        if (!optimizingNow && !dots) {
            line?.remove();
            return;
        }
        if (!line) {
            line = document.createElement('div');
            line.className = 'gordon-message gordon-progress';
        }
        if (line !== log.lastElementChild) log.appendChild(line);
        if (dots) {
            if (!line.classList.contains('gordon-typing')) {
                line.classList.add('gordon-typing');
                line.setAttribute('aria-hidden', 'true');
                line.innerHTML = '<span></span><span></span><span></span>';
            }
        } else {
            line.classList.remove('gordon-typing');
            line.removeAttribute('aria-hidden');
            line.textContent = progress.total > 0
                ? t('gordon.optimizing.progress', { completed: progress.completed, total: progress.total })
                : t('gordon.optimizing.start');
        }
        scrollLog();
    }

    // Fills the turn's fields one by one, each shown as it's filled; false when a restart or close ended the turn
    async function applyActions(actions, mine) {
        for (const action of actions) {
            const target = page.apply(action);
            if (target) {
                reveal(target);
                await wait(260);
            }
            if (mine !== session) return false;
        }
        return true;
    }

    // Plays one turn: each message after a short "typing" pause, the fields it fills once the reply to the visitor's
    // answer has been said (before the next question), then its buttons
    async function play(next) {
        const mine = session;
        setBusy(true);
        choices = [];
        renderChoices();
        const lead = next.lead ?? next.say.length;
        for (const [i, message] of next.say.entries()) {
            if (i === lead && !(await applyActions(next.actions, mine))) return;
            const typing = document.createElement('div');
            typing.className = 'gordon-message gordon-typing';
            typing.setAttribute('aria-hidden', 'true');
            typing.innerHTML = '<span></span><span></span><span></span>';
            log.appendChild(typing);
            scrollLog();
            const length = message.kind === 'summary' ? 200 : t(message.key).length;
            await wait(Math.min(1100, 350 + length * 6));
            typing.remove();
            if (mine !== session) return;
            addEntry({ who: 'gordon', message });
        }
        if (lead >= next.say.length && !(await applyActions(next.actions, mine))) return;
        // Show the full results: the page has scrolled to them, so fold out of their way
        if (next.actions.some((a) => a.name === 'showResults')) setMinimized(true, { focus: false });
        if (next.run || next.optimize) {
            // A field the browser refuses stops the run before it's sent, so there'd be no result to wait for
            if (!form.checkValidity()) {
                form.reportValidity();
                enqueue(engine.result({ ok: false, message: t('gordon.result.invalid') }));
                return;
            }
            awaitingRun = true;
            awaitingOptimize = !!next.optimize;
            quietRun = !!next.quiet;
            renderProgress();
            page.apply({ name: next.optimize ? 'optimize' : 'run' });
            return;
        }
        // Optimize's answer: still busy, until the run it starts has been explained
        if (next.hold) return;
        choices = next.choices;
        setBusy(false);
        renderChoices();
        if (!panel.hidden && !minimized && matchMedia('(pointer: fine)').matches) textBox.focus({ preventScroll: true });
    }

    function send(input, label) {
        if (busy) return;
        if (aiMode && input.text !== undefined) {
            sendToAi(input.text);
            return;
        }
        if (!engine) return;
        addEntry({ who: 'visitor', text: label });
        enqueue(engine.reply(input));
    }

    // --- the AI conversation ---

    const aiEngine = () => (ai ??= GordonAi.create({ page, pageName, language: () => I18n.language, storage: sessionStorage }));
    // The AI conversation, unless Observe has switched it off or it fell back to the script in this session
    const useAi = () => !!Paywall.me.gordonAi && aiEngine().mode !== 'script';
    const RUN_TOOLS = ['run_scenario', 'optimize', 'optimize_social_security', 'find_optimal'];
    // The tools whose progress the panel shows: the runner's Optimize and the Optimizer's search
    const PROGRESS_TOOLS = ['optimize', 'find_optimal'];

    function finishAiTurn() {
        aiThinking = false;
        aiTool = null;
        progress = null;
        renderProgress();
        setBusy(false);
        if (!panel.hidden && !minimized && matchMedia('(pointer: fine)').matches) textBox.focus({ preventScroll: true });
    }

    // The scripted guide instead, with a note, the inputs as they are: the AI is off or couldn't be reached. The guide is
    // the Scenario runner's, so the Optimizer's panel says so and links there.
    function fallBackToScript() {
        aiEngine().mode = 'script';
        aiMode = false;
        textBox.removeAttribute('maxlength');
        if (pageName === 'optimizer') {
            showOptimizerNote();
            return;
        }
        addEntry({ who: 'gordon', message: { key: 'gordon.ai.unavailable' } });
        renderStatic();
        engine = GordonScript.create(page);
        enqueue(engine.start());
    }

    function showOptimizerNote() {
        addEntry({ who: 'gordon', message: { key: 'gordon.ai.unavailableOptimizer', values: { href: 'index.html' } } });
        renderStatic();
        setBusy(true);
    }

    function sendToAi(text) {
        const visitor = { who: 'visitor', text };
        addEntry(visitor);
        playAiTurn((on) => ai.ask(text, on), { visitor, text });
    }

    // One question's turn in the panel: start(on) asks or resumes it; visitor: the message it answers, if it was typed here
    async function playAiTurn(start, { visitor = null, text = '' } = {}) {
        const mine = session;
        setBusy(true);
        choices = [];
        renderChoices();
        aiThinking = true;
        renderProgress();
        let current = null;    // the reply being streamed, and its element
        let currentElement = null;
        let ran = false;
        const outcome = await start({
            text(delta) {
                if (mine !== session) return;
                aiThinking = false;
                if (!current) {
                    current = { who: 'gordon', text: '' };
                    entries.push(current);
                    currentElement = document.createElement('div');
                    currentElement.className = 'gordon-message gordon-ai-message';
                    log.appendChild(currentElement);
                    markUnread();
                }
                current.text += delta;
                currentElement.innerHTML = GordonAi.format(current.text);
                renderProgress();
                scrollLog();
            },
            tool(name) {
                if (mine !== session) return;
                current = null;
                aiTool = name;
                progress = null;
                if (RUN_TOOLS.includes(name)) ran = true;
                renderProgress();
            },
            toolDone() {
                if (mine !== session) return;
                aiTool = null;
                aiThinking = true;
                renderProgress();
            },
        });
        if (mine !== session) return;
        ai.saveEntries(entries);
        finishAiTurn();
        if (outcome.ok) {
            // The results are on the page: once they're explained, Gordon makes room for them
            if (ran) minimizeAfterReading(mine);
        } else if (outcome.leaving) {
            // The page is changing (Run in Scenario runner); the conversation carries on there
            setBusy(true);
        } else if (outcome.questionLimit) {
            addEntry({ who: 'gordon', message: { key: 'gordon.ai.questionLimit' } });
        } else if (outcome.fallback) {
            fallBackToScript();
        } else {
            // Not asked: the message goes back in the box to send again
            if (visitor) {
                entries.splice(entries.indexOf(visitor), 1);
                log.innerHTML = entries.map(entryHtml).join('');
                textBox.value = text;
            }
            if (outcome.limited) {
                addEntry({ who: 'gordon', message: { key: 'gordon.ai.limited', values: { time: outcome.retryAt ? timeOf(outcome.retryAt) : '' } } });
            } else if (outcome.expired) {
                addEntry({ who: 'gordon', message: { key: 'gordon.ai.expired', values: { href: Paywall.subscribeHref('Plus') } } });
            } else if (outcome.tooLong) {
                addEntry({ who: 'gordon', message: { key: 'gordon.ai.tooLong', values: { limit: formatWithCommas(String(outcome.limit)) } } });
            } else {
                addEntry({ who: 'gordon', message: { key: 'gordon.ai.failed' } });
            }
        }
    }

    const timeOf = (iso) => new Date(iso).toLocaleTimeString(I18n.language === 'es' ? 'es-US' : 'en-US', { hour: 'numeric', minute: '2-digit' });

    // fresh: the restart button, which ends the conversation (and a fallback to the script, so the AI is tried again)
    function begin({ fresh = false } = {}) {
        session++;
        awaitingRun = false;
        awaitingOptimize = false;
        quietRun = false;
        aiThinking = false;
        aiTool = null;
        progress = null;
        entries = [];
        log.innerHTML = '';
        textBox.value = '';
        if (fresh && Paywall.me.gordonAi) aiEngine().reset();
        aiMode = useAi();
        if (aiMode) {
            engine = null;
            const limit = Paywall.me.gordonMaxMessageChars;
            if (limit) textBox.maxLength = limit;
            choices = [];
            renderChoices();
            setBusy(false);
            const kept = ai.entries;
            if (kept.length) {
                entries = [...kept];
                log.innerHTML = entries.map(entryHtml).join('');
                scrollLog();
            } else {
                addEntry({ who: 'gordon', message: { key: 'gordon.ai.greeting' } });
            }
            renderStatic();
            if (!panel.hidden && !minimized && matchMedia('(pointer: fine)').matches) textBox.focus({ preventScroll: true });
            return;
        }
        textBox.removeAttribute('maxlength');
        if (pageName === 'optimizer') {
            showOptimizerNote();
            return;
        }
        renderStatic();
        engine = engine ?? GordonScript.create(page);
        enqueue(engine.start());
    }

    // The Optimizer's Run in Scenario runner, which Gordon pressed: once the hand-off's run is done here, its digest is
    // that tool's result, and the question carries on in the panel
    if (pageName === 'runner' && GordonAi.load(sessionStorage).pending?.name === 'open_in_scenario_runner') {
        nextHandoffResult().then(async (view) => {
            await Paywall.ready;
            if (!Paywall.me.gordon || !Paywall.can('gordon') || !useAi() || !ai.pending) return;
            open();
            const facts = page.digestOf(view);
            playAiTurn((on) => ai.resume(facts.ok ? { ok: true, digest: facts } : { ok: false, errors: facts.message }, on));
        });
    }

    function nextHandoffResult() {
        return new Promise((resolve) => document.addEventListener('runner:result', (e) => resolve(e.detail), { once: true }));
    }

    function open() {
        panel.hidden = false;
        launcher.setAttribute('aria-expanded', 'true');
        launcher.classList.add('open');
        setMinimized(false, { focus: false });
        place();
        if (entries.length === 0) begin();
        else if (!busy && matchMedia('(pointer: fine)').matches) textBox.focus({ preventScroll: true });
    }

    function close() {
        clearTimeout(autoMinimize);
        panel.hidden = true;
        launcher.setAttribute('aria-expanded', 'false');
        launcher.classList.remove('open');
    }

    // --- minimize: the panel folds to its header bar, which a new message marks with a dot ---

    function renderMinimizeLabel() {
        minimizeButton.textContent = minimized ? '+' : '−';
        minimizeButton.setAttribute('aria-expanded', String(!minimized));
        minimizeButton.setAttribute('aria-label', t(!minimized ? 'gordon.minimize'
            : panel.classList.contains('unread') ? 'gordon.restoreUnread' : 'gordon.restore'));
    }

    function setMinimized(on, { focus = true } = {}) {
        clearTimeout(autoMinimize);
        minimized = on;
        panel.classList.toggle('minimized', on);
        if (!on) panel.classList.remove('unread');
        renderMinimizeLabel();
        place();
        if (on) {
            if (focus) minimizeButton.focus();
        } else {
            scrollLog();
            if (focus && !busy && matchMedia('(pointer: fine)').matches) textBox.focus({ preventScroll: true });
        }
    }

    // Once a run Gordon started is explained, a pause to read it, then the page scrolls to the results and Gordon folds
    // out of their way - unless the visitor has touched the panel meanwhile. fold: false when Gordon asked something
    // (the Plus offer), so it stays open to be answered.
    const READ_PAUSE_MS = 5000;
    let autoMinimize = null;
    function minimizeAfterReading(mine, { fold = true } = {}) {
        clearTimeout(autoMinimize);
        autoMinimize = setTimeout(() => {
            if (mine !== session || panel.hidden || minimized) return;
            page.apply({ name: 'showResults' });
            if (fold) setMinimized(true, { focus: false });
        }, READ_PAUSE_MS);
    }
    ['pointerdown', 'keydown'].forEach((type) => panel.addEventListener(type, () => clearTimeout(autoMinimize)));

    // --- moving: drag the header (or its heading with the arrow keys); a double-click or Home puts it back in the corner.
    // Where it was put is kept for the tab's session; it's always shown inside the window. A phone keeps the sheet. ---

    const POSITION_KEY = 'gordonPosition';
    const sheet = matchMedia('(max-width: 600px)');
    let position = null;       // { left, top } in pixels, chosen by the visitor; null = the bottom-right corner
    try { position = JSON.parse(sessionStorage.getItem(POSITION_KEY)); } catch { /* none kept */ }

    function savePosition() {
        try {
            if (position) sessionStorage.setItem(POSITION_KEY, JSON.stringify(position));
            else sessionStorage.removeItem(POSITION_KEY);
        } catch { /* not kept */ }
    }

    // The chosen spot, moved inside the window if the panel (or the window) no longer fits there
    function place() {
        if (!position || sheet.matches || panel.hidden) {
            panel.style.left = panel.style.top = panel.style.right = panel.style.bottom = '';
            return;
        }
        const { width, height } = panel.getBoundingClientRect();
        const left = Math.max(0, Math.min(position.left, innerWidth - width));
        const top = Math.max(0, Math.min(position.top, innerHeight - height));
        Object.assign(panel.style, { left: `${left}px`, top: `${top}px`, right: 'auto', bottom: 'auto' });
    }

    function moveTo(left, top) {
        position = { left: Math.round(left), top: Math.round(top) };
        place();
        // Kept as shown, so a later move starts from where it is on screen
        const rect = panel.getBoundingClientRect();
        position = { left: Math.round(rect.left), top: Math.round(rect.top) };
        savePosition();
    }

    function resetPosition() {
        position = null;
        savePosition();
        place();
    }

    let drag = null;           // { id, dx, dy, startX, startY, moved }
    header.addEventListener('pointerdown', (e) => {
        if (sheet.matches || e.button !== 0 || e.target.closest('button')) return;
        const rect = panel.getBoundingClientRect();
        drag = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top, startX: e.clientX, startY: e.clientY, moved: false };
        header.setPointerCapture(e.pointerId);
    });
    header.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
        drag.moved = true;
        panel.classList.add('dragging');
        moveTo(e.clientX - drag.dx, e.clientY - drag.dy);
    });
    let dragged = false;       // the click that ends a drag isn't a click on the bar
    const endDrag = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        dragged = drag.moved;
        drag = null;
        panel.classList.remove('dragging');
    };
    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);
    // A click on the folded bar opens it again
    header.addEventListener('click', (e) => {
        if (dragged) {
            dragged = false;
            return;
        }
        if (minimized && !e.target.closest('button')) setMinimized(false);
    });
    header.addEventListener('dblclick', (e) => {
        if (!e.target.closest('button')) resetPosition();
    });
    heading.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 80 : 20;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (e.key === 'Home') {
            e.preventDefault();
            resetPosition();
        } else if ((e.key === 'Enter' || e.key === ' ') && minimized) {
            e.preventDefault();
            setMinimized(false);
        } else if (moves[e.key] && !sheet.matches) {
            e.preventDefault();
            const rect = panel.getBoundingClientRect();
            moveTo(rect.left + moves[e.key][0], rect.top + moves[e.key][1]);
        }
    });
    addEventListener('resize', place);
    sheet.addEventListener('change', place);

    launcher.addEventListener('click', () => (panel.hidden ? open() : close()));
    minimizeButton.addEventListener('click', () => setMinimized(!minimized));
    panel.querySelector('.gordon-close').addEventListener('click', () => { close(); launcher.focus(); });
    panel.querySelector('.gordon-restart').addEventListener('click', () => begin({ fresh: true }));
    panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { close(); launcher.focus(); }
    });
    choiceBox.addEventListener('click', (e) => {
        // A link choice opens its tab as usual, and answers too
        const button = e.target.closest('.gordon-choice');
        if (!button) return;
        const c = choices[Number(button.dataset.i)];
        if (c) send({ choice: c.value }, renderText(c).replace(/<[^>]+>/g, ''));
    });
    inputForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = textBox.value.trim();
        if (!text) return;
        textBox.value = '';
        send({ text }, text);
    });

    // Optimize, started by Gordon, is working (app.js): its progress
    document.addEventListener('optimizer:progress', (e) => {
        if (aiTool !== 'find_optimal') return;
        progress = e.detail;
        renderProgress();
    });
    document.addEventListener('runner:optimizing', (e) => {
        if (!awaitingOptimize && aiTool !== 'optimize') return;
        progress = e.detail;
        renderProgress();
    });

    // Optimize has filled in its answer and is starting the run: show the fields it changed; what it decided is told with
    // the run's result, so until then only "typing" dots
    document.addEventListener('runner:optimized', (e) => {
        if (!awaitingOptimize) return;
        awaitingOptimize = false;
        quietRun = true;
        progress = null;
        renderProgress();
        // A Free visitor's teaser changes only the spend
        (e.detail.kind === 'optimized' ? [el['withdrawal'], el['socialSecurityStartDate']] : [el['withdrawal']]).forEach(reveal);
        enqueue({ ...engine.optimized(e.detail), hold: true });
    });

    // The run Gordon started has finished (app.js) - or Optimize stopped before one: say what it means
    document.addEventListener('runner:result', (e) => {
        if (!awaitingRun) return;
        awaitingRun = false;
        awaitingOptimize = false;
        quietRun = false;
        progress = null;
        renderProgress();
        const facts = digest(e.detail);
        const reply = engine.result(facts);
        enqueue(reply);
        // The results are on the page: once they're explained, Gordon makes room for them
        const mine = session;
        if (facts.ok) playing = playing.then(() => minimizeAfterReading(mine, { fold: !reply.keepOpen }));
    });

    // Plus unlocked after Gordon's results - a code entered on the access page, which another tab broadcasts (paywall.js):
    // Gordon offers to run again with the full Optimizer
    let fullOptimizer = false;
    function noticeUnlock() {
        const was = fullOptimizer;
        fullOptimizer = Paywall.can('optimizer-full');
        if (!was && fullOptimizer && engine && ['results', 'plusOffer', 'plusUnlock'].includes(engine.step)) enqueue(engine.unlocked());
    }

    // Shown to visitors with the gordon feature (Plus and Pro) while the Observe switch is on; both are read again when
    // the tab regains focus or another tab enters a code (paywall.js), so the launcher comes and goes in place
    function sync() {
        const on = !!Paywall.me.gordon && Paywall.can('gordon');
        launcher.hidden = !on;
        renderStatic();
        if (!on) close();
    }

    document.body.append(launcher, panel);
    I18n.ready.then(renderStatic);
    document.addEventListener('i18n:change', renderStatic);
    Paywall.ready.then(() => {
        sync();
        fullOptimizer = Paywall.can('optimizer-full');
    });
    document.addEventListener('paywall:change', () => {
        sync();
        noticeUnlock();
    });

    return { open, close, page, digest };
})();
