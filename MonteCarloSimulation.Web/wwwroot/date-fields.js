// The date fields' shared rules, for both the Scenario runner and the Optimizer: which dates are plausible, the date
// arithmetic, and each date field's earliest and latest date. No DOM and no text: inputs.js puts the bounds on the fields
// and shows the messages (Inputs.initDateFields). tools/date-fields/date-fields.test.mjs pins it, and PagesTests keeps
// FIRST_TAX_YEAR equal to Core's FederalTaxBrackets.Year and every date field's name in KINDS.
window.DateFields = (() => {
    // The first tax year the model has brackets for: the plan can't start before it (RunRequest/OptimalRequest)
    const FIRST_TAX_YEAR = 2026;
    // The earliest plan start a page fills in by itself (a visitor may enter an earlier one). Both pages' HTML holds it.
    const FIRST_PLAN_START = '2027-01-01';
    // The bounds a field gets while a date its range depends on isn't plausible yet: they keep the year to four digits
    const EARLIEST = '1900-01-01';
    const LATEST = '2200-12-31';
    // Every date field, by its name without a row's index
    const KINDS = ['birthdate', 'retirementDate', 'socialSecurityStartDate', 'employmentStartDate', 'employmentEndDate',
        'annuityPurchaseDate', 'annuityStartDate', 'graduatedDate'];

    // A complete yyyy-mm-dd date that exists, with a year from 1900 through 2200. While a visitor types, a date field can
    // hold a year such as 0002 for a moment; only a plausible date is followed, looked up or used for a range.
    function isPlausible(value) {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const [y, m, d] = value.split('-').map(Number);
        if (y < 1900 || y > 2200) return false;
        const date = new Date(Date.UTC(y, m - 1, d));
        return date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
    }

    const iso = (date) => date.toISOString().slice(0, 10);

    // Adds whole years to a yyyy-mm-dd date, clamping Feb 29 to Feb 28 in non-leap years (like DateOnly.AddYears)
    function addYears(isoDate, years) {
        const [y, m, d] = isoDate.split('-').map(Number);
        const date = new Date(Date.UTC(y + years, m - 1, d));
        if (date.getUTCMonth() !== m - 1) date.setUTCDate(0);
        return iso(date);
    }

    // Adds whole months to a yyyy-mm-dd date, clamping to the month's last day when the day doesn't exist (like
    // DateOnly.AddMonths: August 31 plus six months is the last day of February)
    function addMonths(isoDate, months) {
        const [y, m, d] = isoDate.split('-').map(Number);
        const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
        return iso(new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))));
    }

    function addDays(isoDate, days) {
        const [y, m, d] = isoDate.split('-').map(Number);
        return iso(new Date(Date.UTC(y, m - 1, d + days)));
    }

    // The visitor's own date, as yyyy-mm-dd
    function today(date = new Date()) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    // The plan start a page opens with: the first day of the visitor's own month, so it moves at most once a month, and
    // never before FIRST_PLAN_START
    function defaultPlanStart(date = new Date()) {
        const first = `${today(date).slice(0, 7)}-01`;
        return isPlausible(first) && first > FIRST_PLAN_START ? first : FIRST_PLAN_START;
    }

    // --- Plan through age (#166): the visitor gives an age, and the pages work out the plan's years from it ---

    const MAX_PLAN_AGE = 110;

    // The birthdays someone born on this date has had by another date, that day included (a February 29 birthday counts
    // from February 28 in other years), or null unless both dates are plausible and the birthdate comes first
    function wholeAge(birthdate, date) {
        if (!isPlausible(birthdate) || !isPlausible(date) || date <= birthdate) return null;
        const age = Number(date.slice(0, 4)) - Number(birthdate.slice(0, 4));
        return addYears(birthdate, age) > date ? age - 1 : age;
    }

    // The age on a date in completed years and months ({ years, months }), or null as wholeAge. The months are added to the
    // birthdate itself, so a short month completes on its last day and the next one on the birth day again.
    function ageOn(birthdate, date) {
        const years = wholeAge(birthdate, date);
        if (years === null) return null;
        let months = 0;
        while (months < 11 && addMonths(birthdate, years * 12 + months + 1) <= date) months++;
        return { years, months };
    }

    // The years from the plan's start to its anniversary that falls while the visitor is this age, or null
    function yearsToAge(birthdate, start, age) {
        const from = wholeAge(birthdate, start);
        return from === null ? null : age - from;
    }

    // Its inverse: the visitor's age when a plan of this many years ends, or null
    function ageAfterYears(birthdate, start, years) {
        const from = wholeAge(birthdate, start);
        return from === null ? null : from + years;
    }

    // The ages a plan may run through ({ low, high }): at least one year, no further than MAX_PLAN_AGE, and no longer than
    // maxYears. Null while the age at the start isn't known.
    function planAgeRange(birthdate, start, maxYears = Infinity) {
        const from = wholeAge(birthdate, start);
        return from === null ? null : { low: from + 1, high: Math.min(MAX_PLAN_AGE, from + maxYears) };
    }

    const plausibleOr = (value, fallback) => (isPlausible(value) ? value : fallback);
    const later = (a, b) => (a > b ? a : b);

    // The day the plan ends (its start plus the horizon), or null until both are known
    function planEnd(facts) {
        const years = Number(facts.years);
        if (!isPlausible(facts.retirementDate) || !(years > 0) || !Number.isInteger(years)) return null;
        const end = addYears(facts.retirementDate, years);
        return isPlausible(end) ? end : null;
    }

    // A field's earliest and latest date ({ min, max }, both plausible). facts: the form's birthdate, retirementDate (the
    // plan start) and years (how long the plan runs), and for an annuity row its purchaseDate (every annuity is bought, #159). A bound
    // whose fact isn't plausible is EARLIEST or LATEST. The bounds match the server's rules or sit inside them.
    function range(kind, facts, todayDate) {
        const birth = isPlausible(facts.birthdate) ? facts.birthdate : null;
        const start = isPlausible(facts.retirementDate) ? facts.retirementDate : null;
        const end = planEnd(facts);
        const bound = (value, fallback) => plausibleOr(value, fallback);
        switch (kind) {
            case 'birthdate':
                return { min: addYears(todayDate, -100), max: todayDate };
            case 'retirementDate':
                return {
                    min: later(`${FIRST_TAX_YEAR}-01-01`, birth ? addDays(birth, 1) : EARLIEST),
                    max: bound(birth && addYears(birth, 100), LATEST),
                };
            case 'socialSecurityStartDate':
                return { min: bound(birth && addYears(birth, 62), EARLIEST), max: bound(birth && addYears(birth, 70), LATEST) };
            case 'employmentStartDate':
                // A job already running may start before the plan
                return { min: birth ?? EARLIEST, max: bound(end && addDays(end, -1), LATEST) };
            case 'employmentEndDate':
                return { min: bound(start && addDays(start, 1), EARLIEST), max: end ?? LATEST };
            case 'annuityPurchaseDate':
                return { min: start ?? EARLIEST, max: bound(end && addDays(end, -1), LATEST) };
            case 'graduatedDate': {
                // A Graduated Withdrawals change starts on January 1 of year 1 to the plan's last model year: the plan end's
                // year, or the year before when the plan ends on January 1 (MoneyArrival.LastYear)
                const lastYear = end && Number(end.slice(0, 4)) - (end.endsWith('-01-01') ? 1 : 0);
                return {
                    min: bound(start && `${Number(start.slice(0, 4)) + 1}-01-01`, EARLIEST),
                    max: bound(end && `${lastYear}-01-01`, LATEST),
                };
            }
            case 'annuityStartDate': {
                const bought = isPlausible(facts.purchaseDate) ? facts.purchaseDate : null;
                return { min: bound(bought && addDays(bought, 1), EARLIEST), max: bound(bought && addYears(bought, 2), LATEST) };
            }
            default:
                return { min: EARLIEST, max: LATEST };
        }
    }

    // Whether a yyyy-mm-dd date is within { min, max }, both ends included (yyyy-mm-dd strings sort as dates)
    const inRange = (value, { min, max }) => value >= min && value <= max;

    return {
        FIRST_TAX_YEAR, FIRST_PLAN_START, EARLIEST, LATEST, KINDS,
        isPlausible, addYears, addMonths, addDays, today, defaultPlanStart, range, inRange,
        wholeAge, ageOn, yearsToAge, ageAfterYears, planAgeRange,
    };
})();
