// Thomas at his desk (#190; specs/036-play-the-game): the advisor step of Play the game. thomas-script.js decides what
// is asked and what a right answer is; this draws the question, reads the answer, says why a wrong one is wrong, and
// after each right one asks the server whether the plan so far is one the Scenario runner would accept
// (POST /api/run/check, the checks of /api/run itself), so the plan he hands over runs unchanged. A check that can't be
// made (offline, too many in an hour) lets the answer through: the drive's own run checks the plan again.
//
// play.js owns the page's steps and the plan; it starts an interview, is told whenever an answer changes it (to keep the
// place in the tab's session), and is handed the plan to drive or to save. Thomas is scripted: nothing typed is sent
// anywhere to be understood, only the plan's numbers, to be checked.
window.Thomas = (() => {
    const id = (name) => document.getElementById(name);
    const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

    let el = null;
    let options = null;    // { rate, onChange, onDrive, onSave }
    let script = null;
    let base = null;       // an Optimizer file's inputs, when the interview completes one
    let error = null;      // the text under the answer
    let busy = false;
    let checks = 0;        // each check's number: an answer to an older one is dropped

    // --- Words ---

    const dateText = (iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(I18n.language === 'es' ? 'es-US' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    };
    const shown = (value) => (value !== null && typeof value === 'object'
        ? value.date !== undefined ? (value.date ? dateText(value.date) : '') : usd.format(value.money)
        : value);
    const say = (message) => t(message.key, Object.fromEntries(Object.entries(message.values ?? {}).map(([name, value]) => [name, shown(value)])));
    const withCommas = (text) => {
        const clean = String(text).replace(/[^\d-]/g, '');
        const negative = clean.startsWith('-');
        const whole = clean.replace(/-/g, '').replace(/^0+(?=\d)/, '');
        return (negative ? '-' : '') + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    };
    const tabName = (tab) => el.tabs.querySelector(`[data-tab="${tab}"]`)?.textContent.trim() ?? '';
    const offerFor = (feature) => Paywall.me.offers.find((offer) => offer.features.includes(feature))?.tier ?? null;

    // --- Inputs ---

    function make(tag, attributes = {}, ...children) {
        const node = document.createElement(tag);
        Object.entries(attributes).forEach(([name, value]) => {
            if (value === false || value === null || value === undefined) return;
            if (name === 'text') node.textContent = value;
            else node.setAttribute(name, value === true ? '' : value);
        });
        node.append(...children);
        return node;
    }

    // One control for a value of a kind: a date, money (commas as it's typed), a whole age, a number, a name, a choice
    // from a list or a box to tick
    function control(type, name, value, { options: choices = [] } = {}) {
        if (type === 'select') {
            const select = make('select', { name });
            choices.forEach(([option, label]) => select.append(make('option', { value: option, text: t(label) })));
            select.value = value;
            return select;
        }
        if (type === 'check') {
            const box = make('input', { type: 'checkbox', name });
            box.checked = !!value;
            return box;
        }
        if (type === 'date') return make('input', { type: 'date', name, value, min: '1900-01-01', max: '2200-12-31' });
        const input = make('input', {
            type: 'text', name, autocomplete: 'off',
            inputmode: type === 'text' ? null : type === 'money' || type === 'age' ? 'numeric' : 'decimal',
            maxlength: type === 'text' ? 40 : type === 'age' ? 3 : null,
            class: `thomas-${type}`,
        });
        const money = type === 'money' || type === 'signed';
        input.value = money ? withCommas(value ?? '') : value ?? '';
        if (money) input.addEventListener('input', () => { input.value = withCommas(input.value); });
        return input;
    }

    const read = (input) => (input.type === 'checkbox' ? input.checked : input.value.trim());

    function fieldsInput(question) {
        const { fields } = question.input;
        return fields.map((field) => {
            const input = control(field.type, field.name, question.value[field.name]);
            input.setAttribute('aria-describedby', 'thomas-error');
            // A lone field is the answer to what Thomas just said
            if (!field.label) {
                input.setAttribute('aria-labelledby', 'thomas-says');
                return make('div', { class: 'thomas-field' }, input);
            }
            return make('label', { class: 'thomas-field' }, make('span', { text: t(field.label) }), input);
        });
    }

    function choiceInput(question) {
        return [make('div', { class: 'thomas-choices', role: 'group', 'aria-labelledby': 'thomas-says' },
            ...question.input.options.map((option) => make('button', {
                type: 'button', class: 'secondary-button thomas-choice', 'data-choice': option.value,
                'aria-pressed': String(question.value.choice === option.value), text: t(option.label),
            })))];
    }

    // A list the visitor builds: a box per row, a column each, Remove on every row and Add while there's room
    function rowsInput(question) {
        const { input } = question;
        const list = make('div', { class: 'thomas-rows', id: 'thomas-rows' });
        const none = make('p', { class: 'thomas-rows-none', text: t(input.none) });
        const add = make('button', { type: 'button', class: 'secondary-button', id: 'thomas-add', text: t(input.add) });

        const follow = (box) => {
            const row = rowOf(box, input);
            input.columns.forEach((column) => {
                const cell = box.querySelector(`[data-column="${column.name}"]`);
                cell.hidden = column.show ? !column.show(row) : false;
            });
        };
        const refresh = () => {
            const boxes = [...list.children];
            boxes.forEach((box, i) => { box.querySelector('legend').textContent = t('thomas.rows.row', { n: i + 1 }); });
            none.hidden = boxes.length > 0;
            add.hidden = boxes.length >= input.max;
        };
        const append = (row) => {
            const box = make('fieldset', { class: 'thomas-row' }, make('legend'));
            input.columns.forEach((column) => {
                const field = control(column.type, column.name, row[column.name], column);
                box.append(make('label', { class: 'thomas-field', 'data-column': column.name }, make('span', { text: t(column.label) }), field));
                if (column.type === 'select') field.addEventListener('change', () => follow(box));
            });
            const remove = make('button', { type: 'button', class: 'link-button thomas-remove', text: t('thomas.rows.remove') });
            remove.addEventListener('click', () => {
                box.remove();
                refresh();
                add.focus();
            });
            box.append(remove);
            list.append(box);
            follow(box);
            refresh();
            return box;
        };
        question.value.rows.forEach(append);
        add.addEventListener('click', () => append(input.blank(question.plan)).querySelector('input, select').focus());
        refresh();
        return [none, list, add];
    }

    const rowOf = (box, input) => Object.fromEntries(input.columns.map((column) => [column.name, read(box.querySelector(`[name="${column.name}"]`))]));

    // The answer as the form holds it
    function answerNow(question) {
        const { input } = question;
        if (input.type === 'fields') return Object.fromEntries(input.fields.map((field) => [field.name, read(el.inputs.querySelector(`[name="${field.name}"]`))]));
        if (input.type === 'rows') return { rows: [...el.inputs.querySelectorAll('.thomas-row')].map((box) => rowOf(box, input)) };
        return { choice: 'keep' };   // a default that's only stated
    }

    // --- The server's check ---

    // What /api/run would refuse in this plan, as text; null when it would run, or when it can't be asked
    async function refusal(plan, question) {
        // A plan still waiting for its spend (an Optimizer file's) is checked as if it had one
        const whole = plan.runner.monthlySpending === '' ? { ...plan, runner: { ...plan.runner, monthlySpending: '1' } } : plan;
        try {
            const made = await PlanRequest.toRequest(whole, { can: Paywall.can, rate: options.rate });
            if (made.failed) return null;
            const response = await fetch('/api/run/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(made.request) });
            if (response.status !== 400 && response.status !== 403) return null;
            const errors = (await response.json()).errors ?? {};
            const own = (field) => question.names.some((name) => field === name || field.startsWith(`${name}[`) || field.startsWith(`${name}.`));
            const lines = Object.entries(errors).map(([field, messages]) => {
                const text = [].concat(messages).map(I18n.translateServerMessage).join(' ');
                // An answer can upset a field asked earlier: then its name says which
                return own(field) && question.names.length === 1 ? text : t('thomas.check.field', { field: I18n.fieldName(field), message: text });
            });
            return lines.length > 0 ? lines.join(' ') : null;
        } catch {
            return null;
        }
    }

    async function submit(value) {
        if (busy || !script || script.done()) return;
        const question = script.current();
        const wrong = script.check(value);
        if (wrong) {
            error = say(wrong);
            renderError();
            return;
        }
        const mine = ++checks;
        busy = true;
        error = null;
        renderError();
        const refused = await refusal(script.preview(value), question);
        if (mine !== checks) return;
        busy = false;
        if (refused) {
            error = refused;
            renderError();
            return;
        }
        script.answer(value);
        options.onChange();
        render({ focus: true });
    }

    function back() {
        if (busy || !script?.back()) return;
        error = null;
        options.onChange();
        render({ focus: true });
    }

    // --- Drawing ---

    function renderError() {
        el.error.textContent = error ?? (busy ? t('thomas.checking') : '');
        el.error.classList.toggle('checking', !error && busy);
        el.form.setAttribute('aria-busy', String(busy));
        el.next.disabled = busy;
        el.back.disabled = busy;
        el.inputs.querySelectorAll('.thomas-choice').forEach((button) => { button.disabled = busy; });
    }

    function render({ focus = false } = {}) {
        if (!script) return;
        const question = script.current();
        const finished = question.done;
        el.panel.dataset.question = finished ? 'summary' : question.id;
        el.panel.dataset.kind = finished ? 'summary' : question.kind;
        el.tabs.querySelectorAll('[data-tab]').forEach((tab) => {
            if (!finished && tab.dataset.tab === question.tab) tab.setAttribute('aria-current', 'step');
            else tab.removeAttribute('aria-current');
        });

        el.says.textContent = '';
        el.inputs.textContent = '';
        if (finished) {
            el.says.append(make('p', { text: t('thomas.summary.intro') }),
                make('ul', { class: 'thomas-summary', id: 'thomas-summary' }, ...question.summary.map((line) => make('li', { text: say(line) }))));
        } else {
            if (question.first) el.says.append(make('p', { class: 'thomas-hello', text: t(base ? 'thomas.helloFile' : 'thomas.hello') }));
            question.says.forEach((line) => el.says.append(make('p', { text: say(line) })));
            if (question.locked) {
                const tier = offerFor(question.needs);
                if (tier) el.says.append(make('p', { class: 'thomas-locked', text: t('thomas.locked', { tier }) }));
            }
            const { input } = question;
            el.inputs.append(...(input.type === 'fields' ? fieldsInput(question) : input.type === 'choice' ? choiceInput(question)
                : input.type === 'rows' ? rowsInput(question) : []));
            el.inputs.querySelectorAll('.thomas-choice').forEach((button) => button.addEventListener('click', () => submit({ choice: button.dataset.choice })));
        }

        const choosing = !finished && question.input.type === 'choice';
        el.next.hidden = finished || choosing;
        el.drive.hidden = !finished;
        el.save.hidden = !finished;
        el.back.hidden = !finished && question.first;
        el.count.hidden = finished;
        el.count.textContent = finished ? '' : t('thomas.count', { number: question.number, total: question.total });
        el.fills.hidden = finished;
        el.fills.textContent = finished ? ''
            : question.tab === null ? t('thomas.fills.spend')
                : t('thomas.fills', { tab: tabName(question.tab), fields: new Intl.ListFormat(I18n.language, { type: 'conjunction' }).format(fillNames(question)) });
        renderError();
        if (focus) (el.inputs.querySelector('input, select, [aria-pressed="true"], button') ?? (finished ? el.drive : el.next)).focus({ preventScroll: true });
    }

    // The inputs a question fills, by the names the Scenario runner's messages use
    const FILL_NAMES = { phaseAges: ['thomas.label.slowGo', 'thomas.label.laterLife'], phaseAgesChange: ['thomas.label.slowGo', 'thomas.label.laterLife'] };
    const fillNames = (question) => (FILL_NAMES[question.id]?.map((key) => t(key)) ?? question.names.map(I18n.fieldName));

    // --- For play.js ---

    function init(given) {
        options = given;
        el = {
            panel: id('thomas-panel'), tabs: id('thomas-tabs'), says: id('thomas-says'), form: id('thomas-answer'), inputs: id('thomas-inputs'),
            error: id('thomas-error'), fills: id('thomas-fills'), count: id('thomas-count'), back: id('thomas-back'), next: id('thomas-next'),
            drive: id('thomas-drive'), save: id('thomas-save'),
        };
        el.form.addEventListener('submit', (e) => {
            e.preventDefault();
            if (script && !script.done()) submit(answerNow(script.current()));
        });
        el.back.addEventListener('click', back);
        el.drive.addEventListener('click', () => { if (script?.done()) options.onDrive(script.plan()); });
        el.save.addEventListener('click', () => { if (script?.done()) options.onSave(script.plan()); });
    }

    // Starts an interview, or carries one on: base is an Optimizer file's inputs; kept is state() from before
    function start({ base: file = null, kept = null } = {}) {
        base = file;
        checks++;
        busy = false;
        error = null;
        script = ThomasScript.create({
            can: Paywall.can, freeDefaults: Paywall.me.freeDefaults, today: DateFields.today(), base,
            answers: kept?.answers ?? {}, at: kept?.at ?? null,
        });
        render();
    }

    function stop() {
        script = null;
        base = null;
        checks++;
        busy = false;
        error = null;
    }

    const state = () => (script ? { ...script.state(), base } : null);
    // The same interview for a visitor whose tier just changed: the answers kept, each question asked as the tier allows
    const retier = () => { if (script) start({ base, kept: script.state() }); };
    const redraw = () => { error = null; render(); };

    return { init, start, stop, state, retier, redraw, active: () => script !== null };
})();
