// The Scenario runner's per-run results table, sorted by a column heading: which order the runs go in. No DOM, no text
// of its own: app.js draws the table and moves its rows; this only orders the runs. Each run is compared by the figure
// its cell shows (whole dollars, a percent to two decimals), so two cells that read the same are a tie, and ties stay in
// run-number order in both directions. tools/run-sort/run-sort.test.mjs pins it.
window.RunSort = (() => {
    // The headings' runner.table.* key suffixes, in the table's order
    const COLUMNS = ['run', 'endingBalance', 'lowestBalance', 'avgReturn', 'avgTaxRate', 'highestReturn', 'lowestReturn', 'failureYear'];

    // The cells' own formats: app.js's usdFormat (behind formatCurrency) and formatPercent's expression. PagesTests keeps
    // both equal to app.js's.
    const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
    const percentText = (value) => (Number(value) * 100).toFixed(2);

    // A formatted figure read back as a number: its digits and decimal point, negative with a leading minus. A text that
    // reads zero with a minus ("-$0", "-0.00") sits just below a shown zero, and two such texts are equal.
    function readBack(text) {
        const negative = /^\s*[-\u2212]/.test(text);
        const number = Number(text.replace(/[^0-9.]/g, ''));
        if (!negative) return number;
        return number === 0 ? -Number.MIN_VALUE : -number;
    }

    const amount = (value) => readBack(usd.format(Number(value)));
    const rate = (value) => readBack(percentText(value));

    // The number run `index` (its place in result.runs) shows in `column`'s cell; a survivor's failure year is later
    // than any failure
    function key(run, index, column) {
        switch (column) {
            case 'run': return index + 1;
            case 'endingBalance': return amount(run.endingBalance);
            case 'lowestBalance': return amount(run.lowestBalanceValue);
            case 'avgReturn': return rate(run.averageAnnualReturn);
            case 'avgTaxRate': return rate(run.averageTaxRate);
            case 'highestReturn': return rate(run.highestReturnValue);
            case 'lowestReturn': return rate(run.lowestReturnValue);
            case 'failureYear': return run.failed ? run.failureYear : Infinity;
            default: throw new Error(`Unknown column: ${column}`);
        }
    }

    // The run indices in display order, as a new array: run order with no sort, else by the column's figure (descending
    // flips only that comparison), ties by run number ascending
    function order(runs, sort) {
        const indices = runs.map((_, i) => i);
        if (!sort) return indices;
        if (!COLUMNS.includes(sort.column)) throw new Error(`Unknown column: ${sort.column}`);
        const keys = runs.map((run, i) => key(run, i, sort.column));
        const sign = sort.direction === 'descending' ? -1 : 1;
        return indices.sort((a, b) => {
            if (keys[a] < keys[b]) return -sign;
            if (keys[a] > keys[b]) return sign;
            return a - b;
        });
    }

    // The sort after activating `column`'s heading: ascending first, then toggling; another column starts ascending
    function next(sort, column) {
        const direction = sort?.column === column && sort.direction === 'ascending' ? 'descending' : 'ascending';
        return { column, direction };
    }

    // How to rearrange the table from `current` to `target` (both run indices, in order) moving as little as possible:
    // the heaviest set of runs already in target order stays put, an open run (`open(run)`) outweighing every closed one,
    // because a moved open run's year table is laid out again from scratch, which is most of a re-sort's time. The rest
    // are moved, each as [run, the run to insert it before, or null for the end], applied in the order given.
    function moves(current, target, open) {
        const n = current.length;
        const place = new Map(target.map((run, k) => [run, k]));
        const at = current.map((run) => place.get(run));
        const weight = current.map((run) => (open(run) ? n + 1 : 1));
        const best = new Array(n);
        const previous = new Array(n).fill(-1);
        let last = -1;
        for (let i = 0; i < n; i++) {
            best[i] = weight[i];
            for (let j = 0; j < i; j++) {
                if (at[j] < at[i] && best[j] + weight[i] > best[i]) {
                    best[i] = best[j] + weight[i];
                    previous[i] = j;
                }
            }
            if (last < 0 || best[i] > best[last]) last = i;
        }
        const stays = new Set();
        for (let i = last; i >= 0; i = previous[i]) stays.add(current[i]);
        // From the end up, each run that moves goes just before the run that follows it
        const result = [];
        for (let k = target.length - 1; k >= 0; k--) {
            if (!stays.has(target[k])) result.push([target[k], k + 1 < target.length ? target[k + 1] : null]);
        }
        return result;
    }

    return { COLUMNS, key, order, next, moves };
})();
