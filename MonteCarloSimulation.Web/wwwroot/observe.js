// Verifies the session token issued by the passphrase flyout on the landing page before
// revealing anything here. A missing/invalid/expired token - including a direct visit to
// this URL, or one forged in DevTools - bounces straight back to the landing page, which
// reopens the passphrase flyout automatically (see menu.js's `observe=denied` handling).
(async function verifyObserveAccess() {
    const token = sessionStorage.getItem('observeToken');
    const denied = () => window.location.replace('/?observe=denied');

    try {
        const response = await fetch('/api/observe-access/verify', {
            headers: token ? { 'X-Observe-Token': token } : {}
        });

        if (response.ok) {
            document.getElementById('observe-content').hidden = false;
            const call = observeCall(token, denied);
            initSections();
            initFeatures(call);
            initGordon(call);
            initVisits(call);
            return;
        }
    } catch {
        // Falls through to the redirect below - a network error is treated the same as denied.
    }

    denied();
})();

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Calls an Observe API with the token. The token lasts 30 minutes, after which a call is a 401 and the page returns to
// the passphrase.
function observeCall(token, denied) {
    return async function call(method, path, body) {
        const response = await fetch(path, {
            method,
            headers: { 'X-Observe-Token': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (response.status === 401) {
            denied();
            return null;
        }
        if (!response.ok) {
            const error = new Error(`HTTP ${response.status}`);
            // A validation problem's messages, to show beside the field
            error.body = await response.json().catch(() => null);
            throw error;
        }
        return response.json();
    };
}

// Each section opens and closes on its own (<details>), and the page remembers which were left open
function initSections() {
    const KEY = 'observeSections';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* storage unavailable: the HTML defaults */ }
    document.querySelectorAll('details.observe-section').forEach((section) => {
        const name = section.dataset.section;
        if (typeof saved[name] === 'boolean') section.open = saved[name];
        section.addEventListener('toggle', () => {
            saved[name] = section.open;
            try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* not remembered */ }
        });
    });
}

// The Features section: the Plus and Pro switches for the whole site, then Enable Gordon (the chat panel on the Scenario
// runner and the Optimizer, for Plus and Pro) (GET/PUT /api/features, with the same token). Each flip saves at once; if saving fails the
// switch goes back.
function initFeatures(call) {
    const list = document.getElementById('features-list');
    const mode = document.getElementById('features-mode');
    const status = document.getElementById('features-status');

    const MODES = {
        FreeOnly: ['Free Only', 'Everyone has the Free version: paid features are greyed, with no badges and no way to upgrade.'],
        PlusAvailable: ['Plus Available', 'Paid features carry Plus badges; a Plus code unlocks them for that visitor\'s session.'],
        ProAvailable: ['Pro Available', 'Paid features carry Pro badges; a Pro code unlocks them for that visitor\'s session.'],
        PlusAndProAvailable: ['Plus and Pro Available', 'Each badge names the cheapest tier with that feature; either code unlocks its tier.'],
    };
    const WHAT = {
        Plus: ['Offered: Plus badges on its features, and the Plus code works.', 'Not offered: no Plus badges, and the Plus code is refused.'],
        Pro: ['Offered: Pro badges where Pro is the cheapest tier on offer, and the Pro code works.', 'Not offered: no Pro badges, and the Pro code is refused.'],
    };

    const GORDON = [
        'On: Plus and Pro visitors see Gordon on the Scenario runner and the Optimizer (the AI conversation, or the guided setup while the AI is off: see the Gordon section).',
        'Off: no Gordon anywhere.',
    ];

    const when = (iso) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const changedLine = (changedAt) => (changedAt ? `Last changed ${escapeHtml(when(changedAt))}` : 'Default (never switched here)');

    // Each switch's data-tier is the last part of its PUT path: plus, pro or gordon
    function render(view) {
        const [name, description] = MODES[view.mode] ?? [view.mode, ''];
        mode.innerHTML = `Site mode: <strong>${escapeHtml(name)}</strong>. ${escapeHtml(description)}`;
        list.innerHTML = view.tiers.map((tier) => {
            const [on, off] = WHAT[tier.tier] ?? ['', ''];
            return `
                <div class="feature-switch ${tier.tier.toLowerCase()}">
                    <label class="feature-switch-label">
                        <input type="checkbox" role="switch" data-tier="${escapeHtml(tier.tier.toLowerCase())}"${tier.on ? ' checked' : ''}>
                        <span class="feature-switch-track" aria-hidden="true"></span>
                        <span><strong>${escapeHtml(tier.tier)} available</strong> &middot; ${escapeHtml(tier.priceLabel)}</span>
                    </label>
                    <p class="feature-meta">${escapeHtml(tier.on ? on : off)}</p>
                    <p class="feature-meta">Includes: ${tier.features.map(escapeHtml).join(', ')}</p>
                    <p class="feature-meta">${changedLine(tier.changedAt)}</p>
                </div>`;
        }).join('') + `
                <div class="feature-switch gordon">
                    <label class="feature-switch-label">
                        <input type="checkbox" role="switch" data-tier="gordon"${view.gordon.on ? ' checked' : ''}>
                        <span class="feature-switch-track" aria-hidden="true"></span>
                        <span><strong>Enable Gordon</strong> &middot; Plus and Pro</span>
                    </label>
                    <p class="feature-meta">${escapeHtml(view.gordon.on ? GORDON[0] : GORDON[1])}</p>
                    <p class="feature-meta">${changedLine(view.gordon.changedAt)}</p>
                </div>`;
    }

    list.addEventListener('change', async (e) => {
        const input = e.target.closest('input[role="switch"]');
        if (!input) return;
        input.disabled = true;
        status.textContent = 'Saving…';
        try {
            const view = await call('PUT', `/api/features/${input.dataset.tier}`, { on: input.checked });
            if (!view) return;
            render(view);
            status.textContent = input.dataset.tier === 'gordon'
                ? `Saved: Gordon is now ${view.gordon.on ? 'on' : 'off'}.`
                : `Saved: the site is now ${MODES[view.mode]?.[0] ?? view.mode}.`;
        } catch (err) {
            input.checked = !input.checked;
            input.disabled = false;
            status.textContent = `Couldn't save (${err.message}); the switch is back where it was.`;
        }
    });

    call('GET', '/api/features')
        .then((view) => { if (view) render(view); })
        .catch((err) => { status.textContent = `Couldn't load the switches (${err.message}).`; });
}

// The Gordon section: the AI switch (PUT /api/features/gordon-ai), the five limits (GET/PUT /api/gordon/settings: each a
// whole number within its range, saved or reset on its own) and the questions and tokens used each day
function initGordon(call) {
    const aiSwitch = document.getElementById('gordon-ai-switch');
    const settingsBox = document.getElementById('gordon-settings');
    const usageBox = document.getElementById('gordon-usage');
    const status = document.getElementById('gordon-status');

    const LABELS = {
        questionsPerHour: ['Questions per visitor per hour', 'In any rolling hour; more are refused with the time they can ask again.'],
        maxMessageChars: ['Longest message (characters)', 'A longer message is refused before it reaches the AI.'],
        maxRunsPerQuestion: ['Most runs per question', 'Scenario runs, Optimize and Find optimal that one question may start.'],
        maxReplyTokens: ['Longest reply (output tokens)', 'Each of Gordon\'s replies stops at this length.'],
        maxTokensPerQuestion: ['Most tokens per question', 'Input, output and cache reads across all of a question\'s calls; older conversation is dropped to fit.'],
    };
    const AI = [
        'On: Plus and Pro visitors talk with the AI Gordon.',
        'Off: Plus and Pro visitors get the guided setup on the Scenario runner, and a note on the Optimizer.',
    ];
    const number = (value) => Number(value).toLocaleString('en-US');
    const when = (iso) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

    function renderSwitch(gordonAi) {
        aiSwitch.innerHTML = `
            <div class="feature-switch gordon">
                <label class="feature-switch-label">
                    <input type="checkbox" role="switch" data-switch="gordon-ai"${gordonAi.on ? ' checked' : ''}>
                    <span class="feature-switch-track" aria-hidden="true"></span>
                    <span><strong>AI conversation</strong> &middot; Plus and Pro</span>
                </label>
                <p class="feature-meta">${escapeHtml(gordonAi.on ? AI[0] : AI[1])}</p>
                <p class="feature-meta">${gordonAi.changedAt ? `Last changed ${escapeHtml(when(gordonAi.changedAt))}` : 'Default (never switched here)'}</p>
            </div>`;
    }

    function renderSettings(settings) {
        settingsBox.innerHTML = settings.map((s) => {
            const [label, hint] = LABELS[s.name] ?? [s.name, ''];
            return `
                <form class="gordon-setting" data-name="${escapeHtml(s.name)}" novalidate>
                    <label>
                        <span class="gordon-setting-label">${escapeHtml(label)}</span>
                        <input type="number" name="value" value="${s.value}" min="${s.min}" max="${s.max}" step="1" required>
                    </label>
                    <button type="submit">Save</button>
                    <button type="button" class="secondary-button gordon-reset"${s.value === s.default && !s.changedAt ? ' disabled' : ''}>Reset to ${escapeHtml(number(s.default))}</button>
                    <p class="feature-meta">${escapeHtml(hint)} From ${escapeHtml(number(s.min))} to ${escapeHtml(number(s.max))}. ${s.changedAt ? `Changed ${escapeHtml(when(s.changedAt))}.` : 'Default.'}</p>
                    <p class="gordon-setting-error" role="alert"></p>
                </form>`;
        }).join('');
    }

    // Today, then the last 30 days, newest first
    function renderUsage(usage) {
        const row = (d, label) => `<tr><th scope="row">${escapeHtml(label ?? d.date)}</th><td>${number(d.questions)}</td><td>${number(d.inputTokens)}</td><td>${number(d.outputTokens)}</td><td>${number(d.cacheReadTokens)}</td></tr>`;
        const days = [...usage.days].reverse().filter((d) => d.date !== usage.today.date);
        usageBox.innerHTML = `
            <div class="table-scroll">
                <table class="run-table gordon-usage">
                    <thead><tr><th scope="col">Day</th><th scope="col">Questions</th><th scope="col">Input tokens</th><th scope="col">Output tokens</th><th scope="col">Cache reads</th></tr></thead>
                    <tbody>${row(usage.today, `Today (${usage.today.date})`)}${days.map((d) => row(d)).join('')}</tbody>
                </table>
            </div>`;
    }

    function render(view) {
        renderSettings(view.settings);
        renderUsage(view.usage);
    }

    async function save(form, body) {
        const error = form.querySelector('.gordon-setting-error');
        error.textContent = '';
        form.querySelectorAll('button, input').forEach((c) => { c.disabled = true; });
        status.textContent = 'Saving…';
        try {
            const view = await call('PUT', `/api/gordon/settings/${form.dataset.name}`, body);
            if (!view) return;
            render(view);
            const saved = view.settings.find((s) => s.name === form.dataset.name);
            status.textContent = `Saved: ${LABELS[form.dataset.name]?.[0] ?? form.dataset.name} is now ${number(saved.value)}.`;
        } catch (err) {
            form.querySelectorAll('button, input').forEach((c) => { c.disabled = false; });
            error.textContent = err.body?.errors?.value?.[0] ?? `Couldn't save (${err.message}).`;
            status.textContent = '';
        }
    }

    settingsBox.addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.target.closest('.gordon-setting');
        const raw = form.elements['value'].value.trim();
        // Sent as typed, so the server's range message answers anything that isn't a whole number in range
        save(form, { value: raw === '' || Number.isNaN(Number(raw)) ? raw : Number(raw) });
    });
    settingsBox.addEventListener('click', (e) => {
        const reset = e.target.closest('.gordon-reset');
        if (reset) save(reset.closest('.gordon-setting'), { reset: true });
    });

    aiSwitch.addEventListener('change', async (e) => {
        const input = e.target.closest('input[data-switch="gordon-ai"]');
        if (!input) return;
        input.disabled = true;
        status.textContent = 'Saving…';
        try {
            const view = await call('PUT', '/api/features/gordon-ai', { on: input.checked });
            if (!view) return;
            renderSwitch(view.gordonAi);
            status.textContent = `Saved: the AI conversation is now ${view.gordonAi.on ? 'on' : 'off'}.`;
        } catch (err) {
            input.checked = !input.checked;
            input.disabled = false;
            status.textContent = `Couldn't save (${err.message}); the switch is back where it was.`;
        }
    });

    call('GET', '/api/features')
        .then((view) => { if (view) renderSwitch(view.gordonAi); })
        .catch((err) => { status.textContent = `Couldn't load the AI switch (${err.message}).`; });
    call('GET', '/api/gordon/settings')
        .then((view) => { if (view) render(view); })
        .catch((err) => { status.textContent = `Couldn't load Gordon's limits (${err.message}).`; });
}

