// Checks the player under a trip (wwwroot/trip-player.js; run by ci.yml: node --test), which the Scenario runner's Game
// tab and Play the game share: time only from frame stamps, the speeds, the progress bar's hold and release, a year at a
// time, and where a trip stops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {} };
vm.runInNewContext(readFileSync(join(wwwroot, 'trip-player.js'), 'utf8'), context);
const { TripPlayer } = context.window;

const trip = (years, kind = 'finish') => ({ years: Array.from({ length: years }, (_, i) => ({ calendarYear: 2027 + i })), ending: { kind } });

// A player whose frames the test hands out itself: tick(ms) runs the waiting frame at that stamp
function player({ reduced = false, years = 5, kind = 'finish' } = {}) {
    let waiting = null;
    let changes = 0;
    const motion = { reduced };
    const p = TripPlayer.create({
        onChange: () => { changes++; },
        reducedMotion: () => motion.reduced,
        requestFrame: (callback) => { waiting = callback; return 1; },
        cancelFrame: () => { waiting = null; },
    });
    p.setTrip(trip(years, kind));
    return {
        p, motion,
        tick(stamp) { const run = waiting; waiting = null; if (run) run(stamp); return !!run; },
        get waiting() { return waiting !== null; },
        get changes() { return changes; },
    };
}

test('a new trip is parked at the start, at the slowest speed', () => {
    const { p } = player();
    assert.equal(p.state, 'parked');
    assert.equal(p.position, 0);
    assert.equal(p.speed, 0.5);
    assert.deepEqual([...TripPlayer.SPEEDS], [0.5, 1, 2, 4]);
});

test('time advances only from the frames\' stamps: 2 seconds a year at 1x', () => {
    const h = player();
    h.p.nextSpeed(); // 1x
    h.p.play();
    assert.equal(h.p.state, 'driving');
    h.tick(1000); // the first frame only notes the time
    assert.equal(h.p.position, 0);
    h.tick(1050);
    assert.ok(Math.abs(h.p.position - 0.025) < 1e-12);
    h.tick(1100);
    assert.ok(Math.abs(h.p.position - 0.05) < 1e-12);
    // No frame, no movement, however long it takes
    assert.ok(Math.abs(h.p.position - 0.05) < 1e-12);
});

test('a frame after a long gap counts as a tenth of a second at most', () => {
    const h = player();
    h.p.nextSpeed();
    h.p.play();
    h.tick(0);
    h.tick(60_000);
    assert.ok(Math.abs(h.p.position - 0.05) < 1e-12);
});

test('the speed cycles 0.5x, 1x, 2x, 4x and back, and scales the drive', () => {
    const h = player();
    const seen = [h.p.speed];
    for (let i = 0; i < 4; i++) { h.p.nextSpeed(); seen.push(h.p.speed); }
    assert.deepEqual(seen, [0.5, 1, 2, 4, 0.5]);
    h.p.play();
    h.tick(0);
    h.tick(100);
    assert.ok(Math.abs(h.p.position - 0.025) < 1e-12); // 0.1 s at 0.5x
});

test('pause stops the frames; play goes on from the same place', () => {
    const h = player();
    h.p.play();
    h.tick(0);
    h.tick(100);
    const at = h.p.position;
    h.p.pause();
    assert.equal(h.p.state, 'paused');
    assert.equal(h.waiting, false);
    h.p.play();
    h.tick(5000);
    assert.equal(h.p.position, at);
    h.tick(5100);
    assert.ok(h.p.position > at);
});

test('a trip stops at its ending, in the ending\'s state, and Play starts it again', () => {
    for (const [kind, state, end] of [['finish', 'finished', 2.45], ['arrived', 'arrived', 2.45], ['preview', 'preview-end', 2.45], ['wall', 'wall', 1.5]]) {
        const h = player({ years: 2, kind });
        assert.equal(h.p.endPosition(), end, kind);
        h.p.play();
        let stamp = 0;
        while (h.tick(stamp)) stamp += 100;
        assert.equal(h.p.position, end, kind);
        assert.equal(h.p.state, state, kind);
        assert.equal(h.p.atEnd(), true);
        h.p.play();
        assert.equal(h.p.position, 0);
        assert.equal(h.p.state, 'driving');
    }
});

test('the year shown: a year\'s own figures still show at its marker', () => {
    const { p } = player({ reduced: true });
    assert.equal(p.shownIndex(), 0);
    p.seek(1);
    assert.equal(p.shownIndex(), 0);
    p.step(1);
    assert.equal(p.position, 2);
    assert.equal(p.shownIndex(), 1);
});

