// game-launch.js (#200): a planner page's inputs handed to the game in a new tab, and a recommendation as a runner plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (name) => fs.readFileSync(new URL(`../../MonteCarloSimulation.Web/wwwroot/${name}`, import.meta.url), 'utf8');
const example = (page) => JSON.parse(fs.readFileSync(new URL(`../inputs-file/version-3-${page}.json`, import.meta.url), 'utf8')).inputs;
const plain = (value) => JSON.parse(JSON.stringify(value));

// A tab: its session, its address and what opening another did
function tab({ session = {}, hash = '', opens = () => ({}), storage = {} } = {}) {
    const items = new Map(Object.entries(session));
    const opened = [];
    const location = { pathname: '/play.html', search: '', hash };
    const window = {
        sessionStorage: {
            getItem: (key) => items.get(key) ?? null,
            setItem: (key, value) => items.set(key, value),
            removeItem: (key) => items.delete(key),
            ...storage,
        },
        location,
        history: { state: null, replaceState: (state, title, url) => { location.hash = ''; location.replaced = url; } },
        open: (url, target) => {
            opened.push({ url, target, session: Object.fromEntries(items) });
            return opens();
        },
    };
    const context = vm.createContext({ window });
    vm.runInContext(read('inputs-file.js'), context);
    vm.runInContext(read('game-launch.js'), context);
    return { GameLaunch: window.GameLaunch, InputsFile: window.InputsFile, items, opened, location };
}

const launchOf = (page, from = page) => ({ from, page, day: '2027-01-15', inputs: example(page) });

for (const page of ['runner', 'optimizer']) {
    test(`a ${page} plan opens the game with it, leaves nothing behind, and arrives as its file would`, () => {
        const planner = tab({ session: { playPlan: 'an older plan' } });
        assert.equal(planner.GameLaunch.open(launchOf(page)), true);
        assert.equal(planner.opened.length, 1);
        assert.equal(planner.opened[0].url, 'play.html#launch');
        assert.equal(planner.opened[0].target, '_blank');
        assert.equal(planner.items.has('playLaunch'), false);

        // The new tab starts with a copy of the session
        const game = tab({ session: planner.opened[0].session, hash: '#launch' });
        const { launch } = plain(game.GameLaunch.take());
        assert.equal(launch.from, page);
        assert.deepEqual(launch.file, { page, saved: '2027-01-15', inputs: example(page) });
        assert.equal(game.items.has('playLaunch'), false);
        assert.equal(game.location.replaced, '/play.html');
        // Read once: a reload is an ordinary visit
        assert.deepEqual(plain(game.GameLaunch.take()), {});
    });
}

test('a blocked tab, or a session that can\'t be written, opens nothing and leaves nothing', () => {
    const blocked = tab({ opens: () => null });
    assert.equal(blocked.GameLaunch.open(launchOf('runner')), false);
    assert.equal(blocked.items.has('playLaunch'), false);

    const throws = tab({ opens: () => { throw new Error('no'); } });
    assert.equal(throws.GameLaunch.open(launchOf('runner')), false);
    assert.equal(throws.items.has('playLaunch'), false);

    const refuse = () => { throw new Error('no storage'); };
    const noStorage = tab({ storage: { getItem: refuse, setItem: refuse, removeItem: refuse } });
    assert.equal(noStorage.GameLaunch.open(launchOf('runner')), false);
    assert.equal(noStorage.opened.length, 0);
});

test('an expected plan that isn\'t there, or can\'t be read, is missing', () => {
    const good = { version: 1, from: 'runner', file: tab().InputsFile.build('runner', '2027-01-15', example('runner')) };
    const sent = (launch) => plain(tab({ hash: '#launch', session: { playLaunch: typeof launch === 'string' ? launch : JSON.stringify(launch) } }).GameLaunch.take());
    assert.ok(sent(good).launch);
    for (const bad of ['{', 'null', { ...good, version: 2 }, { ...good, from: 'elsewhere' }, { ...good, file: '{}' }, { version: 1, from: 'runner' }]) {
        assert.deepEqual(sent(bad), { missing: true });
    }
    const none = tab({ hash: '#launch' });
    assert.deepEqual(plain(none.GameLaunch.take()), { missing: true });
    assert.equal(none.location.hash, '');
    const refuse = () => { throw new Error('no storage'); };
    assert.deepEqual(plain(tab({ hash: '#launch', storage: { getItem: refuse, removeItem: refuse } }).GameLaunch.take()), { missing: true });
});

test('an ordinary visit has no launch, and clears a stray one', () => {
    const visit = tab({ session: { playLaunch: '{}' } });
    assert.deepEqual(plain(visit.GameLaunch.take()), {});
    assert.equal(visit.items.has('playLaunch'), false);
});

const optimum = (more = {}) => ({ recommended: { spendAtMidpoint: 109162.9, startDate: '2036-07-07', monthlyBenefit: 4321.5 }, purchase: null, ...more });
const recommend = (more) => {
    const { GameLaunch, InputsFile } = tab();
    const plan = GameLaunch.recommended({ shared: example('optimizer').shared, optimum: optimum(), mix: null, rateSex: 'male', ...more });
    // Every one is a file the game can read
    assert.ok(InputsFile.parse(InputsFile.build('runner', '2027-01-15', plan)).file);
    return plain(plan);
};

test('a recommendation is the page\'s plan with its spend and Social Security, rounded as the hand-off rounds', () => {
    assert.deepEqual(recommend(), {
        shared: example('optimizer').shared,
        runner: { monthlySpending: '9097', iterations: '99', socialSecurity: { startDate: '2036-07-07', monthlyAmount: '4322' }, annuities: [] },
    });
    assert.deepEqual(recommend({ optimum: optimum({ purchase: { amount: 0 } }) }).runner.annuities, []);
});

test('a mix decision gives the mix the result was found with, and changes nothing else', () => {
    const { shared } = recommend({ mix: { kept: false, chosen: { stocks: 0.15, bonds: 0.55, cash: 0.3 } } });
    const before = example('optimizer').shared;
    assert.deepEqual(shared, { ...before, assets: { ...before.assets, stockAllocation: '15', bondAllocation: '55', cashAllocation: '30' } });
});

test('each annuity bought is a SPIA on its date, with its money, its COLA and whose rate priced it', () => {
    const { runner } = recommend({
        rateSex: 'female',
        optimum: optimum({
            purchase: { amount: 1000000, funding: 'TaxDeferred', annualIncrease: 0, monthlyPayment: 6314 },
            arrivalPurchases: [{ amount: 800000, funding: 'AfterTax', annualIncrease: 0.02, purchaseDate: '2038-01-01', arrivalIndex: 0 }],
        }),
    });
    const row = { type: 'spia', ownQuote: false, rateSex: 'female' };
    assert.deepEqual(runner.annuities, [
        { ...row, price: '1000000', paidWith: 'taxDeferred', purchaseDate: example('optimizer').shared.balancesAsOf, cola: false },
        { ...row, price: '800000', paidWith: 'afterTax', purchaseDate: '2038-01-01', cola: true },
    ]);
});