// The Visits section (GET /api/visits): a bar a day for the last 7, 30 or 90 days, each range's total on its button, and
// the average a day over the last 30. Days are the server's (Mountain time), sent as yyyy-mm-dd and shown as is.
function initVisits(call) {
    const ranges = document.getElementById('visits-ranges');
    const chart = document.getElementById('visits-chart');
    const average = document.getElementById('visits-average');
    const status = document.getElementById('visits-status');
    const RANGE_KEY = 'observeVisitsRange';
    const RANGES = [7, 30, 90];
    const MARGIN = { top: 12, right: 8, bottom: 26, left: 36 };

    let range = 30;
    try { range = RANGES.find((n) => n === Number(localStorage.getItem(RANGE_KEY))) ?? 30; } catch { /* the default */ }
    let view = null;

    const asDate = (iso) => new Date(`${iso}T00:00:00Z`);
    const day = (iso, options) => asDate(iso).toLocaleDateString([], { timeZone: 'UTC', ...options });
    const count = (n) => n.toLocaleString();
    const plural = (n, word) => `${count(n)} ${word}${n === 1 ? '' : 's'}`;
    const totalFor = (n) => ({ 7: view.last7, 30: view.last30, 90: view.last90 }[n]);

    // A round step for the gridlines: whole visits, about four lines
    function niceStep(highest) {
        const rough = Math.max(1, highest / 4);
        const power = 10 ** Math.floor(Math.log10(rough));
        return [1, 2, 5, 10].map((m) => m * power).find((step) => step >= rough);
    }

    // A bar anchored on the baseline with its top corners rounded
    function bar(x, y, w, base) {
        const r = Math.min(4, w / 2, base - y);
        return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
    }

    function renderRanges() {
        ranges.innerHTML = RANGES.map((n) => `
            <button type="button" role="radio" class="visits-range" data-range="${n}" aria-checked="${n === range}" tabindex="${n === range ? 0 : -1}">
                ${n} days <span class="visits-range-total">${count(totalFor(n))}</span>
            </button>`).join('');
    }

    function renderChart() {
        const days = view.days.slice(-range);
        const width = Math.max(260, chart.clientWidth);
        const height = width < 500 ? 200 : 240;
        const plotWidth = width - MARGIN.left - MARGIN.right;
        const plotHeight = height - MARGIN.top - MARGIN.bottom;
        const base = MARGIN.top + plotHeight;

        const highest = Math.max(1, ...days.map((d) => d.visits));
        const step = niceStep(highest);
        const top = Math.ceil(highest / step) * step;
        const y = (value) => base - (value / top) * plotHeight;

        const slot = plotWidth / days.length;
        const gap = Math.min(2, slot * 0.25);
        const x = (i) => MARGIN.left + i * slot + gap / 2;
        const middle = (i) => x(i) + (slot - gap) / 2;

        let grid = '';
        for (let value = 0; value <= top; value += step) {
            grid += `<line class="chart-grid" x1="${MARGIN.left}" x2="${width - MARGIN.right}" y1="${y(value)}" y2="${y(value)}"/>`
                + `<text class="chart-label" x="${MARGIN.left - 6}" y="${y(value)}" text-anchor="end" dominant-baseline="middle">${count(value)}</text>`;
        }

        // Date labels counted back from today, every 1, 2, 7 or 14 days so they don't collide; today's is right-aligned
        // when centring it would run past the edge
        const labelEvery = [1, 2, 7, 14, 30].find((n) => n * slot >= 52) ?? 30;
        let labels = '';
        days.forEach((d, i) => {
            if ((days.length - 1 - i) % labelEvery !== 0) return;
            const atEdge = i === days.length - 1 && middle(i) + 22 > width;
            labels += `<line class="chart-tick" x1="${middle(i)}" x2="${middle(i)}" y1="${base}" y2="${base + 4}"/>`
                + `<text class="chart-label" x="${atEdge ? width : middle(i)}" y="${height - 6}" text-anchor="${atEdge ? 'end' : 'middle'}">`
                + `${escapeHtml(day(d.date, { month: 'short', day: 'numeric' }))}</text>`;
        });

        // Today's bar is lighter: the day isn't over
        const bars = days.map((d, i) => d.visits > 0
            ? `<path class="visits-bar${d.date === view.today ? ' today' : ''}" data-i="${i}" d="${bar(x(i), y(d.visits), slot - gap, base)}"/>`
            : '').join('');
        // Each day's hit area is its whole column, so a short bar (or a day with none) is easy to point at
        const hits = days.map((d, i) =>
            `<rect class="visits-hit" data-i="${i}" x="${MARGIN.left + i * slot}" y="${MARGIN.top}" width="${slot}" height="${plotHeight}"/>`).join('');

        const label = `Visits per day, ${day(days[0].date, { month: 'short', day: 'numeric' })} to `
            + `${day(view.today, { month: 'short', day: 'numeric' })}: ${plural(totalFor(range), 'visit')} in all`;
        chart.innerHTML = `
            <svg class="balance-chart visits-chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeHtml(label)}">
                ${grid}
                <line class="chart-axis" x1="${MARGIN.left}" x2="${width - MARGIN.right}" y1="${base}" y2="${base}"/>
                ${labels}
                ${bars}
                ${hits}
            </svg>
            <div class="chart-tooltip" hidden></div>`;

        // Hover or touch: the day's count, with its bar highlighted
        const svg = chart.querySelector('svg');
        const tooltip = chart.querySelector('.chart-tooltip');
        const clear = () => svg.querySelectorAll('.visits-bar.active').forEach((b) => b.classList.remove('active'));
        const show = (event) => {
            const i = Number(event.target.dataset.i);
            const d = days[i];
            clear();
            svg.querySelector(`.visits-bar[data-i="${i}"]`)?.classList.add('active');
            tooltip.innerHTML = `<strong>${escapeHtml(day(d.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</strong>`
                + `<span>${escapeHtml(plural(d.visits, 'visit'))}${d.date === view.today ? ' so far' : ''}</span>`;
            tooltip.hidden = false;
            const box = svg.getBoundingClientRect();
            const left = (middle(i) / width) * box.width;
            tooltip.style.left = `${Math.min(Math.max(left - tooltip.offsetWidth / 2, 0), box.width - tooltip.offsetWidth)}px`;
        };
        svg.querySelectorAll('.visits-hit').forEach((hit) => {
            hit.addEventListener('pointerenter', show);
            hit.addEventListener('pointerdown', show);
        });
        svg.addEventListener('pointerleave', () => { tooltip.hidden = true; clear(); });
    }

    function renderAverage() {
        const since = view.countingSince;
        const counted = since ? Math.min(30, Math.round((asDate(view.today) - asDate(since)) / 864e5) + 1) : 30;
        average.innerHTML = `Average per day, last 30 days: <strong>${escapeHtml(view.averageDaily30.toLocaleString([], { maximumFractionDigits: 1 }))}</strong>`
            + (since && counted < 30
                ? ` <span class="visits-since">(counting since ${escapeHtml(day(since, { month: 'short', day: 'numeric', year: 'numeric' }))}, so over ${plural(counted, 'day')})</span>`
                : '');
    }

    function render() {
        renderRanges();
        renderChart();
        renderAverage();
    }

    function choose(n) {
        range = n;
        try { localStorage.setItem(RANGE_KEY, String(n)); } catch { /* not remembered */ }
        render();
        ranges.querySelector(`[data-range="${n}"]`).focus();
    }

    ranges.addEventListener('click', (e) => {
        const button = e.target.closest('[data-range]');
        if (button && view) choose(Number(button.dataset.range));
    });
    // Arrow keys move between the ranges, as in any radio group
    ranges.addEventListener('keydown', (e) => {
        const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!move || !view) return;
        e.preventDefault();
        choose(RANGES[(RANGES.indexOf(range) + move + RANGES.length) % RANGES.length]);
    });

    // The chart's width follows the section; a closed section has no width, so it's drawn again when opened
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { if (view) renderChart(); }, 150);
    });
    document.getElementById('visits-section').addEventListener('toggle', (e) => { if (e.target.open && view) renderChart(); });

    call('GET', '/api/visits')
        .then((result) => {
            if (!result) return;
            view = result;
            document.getElementById('visits-zone').textContent = view.timeZone === 'America/Denver' ? 'Mountain time' : view.timeZone;
            render();
        })
        .catch((err) => { status.textContent = `Couldn't load the visits (${err.message}).`; });
}
