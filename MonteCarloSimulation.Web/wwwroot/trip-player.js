// The player under a trip (game-trip.js): where the car is, in years driven, and whether it's parked, driving, paused or
// at its ending. The Scenario runner's Game tab (game.js) and Play the game (play.js, #190) draw the same trip two ways
// and share this, so play, pause, speed, the progress bar and a year at a time behave alike. No drawing and no text: the
// page gives onChange, which redraws everything that follows the position.
//
// Time comes from the frame stamps the browser hands requestAnimationFrame, never from Date (the browser tests hold Date
// still). With "reduce motion" nothing plays: step moves a year at a time. tools/trip-player/trip-player.test.mjs pins it.
window.TripPlayer = (() => {
    const SECONDS_PER_YEAR = 2;
    const SPEEDS = [0.5, 1, 2, 4];   // a player opens at the first
    const AFTER_LAST_MARKER = 0.45;  // years of road from the last marker to the finish, or to where the preview pulls over
    const INTO_WALL = 0.5;           // how far into the wall's year the car gets before the wall
    const MAX_FRAME_MS = 100;        // a frame after the tab was in the background counts as this much at most
    const END_STATES = { finish: 'finished', arrived: 'arrived', wall: 'wall', preview: 'preview-end' };

    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

    // options:
    //   onChange        () => called after every change of position, state or speed
    //   reducedMotion   () => whether the visitor asked for no motion (the browser's setting by default)
    //   requestFrame, cancelFrame   the browser's by default; a test gives its own
    function create(options = {}) {
        const onChange = options.onChange ?? (() => { });
        const reducedMotion = options.reducedMotion ?? (() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const requestFrame = options.requestFrame ?? ((callback) => requestAnimationFrame(callback));
        const cancelFrame = options.cancelFrame ?? ((id) => cancelAnimationFrame(id));

        let trip = null;
        let position = 0;                // years driven
        let state = 'parked';
        let speed = SPEEDS[0];
        let dragging = false;            // the visitor holds the progress bar's dot
        let resumeAfterDrag = false;
        let frameId = null;
        let lastStamp = null;

        // --- The trip's shape ---

        const yearCount = () => trip.years.length;
        // The wall stands in its own year, which has no marker: the car gets part of the way into it
        const lastMarker = () => (trip.ending.kind === 'wall' ? yearCount() - 1 : yearCount());
        const endPosition = () => (trip.ending.kind === 'wall' ? yearCount() - 1 + INTO_WALL : yearCount() + AFTER_LAST_MARKER);
        const atEnd = () => trip !== null && position >= endPosition();
        const endState = () => END_STATES[trip.ending.kind];
        // The year the car is in: (i, i + 1] is year i, so at a year's marker its own figures still show
        const shownIndex = () => clamp(Math.ceil(position - 1e-9) - 1, 0, yearCount() - 1);

        // --- Playing ---

        function stop() {
            if (frameId !== null) cancelFrame(frameId);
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
            else frameId = requestFrame(frame);
            onChange();
        }

        function play() {
            if (!trip || reducedMotion()) return;
            if (atEnd()) position = 0;
            state = 'driving';
            stop();
            onChange();
            frameId = requestFrame(frame);
        }

        function pause() {
            if (state !== 'driving') return;
            stop();
            state = 'paused';
            onChange();
        }

        // A year at a time (reduced motion, and the progress bar's arrow keys). The last step goes from the last marker
        // to the trip's end.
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
            onChange();
        }

        // The progress bar: the trip moved to a point the visitor chose. With reduced motion it lands on a whole year (or
        // the end); a trip being played goes on from there.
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
            onChange();
        }

        function resume() {
            if (!trip || reducedMotion() || atEnd()) return;
            state = 'driving';
            stop();
            onChange();
            frameId = requestFrame(frame);
        }

        // To the start (Home) or the end (End)
        function jump(toEnd) {
            if (!trip) return;
            stop();
            position = toEnd ? endPosition() : 0;
            state = atEnd() ? endState() : 'parked';
            onChange();
        }

        // Holding the progress bar's dot pauses a playing trip; letting go plays on if it was playing
        function hold() {
            dragging = true;
            resumeAfterDrag = state === 'driving';
            if (resumeAfterDrag) {
                stop();
                state = 'paused';
                onChange();
            }
        }

        function release() {
            if (!dragging) return;
            dragging = false;
            if (resumeAfterDrag) resume();
            else onChange();
            resumeAfterDrag = false;
        }

        function nextSpeed() {
            speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
            onChange();
        }

        // A new trip, or none. restart: from the first year, parked; otherwise the place is kept (a redraw in another
        // language), held to the new trip's length. The page redraws after it: nothing is announced here.
        function setTrip(next, { restart = true } = {}) {
            trip = next;
            if (restart || !trip) {
                stop();
                position = 0;
                state = 'parked';
            } else {
                position = Math.min(position, endPosition());
            }
        }

        // After a redraw that kept a playing trip: the frames go on
        function keepRunning() {
            if (state === 'driving' && frameId === null) frameId = requestFrame(frame);
        }

        // The progress bar (a range input whose value is the position): holding its dot, moving it, letting go, and the
        // keys: the arrows move a year, Home and End go to the start and the end
        function attachProgress(input) {
            input.addEventListener('pointerdown', hold);
            input.addEventListener('input', () => seek(Number(input.value)));
            input.addEventListener('change', release);
            input.addEventListener('pointerup', release);
            input.addEventListener('pointercancel', release);
            input.addEventListener('keydown', (e) => {
                if (!trip) return;
                const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
                if (!move && e.key !== 'Home' && e.key !== 'End') return;
                e.preventDefault();
                if (move) step(move);
                else jump(e.key === 'End');
            });
        }

        return {
            get trip() { return trip; },
            get position() { return position; },
            get state() { return state; },
            get speed() { return speed; },
            get dragging() { return dragging; },
            yearCount, lastMarker, endPosition, atEnd, endState, shownIndex,
            play, pause, step, seek, resume, jump, hold, release, nextSpeed, setTrip, keepRunning, attachProgress,
        };
    }

    return { SECONDS_PER_YEAR, SPEEDS, AFTER_LAST_MARKER, INTO_WALL, MAX_FRAME_MS, create };
})();
