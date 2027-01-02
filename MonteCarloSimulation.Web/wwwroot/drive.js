// Play the game's drive (#190): the trip game-trip.js works out, seen from the driver's seat. The road comes toward the
// windshield in perspective; each year brings a mile marker with the money spent, then a sign with that year's returns;
// a green board marks each life phase and event, the next phase standing on the horizon until it's reached; a year that
// spends less than its plan is a rough road with smoke from under the hood; the trip ends under a chequered banner, at
// the Plus signpost (the preview) or against a brick wall. Above the windshield the rear-view mirror holds the year just
// passed; below it the dashboard holds the charge gauge (the balance) and the speedometer (the monthly spend).
// A year that offers a decision (pull request C) shows its exits: the off-ramp or on-ramp, the Social Security turn,
// the annuity station.
//
// Plain SVG and the --play-* colours, after specs/036-play-the-game/mockups/source/FirstPerson.dc.html. play.js owns the
// player (trip-player.js), the controls, the status line and the ending's words; this draws what follows the position.
// What the scene reports for tests is in specs/036-play-the-game/contracts/play-page.md.
window.Drive = (() => {
    const K = 1.5;             // how fast things shrink with distance: size = 1 / (1 + K × years ahead of the eye)
    const EYE = 0.26;          // the eye sits this many years behind the car's place, so a sign just reached is still in view
    const VIEW = 3.2;          // years of road in view
    const FADE = 0.5;          // a sign fades in over this many years at the far end
    const HORIZON = 0.44;      // the horizon, as a share of the scene's height
    const ROAD = 0.36;         // half the road's width beside the car, as a share of the scene's width
    const NAME_LENGTH = 26;
    const GANTRY_POST = 1.12;  // the overhead sign's post, in road half-widths left of the road's middle
    const GANTRY_SPAN = 0.9;   // the most of the road's width its board takes
    const GANTRY_GROW = 1.6;   // the most its board is enlarged over a roadside board's size
    const GANTRY_TALL = 0.55;  // the most of the sky's height, horizon to top, its board takes beside the car
    const GANTRY_CLEAR = 1;    // its board's lower edge above the road, in eye heights: on the horizon at any distance
    const DASH_EVERY = 0.25;   // years of road between the centre line's dashes
    const DASH_LENGTH = 0.09;
    const DASHES = 16;

    const { svg } = window.PlayScenes;
    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const tenths = (value) => Math.round(value * 1000);
    const isNegative = (value) => tenths(value) < 0;
    const percent = (value) => `${isNegative(value) ? '-' : '+'}${(Math.abs(tenths(value)) / 10).toFixed(1)}%`;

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
    const CLASS_NAMES = {
        stocks: () => t('play.returns.stocks'),
        bonds: () => t('play.returns.bonds'),
        cash: () => t('play.returns.cash'),
    };

    let el = {};
    let money = (value) => String(Math.round(value));
    let trip = null;
    let shape = { preview: false, classes: [], lastMarker: 0, endPosition: 0, offers: [], dials: null };
    let geometry = null;       // the scene's measures at the width it was drawn for
    let things = [];           // what stands along the road: { at, node, side, lateral, unit, phase }, far to near
    let dashes = [];
    let drawnWidth = 0;

    const signName = (sign) => (sign.type === 'phase' ? PHASE_NAMES[sign.key]() : sign.name || KIND_NAMES[sign.kind]());
    const shorten = (name) => (name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1)}…` : name);

    // --- Signs, each drawn around the foot of its post at (0, 0) and scaled as it nears ---

    // lines: { text, size, weight, cls, attributes, title }. The board sits on a post (two for a wide board), or on
    // none when something else holds it up.
    function board(lines, className, { post = 64, pad = 12, minWidth = 90, attributes = {}, posts: standing = true } = {}) {
        const width = Math.max(minWidth, ...lines.map((line) => line.text.length * line.size * 0.56 + pad * 2));
        const height = lines.reduce((sum, line) => sum + line.size * 1.32, 0) + pad * 1.3;
        const group = svg('g', { class: `drive-sign ${className}`, ...attributes });
        const posts = !standing ? [] : width > 190 ? [-width * 0.32, width * 0.32] : [0];
        posts.forEach((x) => group.append(svg('rect', { class: 'drive-post', x: x - 3, y: -post, width: 6, height: post })));
        group.append(svg('rect', { class: 'drive-board', x: -width / 2, y: -post - height, width, height, rx: 6 }));
        let y = -post - height + pad * 0.55;
        lines.forEach((line) => {
            y += line.size * 1.32;
            const text = svg('text', {
                x: 0, y: y - line.size * 0.3, 'text-anchor': 'middle', 'font-size': line.size, 'font-weight': line.weight ?? 400,
                class: line.cls ?? null, ...line.attributes,
            }, line.text);
            if (line.title) text.append(svg('title', {}, line.title));
            group.append(text);
        });
        return group;
    }

    function markerSign(year) {
        return board([
            { text: t('game.marker.year', { year: year.calendarYear, age: year.age }), size: 15 },
            { text: money(year.spent), size: 30, weight: 700 },
            { text: t('play.marker.spent'), size: 13 },
        ], 'drive-marker', {
            post: 58, minWidth: 150,
            attributes: { 'data-sign': 'marker', 'data-year': year.calendarYear, 'data-age': year.age, 'data-spent': Math.round(year.spent) },
        });
    }

    // The year's returns, a class per line, a return below zero in red; blank in the preview
    function returnsSign(year) {
        const rows = year.returns
            ? Object.entries(year.returns).map(([name, value]) => [name, percent(value), isNegative(value)])
            : shape.preview ? shape.classes.map((name) => [name, '–', false]) : [];
        if (rows.length === 0) return null;
        const width = 146;
        const height = 30 + rows.length * 21;
        const post = 46;
        const attributes = { 'data-sign': 'returns', 'data-year': year.calendarYear };
        rows.forEach(([name, value]) => { attributes[`data-${name}`] = value; });
        const group = svg('g', { class: 'drive-sign drive-returns', ...attributes },
            svg('rect', { class: 'drive-post', x: -3, y: -post, width: 6, height: post }),
            svg('rect', { class: 'drive-board', x: -width / 2, y: -post - height, width, height, rx: 5 }),
            svg('text', { class: 'drive-returns-head', x: 0, y: -post - height + 19, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700 },
                t('play.returns.head', { year: year.calendarYear })));
        rows.forEach(([name, value, negative], i) => {
            const y = -post - height + 41 + i * 21;
            group.append(
                svg('text', { x: -width / 2 + 11, y, 'font-size': 15 }, CLASS_NAMES[name]()),
                svg('text', { x: width / 2 - 11, y, 'text-anchor': 'end', 'font-size': 15, 'font-weight': 700, class: negative ? 'negative' : null, 'data-class': name }, value));
        });
        return group;
    }

    // The phases and events that start in a year share one green board over the road, on a gantry: a post at the
    // left-hand roadside, an arm across, the board hung over the lanes (#197). Drawn around the road's middle at (0, 0).
    // Its last line says how far off it is.
    function lifeSign(year, index) {
        const lines = year.signs.map((sign) => {
            const name = signName(sign);
            return {
                text: shorten(name), title: name, size: 19, weight: 700,
                attributes: { 'data-sign': sign.type, 'data-year': year.calendarYear, 'data-key': sign.key, 'data-kind': sign.kind },
            };
        });
        // Room for the longest the line gets
        const away = t('play.sign.ahead', { age: year.age, count: 88 });
        lines.push({ text: away, size: 14, cls: 'drive-away' });
        const hung = board(lines, 'drive-life', { post: 0, minWidth: 200, posts: false });
        const panel = hung.querySelector('.drive-board');
        const width = Number(panel.getAttribute('width'));
        const height = Number(panel.getAttribute('height'));
        // In the sign's own units: the road's half-width, and how far above the road the board's lower edge hangs
        const half = geometry.road / geometry.unit;
        const clear = geometry.ground * GANTRY_CLEAR / geometry.unit;
        // As large as reads well over the lanes: within the road's width, and no taller beside the car than leaves the
        // mirror clear above it
        const fit = Math.min(GANTRY_GROW, half * 2 * GANTRY_SPAN / width, geometry.horizon * GANTRY_TALL / geometry.unit / height);
        const top = clear + height * fit;
        const foot = -half * GANTRY_POST;
        hung.setAttribute('transform', `translate(0 ${-clear}) scale(${fit.toFixed(4)})`);
        const group = svg('g', { class: 'drive-sign drive-gantry', 'data-overhead': 'true', 'data-year': year.calendarYear },
            svg('rect', { class: 'drive-post drive-gantry-post', x: foot - 5, y: -top - 14, width: 10, height: top + 14 }),
            svg('rect', { class: 'drive-post drive-gantry-arm', x: foot - 5, y: -top - 14, width: width * fit / 2 - foot + 5, height: 8 }),
            svg('rect', { class: 'drive-post', x: -width * fit * 0.32 - 2, y: -top - 8, width: 4, height: 10 }),
            svg('rect', { class: 'drive-post', x: width * fit * 0.32 - 2, y: -top - 8, width: 4, height: 10 }),
            hung);
        const line = group.querySelector('.drive-away');
        line.textContent = '';
        return { group, line, index, age: year.age, shown: null };
    }

    function roughSign(year) {
        return board([{ text: t('play.sign.rough'), size: 15, weight: 700 }], 'drive-rough-sign', {
            post: 84, minWidth: 96, attributes: { 'data-sign': 'rough', 'data-year': year.calendarYear },
        });
    }

    // A year's exits (play.js acts on them; the server says which are open): work's off-ramp, its "keep working" or the
    // on-ramp; the Social Security turn with what it pays; the annuity station
    const WORK_SIGNS = {
        stopWork: ['off-ramp', () => [t('play.sign.offRamp'), t('play.sign.offRamp.sub')]],
        keepWorking: ['keep-working', () => [t('play.sign.keepWorking')]],
        returnToWork: ['on-ramp', () => [t('play.sign.onRamp'), t('play.sign.onRamp.sub')]],
    };

    function offerSign(kind, texts, year, data = {}) {
        const lines = texts.map((text, n) => ({ text, size: n === 0 ? 16 : 13, weight: n === 0 ? 700 : 400 }));
        return board(lines, 'drive-offer', {
            post: 74, minWidth: 104, attributes: { 'data-sign': kind, 'data-year': year.calendarYear, ...data },
        });
    }

    function offerSigns(year, i, offer) {
        if (offer.work && WORK_SIGNS[offer.work.kind]) {
            const [kind, texts] = WORK_SIGNS[offer.work.kind];
            stand(i + 0.2, offerSign(kind, texts(), year), { side: 1, lateral: 1.4 });
        }
        if (offer.claim) {
            const texts = [t('play.sign.turn'), t('play.sign.turn.sub', { amount: money(offer.claim.monthly), age: offer.claim.age })];
            stand(i + 0.35, offerSign('turn', texts, year, { 'data-monthly': offer.claim.monthly, 'data-age': offer.claim.age }), { side: -1, lateral: 1.35 });
        }
        if (offer.annuity) stand(i + 0.8, offerSign('station', [t('play.sign.station')], year), { side: 1, lateral: 1.9 });
    }

    // --- What stands across the road at the trip's end ---

    // Drawn at the size it has beside the car: scaled only by distance
    function brickWall() {
        const { road, ground } = geometry;
        const half = road * 1.32;
        const height = ground * 1.25;
        const rows = 11;
        const brick = (half * 2) / 10;
        let mortar = '';
        for (let row = 1; row < rows; row++) mortar += `M${-half} ${-height * row / rows} H${half} `;
        for (let row = 0; row < rows; row++) {
            for (let x = -half + (row % 2 ? brick / 2 : brick); x < half; x += brick) mortar += `M${x} ${-height * row / rows} v${-height / rows} `;
        }
        return svg('g', { class: 'drive-end drive-wall' },
            svg('rect', { class: 'drive-bricks', x: -half, y: -height, width: half * 2, height }),
            svg('path', { class: 'drive-mortar', d: mortar }),
            svg('path', { class: 'drive-crash', 'aria-hidden': 'true', d: `M0 ${-height * 0.02} L${-half * 0.3} ${height * 0.3} M0 ${-height * 0.02} L${half * 0.22} ${height * 0.34} M${-half * 0.15} ${-height * 0.2} L${-half * 0.6} ${-height * 0.04} M${half * 0.18} ${-height * 0.16} L${half * 0.7} ${height * 0.06}` }));
    }

    // A chequered banner over the road, on two posts
    function finishBanner() {
        const { road, ground } = geometry;
        const half = road * 1.12;
        const top = ground * 1.05;
        const square = (half * 2) / 18;
        const group = svg('g', { class: 'drive-end drive-finish' },
            svg('rect', { class: 'drive-post', x: -half - 5, y: -top, width: 10, height: top }),
            svg('rect', { class: 'drive-post', x: half - 5, y: -top, width: 10, height: top }));
        for (let row = 0; row < 3; row++) {
            for (let column = 0; column < 18; column++) {
                group.append(svg('rect', { class: (row + column) % 2 ? 'drive-flag-dark' : 'drive-flag-light', x: -half + column * square, y: -top + row * square, width: square + 0.5, height: square + 0.5 }));
            }
        }
        return group;
    }

    // Where the preview pulls over
    function plusSignpost() {
        const group = board([{ text: '✦', size: 40, weight: 700 }], 'drive-plus', { post: 70, minWidth: 84 });
        group.classList.add('drive-end');
        return group;
    }

    // --- The scene ---

    // Size as a share of its size beside the car, for something `ahead` years in front of the eye
    const sizeAt = (ahead) => 1 / (1 + K * ahead);

    function measure() {
        const width = el.scene.clientWidth;
        const height = clamp(Math.round(width * 0.5), 230, 540);
        const horizon = height * HORIZON;
        return { width, height, horizon, centre: width / 2, road: width * ROAD, ground: height * 1.02 - horizon, unit: clamp(width / 760, 0.7, 1.2) };
    }

    function stand(at, node, { side = 1, lateral = 1.25, unit = geometry.unit, phase = null } = {}) {
        things.push({ at, node, side, lateral, unit, phase, shown: false });
    }

    // The potholes of a rough year, at places that stay the same however often the scene is drawn
    function potholes(i) {
        const { road } = geometry;
        for (let n = 0; n < 7; n++) {
            const seed = (i * 7 + n) * 2654435761 % 1000 / 1000;
            const rx = road * (0.07 + 0.08 * ((seed * 7) % 1));
            stand(i + 0.08 + n * 0.13, svg('ellipse', { class: 'drive-pothole', cx: 0, cy: 0, rx, ry: rx * 0.22 }),
                { side: 1, lateral: (seed * 2 - 1) * 0.72, unit: 1 });
        }
    }

    function draw() {
        geometry = measure();
        const { width, height, horizon, centre, road } = geometry;
        if (width === 0) return;
        drawnWidth = width;
        things = [];
        dashes = [];
        el.scene.setAttribute('viewBox', `0 0 ${width} ${height}`);
        el.scene.style.height = `${height}px`;
        el.scene.textContent = '';

        const bottom = horizon + geometry.ground;
        const far = road * 0.05;
        el.scene.append(
            svg('rect', { class: 'drive-sky', x: 0, y: 0, width, height }),
            svg('circle', { class: 'drive-sun', cx: width * 0.74, cy: height * 0.17, r: height * 0.055 }),
            svg('path', { class: 'drive-hills', d: `M0 ${horizon} V${horizon - height * 0.08} Q${width * 0.13} ${horizon - height * 0.17} ${width * 0.27} ${horizon - height * 0.09} Q${width * 0.39} ${horizon - height * 0.02} ${width * 0.52} ${horizon - height * 0.1} Q${width * 0.66} ${horizon - height * 0.18} ${width * 0.79} ${horizon - height * 0.08} Q${width * 0.91} ${horizon - height * 0.01} ${width} ${horizon - height * 0.07} V${horizon} Z` }),
            svg('rect', { class: 'drive-ground', x: 0, y: horizon, width, height: height - horizon }));

        const world = svg('g', { class: 'drive-world' },
            svg('path', { class: 'drive-road', d: `M${centre - far} ${horizon} H${centre + far} L${centre + road} ${bottom} H${centre - road} Z` }),
            svg('path', { class: 'drive-edge', d: `M${centre - far} ${horizon} L${centre - road} ${bottom} M${centre + far} ${horizon} L${centre + road} ${bottom}` }));
        for (let n = 0; n < DASHES; n++) {
            const dash = svg('polygon', { class: 'drive-dash' });
            dashes.push(dash);
            world.append(dash);
        }

        if (trip) {
            const offers = new Map((shape.offers ?? []).map((offer) => [offer.year, offer]));
            trip.years.forEach((year, i) => {
                if (offers.has(year.calendarYear) && i < shape.lastMarker) offerSigns(year, i, offers.get(year.calendarYear));
                if (year.rough) {
                    potholes(i);
                    stand(i + 0.45, roughSign(year), { side: 1, lateral: 1.6 });
                }
                if (year.signs.length > 0) {
                    const life = lifeSign(year, i);
                    stand(i + 0.65, life.group, { side: 0, lateral: 0, phase: life });
                }
                if (i >= shape.lastMarker) return;
                stand(i + 1, markerSign(year), { side: 1 });
                const returns = returnsSign(year);
                if (returns) stand(i + 1.25, returns, { side: -1 });
            });
            const kind = trip.ending.kind;
            if (kind === 'wall') stand(shape.endPosition, brickWall(), { side: 0, lateral: 0, unit: 1 });
            else if (kind === 'preview') stand(shape.endPosition, plusSignpost(), { side: 1 });
            else stand(shape.endPosition, finishBanner(), { side: 0, lateral: 0, unit: 1 });
        }
        // The farthest first, so a nearer sign is drawn over a farther one
        things.sort((a, b) => b.at - a.at);
        things.forEach((thing) => {
            thing.node.setAttribute('display', 'none');
            world.append(thing.node);
        });
        el.scene.append(world);

        // The car: smoke from under the hood, the hood, the windshield's pillars and top edge
        const hoodTop = height * 0.86;
        el.scene.append(
            svg('g', { class: 'drive-smoke', 'aria-hidden': 'true' },
                svg('circle', { cx: centre - width * 0.03, cy: height * 0.8, r: height * 0.045 }),
                svg('circle', { cx: centre + width * 0.01, cy: height * 0.73, r: height * 0.058 }),
                svg('circle', { cx: centre - width * 0.028, cy: height * 0.64, r: height * 0.07 }),
                svg('circle', { cx: centre + width * 0.022, cy: height * 0.54, r: height * 0.082 }),
                svg('circle', { cx: centre - width * 0.018, cy: height * 0.43, r: height * 0.095 })),
            svg('path', { class: 'drive-hood', d: `M${width * 0.07} ${height} Q${centre} ${hoodTop - (height - hoodTop) * 0.9} ${width * 0.93} ${height} Z` }),
            svg('path', { class: 'drive-hood-line', d: `M${width * 0.2} ${height * 0.985} Q${centre} ${hoodTop + (height - hoodTop) * 0.02} ${width * 0.8} ${height * 0.985}` }),
            svg('path', { class: 'drive-pillar', d: `M0 0 H${width * 0.04} L${width * 0.075} ${height} H0 Z` }),
            svg('path', { class: 'drive-pillar', d: `M${width} 0 H${width * 0.96} L${width * 0.925} ${height} H${width} Z` }),
            svg('rect', { class: 'drive-pillar', x: 0, y: 0, width, height: height * 0.03 }));
    }

    // The place on screen of something `ahead` years in front of the eye, `lateral` road half-widths from the centre
    function place(ahead, side, lateral) {
        const size = sizeAt(ahead);
        return { size, x: geometry.centre + side * lateral * geometry.road * size, y: geometry.horizon + geometry.ground * size };
    }

    function moveThings(position, index) {
        // The next phase or event ahead waits on the horizon until the road brings it near
        let waiting = null;
        for (let n = things.length - 1; n >= 0 && !waiting; n--) {
            if (things[n].phase && things[n].at - position + EYE > 0) waiting = things[n];
        }
        things.forEach((thing) => {
            let ahead = thing.at - position + EYE;
            if (thing === waiting) ahead = Math.min(ahead, VIEW - FADE);
            if (ahead <= 0 || ahead > VIEW) {
                if (thing.shown !== false) thing.node.setAttribute('display', 'none');
                thing.shown = false;
                return;
            }
            const { size, x, y } = place(ahead, thing.side, thing.lateral);
            thing.node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size * thing.unit).toFixed(4)})`);
            thing.node.setAttribute('opacity', clamp(Math.min((VIEW - ahead) / FADE, ahead / 0.04), 0, 1).toFixed(2));
            if (thing.shown !== true) thing.node.removeAttribute('display');
            thing.shown = true;
            if (thing.phase) {
                const count = thing.phase.index - index;
                if (thing.phase.shown !== count) {
                    thing.phase.shown = count;
                    thing.phase.line.textContent = count > 0
                        ? t(count === 1 ? 'play.sign.ahead.one' : 'play.sign.ahead', { age: thing.phase.age, count })
                        : t('play.sign.age', { age: thing.phase.age });
                }
            }
        });
    }

    function moveDashes(position) {
        const first = Math.ceil((position - EYE) / DASH_EVERY);
        dashes.forEach((dash, n) => {
            const near = Math.max(0.001, (first + n) * DASH_EVERY - position + EYE);
            const far = near + DASH_LENGTH;
            if (far > VIEW) {
                dash.setAttribute('display', 'none');
                return;
            }
            const a = place(near, 1, 0.022);
            const b = place(far, 1, 0.022);
            const left = (point) => 2 * geometry.centre - point.x;
            dash.removeAttribute('display');
            dash.setAttribute('points', `${left(a).toFixed(1)},${a.y.toFixed(1)} ${a.x.toFixed(1)},${a.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)} ${left(b).toFixed(1)},${b.y.toFixed(1)}`);
        });
    }

    // --- The mirror and the dashboard ---

    // The year just passed: at the trip's end that's the last year driven (the wall stands inside its own year)
    function showMirror(index, atEnd) {
        const passed = atEnd && trip.ending.kind !== 'wall' ? index : index - 1;
        const behind = passed >= 0 ? trip.years[passed] : null;
        el.mirror.hidden = !behind;
        if (!behind) {
            delete el.mirror.dataset.year;
            el.mirrorText.textContent = '';
            return;
        }
        el.mirror.dataset.year = String(behind.calendarYear);
        el.mirror.dataset.spent = String(Math.round(behind.spent));
        el.mirrorText.textContent = t('play.mirror.text', { year: behind.calendarYear, age: behind.age, amount: money(behind.spent) });
    }

    function showDashboard(year, index, fraction) {
        // The charge runs from last year's end (the starting balance in the first year) to this year's
        const before = index === 0 ? trip.startBalance : trip.years[index - 1].balance;
        const balance = before + (year.balance - before) * fraction;
        const charge = trip.startBalance > 0 ? balance / trip.startBalance : null;
        const shown = charge === null ? null : Math.round(charge * 100);
        el.chargeFill.style.width = `${charge === null ? (balance > 0 ? 100 : 0) : clamp(charge * 100, 0, 100)}%`;
        el.charge.dataset.level = shown === null || shown >= 50 ? 'high' : shown >= 10 ? 'middle' : 'low';
        el.chargeText.textContent = shown === null ? t('game.chargeNoPercent') : t('game.charge', { percent: shown });
        el.chargeBalance.textContent = t('game.balance', { amount: money(balance) });
        const direction = year.balanceDirection;
        el.chargeArrow.hidden = !direction;
        el.chargeArrow.textContent = direction === 'up' ? '▲' : direction === 'down' ? '▼' : '';
        if (direction) {
            el.charge.dataset.direction = direction;
            el.chargeArrow.dataset.direction = direction;
            el.chargeArrow.setAttribute('aria-label', t(direction === 'up' ? 'play.balance.up' : 'play.balance.down'));
        } else {
            delete el.charge.dataset.direction;
            delete el.chargeArrow.dataset.direction;
            el.chargeArrow.removeAttribute('aria-label');
        }
        el.charge.dataset.charge = shown === null ? '' : String(shown);
        el.charge.dataset.balance = String(Math.round(balance));
        const sources = year.recharge.map((source) => t('game.source.amount', { name: SOURCE_NAMES[source.key](), amount: money(source.amount) }));
        el.charge.classList.toggle('recharging', sources.length > 0);
        el.recharge.hidden = sources.length === 0;
        el.recharge.textContent = sources.length > 0 ? t('game.recharging', { sources: sources.join(', ') }) : '';

        // Two speedometers, each from 0 to a maximum that stays the same for the whole trip (play.js keeps them through
        // every replay), so less spending is always further left: today's dollars, then future dollars
        const dials = shape.dials ?? window.GameTrip.dials(trip);
        const short = year.monthlyDesired - year.monthlySpent;
        showDial(el.today, dials.today.max, year.monthlySpentToday, year.monthlyDesiredToday, 'play.desiredToday');
        showDial(el.future, dials.future.max, year.monthlySpent, year.monthlyDesired, 'play.desired');
        el.spend.classList.toggle('short', short > 0.5);
        el.short.hidden = !(short > 0.5);
        el.short.textContent = short > 0.5 ? t('play.short', { amount: money(short) }) : '';
        el.year.textContent = t('game.yearAge', { year: year.calendarYear, age: year.age });
    }

    // One speedometer: the needle at the month's spend and the mark at the planned one, each at its share of the half
    // circle, resting at the right end above the maximum; the figures under it are the real ones
    function showDial(dial, max, spent, desired, desiredKey) {
        const angle = (value) => (-90 + 180 * clamp(value / max, 0, 1)).toFixed(2);
        dial.needle.setAttribute('transform', `rotate(${angle(spent)} 50 50)`);
        dial.mark.setAttribute('transform', `rotate(${angle(desired)} 50 50)`);
        dial.maxLabel.textContent = window.GameTrip.maxLabel(max);
        dial.spentText.textContent = t('game.monthly', { spent: money(spent) });
        dial.desiredText.textContent = t(desiredKey, { desired: money(desired) });
        dial.box.dataset.spent = String(Math.round(spent));
        dial.box.dataset.desired = String(Math.round(desired));
        dial.box.dataset.max = String(Math.round(max));
    }

    // --- For play.js ---

    function init({ formatMoney }) {
        const id = (name) => document.getElementById(name);
        money = (value) => formatMoney(Math.round(value));
        el = {
            scene: id('road-scene'), mirror: id('road-mirror'), mirrorText: id('road-mirror-text'), dash: id('road-dash'),
            charge: id('road-charge'), chargeFill: id('road-charge-fill'), chargeText: id('road-charge-text'),
            chargeBalance: id('road-charge-balance'), chargeArrow: id('road-charge-arrow'), recharge: id('road-recharge'),
            year: id('road-year'), spend: id('road-spend'), short: id('road-short'),
            today: {
                box: id('road-spend-today'), needle: id('road-today-needle'), mark: id('road-today-mark'), maxLabel: id('road-today-max'),
                spentText: id('road-today-spent-text'), desiredText: id('road-today-desired-text'),
            },
            future: {
                box: id('road-spend'), needle: id('road-needle'), mark: id('road-desired-mark'), maxLabel: id('road-future-max'),
                spentText: id('road-spent-text'), desiredText: id('road-desired-text'),
            },
        };
    }

    // A trip to draw, or none. preview: blank returns signs for `classes`, the asset classes the plan holds.
    // offers: what each year offers ({ year, work, claim, annuity }, POST /api/game/drive's), each drawn as a sign.
    // lastMarker, endPosition: the trip's shape, as the player has it.
    function setTrip(next, given = {}) {
        trip = next;
        shape = { preview: false, classes: [], lastMarker: 0, endPosition: 0, offers: [], dials: null, ...given };
        draw();
    }

    // Everything that follows the car's place. state: the player's; index: the year the car is in.
    function render({ position, state, index, atEnd }) {
        el.scene.dataset.state = state;
        el.dash.hidden = trip === null;
        if (!trip) {
            delete el.scene.dataset.year;
            el.scene.dataset.rough = 'false';
            el.mirror.hidden = true;
            delete el.mirror.dataset.year;
            return;
        }
        if (el.scene.clientWidth !== drawnWidth && el.scene.clientWidth > 0) draw();
        if (!geometry || geometry.width === 0) return;
        const year = trip.years[index];
        const fraction = atEnd ? 1 : clamp(position - index, 0, 1);
        el.scene.dataset.year = String(year.calendarYear);
        el.scene.dataset.rough = String(year.rough && position > index);
        moveThings(position, index);
        moveDashes(position);
        showMirror(index, atEnd);
        showDashboard(year, index, fraction);
    }

    const width = () => drawnWidth;

    return { init, setTrip, render, draw, width, signName, percent };
})();
