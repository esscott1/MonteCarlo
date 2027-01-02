// Play the game (#190; specs/036-play-the-game): the page play.html. The plan is set at the bank - by uploading a saved
// inputs file, or inside, at the advisor's desk, by answering Thomas (thomas.js) - and then driven on the road, where
// one simulated market of it is seen from the driver's seat (drive.js draws it, trip-player.js plays it, game-trip.js
// works the trip out from the run).
//
// The plan is a saved file's own inputs (inputs-file.js), kept as set up in this tab's session (sessionStorage), with
// the interview's place while one is under way, and nowhere else. Before each run it's limited to what the visitor's tier may change (PlanRequest.limit, as the Scenario
// runner's locked inputs would be), turned into the request the Scenario runner would post (PlanRequest.toRequest) and
// sent to /api/run: the same run, so the same figures. Keeping the plan as uploaded means a code entered in another tab
// unlocks the whole plan in place. A visitor without the game feature gets the preview GameTrip builds.
(() => {
    const FEATURE = 'game';
    const STORE = 'playPlan';
    const MAX_BYTES = 1024 * 1024;   // no inputs file comes near this (saved-inputs.js's limit)
    // Setting the plan up is step 1, at the bank's door or at the advisor's desk; the road is step 2
    const STEP_NUMBER = { bank: 1, advisor: 1, road: 2 };
    const STEP_KEYS = { bank: 'play.step.bank', advisor: 'play.step.advisor', road: 'play.step.road' };
    // Why a file was refused: some other file, a damaged one, or one from a newer version of the site
    const REFUSALS = { notInputs: 'inputs.file.notInputs', damaged: 'inputs.file.damaged', newer: 'inputs.file.newer' };

    // The kinds of input a tier can hold back, in the order the Scenario runner's note names them (saved-inputs.js)
    const KIND_ORDER = ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events', 'annuities', 'annuityCola'];

    const id = (name) => document.getElementById(name);
    const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const money = (value) => usd.format(Math.round(value));
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const listOf = (kinds) => new Intl.ListFormat(I18n.language, { type: 'conjunction' }).format(kinds.map((kind) => t(`inputs.file.kind.${kind}`)));

    let el = {};
    let step = 'bank';
    let plan = null;        // { inputs, name, oldChanges, how }: the plan as set up; how: 'file' or 'thomas'
    let pending = null;     // { name, oldChanges }: the Optimizer file an interview is completing
    let driven = null;      // the plan as run: within the visitor's tier
    let locked = [];        // the kinds of input the tier set back to their Free values
    let refusal = null;     // { kind: 'notInputs' | 'damaged' | 'newer', name }: the last file refused
    let running = null;     // { kind: 'working' } | { kind: 'failed', why } | { kind: 'errors', errors } | null
    let runs = 0;           // each run's number: an answer to an older one is dropped
    let view = null;        // the run's results, in the shape GameTrip reads
    let market = 'p50';
    let trip = null;
    let preview = false;
    let player = null;
    let ready = false;

    // --- The plan, kept for the tab's session ---

    function keep() {
        try {
            const interview = Thomas.active() ? { ...Thomas.state(), file: pending } : null;
            if (plan || interview) sessionStorage.setItem(STORE, JSON.stringify({ version: 2, plan, interview }));
            else sessionStorage.removeItem(STORE);
        } catch { /* a browser without session storage plays without it */ }
    }

    // { plan } to drive, { interview } to carry on, or neither
    function restore() {
        try {
            const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null');
            if (saved?.version !== 2) return {};
            if (saved.plan && PlanRequest.complete(saved.plan.inputs)) {
                const { inputs, name, oldChanges, how } = saved.plan;
                return { plan: { inputs, name: String(name ?? ''), oldChanges: !!oldChanges, how: how === 'thomas' ? 'thomas' : 'file' } };
            }
            return saved.interview && typeof saved.interview.answers === 'object' ? { interview: saved.interview } : {};
        } catch {
            return {};
        }
    }

    // --- Words ---

    function noteText() {
        const parts = [];
        if (refusal) {
            parts.push(t(REFUSALS[refusal.kind], { file: refusal.name }));
        } else if (step === 'advisor' && pending) {
            parts.push(t('play.file.optimizer', { file: pending.name }));
            if (pending.oldChanges) parts.push(t('inputs.file.oldChanges'));
        } else if (plan && step !== 'advisor') {
            if (plan.how === 'thomas' && !plan.name) {
                parts.push(t('play.plan.thomas'));
            } else {
                parts.push(t('inputs.file.loaded', { file: plan.name }));
                if (locked.length > 0) parts.push(t('inputs.file.locked', { list: listOf(locked) }));
                if (plan.oldChanges) parts.push(t('inputs.file.oldChanges'));
            }
        }
        if (running?.kind === 'working') parts.push(t('play.run.working'));
        if (running?.kind === 'failed') parts.push(t(running.why === 'rate' ? 'play.run.rate' : 'play.run.failed'));
        if (running?.kind === 'errors') {
            const list = Object.entries(running.errors)
                .map(([field, messages]) => `${I18n.fieldName(field)}: ${[].concat(messages).map(I18n.translateServerMessage).join(' ')}`);
            parts.push(t('play.run.errors', { list: list.join(' ') }));
        }
        return parts.join(' ');
    }

    function renderWords() {
        el.main.dataset.step = step;
        el.bank.hidden = step !== 'bank';
        el.advisor.hidden = step !== 'advisor';
        el.road.hidden = step !== 'road';
        el.step.textContent = t(STEP_KEYS[step], { step: STEP_NUMBER[step], steps: 2 });
        el.note.textContent = noteText();
        el.note.classList.toggle('refused', !!refusal || running?.kind === 'failed' || running?.kind === 'errors');
        el.retry.hidden = running?.kind !== 'failed';
        el.upload.disabled = running?.kind === 'working';
        el.goInside.disabled = running?.kind === 'working';

        const offer = offerTier();
        el.previewNote.hidden = Paywall.can(FEATURE);
        el.previewNote.textContent = Paywall.can(FEATURE) ? ''
            : offer ? t('play.preview.note', { years: GameTrip.PREVIEW_YEARS, tier: offer })
                : t('play.preview.noteFree', { years: GameTrip.PREVIEW_YEARS });
    }

    const offerTier = () => Paywall.me.offers.find((offer) => offer.features.includes(FEATURE))?.tier ?? null;

    function goTo(next) {
        const moved = step !== next;
        step = next;
        if (step !== 'road') player.pause();
        renderWords();
        // The new step's heading takes focus, so a keyboard or screen reader starts there
        if (step === 'advisor' && moved) el.advisorTitle.focus({ preventScroll: true });
        if (step !== 'road') return;
        redraw();
        if (moved) el.roadTitle.focus({ preventScroll: true });
    }

    // --- Inside: Thomas asks for the plan ---

    // Starts an interview (for an Optimizer file: `file` with its inputs) or carries on the one kept
    function meetThomas({ file = null, kept = null } = {}) {
        runs++;
        plan = null;
        driven = null;
        locked = [];
        refusal = null;
        running = null;
        view = null;
        pending = file ? { name: file.name, oldChanges: file.oldChanges } : kept?.file ?? null;
        PlayScenes.advisor(el.advisorScene);
        Thomas.start({ base: file?.inputs ?? kept?.base ?? null, kept });
        keep();
        setTrip({ restart: true });
        goTo('advisor');
    }

    // The walk from the car to the door, then the desk; no walk with reduced motion
    function goInside() {
        if (reducedMotion()) {
            meetThomas();
            return;
        }
        const walker = el.bankScene.querySelector('.play-walker');
        const arrive = () => {
            el.bankScene.classList.remove('going-inside');
            if (step === 'bank') meetThomas();
        };
        if (!walker) {
            arrive();
            return;
        }
        walker.addEventListener('animationend', arrive, { once: true });
        el.bankScene.classList.add('going-inside');
    }

    // Thomas's plan, ready to drive: within the visitor's tier as he built it
    function driveThomasPlan(inputs) {
        plan = { inputs, name: pending?.name ?? '', oldChanges: !!pending?.oldChanges, how: 'thomas' };
        pending = null;
        Thomas.stop();
        keep();
        run();
    }

    // --- The bank: a saved inputs file ---

    async function take(chosen) {
        await Paywall.ready;
        let content = null;
        if (chosen.size <= MAX_BYTES) {
            try {
                content = await chosen.text();
            } catch { /* a file that can't be read isn't an inputs file */ }
        }
        const { file, error } = content === null ? { error: 'notInputs' } : InputsFile.parse(content);
        if (error) {
            refusal = { kind: error, name: chosen.name };
            running = null;
            renderWords();
            return;
        }
        if (!PlanRequest.complete(file.inputs)) {
            // A file the Spending Optimizer saved has no monthly spend or Social Security claim: Thomas asks for those
            meetThomas({ file: { inputs: file.inputs, name: chosen.name, oldChanges: !!file.oldChanges } });
            return;
        }
        // A file replaces whatever Thomas had been told
        Thomas.stop();
        pending = null;
        refusal = null;
        plan = { inputs: file.inputs, name: chosen.name, oldChanges: !!file.oldChanges, how: 'file' };
        keep();
        await run();
    }

    // Today's rate for an annuity whose payment follows it (the Scenario runner's own lookup)
    async function rate({ age, sex, wait }) {
        try {
            const response = await fetch(`/api/spia-rate?age=${encodeURIComponent(age)}&sex=${encodeURIComponent(sex)}&wait=${encodeURIComponent(wait)}`);
            return response.ok ? await response.json() : null;
        } catch {
            return null;
        }
    }

    // The plan through the markets: the Scenario runner's own run of it
    async function run() {
        if (!plan) return;
        const mine = ++runs;
        running = { kind: 'working' };
        const limited = PlanRequest.limit(plan.inputs, { can: Paywall.can, freeDefaults: Paywall.me.freeDefaults });
        locked = KIND_ORDER.filter((kind) => limited.changed.includes(kind));
        renderWords();

        let outcome;
        try {
            const made = await PlanRequest.toRequest(limited.inputs, { can: Paywall.can, rate });
            if (made.failed) {
                outcome = { kind: 'failed', why: made.failed };
            } else {
                const response = await fetch('/api/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(made.request),
                });
                if (response.ok) {
                    const data = await response.json();
                    outcome = { kind: 'results', parameters: data.parameters, output: data.output, request: made.request, phaseAges: made.phaseAges };
                } else if (response.status === 400 || response.status === 403) {
                    outcome = { kind: 'errors', errors: (await response.json()).errors ?? {} };
                } else {
                    outcome = { kind: 'failed', why: 'request' };
                }
            }
        } catch {
            outcome = { kind: 'failed', why: 'request' };
        }
        if (mine !== runs) return;

        if (outcome.kind !== 'results') {
            running = outcome;
            view = null;
            setTrip({ restart: true });
            goTo('bank');
            return;
        }
        running = null;
        view = outcome;
        driven = limited.inputs;
        market = 'p50';
        setTrip({ restart: true });
        goTo('road');
        document.dispatchEvent(new CustomEvent('play:plan', { detail: { how: plan.how } }));
    }

    // --- The road ---

    // The asset classes the plan holds (the preview's blank returns signs)
    function heldClasses() {
        const mix = view?.parameters?.assetMix;
        return [['stocks', mix?.stockWeight], ['bonds', mix?.bondWeight], ['cash', mix?.cashWeight]]
            .filter(([, weight]) => !mix || weight > 0).map(([name]) => name);
    }

    const shape = () => ({ preview, classes: heldClasses(), lastMarker: trip ? player.lastMarker() : 0, endPosition: trip ? player.endPosition() : 0 });

    // A new trip from the run: for a new plan, another market or a change of tier
    function setTrip({ restart }) {
        preview = !Paywall.can(FEATURE);
        if (preview) market = 'p50';
        trip = view ? GameTrip.build(view, market, { preview }) : null;
        player.setTrip(trip, { restart });
        if (trip) document.dispatchEvent(new CustomEvent('play:trip', { detail: trip }));
    }

    // The scene drawn again for the trip, the window's width or the language, then everything that follows the position
    function redraw() {
        if (step !== 'road') return;
        Drive.setTrip(trip, shape());
        update();
    }

    function endingText() {
        const ending = trip.ending;
        if (ending.kind === 'finish') return t('game.finish', { year: ending.year, age: ending.age, amount: money(ending.balance) });
        if (ending.kind === 'arrived') {
            return t(ending.shortYears === 1 ? 'game.arrived.one' : 'game.arrived', {
                year: ending.year, age: ending.age, amount: money(ending.balance), count: ending.shortYears,
            });
        }
        if (ending.kind === 'wall') return t('game.wall', { year: ending.year, age: ending.age });
        return t('play.preview.end', { years: GameTrip.PREVIEW_YEARS });
    }

    function renderEnding() {
        const show = player.atEnd();
        el.ending.hidden = !show;
        if (!show) return;
        const kind = trip.ending.kind;
        const key = `${kind}:${I18n.language}:${trip.market}:${offerTier()}`;
        if (el.ending.dataset.for === key) return;
        el.ending.dataset.for = key;
        el.ending.dataset.sign = kind === 'preview' ? 'plus' : kind;
        el.ending.dataset.year = String(trip.years[trip.years.length - 1].calendarYear);
        el.endingText.textContent = endingText();
        const tier = kind === 'preview' ? offerTier() : null;
        if (tier) {
            const link = document.createElement('a');
            link.id = 'road-unlock';
            link.href = Paywall.subscribeHref(tier);
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = t('game.plus', { tier });
            el.endingText.append(' ', link);
        }
        el.endingHint.hidden = preview;
        el.openRunner.href = `index.html#${ScenarioLink.encode(view.request, view.phaseAges)}`;
    }

    // The next phase or event after the year the car is in, and how far off it is
    function aheadText(index) {
        for (let i = index + 1; i < trip.years.length; i++) {
            const year = trip.years[i];
            if (year.signs.length === 0) continue;
            const count = i - index;
            return t(count === 1 ? 'play.ahead.one' : 'play.ahead', { name: year.signs.map(Drive.signName).join(', '), age: year.age, count });
        }
        return '';
    }

    function statusText(year) {
        const parts = [t(year.rough ? 'game.status.short' : 'game.status', {
            year: year.calendarYear, age: year.age, spent: money(year.monthlySpent), desired: money(year.monthlyDesired),
        })];
        if (year.charge !== null) parts.push(`${t('game.charge', { percent: Math.round(year.charge * 100) })}.`);
        if (year.returns) {
            parts.push(Object.entries(year.returns).map(([name, value]) => t(`game.returns.${name}`, { value: Drive.percent(value) })).join(', ') + '.');
        }
        if (year.signs.length > 0) parts.push(year.signs.map(Drive.signName).join(', ') + '.');
        if (player.atEnd()) parts.push(endingText());
        return parts.join(' ');
    }

    // Everything that follows the car's position: the scene, the gauges, the buttons and the words
    function update() {
        if (step !== 'road') return;
        const stepping = reducedMotion();
        const { position, state, speed, dragging } = player;
        el.road.classList.toggle('stepping', stepping);
        el.markets.querySelectorAll('[data-market]').forEach((button) => {
            const chosen = button.dataset.market === market;
            button.setAttribute('aria-checked', String(chosen));
            button.tabIndex = chosen ? 0 : -1;
        });
        el.play.hidden = stepping;
        el.speed.hidden = stepping;
        el.previous.hidden = !stepping;
        el.next.hidden = !stepping;
        el.play.disabled = trip === null;
        el.previous.disabled = trip === null || position <= 0;
        el.next.disabled = trip === null || player.atEnd();
        el.play.textContent = state === 'driving' ? t('game.pause') : trip && player.atEnd() ? t('game.replay') : t('game.play');
        el.speed.textContent = t('game.speed', { times: speed });
        el.speed.dataset.speed = String(speed);
        el.progress.disabled = trip === null;
        el.progress.max = String(trip ? player.endPosition() : 1);
        if (!dragging || !trip) el.progress.value = String(trip ? position : 0);
        el.scene.dataset.market = market;

        const index = trip ? player.shownIndex() : 0;
        Drive.render({ position, state, index, atEnd: player.atEnd() });
        if (!trip) {
            el.ending.hidden = true;
            el.roadNote.textContent = '';
            el.ahead.textContent = '';
            el.status.textContent = '';
            el.progress.removeAttribute('aria-valuetext');
            return;
        }
        const year = trip.years[index];
        el.roadNote.textContent = preview
            ? t('game.notePreview', { years: GameTrip.PREVIEW_YEARS })
            : t('game.note', { runs: view.output.result.runs.length });
        el.progress.setAttribute('aria-valuetext', t('game.progress.value', { year: year.calendarYear, age: year.age }));
        renderEnding();
        const ahead = aheadText(index);
        if (el.ahead.textContent !== ahead) el.ahead.textContent = ahead;
        const status = statusText(year);
        if (el.status.textContent !== status) el.status.textContent = status;
    }

    function chooseMarket(button, focus) {
        if (button.disabled || !view) return;
        market = button.dataset.market;
        setTrip({ restart: true });
        redraw();
        if (focus) button.focus();
        player.play();
    }

    // --- The ending's buttons ---

    function driveAgain() {
        player.jump(false);
        player.play();
        (reducedMotion() ? el.next : el.play).focus();
    }

    // The plan as driven, as a file the Scenario runner opens
    const savePlan = () => { if (driven) saveInputs(driven); };

    function saveInputs(inputs) {
        const day = DateFields.today();
        const url = URL.createObjectURL(new Blob([InputsFile.build('runner', day, inputs)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = InputsFile.fileName('runner', day);
        link.click();
        // Once the download has the file
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }

    function newPlan() {
        runs++;
        plan = null;
        pending = null;
        driven = null;
        locked = [];
        refusal = null;
        running = null;
        view = null;
        Thomas.stop();
        keep();
        setTrip({ restart: true });
        goTo('bank');
        el.goInside.focus();
    }

    // --- Set-up ---

    function init() {
        el = {
            main: id('play'), step: id('play-step'), note: id('play-note'), bank: id('play-bank'), bankScene: id('bank-scene'),
            upload: id('play-upload'), goInside: id('play-go-inside'), advisor: id('play-advisor'), advisorTitle: id('play-advisor-title'),
            advisorScene: id('advisor-scene'), thomasUpload: id('thomas-upload'), file: id('play-file'), retry: id('play-retry'), previewNote: id('play-preview-note'),
            road: id('play-road'), roadTitle: id('play-road-title'), markets: id('road-markets'), roadNote: id('road-note'),
            scene: id('road-scene'), ending: id('road-ending'), endingText: id('road-ending-text'), endingHint: id('road-ending-hint'),
            again: id('road-again'), save: id('road-save'), openRunner: id('road-open-runner'), newPlan: id('road-new-plan'),
            progress: id('road-progress'), previous: id('road-previous'), play: id('road-play'), next: id('road-next'),
            speed: id('road-speed'), ahead: id('road-ahead'), status: id('road-status'),
        };
        player = TripPlayer.create({ onChange: update });
        Drive.init({ formatMoney: money });

        Thomas.init({ rate, onChange: keep, onDrive: driveThomasPlan, onSave: saveInputs });
        el.upload.addEventListener('click', () => el.file.click());
        el.thomasUpload.addEventListener('click', () => el.file.click());
        el.goInside.addEventListener('click', goInside);
        el.file.addEventListener('change', () => {
            const [chosen] = el.file.files;
            el.file.value = '';   // the same file can be chosen again
            if (chosen) take(chosen);
        });
        el.retry.addEventListener('click', run);

        const marketButtons = [...el.markets.querySelectorAll('[data-market]')];
        marketButtons.forEach((button) => {
            button.addEventListener('click', () => chooseMarket(button, false));
            button.addEventListener('keydown', (e) => {
                const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                if (!move) return;
                e.preventDefault();
                const open = marketButtons.filter((each) => !each.disabled);
                const next = open[(open.indexOf(button) + move + open.length) % open.length];
                if (next && next !== button) chooseMarket(next, true);
            });
        });

        el.play.addEventListener('click', () => (player.state === 'driving' ? player.pause() : player.play()));
        el.speed.addEventListener('click', () => player.nextSpeed());
        el.previous.addEventListener('click', () => player.step(-1));
        el.next.addEventListener('click', () => player.step(1));
        player.attachProgress(el.progress);
        el.again.addEventListener('click', driveAgain);
        el.save.addEventListener('click', savePlan);
        el.newPlan.addEventListener('click', newPlan);

        // A code entered (or given up) in another tab: the same plan, run again as the new tier may run it
        document.addEventListener('paywall:change', () => {
            if (!ready) return;
            if (plan) {
                run();
                return;
            }
            // With Thomas: the same answers, each default asked or stated as the new tier allows
            if (Thomas.active()) {
                Thomas.retier();
                keep();
            }
            renderWords();
        });
        document.addEventListener('i18n:change', () => {
            if (!ready) return;
            PlayScenes.bank(el.bankScene);
            if (step === 'advisor') PlayScenes.advisor(el.advisorScene);
            Thomas.redraw();
            renderWords();
            delete el.ending.dataset.for;
            redraw();
            player.keepRunning();
        });
        window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
            if (player.state === 'driving') player.pause();
            update();
        });
        // A tab in the background, or a scene with no width, waits; a new width is drawn for
        document.addEventListener('visibilitychange', () => { if (document.hidden) player.pause(); });
        new ResizeObserver(() => {
            const width = el.scene.clientWidth;
            if (width === 0) player.pause();
            else if (width !== Drive.width()) redraw();
        }).observe(el.scene);

        Promise.all([I18n.ready, Paywall.ready]).then(() => {
            ready = true;
            PlayScenes.bank(el.bankScene);
            const kept = restore();
            plan = kept.plan ?? null;
            renderWords();
            if (plan) run();
            else if (kept.interview) meetThomas({ kept: kept.interview });
        });
    }

    init();
})();
