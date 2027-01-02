// Play the game's decisions (#190; specs/036-play-the-game): what the page keeps while a trip is driven with decisions.
// The list of decisions made on the road, the market of the run being driven as POST /api/game/drive takes it, the body
// of that request, and what a year offers, read from that endpoint's answer. The rules themselves - what each decision
// does to the plan, and which are open in a year - are the server's (GameDecisions); nothing here works them out.
// No DOM and no text. tools/drive-decisions/drive-decisions.test.mjs pins it.
window.DriveDecisions = (() => {
    // The − and + under the speedometer change the monthly spend by this much, in today's dollars
    const STEP = 100;
    const WORK = ['stopWork', 'keepWorking', 'returnToWork'];

    // The market of one run of /api/run's answer: the order and conversion line the engine picked, and each model year's
    // return - the run's years, then the years it carried on for - with its return per asset class when the run has them
    function pathOf(run, output) {
        const years = run.years.concat(run.laterYears ?? []).map((year) => {
            const given = { rate: year.rateOfReturn };
            if (year.stockReturn != null && year.bondReturn != null && year.cashReturn != null) {
                Object.assign(given, { stock: year.stockReturn, bond: year.bondReturn, cash: year.cashReturn });
            }
            return given;
        });
        return { withdrawalStrategy: output.withdrawalStrategy, rothConversionTarget: output.rothConversionTarget, years };
    }

    // The decisions of one trip, in year order. A decision is { year, kind, ... } as the endpoint takes it.
    function create() {
        let list = [];

        const lastYear = () => (list.length > 0 ? list[list.length - 1].year : null);
        // A decision can be made in the last decision's year or later: earlier years are only re-watched
        const open = (year) => lastYear() === null || year >= lastYear();
        const spendIn = (year) => list.find((each) => each.kind === 'spend' && each.year === year)?.monthlyChange ?? 0;
        const has = (year, kinds) => list.some((each) => each.year === year && kinds.includes(each.kind));

        // Adds a decision; false when its year is one already driven past, or the year has one of its kind (a spend
        // excepted: a year's spend changes add up to one, and cancel out to none; an annuity may be bought again)
        function add(decision) {
            const { year, kind } = decision;
            if (!open(year)) return false;
            if (kind === 'spend') {
                const change = spendIn(year) + decision.monthlyChange;
                const rest = list.filter((each) => !(each.kind === 'spend' && each.year === year));
                list = change === 0 ? rest : rest.concat({ ...decision, monthlyChange: change });
                return true;
            }
            if (WORK.includes(kind) ? has(year, WORK) : kind !== 'annuity' && has(year, [kind])) return false;
            list = list.concat({ ...decision });
            return true;
        }

        return {
            add,
            open,
            spendIn,
            lastYear,
            all: () => list.map((each) => ({ ...each })),
            // Every spend change so far, a month, in today's dollars
            spendChange: () => list.reduce((sum, each) => sum + (each.kind === 'spend' ? each.monthlyChange : 0), 0),
            get count() { return list.length; },
            restore: (saved) => { list = saved.map((each) => ({ ...each })); },
            clear: () => { list = []; },
        };
    }

    // POST /api/game/drive's body: the plan as first posted to /api/run, the market, the decisions
    const body = (plan, market, decisions) => ({ plan, market, decisions });

    // What a calendar year offers, from the endpoint's answer: { year, spend, work, claim, annuity } or null when the
    // year is the plan's last, lies before the last decision, or there's no answer yet
    const offerIn = (answer, year) => answer?.offers?.find((offer) => offer.year === year) ?? null;

    // The monthly spend shown between − and +, in today's dollars: the year's own, as the speedometer above gives it with
    // the plan's spending events in it, plus what was decided this year, which starts next January
    const plannedMonthly = (year, decidedNow) => Math.max(0, year.monthlyDesiredToday + decidedNow);

    return { STEP, pathOf, create, body, offerIn, plannedMonthly };
})();
