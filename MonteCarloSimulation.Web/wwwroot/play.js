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
//
// Decisions (pull request C): while driving, a visitor with the game can spend less or more, stop or go back to work,
// start Social Security and buy an annuity. Each is made in the year the car is in and changes the plan from the next
// January 1; POST /api/game/drive replays the same market with them (drive-decisions.js keeps the list; the server's
// GameDecisions knows what each does and which are open in a year), and the trip goes on from where the car is. Years
// before the last decision are only watched again.
(() => {
    const FEATURE = 'game';
    const STORE = 'playPlan';
    const MAX_BYTES = 1024 * 1024;   // no inputs file comes near this (saved-inputs.js's limit)
    // Setting the plan up is step 1, at the bank's door or at the advisor's desk; the road is step 2
    const STEP_NUMBER = { bank: 1, advisor: 1, road: 2 };
    const STEP_KEYS = { bank: 'play.step.bank', advisor: 'play.step.advisor', road: 'play.step.road' };
    // Why a file was refused: some other file, a damaged one, or one from a newer version of the site. Or a planner page
    // sent a plan that didn't arrive.
    const REFUSALS = { notInputs: 'inputs.file.notInputs', damaged: 'inputs.file.damaged', newer: 'inputs.file.newer', launchMissing: 'play.launch.missing' };

    // The kinds of input a tier can hold back, in the order the Scenario runner's note names them (saved-inputs.js)
    // What a saved plan or the Scenario runner can't hold of a trip's decisions (POST /api/game/drive's leftOut)
    const LEFT_OUT = { returnToWork: 'play.leftOut.returnToWork', spendChanges: 'play.leftOut.spendChanges' };

    const KIND_ORDER = ['assetReturns', 'accountSplit', 'rothConversions', 'moneyArriving', 'standardDeduction', 'events', 'annuities', 'annuityCola'];

    const id = (name) => document.getElementById(name);
    const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const money = (value) => usd.format(Math.round(value));
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const listOf = (kinds) => new Intl.ListFormat(I18n.language, { type: 'conjunction' }).format(kinds.map((kind) => t(`inputs.file.kind.${kind}`)));

    let el = {};
    let step = 'bank';
    // { inputs, name, oldChanges, how, from }: the plan as set up. how: 'file', 'thomas' or 'launch' (from a planner page's
    // Play the game); from: that page, 'runner' or 'optimizer', also when Thomas completed it; null for a file
    let plan = null;
    let pending = null;     // { name, oldChanges, from }: the Optimizer inputs an interview is completing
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

    // The decisions made on this trip, and the market replayed with them
    const decisions = DriveDecisions.create();
    let confirmed = [];       // the decisions of the last answer: a replay that fails goes back to them
    let answer = null;        // POST /api/game/drive's last answer: the run, the plan as driven, each year's offers
    let answers = 0;          // counts the answers, so what's drawn from one is drawn once
    let baseRun = null;       // the run of the market being driven, as /api/run gave it
    let drives = 0;           // each replay's number: an answer to an older one is dropped
    let deciding = false;     // a replay is on its way
    let resumeAfter = false;  // the trip was playing when a decision paused it
    let decisionNote = null;  // { key, values }: what the last decision did, or why it wasn't made
    let dials = null;          // the two speedometers' scales for this trip (GameTrip.dials)
    let station = null;       // { year, offer, rate, resume } while the annuity station is open

    const longDate = (iso) => new Intl.DateTimeFormat(I18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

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
                const { inputs, name, oldChanges, how, from } = saved.plan;
                return {
                    plan: {
                        inputs, name: String(name ?? ''), oldChanges: !!oldChanges,
                        how: ['thomas', 'launch'].includes(how) ? how : 'file', from: ['runner', 'optimizer'].includes(from) ? from : null,
                    },
                };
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
            parts.push(pending.from ? t('play.launch.optimizer') : t('play.file.optimizer', { file: pending.name }));
            if (pending.oldChanges) parts.push(t('inputs.file.oldChanges'));
        } else if (plan && step !== 'advisor') {
            if (plan.how === 'thomas' && !plan.name) {
                parts.push(t(plan.from ? 'play.plan.optimizerThomas' : 'play.plan.thomas'));
            } else {
                parts.push(plan.how === 'launch'
                    ? t(plan.from === 'optimizer' ? 'play.plan.optimizer' : 'play.plan.runner')
                    : t('inputs.file.loaded', { file: plan.name }));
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
        el.newPlanAny.hidden = step === 'road' || (!plan && !Thomas.active());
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
        pending = file ? { name: file.name, oldChanges: file.oldChanges, from: file.from ?? null } : kept?.file ?? null;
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
        plan = { inputs, name: pending?.name ?? '', oldChanges: !!pending?.oldChanges, how: 'thomas', from: pending?.from ?? null };
        pending = null;
        Thomas.stop();
        keep();
        run();
    }

    // --- The bank: a saved inputs file ---

    async function take(chosen) {
        const mine = runs;
        await Paywall.ready;
        let content = null;
        if (chosen.size <= MAX_BYTES) {
            try {
                content = await chosen.text();
            } catch { /* a file that can't be read isn't an inputs file */ }
        }
        // Start a new plan, pressed while the file was read, leaves it behind
        if (mine !== runs) return;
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
        plan = { inputs: file.inputs, name: chosen.name, oldChanges: !!file.oldChanges, how: 'file', from: null };
        keep();
        await run();
    }

    // A planner page's Play the game (game-launch.js): its inputs, taken as an uploaded file's would be
    function takeLaunch({ from, file }) {
        if (!PlanRequest.complete(file.inputs)) {
            meetThomas({ file: { inputs: file.inputs, name: '', oldChanges: false, from } });
            return;
        }
        plan = { inputs: file.inputs, name: '', oldChanges: false, how: 'launch', from };
        keep();
        run();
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

    const shape = () => ({
        preview, classes: heldClasses(), lastMarker: trip ? player.lastMarker() : 0, endPosition: trip ? player.endPosition() : 0,
        offers: decidable() ? offersShown() : [], dials,
    });

    // A new trip from the run: for a new plan, another market or a change of tier. Its decisions start empty.
    function setTrip({ restart }) {
        preview = !Paywall.can(FEATURE);
        if (preview) market = 'p50';
        drives++;
        deciding = false;
        resumeAfter = false;
        decisions.clear();
        confirmed = [];
        answer = null;
        decisionNote = null;
        closeStation();
        baseRun = view ? GameTrip.pick(view.output.result.runs, market) : null;
        trip = view ? GameTrip.tripOf(view, baseRun, { preview, market }) : null;
        // The speedometers' scales, kept through every replay of this trip: a decision never moves them
        dials = trip ? GameTrip.dials(trip) : null;
        player.setTrip(trip, { restart });
        if (trip) document.dispatchEvent(new CustomEvent('play:trip', { detail: trip }));
        // What each year offers comes with the market's first replay, which has no decisions
        if (trip && !preview) drive();
    }

    // --- Decisions on the road ---

    // Decisions are for a visitor with the game, once the market's offers are known
    const decidable = () => trip !== null && !preview && answer !== null;

    // The offers the page can act on: the annuity station needs the annuity feature, as the Scenario runner's tab does
    const offersShown = () => answer.offers.map((offer) => (Paywall.can('annuity') ? offer : { ...offer, annuity: null }));

    // The results as the decisions leave them: the plan as driven (its events and last day of work place the signs)
    function drivenView() {
        const as = answer.planAsDriven;
        const job = view.parameters.employment;
        return {
            ...view, request: as,
            parameters: { ...view.parameters, employment: job && as.employment?.endDate ? { ...job, end: as.employment.endDate } : job },
        };
    }

    // The same market replayed with the decisions so far. The car stays where it is: the years up to the last
    // decision's are the same in every replay.
    async function drive() {
        const mine = ++drives;
        const sent = decisions.all();
        deciding = true;
        let outcome = null;
        try {
            const response = await fetch('/api/game/drive', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(DriveDecisions.body(view.request, DriveDecisions.pathOf(baseRun, view.output), sent)),
            });
            if (response.ok) outcome = await response.json();
        } catch { /* said below */ }
        if (mine !== drives) return;
        deciding = false;
        const resume = resumeAfter;
        resumeAfter = false;

        if (!outcome) {
            // The decision is dropped; the trip stays as it was
            decisions.restore(confirmed);
            if (sent.length > 0) decisionNote = { key: 'play.decide.failed', year: trip.years[player.shownIndex()].calendarYear };
            update();
            if (resume) player.resume();
            return;
        }
        const changed = sent.length > 0 || confirmed.length > 0;
        answer = outcome;
        answers++;
        confirmed = sent;
        if (changed) {
            trip = GameTrip.tripOf(drivenView(), answer.run, { market });
            player.setTrip(trip, { restart: false });
            document.dispatchEvent(new CustomEvent('play:trip', { detail: trip }));
        }
        if (decisionNote?.key === 'play.decide.working') decisionNote = noteFor(decisionNote.decision);
        delete el.ending.dataset.for;
        redraw();
        // A button that went with its offer leaves the focus on the trip's own control
        if (step === 'road' && changed && (document.activeElement === document.body || !document.activeElement)) {
            (reducedMotion() ? el.next : el.play).focus({ preventScroll: true });
        }
        if (resume) player.resume();
        else player.keepRunning();
    }

    // A decision made in the year the car is in
    function decide(decision, { resume = player.state === 'driving' } = {}) {
        if (!decidable() || !decisions.add(decision)) return;
        resumeAfter = resumeAfter || resume;
        player.pause();
        decisionNote = { key: 'play.decide.working', decision };
        update();
        drive();
    }

    // What a decision just made did, from the answer that holds it
    function noteFor(decision) {
        if (decision.kind === 'spend') {
            // What next year plans to spend, its spending events included, as its speedometer will show
            const coming = trip.years.find((each) => each.calendarYear === decision.year + 1);
            const amount = coming?.monthlyDesiredToday ?? answer.desiredMonthly;
            return { key: 'play.decision.spendNow', year: decision.year, values: { year: decision.year + 1, amount: money(amount) } };
        }
        return { key: null, year: decision.year, text: () => decisionText(decisions.all().filter((each) => each.year === decision.year && each.kind === decision.kind).pop() ?? decision) };
    }

    // An annuity bought on the road is the plan's own annuities' next: its payment is in the plan as driven
    function boughtPayment(decision) {
        const bought = decisions.all().filter((each) => each.kind === 'annuity');
        const place = bought.findIndex((each) => each.year === decision.year && each.amount === decision.amount && each.paidWith === decision.paidWith && !!each.cola === !!decision.cola);
        const own = view.request.annuities?.length ?? 0;
        return answer?.planAsDriven.annuities?.[own + Math.max(0, place)]?.monthlyAmount ?? null;
    }

    // One decision in words, as the list at the trip's end and the note after it give it
    function decisionText(decision) {
        const next = decision.year + 1;
        switch (decision.kind) {
            case 'spend':
                return t(decision.monthlyChange < 0 ? 'play.decision.spendLess' : 'play.decision.spendMore', { year: next, amount: money(Math.abs(decision.monthlyChange)) });
            case 'stopWork': return t('play.decision.stopWork', { year: decision.year });
            case 'keepWorking': return t('play.decision.keepWorking', { year: decision.year });
            case 'returnToWork': return t('play.decision.returnToWork', { year: next });
            case 'claim': return t('play.decision.claim', { year: next, amount: money(answer.planAsDriven.socialSecurityMonthlyAmount) });
            default: {
                const payment = boughtPayment(decision);
                return t(decision.cola ? 'play.decision.annuityCola' : 'play.decision.annuity', {
                    year: next, amount: money(decision.amount), payment: payment === null ? '' : money(payment),
                    money: t(decision.paidWith === 'afterTax' ? 'optimal.annuity.paidWith.afterTax' : 'optimal.annuity.paidWith.taxDeferred'),
                });
            }
        }
    }

    function offerButton(kind, text) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'secondary-button';
        button.dataset.offer = kind;
        button.textContent = text;
        return button;
    }

    // The year's exits as buttons, with what the Social Security turn means under them
    function renderOffers(offer, year) {
        el.offers.textContent = '';
        if (!offer) return;
        const next = year + 1;
        if (offer.work?.kind === 'stopWork') el.offers.append(offerButton('stopWork', t('play.offer.stopWork', { year, date: longDate(offer.work.lastDay) })));
        if (offer.work?.kind === 'keepWorking') el.offers.append(offerButton('keepWorking', t('play.offer.keepWorking', { date: longDate(offer.work.lastDay) })));
        if (offer.work?.kind === 'returnToWork') el.offers.append(offerButton('returnToWork', t('play.offer.returnToWork', { year: next })));
        if (offer.claim) {
            const button = offerButton('claim', t('play.offer.claim', { amount: money(offer.claim.monthly), age: offer.claim.age, year: next }));
            button.dataset.monthly = String(offer.claim.monthly);
            button.dataset.age = String(offer.claim.age);
            el.offers.append(button);
        }
        if (offer.annuity) el.offers.append(offerButton('annuity', t('play.offer.annuity')));
        if (offer.claim) {
            const parts = [t(offer.claim.waitStart === offer.claim.plannedStart ? 'play.turn.planned' : 'play.turn.wait', {
                amount: money(offer.claim.waitMonthly), date: longDate(offer.claim.waitStart),
            })];
            if (offer.claim.working) parts.push(t('play.turn.working'));
            const line = document.createElement('p');
            line.className = 'road-turn-note';
            line.id = 'road-turn-note';
            line.textContent = parts.join(' ');
            el.offers.append(line);
        }
    }

    // The − and + under the speedometer, the year's exits, Start over and the line that says what a decision did
    function renderDecisions(year) {
        el.cockpit.setAttribute('aria-busy', String(deciding));
        const open = decidable() && !player.atEnd() && !station;
        const offer = open ? DriveDecisions.offerIn({ offers: offersShown() }, year.calendarYear) : null;
        const key = offer ? `${I18n.language}:${answers}:${year.calendarYear}` : '';
        if (el.offers.dataset.for !== key) {
            el.offers.dataset.for = key;
            renderOffers(offer, year.calendarYear);
            el.offers.hidden = el.offers.childElementCount === 0;
            el.spendChange.hidden = !offer?.spend;
            if (offer?.spend) {
                const planned = DriveDecisions.plannedMonthly(year, decisions.spendIn(year.calendarYear));
                el.desired.textContent = t('play.spend.desired', { amount: money(planned) });
                el.desired.dataset.monthly = String(Math.round(planned));
                el.spendLess.disabled = answer.desiredMonthly - DriveDecisions.STEP < 0;
            }
        }
        const started = !preview && decisions.count > 0;
        el.startOver.hidden = !started;
        // What a decision did is said while the car is in its year
        if (decisionNote?.year !== undefined && decisionNote.year !== year.calendarYear) decisionNote = null;
        let note = '';
        if (decisionNote) note = decisionNote.key ? t(decisionNote.key, decisionNote.values) : decisionNote.text();
        else if (started && !player.atEnd() && !decisions.open(year.calendarYear)) note = t('play.rewatch', { year: decisions.lastYear() });
        if (el.decisionNote.textContent !== note) el.decisionNote.textContent = note;
        el.decisionNote.classList.toggle('refused', decisionNote?.key === 'play.decide.failed');
    }

    function takeOffer(kind) {
        const year = trip.years[player.shownIndex()].calendarYear;
        const offer = DriveDecisions.offerIn({ offers: offersShown() }, year);
        if (!offer) return;
        if (kind === 'annuity') {
            if (offer.annuity) openStation(year, offer.annuity);
            return;
        }
        decide({ year, kind });
    }

    function changeSpend(direction) {
        if (!decidable() || player.atEnd()) return;
        const year = trip.years[player.shownIndex()].calendarYear;
        decide({ year, kind: 'spend', monthlyChange: direction * DriveDecisions.STEP, name: t('play.spend.eventName') });
    }

    // The same market from its first year, as the plan was set up
    function startOver() {
        if (decisions.count === 0 || !window.confirm(t('play.startOver.ask'))) return;
        setTrip({ restart: true });
        redraw();
        (reducedMotion() ? el.next : el.play).focus();
    }

    // --- The annuity station: the trip waits while the player decides ---

    // The balances the driven market leaves at the end of a year: what's there to buy with
    function balancesIn(year) {
        const run = answer?.run ?? baseRun;
        const found = run.years.concat(run.laterYears ?? []).find((each) => each.calendarYear === year);
        return found ? { taxDeferred: Math.max(0, found.taxableBalance), afterTax: Math.max(0, found.brokerageBalance) + Math.max(0, found.rothBalance) } : null;
    }

    async function openStation(year, offer) {
        const resume = player.state === 'driving';
        player.pause();
        station = { year, offer, rate: null, resume };
        el.stationAmount.value = '100000';
        el.stationPaidWith.value = 'taxDeferred';
        el.stationCola.checked = false;
        el.stationColaLabel.hidden = !Paywall.can('annuity-cola');
        renderStation();
        el.station.showModal();
        update();
        const found = await rate({ age: offer.age.toFixed(4), sex: 'male', wait: 0 });
        if (station?.year !== year || station.offer !== offer) return;
        station.rate = found?.monthlyPer100k > 0 ? found.monthlyPer100k : 'failed';
        renderStation();
    }

    // The station's words, its payment and whether it can be bought as entered
    function renderStation() {
        if (!station) return;
        const { year, offer, rate: per100k } = station;
        const amount = Number(el.stationAmount.value);
        const cola = el.stationCola.checked && !el.stationColaLabel.hidden;
        const taxDeferred = el.stationPaidWith.value === 'taxDeferred';
        el.stationIntro.textContent = t('play.station.intro', { date: longDate(offer.date), age: Math.round(offer.age) });
        el.stationRate.textContent = per100k === null ? t('play.station.rateLoading')
            : per100k === 'failed' ? t('play.station.rateFailed')
                : t('play.station.rate', { amount: money(per100k) });
        const holds = balancesIn(year);
        el.stationHolds.textContent = holds
            ? t('play.station.holds', { year, taxDeferred: money(holds.taxDeferred), afterTax: money(holds.afterTax) }) : '';

        // Before 59½, payments from Tax Deferred money must stay equal: no COLA (the Scenario runner's own rule)
        const halfway = DateFields.addMonths(DateFields.addYears(view.request.birthdate, 59), 6);
        const refused = cola && taxDeferred && offer.date < halfway;
        el.stationColaRule.hidden = !refused;
        el.stationColaRule.textContent = refused ? t('runner.annuity.colaBefore59', { date: longDate(halfway) }) : '';

        // No more than the chosen money this market leaves at the year's end
        const most = holds ? (taxDeferred ? holds.taxDeferred : holds.afterTax) : Infinity;
        const tooMuch = Number.isFinite(amount) && amount > most;
        const inRange = Number.isFinite(amount) && amount >= 10_000 && !tooMuch;
        const payment = typeof per100k === 'number' && inRange ? AnnuityPayment.monthly(per100k, amount, cola) : null;
        el.stationPayment.textContent = tooMuch ? t('play.station.amountMax', { amount: money(most), year })
            : !inRange ? t('play.station.amountRange')
            : payment === null ? ''
                : t(cola ? 'play.station.paymentCola' : 'play.station.payment', { amount: money(payment) });
        el.stationPayment.dataset.payment = payment === null ? '' : String(payment);
        el.stationBuy.disabled = !inRange || refused || typeof per100k !== 'number';
    }

    // Leaving the station, bought or not; the trip plays on if it was playing
    function closeStation() {
        if (!station) return null;
        const left = station;
        station = null;
        if (el.station.open) el.station.close();
        return left;
    }

    function leaveStation() {
        const left = closeStation();
        if (!left) return;
        update();
        if (left.resume) player.resume();
    }

    function buyAnnuity() {
        if (!station || el.stationBuy.disabled) return;
        const decision = {
            year: station.year, kind: 'annuity', amount: Number(el.stationAmount.value), paidWith: el.stationPaidWith.value,
            cola: el.stationCola.checked && !el.stationColaLabel.hidden,
        };
        const left = closeStation();
        decide(decision, { resume: left.resume });
    }

    // How the same market ends with the plan as set up, beside the trip just driven with decisions
    function asSetUpText() {
        const { endingBalance, shortYears, failureYear } = answer.asSetUp;
        if (shortYears === 0) return t('play.decisions.asSetUp.lasted', { amount: money(endingBalance) });
        return t(shortYears === 1 ? 'play.decisions.asSetUp.short.one' : 'play.decisions.asSetUp.short', { count: shortYears, year: failureYear, amount: money(endingBalance) });
    }

    function renderDecided() {
        const made = preview || !answer ? [] : decisions.all();
        el.decided.hidden = made.length === 0;
        el.endingStartOver.hidden = made.length === 0;
        if (made.length === 0) return;
        el.decisions.textContent = '';
        made.forEach((decision) => {
            const item = document.createElement('li');
            item.dataset.decision = decision.kind;
            item.dataset.year = String(decision.year);
            item.textContent = decisionText(decision);
            el.decisions.append(item);
        });
        el.asSetUp.textContent = asSetUpText();
        const leftOut = answer.leftOut ?? [];
        el.leftOut.hidden = leftOut.length === 0;
        el.leftOut.textContent = leftOut.map((kind) => (LEFT_OUT[kind] ? t(LEFT_OUT[kind]) : '')).join(' ');
    }

    // The plan the trip drove: as set up, or as the decisions left it
    const planDriven = () => (answer && decisions.count > 0 ? answer.planAsDriven : view.request);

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
        const key = `${kind}:${I18n.language}:${trip.market}:${offerTier()}:${answers}`;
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
        el.openRunner.href = `index.html#${ScenarioLink.encode(planDriven(), view.phaseAges)}`;
        renderDecided();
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
        Drive.render({ position, state: station ? 'station' : state, index, atEnd: player.atEnd() });
        if (!trip) {
            el.ending.hidden = true;
            el.cockpit.setAttribute('aria-busy', 'false');
            el.offers.hidden = true;
            el.offers.textContent = '';
            delete el.offers.dataset.for;
            el.spendChange.hidden = true;
            el.startOver.hidden = true;
            el.decisionNote.textContent = '';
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
        renderDecisions(year);
        const ahead = aheadText(index);
        if (el.ahead.textContent !== ahead) el.ahead.textContent = ahead;
        const status = statusText(year);
        if (el.status.textContent !== status) el.status.textContent = status;
    }

    function chooseMarket(button, focus) {
        if (button.disabled || !view || button.dataset.market === market) return;
        // Another market is another trip: the decisions made on this one go
        if (decisions.count > 0 && !window.confirm(t('play.market.ask'))) return;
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
    const savePlan = () => {
        if (driven) saveInputs(answer && decisions.count > 0 ? PlanRequest.toInputs(answer.planAsDriven, driven) : driven);
    };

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

    // Forgets the plan, Thomas's answers and the trip's decisions, once the player says so
    function newPlan() {
        const playing = player.state === 'driving';
        player.pause();
        if (!window.confirm(t('play.newPlan.ask'))) {
            if (playing) player.resume();
            return;
        }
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
            again: id('road-again'), save: id('road-save'), openRunner: id('road-open-runner'), newPlan: id('road-new-plan'), newPlanAny: id('play-new-plan'), clearPlan: id('road-clear-plan'),
            progress: id('road-progress'), previous: id('road-previous'), play: id('road-play'), next: id('road-next'),
            speed: id('road-speed'), ahead: id('road-ahead'), status: id('road-status'),
            cockpit: id('road-cockpit'), spendChange: id('road-spend-change'), spendLess: id('road-spend-less'), spendMore: id('road-spend-more'),
            desired: id('road-desired'), offers: id('road-offers'), decisionNote: id('road-decision-note'), startOver: id('road-start-over'),
            endingStartOver: id('road-ending-start-over'), decided: id('road-decided'), decisions: id('road-decisions'),
            asSetUp: id('road-as-set-up'), leftOut: id('road-left-out'),
            station: id('station'), stationIntro: id('station-intro'), stationRate: id('station-rate'), stationAmount: id('station-amount'),
            stationPaidWith: id('station-paid-with'), stationHolds: id('station-holds'), stationCola: id('station-cola'),
            stationColaLabel: id('station-cola-label'), stationColaRule: id('station-cola-rule'), stationPayment: id('station-payment'),
            stationBuy: id('station-buy'), stationLeave: id('station-leave'),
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
        el.spendLess.addEventListener('click', () => changeSpend(-1));
        el.spendMore.addEventListener('click', () => changeSpend(1));
        el.offers.addEventListener('click', (e) => {
            const button = e.target.closest('[data-offer]');
            if (button) takeOffer(button.dataset.offer);
        });
        el.startOver.addEventListener('click', startOver);
        el.endingStartOver.addEventListener('click', startOver);
        [el.stationAmount, el.stationPaidWith, el.stationCola].forEach((input) => {
            input.addEventListener('input', renderStation);
            input.addEventListener('change', renderStation);
        });
        el.stationBuy.addEventListener('click', buyAnnuity);
        el.stationLeave.addEventListener('click', leaveStation);
        // Esc leaves too
        el.station.addEventListener('close', leaveStation);
        el.again.addEventListener('click', driveAgain);
        el.save.addEventListener('click', savePlan);
        el.newPlan.addEventListener('click', newPlan);
        el.newPlanAny.addEventListener('click', newPlan);
        el.clearPlan.addEventListener('click', newPlan);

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
            renderStation();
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
            // A plan a planner page sent comes before one kept: this tab began with a copy of that page's session, which
            // may hold a plan of its own
            const { launch, missing } = GameLaunch.take();
            if (launch) {
                takeLaunch(launch);
                return;
            }
            if (missing) {
                refusal = { kind: 'launchMissing', name: '' };
                keep();
            }
            const kept = missing ? {} : restore();
            plan = kept.plan ?? null;
            renderWords();
            if (plan) run();
            else if (kept.interview) meetThomas({ kept: kept.interview });
        });
    }

    init();
})();