test('holding the bar pauses a playing trip, and letting go plays on', () => {
    const h = player();
    h.p.play();
    h.tick(0);
    h.p.hold();
    assert.equal(h.p.state, 'paused');
    assert.equal(h.p.dragging, true);
    h.p.seek(3.2);
    assert.equal(h.p.position, 3.2);
    assert.equal(h.p.state, 'paused');
    h.p.release();
    assert.equal(h.p.state, 'driving');
    assert.equal(h.p.dragging, false);
    assert.equal(h.waiting, true);
});

test('a paused trip stays paused after the bar is let go', () => {
    const h = player();
    h.p.hold();
    h.p.seek(2.5);
    h.p.release();
    assert.equal(h.p.state, 'paused');
    assert.equal(h.waiting, false);
    h.p.hold();
    h.p.seek(0);
    h.p.release();
    assert.equal(h.p.state, 'parked');
});

test('letting go at the end leaves the trip at its ending', () => {
    const h = player();
    h.p.play();
    h.p.hold();
    h.p.seek(99);
    h.p.release();
    assert.equal(h.p.state, 'finished');
    assert.equal(h.waiting, false);
});

test('with reduced motion nothing plays, and the trip moves a year at a time to its end and back', () => {
    const h = player({ reduced: true, years: 3 });
    h.p.play();
    assert.equal(h.p.state, 'parked');
    assert.equal(h.waiting, false);
    const forward = [];
    for (let i = 0; i < 4; i++) { h.p.step(1); forward.push([h.p.position, h.p.state]); }
    assert.deepEqual(forward, [[1, 'paused'], [2, 'paused'], [3.45, 'finished'], [3.45, 'finished']]);
    const back = [];
    for (let i = 0; i < 4; i++) { h.p.step(-1); back.push([h.p.position, h.p.state]); }
    assert.deepEqual(back, [[2, 'paused'], [1, 'paused'], [0, 'parked'], [0, 'parked']]);
});

test('with reduced motion the wall\'s year has no stop of its own', () => {
    const h = player({ reduced: true, years: 3, kind: 'wall' });
    h.p.step(1);
    h.p.step(1);
    assert.equal(h.p.position, 2);
    h.p.step(1);
    assert.deepEqual([h.p.position, h.p.state], [2.5, 'wall']);
    h.p.step(-1);
    assert.deepEqual([h.p.position, h.p.state], [2, 'paused']);
});

test('with reduced motion the bar lands on whole years, or the end', () => {
    const { p } = player({ reduced: true, years: 3 });
    p.seek(1.4);
    assert.equal(p.position, 1);
    p.seek(1.6);
    assert.equal(p.position, 2);
    p.seek(2.1);
    assert.equal(p.position, 2);
    p.seek(3.3);
    assert.equal(p.position, 3.45);
    assert.equal(p.state, 'finished');
});

test('Home and End go to the start and the end', () => {
    const { p } = player();
    p.jump(true);
    assert.deepEqual([p.position, p.state], [5.45, 'finished']);
    p.jump(false);
    assert.deepEqual([p.position, p.state], [0, 'parked']);
});

test('a new trip restarts; a redrawn one keeps its place, held to its length', () => {
    const h = player({ years: 10 });
    h.p.seek(8);
    h.p.setTrip(trip(10), { restart: false });
    assert.equal(h.p.position, 8);
    assert.equal(h.p.state, 'paused');
    h.p.setTrip(trip(3), { restart: false });
    assert.equal(h.p.position, 3.45);
    h.p.setTrip(trip(3));
    assert.deepEqual([h.p.position, h.p.state], [0, 'parked']);
    h.p.setTrip(null);
    assert.equal(h.p.trip, null);
    assert.equal(h.p.atEnd(), false);
    h.p.play();
    h.p.step(1);
    assert.equal(h.p.state, 'parked');
});

test('a playing trip that was redrawn keeps its frames', () => {
    const h = player();
    h.p.play();
    h.tick(0);
    h.p.setTrip(trip(5), { restart: false });
    h.p.keepRunning();
    assert.equal(h.waiting, true);
    assert.equal(h.p.state, 'driving');
});

test('every change is told to the page', () => {
    const h = player();
    const before = h.changes;
    h.p.nextSpeed();
    h.p.step(1);
    h.p.seek(2);
    h.p.jump(false);
    assert.equal(h.changes, before + 4);
});
