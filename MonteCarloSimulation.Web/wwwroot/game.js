// The Scenario runner's Game tab: one simulated run played as an electric car driving down a road, a mile per year.
// game-trip.js works out the trip (which run, each year's figures, the signs, the ending); this file draws it as plain
// SVG, plays it and holds every word (through t). The chart tile's two tabs, Graph and Game, are here too.
//
// Each year the car passes a mile marker with the money spent, then a sign with that year's stock, bond and cash
// returns; a board marks each life phase and event. The charge gauge is the balance against the starting balance, the
// speedometer the monthly spend against the desired one. A run that lasts arrives at a finish. One that falls short
// drives on (issue #187): a rough road and smoke in each year that spends less than its plan, a smooth road again when
// it recovers, to the end of the plan or, when nothing is left and nothing more comes in, into a brick wall. A bar under
// the scene shows how far along the trip is, and moves it. A visitor without the game feature gets a preview.
//
// Time comes from requestAnimationFrame's own timestamps, never from Date (the browser tests hold Date still). With
// "reduce motion" the trip moves a year at a time with Previous year and Next year instead.
window.Game = (() => {
    const FEATURE = 'game';
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const YEAR_WIDTH = 460;          // px of road per year
    const HEIGHT = 250;
    const ROAD_TOP = 176;
    const ROAD_HEIGHT = 44;
    const SECONDS_PER_YEAR = 2;
    const SPEEDS = [0.5, 1, 2, 4];   // the trip opens at the first
    const AFTER_LAST_MARKER = 0.45;  // years of road from the last marker to the finish, or to where the preview pulls over
    const INTO_WALL = 0.5;           // how far into the wall's year the car gets before the wall
    const MAX_FRAME_MS = 100;        // a frame after the tab was in the background counts as this much at most
    const NAME_LENGTH = 26;

    let options = { formatMoney: (value) => String(Math.round(value)), onShowGraph() { } };
    let view = null;
    let market = 'p50';
    let trip = null;
    let preview = false;
    let position = 0;                // years driven
    let state = 'parked';
    let speed = SPEEDS[0];
    let dragging = false;            // the visitor holds the progress bar's dot
    let resumeAfterDrag = false;
    let frameId = null;
    let lastStamp = null;
    let drawnWidth = 0;
    let world = null, dashes = null;
    let el = {};

    const PHASE_NAMES = {
        working: () => t('game.phase.working'),
        goGo: () => t('game.phase.goGo'),
        slowGo: () => t('game.phase.slowGo'),
        laterLife: () => t('game.phase.laterLife'),
    };
    const KIND_NAMES = {
        mortgage: () => t('phases.kind.mortgage'),
        medicare: () => t('phases.kind.medicare'),
        care: () => t('phases.kind.care'),
        other: () => t('phases.kind.other'),
    };
    const SOURCE_NAMES = {
        socialSecurity: () => t('game.source.socialSecurity'),
        annuity: () => t('game.source.annuity'),
        pay: () => t('game.source.pay'),
        moneyArriving: () => t('game.source.moneyArriving'),
    };
    const CLASS_LABELS = {
        stocks: (value) => t('game.returns.stocks', { value }),
        bonds: (value) => t('game.returns.bonds', { value }),
        cash: (value) => t('game.returns.cash', { value }),
    };

    const money = (value) => options.formatMoney(Math.round(value));
    // A return as it's shown, to a tenth of a percent; below zero only when the shown figure is
    const tenths = (value) => Math.round(value * 1000);
    const isNegative = (value) => tenths(value) < 0;
    const percent = (value) => `${isNegative(value) ? '-' : '+'}${(Math.abs(tenths(value)) / 10).toFixed(1)}%`;
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const signName = (sign) => (sign.type === 'phase' ? PHASE_NAMES[sign.key]() : sign.name || KIND_NAMES[sign.kind]());
    const shorten = (name) => (name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1)}…` : name);

    // An SVG element; text is only ever set as text, never parsed
    function svg(name, attributes = {}, ...children) {
        const node = document.createElementNS(SVG_NS, name);
        Object.entries(attributes).forEach(([key, value]) => { if (value !== undefined && value !== null) node.setAttribute(key, value); });
        children.forEach((child) => node.append(child));
        return node;
    }

    // --- The trip's shape ---

    const yearCount = () => trip.years.length;
    // The wall stands in its own year, which has no marker: the car gets part of the way into it
    const lastMarker = () => (trip.ending.kind === 'wall' ? yearCount() - 1 : yearCount());
    const endPosition = () => (trip.ending.kind === 'wall' ? yearCount() - 1 + INTO_WALL : yearCount() + AFTER_LAST_MARKER);
    const atEnd = () => trip !== null && position >= endPosition();
    const endState = () => ({ finish: 'finished', arrived: 'arrived', wall: 'wall', preview: 'preview-end' }[trip.ending.kind]);
    // The year the car is in: (i, i + 1] is year i, so at a year's marker its own figures still show
    const shownIndex = () => clamp(Math.ceil(position - 1e-9) - 1, 0, yearCount() - 1);
    const carX = () => clamp(drawnWidth * 0.22, 118, 180); // the car is 110 wide and ends here, so it's whole at a phone's width

    // --- Drawing ---

    // A board on a post: lines of text on a rounded rectangle, its bottom edge at `bottom`, centred on x
    function board(x, bottom, lines, className, attributes = {}) {
        const width = clamp(Math.max(...lines.map((line) => line.text.length)) * 6.4 + 18, 64, 210);
        const height = lines.length * 15 + 9;
        const top = bottom - height;
        const group = svg('g', { class: `game-sign ${className}`, ...attributes },
            svg('rect', { class: 'game-post', x: x - 2, y: bottom, width: 4, height: ROAD_TOP - bottom }),
            svg('rect', { class: 'game-board', x: x - width / 2, y: top, width, height, rx: 5 }));
        lines.forEach((line, i) => {
            const classes = [line.strong ? 'game-strong' : '', line.negative ? 'negative' : ''].filter(Boolean).join(' ');
            const text = svg('text', { x, y: top + 16 + i * 15, 'text-anchor': 'middle', class: classes || null, ...line.attributes }, line.text);
            if (line.title) text.append(svg('title', {}, line.title));
            group.append(text);
        });
        return group;
    }

    function carGroup() {
        const ground = ROAD_TOP + ROAD_HEIGHT * 0.62;
        return svg('g', { class: 'game-car', transform: `translate(${carX() - 110} ${ground - 47})` },
            svg('g', { class: 'game-car-body' },
                svg('path', { class: 'game-cabin', d: 'M26 18 L40 3 H76 L92 18 Z' }),
                svg('path', { class: 'game-window', d: 'M33 17 L43 7 H57 V17 Z M61 7 H74 L85 17 H61 Z' }),
                svg('rect', { class: 'game-body', x: 0, y: 17, width: 110, height: 21, rx: 9 }),
                svg('path', { class: 'game-bolt', d: 'M52 21 L45 30 H51 L48 36 L57 26 H51 Z' }),
                svg('rect', { class: 'game-light', x: 104, y: 22, width: 6, height: 5, rx: 2 })),
            svg('circle', { class: 'game-wheel', cx: 25, cy: 38, r: 9 }), svg('circle', { class: 'game-hub', cx: 25, cy: 38, r: 3 }),
            svg('circle', { class: 'game-wheel', cx: 85, cy: 38, r: 9 }), svg('circle', { class: 'game-hub', cx: 85, cy: 38, r: 3 }),
            svg('g', { class: 'game-smoke', 'aria-hidden': 'true' },
                svg('circle', { cx: 100, cy: 12, r: 6 }), svg('circle', { cx: 106, cy: 6, r: 5 }), svg('circle', { cx: 96, cy: 2, r: 4 })),
            svg('path', { class: 'game-crash', 'aria-hidden': 'true', d: 'M112 8 L120 14 L130 6 L126 18 L138 22 L126 27 L130 38 L119 31 L112 40 L112 28 Z' }));
    }

    // The signs of one year, at their places along the road
    function yearSigns(year, i) {
        const start = i * YEAR_WIDTH;
        const nodes = [];
        if (year.signs.length > 0) {
            nodes.push(board(start + 300, 150, year.signs.map((sign) => {
                const name = signName(sign);
                return {
                    text: shorten(name), title: name, strong: sign.type === 'phase',
                    attributes: { 'data-sign': sign.type, 'data-year': year.calendarYear, 'data-key': sign.key, 'data-kind': sign.kind },
                };
            }), 'game-life'));
        }
        if (i >= lastMarker()) return nodes;
        nodes.push(board(start + YEAR_WIDTH, 150, [
            { text: t('game.marker.year', { year: year.calendarYear, age: year.age }), strong: true },
            { text: t('game.spent', { amount: money(year.spent) }) },
        ], 'game-marker', { 'data-sign': 'marker', 'data-year': year.calendarYear, 'data-age': year.age, 'data-spent': Math.round(year.spent) }));
        // A return below zero is in red, with its minus sign
        const classes = year.returns
            ? Object.entries(year.returns).map(([name, value]) => [name, percent(value), isNegative(value)])
            : preview ? heldClasses().map((name) => [name, '–', false]) : [];
        if (classes.length > 0) {
            const attributes = { 'data-sign': 'returns', 'data-year': year.calendarYear };
            classes.forEach(([name, value]) => { attributes[`data-${name}`] = value; });
            nodes.push(board(start + YEAR_WIDTH + 115, 150, classes.map(([name, value, negative]) => ({
                text: CLASS_LABELS[name](value), negative, attributes: { 'data-class': name },
            })), 'game-returns', attributes));
        }
        return nodes;
    }

    // The classes the run's plan holds (the preview's blank returns signs)
    function heldClasses() {
        const mix = view?.parameters?.assetMix;
        return [['stocks', mix?.stockWeight], ['bonds', mix?.bondWeight], ['cash', mix?.cashWeight]]
            .filter(([, weight]) => !mix || weight > 0).map(([name]) => name);
    }

    // A brick wall across the road, just ahead of where the car stops
    function brickWall() {
        const x = endPosition() * YEAR_WIDTH + 6;
        const top = ROAD_TOP - 58;
        const bottom = ROAD_TOP + ROAD_HEIGHT + 4;
        const group = svg('g', { class: 'game-end game-end-wall' }, svg('rect', { class: 'game-wall', x, y: top, width: 40, height: bottom - top }));
        for (let y = top + 12, row = 0; y < bottom; y += 12, row++) {
            group.append(svg('line', { class: 'game-mortar', x1: x, y1: y, x2: x + 40, y2: y }));
            for (let joint = x + (row % 2 ? 10 : 20); joint < x + 40; joint += 20) {
                group.append(svg('line', { class: 'game-mortar', x1: joint, y1: y - 12, x2: joint, y2: y }));
            }
        }
        return group;
    }

    // What stands where the trip ends: a chequered post (the finish, or the end of a plan that fell short), the brick
    // wall, or the Plus signpost
    function endingPost() {
        const kind = trip.ending.kind;
        if (kind === 'wall') return brickWall();
        const x = endPosition() * YEAR_WIDTH + 150;
        const group = svg('g', { class: `game-end game-end-${kind}` }, svg('rect', { class: 'game-post', x: x - 2, y: 96, width: 4, height: ROAD_TOP - 96 }));
        if (kind === 'finish' || kind === 'arrived') {
            for (let row = 0; row < 3; row++) {
                for (let column = 0; column < 4; column++) {
                    group.append(svg('rect', { class: (row + column) % 2 ? 'game-flag-dark' : 'game-flag-light', x: x + 2 + column * 11, y: 96 + row * 11, width: 11, height: 11 }));
                }
            }
        } else {
            group.append(svg('rect', { class: 'game-plus-board', x: x - 22, y: 82, width: 44, height: 44, rx: 6 }), svg('text', { class: 'game-plus-mark', x, y: 112, 'text-anchor': 'middle' }, '✦'));
        }
        return group;
    }

    // The rough stretches: a jagged edge and potholes through each run of years that fell short
    function roughRoads() {
        const stretches = [];
        trip.years.forEach((year, i) => {
            if (!year.rough) return;
            const last = stretches[stretches.length - 1];
            const to = i === yearCount() - 1 && trip.ending.kind === 'wall' ? endPosition() * YEAR_WIDTH + 6 : (i + 1) * YEAR_WIDTH;
            if (last && last.to === i * YEAR_WIDTH) last.to = to;
            else stretches.push({ from: i * YEAR_WIDTH, to });
        });
        return stretches.map(({ from, to }) => roughRoad(from, to));
    }

    function roughRoad(from, to) {
        let edge = `M${from} ${ROAD_TOP}`;
        for (let x = from + 12, up = true; x <= to; x += 12, up = !up) edge += ` L${x} ${ROAD_TOP + (up ? -4 : 3)}`;
        const group = svg('g', { class: 'game-rough-road' }, svg('path', { d: `${edge} L${to} ${ROAD_TOP + 8} L${from} ${ROAD_TOP + 8} Z` }));
        for (let x = from + 40; x < to; x += 95) group.append(svg('ellipse', { cx: x, cy: ROAD_TOP + ROAD_HEIGHT * 0.5 + ((x / 95) % 2 ? 6 : -5), rx: 15, ry: 4 }));
        return group;
    }

    function drawScene() {
        const width = el.scene.clientWidth;
        if (width === 0) return;
        drawnWidth = width;
        const root = svg('svg', { class: 'game-svg', viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, role: 'img', 'aria-label': t('game.aria') },
            svg('rect', { class: 'game-sky', x: 0, y: 0, width, height: ROAD_TOP }),
            svg('circle', { class: 'game-sun', cx: width - 46, cy: 38, r: 16 }),
            svg('path', { class: 'game-hills', d: `M0 ${ROAD_TOP} Q${width * 0.2} ${ROAD_TOP - 56} ${width * 0.45} ${ROAD_TOP - 14} T${width} ${ROAD_TOP - 26} V${ROAD_TOP} Z` }),
            svg('rect', { class: 'game-ground', x: 0, y: ROAD_TOP + ROAD_HEIGHT, width, height: HEIGHT - ROAD_TOP - ROAD_HEIGHT }),
            svg('rect', { class: 'game-road', x: 0, y: ROAD_TOP, width, height: ROAD_HEIGHT }));
        dashes = svg('line', { class: 'game-dashes', x1: -60, y1: ROAD_TOP + ROAD_HEIGHT / 2, x2: width + 60, y2: ROAD_TOP + ROAD_HEIGHT / 2 });
        world = svg('g', { class: 'game-world' });
        if (trip) {
            world.append(...roughRoads());
            trip.years.forEach((year, i) => world.append(...yearSigns(year, i)));
            world.append(endingPost());
        }
        root.append(dashes, world, carGroup());
        el.scene.querySelector('.game-svg')?.remove();
        el.scene.prepend(root);
    }

    // --- The moving parts ---

    function endingText() {
        const ending = trip.ending;
        if (ending.kind === 'finish') return t('game.finish', { year: ending.year, age: ending.age, amount: money(ending.balance) });
        if (ending.kind === 'arrived') {
            return t(ending.shortYears === 1 ? 'game.arrived.one' : 'game.arrived', {
                year: ending.year, age: ending.age, amount: money(ending.balance), count: ending.shortYears,
            });
        }
        if (ending.kind === 'wall') return t('game.wall', { year: ending.year, age: ending.age });
        return '';
    }

    const offerTier = () => Paywall.me.offers.find((offer) => offer.features.includes(FEATURE))?.tier ?? null;

    function renderEnding() {
        const show = atEnd();
        const kind = trip?.ending.kind;
        const tier = kind === 'preview' ? offerTier() : null;
        el.ending.hidden = !show || (kind === 'preview' && !tier);
        if (el.ending.hidden) return;
        el.ending.dataset.sign = kind === 'preview' ? 'plus' : kind;
        el.ending.dataset.year = String(trip.years[yearCount() - 1].calendarYear);
        el.ending.textContent = '';
        if (kind === 'preview') {
            const link = document.createElement('a');
            link.href = Paywall.subscribeHref(tier);
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = t('game.plus', { tier });
            el.ending.append(link);
        } else {
            el.ending.textContent = endingText();
        }
    }

    function statusText(year, charge) {
        const parts = [t(year.rough ? 'game.status.short' : 'game.status', {
            year: year.calendarYear, age: year.age, spent: money(year.monthlySpent), desired: money(year.monthlyDesired),
        })];
        if (charge !== null) parts.push(`${t('game.charge', { percent: Math.round(charge * 100) })}.`);
        if (year.returns) parts.push(Object.entries(year.returns).map(([name, value]) => CLASS_LABELS[name](percent(value))).join(', ') + '.');
        if (year.signs.length > 0) parts.push(year.signs.map(signName).join(', ') + '.');
        if (atEnd()) parts.push(endingText());
        return parts.filter(Boolean).join(' ');
    }

    // Everything that follows the car's position: the road, the gauges, the buttons and the words
    function update() {
        const stepping = reducedMotion();
        el.panel.classList.toggle('game-stepping', stepping);
        el.scene.dataset.state = state;
        el.scene.dataset.market = trip ? trip.market : market;
        el.empty.hidden = trip !== null;
        el.note.textContent = trip ? (preview ? t('game.notePreview', { years: GameTrip.PREVIEW_YEARS }) : t('game.note', { runs: view.output.result.runs.length })) : '';
        el.markets.querySelectorAll('[data-market]').forEach((button) => {
            const chosen = button.dataset.market === (trip ? trip.market : market);
            button.setAttribute('aria-checked', String(chosen));
            button.tabIndex = chosen ? 0 : -1;
        });
        el.play.hidden = stepping;
        el.speed.hidden = stepping;
        el.previous.hidden = !stepping;
        el.next.hidden = !stepping;
        el.play.disabled = trip === null;
        el.previous.disabled = trip === null || position <= 0;
        el.next.disabled = trip === null || atEnd();
        el.play.textContent = state === 'driving' ? t('game.pause') : trip && atEnd() ? t('game.replay') : t('game.play');
        el.speed.textContent = t('game.speed', { times: speed });
        el.speed.dataset.speed = String(speed);
        el.progress.disabled = trip === null;
        el.progress.max = String(trip ? endPosition() : 1);
        if (!dragging || !trip) el.progress.value = String(trip ? position : 0);
        el.gauges.hidden = trip === null;
        el.yearLabel.hidden = trip === null;
        if (!trip) {
            delete el.scene.dataset.year;
            el.scene.dataset.rough = 'false';
            el.ending.hidden = true;
            el.status.textContent = '';
            el.progress.removeAttribute('aria-valuetext');
            return;
        }

        const i = shownIndex();
        const year = trip.years[i];
        const fraction = atEnd() ? 1 : clamp(position - i, 0, 1);
        if (world) world.setAttribute('transform', `translate(${carX() - position * YEAR_WIDTH} 0)`);
        if (dashes) dashes.setAttribute('stroke-dashoffset', String((position * YEAR_WIDTH) % 48));
        el.scene.dataset.year = String(year.calendarYear);
        el.scene.dataset.rough = String(year.rough && position > i);
        el.yearLabel.textContent = t('game.yearAge', { year: year.calendarYear, age: year.age });
        el.progress.setAttribute('aria-valuetext', t('game.progress.value', { year: year.calendarYear, age: year.age }));

        // The charge runs from last year's end (the starting balance in the first year) to this year's
        const before = i === 0 ? trip.startBalance : trip.years[i - 1].balance;
        const balance = before + (year.balance - before) * fraction;
        const charge = trip.startBalance > 0 ? balance / trip.startBalance : null;
        el.chargeFill.style.width = `${charge === null ? (balance > 0 ? 100 : 0) : clamp(charge * 100, 0, 100)}%`;
        el.chargeText.textContent = charge === null ? t('game.chargeNoPercent') : t('game.charge', { percent: Math.round(charge * 100) });
        el.chargeBalance.textContent = t('game.balance', { amount: money(balance) });
        el.charge.dataset.charge = charge === null ? '' : String(Math.round(charge * 100));
        el.charge.dataset.balance = String(Math.round(balance));
        const sources = year.recharge.map((source) => t('game.source.amount', { name: SOURCE_NAMES[source.key](), amount: money(source.amount) }));
        el.charge.classList.toggle('recharging', sources.length > 0);
        el.recharge.hidden = sources.length === 0;
        el.recharge.textContent = sources.length > 0 ? t('game.recharging', { sources: sources.join(', ') }) : '';

        const top = 1.25 * Math.max(1, ...trip.years.map((each) => each.monthlyDesired));
        const angle = (value) => -90 + 180 * clamp(value / top, 0, 1);
        el.needle.setAttribute('transform', `rotate(${angle(year.monthlySpent)} 50 50)`);
        el.desiredMark.setAttribute('transform', `rotate(${angle(year.monthlyDesired)} 50 50)`);
        el.spentText.textContent = t('game.monthly', { spent: money(year.monthlySpent) });
        el.desiredText.textContent = t('game.desired', { desired: money(year.monthlyDesired) });
        el.speedometer.dataset.spent = String(Math.round(year.monthlySpent));
        el.speedometer.dataset.desired = String(Math.round(year.monthlyDesired));
        el.speedometer.classList.toggle('short', year.monthlySpent < year.monthlyDesired - 0.5);

        renderEnding();
        const status = statusText(year, charge === null ? null : year.charge);
        if (el.status.dataset.for !== `${i}:${atEnd()}:${status}`) {
            el.status.dataset.for = `${i}:${atEnd()}:${status}`;
            el.status.textContent = status;
        }
    }

    // --- Playing ---

    function stop() {
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = null;
        lastStamp = null;
    }

    function frame(stamp) {
        frameId = null;
        if (state !== 'driving' || !trip) return;
        if (lastStamp !== null) {
            const elapsed = Math.min(MAX_FRAME_MS, stamp - lastStamp);
            position = Math.min(endPosition(), position + (elapsed / 1000 / SECONDS_PER_YEAR) * speed);
        }
        lastStamp = stamp;
        if (atEnd()) state = endState();
        else frameId = requestAnimationFrame(frame);
        update();
    }

    function play() {
        if (!trip || reducedMotion()) return;
        if (atEnd()) position = 0;
        state = 'driving';
        stop();
        update();
        frameId = requestAnimationFrame(frame);
    }

    function pause() {
        if (state !== 'driving') return;
        stop();
        state = 'paused';
        update();
    }

    // Reduced motion: a year at a time. The last step goes from the last marker to the trip's end.
    function step(direction) {
        if (!trip) return;
        stop();
        if (direction > 0) {
            const next = Math.floor(position + 1e-9) + 1;
            position = next > lastMarker() || next >= yearCount() ? endPosition() : next;
        } else {
            position = atEnd() ? Math.max(0, Math.min(lastMarker(), yearCount() - 1)) : Math.max(0, Math.ceil(position - 1e-9) - 1);
        }
        state = atEnd() ? endState() : position === 0 ? 'parked' : 'paused';
        update();
    }

    // The progress bar: the trip moved to a point the visitor chose. With reduced motion it lands on a whole year (or the
    // end); a trip being played goes on from there.
    function seek(to) {
        if (!trip) return;
        let target = clamp(to, 0, endPosition());
        if (reducedMotion()) {
            const lastWhole = Math.min(lastMarker(), yearCount() - 1);
            target = target > (lastWhole + endPosition()) / 2 ? endPosition() : Math.min(Math.round(target), lastWhole);
        }
        position = target;
        if (atEnd()) {
            stop();
            state = endState();
        } else if (state !== 'driving') {
            state = position === 0 ? 'parked' : 'paused';
        }
        update();
    }

    function resume() {
        if (!trip || reducedMotion() || atEnd()) return;
        state = 'driving';
        stop();
        update();
        frameId = requestAnimationFrame(frame);
    }

    // A new trip from the results on screen: for new results, another market or a change of tier
    function rebuild({ restart }) {
        preview = !Paywall.can(FEATURE);
        trip = view ? GameTrip.build(view, market, { preview }) : null;
        if (restart || !trip) {
            stop();
            position = 0;
            state = 'parked';
        } else {
            position = Math.min(position, endPosition());
        }
        drawScene();
        update();
    }

    function chooseMarket(button, focus) {
        if (button.disabled) return;
        market = button.dataset.market;
        rebuild({ restart: true });
        if (focus) button.focus();
        play();
    }

    // --- The tile's two tabs ---

    function selectTileTab(tab, focus) {
        el.tabs.forEach((other) => {
            const selected = other === tab;
            other.setAttribute('aria-selected', String(selected));
            other.tabIndex = selected ? 0 : -1;
            document.getElementById(other.getAttribute('aria-controls')).hidden = !selected;
        });
        if (focus) tab.focus();
        if (tab.id === 'tab-game') {
            drawScene();
            update();
        } else {
            pause();
            options.onShowGraph();
        }
    }

    function init(given = {}) {
        options = { ...options, ...given };
        const id = (name) => document.getElementById(name);
        el = {
            tabs: [id('tab-graph'), id('tab-game')], panel: id('panel-game'), note: id('game-note'), markets: id('game-markets'),
            scene: id('game-scene'), empty: id('game-empty'), ending: id('game-ending'), yearLabel: id('game-year'),
            play: id('game-play'), speed: id('game-speed'), previous: id('game-previous'), next: id('game-next'), progress: id('game-progress'),
            gauges: id('game-gauges'), charge: id('game-charge'), chargeFill: id('game-charge-fill'), chargeText: id('game-charge-text'),
            chargeBalance: id('game-charge-balance'), recharge: id('game-recharge'), speedometer: id('game-speedometer'),
            needle: id('game-needle'), desiredMark: id('game-desired-mark'), spentText: id('game-spent-text'),
            desiredText: id('game-desired-text'), status: id('game-status'),
        };

        el.tabs.forEach((tab, i) => {
            tab.addEventListener('click', () => selectTileTab(tab, false));
            tab.addEventListener('keydown', (e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
                e.preventDefault();
                selectTileTab(el.tabs[e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i], true);
            });
        });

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

        el.play.addEventListener('click', () => (state === 'driving' ? pause() : play()));
        el.speed.addEventListener('click', () => {
            speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
            update();
        });
        el.previous.addEventListener('click', () => step(-1));
        el.next.addEventListener('click', () => step(1));

        // The progress bar. Holding its dot pauses the trip, moving it moves the trip, and letting go plays on if it was
        // playing. The arrow keys move a year, Home and End go to the start and the end.
        el.progress.addEventListener('pointerdown', () => {
            dragging = true;
            resumeAfterDrag = state === 'driving';
            if (resumeAfterDrag) {
                stop();
                state = 'paused';
                update();
            }
        });
        el.progress.addEventListener('input', () => seek(Number(el.progress.value)));
        const letGo = () => {
            if (!dragging) return;
            dragging = false;
            if (resumeAfterDrag) resume();
            else update();
            resumeAfterDrag = false;
        };
        el.progress.addEventListener('change', letGo);
        el.progress.addEventListener('pointerup', letGo);
        el.progress.addEventListener('pointercancel', letGo);
        el.progress.addEventListener('keydown', (e) => {
            if (!trip) return;
            const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
            if (!move && e.key !== 'Home' && e.key !== 'End') return;
            e.preventDefault();
            if (move) step(move);
            else {
                stop();
                position = e.key === 'Home' ? 0 : endPosition();
                state = atEnd() ? endState() : 'parked';
                update();
            }
        });

        // A finished run replaces the trip; a run that failed validation or the request keeps the last one
        document.addEventListener('runner:result', (e) => {
            if (e.detail?.kind !== 'results') return;
            view = e.detail;
            market = 'p50';
            rebuild({ restart: true });
        });
        document.addEventListener('paywall:change', () => rebuild({ restart: true }));
        document.addEventListener('i18n:change', () => {
            rebuild({ restart: false });
            if (state === 'driving' && frameId === null) frameId = requestAnimationFrame(frame);
        });
        window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
            if (state === 'driving') pause();
            update();
        });
        // Hide chart, a folded inputs section or the other tab leaves the scene no width: the trip waits. A new width
        // is drawn for.
        new ResizeObserver(() => {
            const width = el.scene.clientWidth;
            if (width === 0) pause();
            else if (width !== drawnWidth) {
                drawScene();
                update();
            }
        }).observe(el.scene);

        Promise.all([I18n.ready, Paywall.ready]).then(() => rebuild({ restart: true }));
    }

    return { init, FEATURE };
})();
