// The Life Phases tab's dates and arithmetic, for both pages (#167): which named phases a plan has, when Medicare starts,
// what it's estimated to cost, and an event's age beside its date (#189). Phases are only names: nothing here changes a result. No DOM and no text;
// spending-events.js shows it. Loaded after date-fields.js. tools/life-phases/life-phases.test.mjs pins it.
window.LifePhases = (() => {
    const { isPlausible, addYears, addDays, wholeAge } = window.DateFields;
    const DEFAULT_AGES = { slowGoAge: 75, laterLifeAge: 85 };

    const yearOf = (date) => Number(date.slice(0, 4));
    const later = (a, b) => (a > b ? a : b);
    const earliest = (...dates) => dates.reduce((a, b) => (a < b ? a : b));

    // The first January 1 on which someone is this age
    const januaryAtAge = (birthdate, age) => `${yearOf(birthdate) + age + (birthdate.endsWith('-01-01') ? 0 : 1)}-01-01`;

    // The plan's last day, or null until its dates and years are known
    function lastDayOf({ birthdate, planStart, years }) {
        if (!isPlausible(birthdate) || !isPlausible(planStart) || !(years > 0) || birthdate >= planStart) return null;
        return addDays(addYears(planStart, years), -1);
    }

    // The ages a phase may be set to start at ({ low, high }): every one in it gives a phase inside the plan. Null until
    // the plan is known.
    function ageRange(plan) {
        const last = lastDayOf(plan);
        if (!last) return null;
        return { low: wholeAge(plan.birthdate, plan.planStart), high: wholeAge(plan.birthdate, `${yearOf(last)}-01-01`) };
    }

    // The plan's phases in order, each { key, start, end, fromAge, toAge }: working, goGo, slowGo, laterLife, leaving out
    // any that doesn't occur in it. plan: { birthdate, planStart, years, lastDayOfWork (null without a job), slowGoAge,
    // laterLifeAge }. A later phase starts at its age even while the person still works.
    function phases(plan) {
        const last = lastDayOf(plan);
        if (!last) return [];
        const { birthdate, planStart, slowGoAge, laterLifeAge } = plan;
        const work = isPlausible(plan.lastDayOfWork) && plan.lastDayOfWork >= planStart ? plan.lastDayOfWork : null;
        const laterLife = later(planStart, januaryAtAge(birthdate, laterLifeAge));
        const slowGo = later(planStart, januaryAtAge(birthdate, slowGoAge));
        const goGo = work ? `${yearOf(work) + 1}-01-01` : planStart;
        const nextAged = earliest(slowGo, laterLife);
        return [
            work && { key: 'working', start: planStart, until: earliest(addDays(work, 1), nextAged) },
            { key: 'goGo', start: goGo, until: nextAged },
            { key: 'slowGo', start: slowGo, until: laterLife },
            { key: 'laterLife', start: laterLife, until: addDays(last, 1) },
        ].filter((phase) => phase && phase.start < phase.until && phase.start <= last).map(({ key, start, until }) => {
            const end = earliest(addDays(until, -1), last);
            return { key, start, end, fromAge: wholeAge(birthdate, start), toAge: wholeAge(birthdate, end) };
        });
    }

    // The day Medicare starts: the first of the 65th-birthday month, as the server works it out (SpendingEventRequest)
    const medicareDate = (birthdate) => (isPlausible(birthdate) ? `${addYears(birthdate, 65).slice(0, 7)}-01` : null);

    // Whether Medicare starts during the plan: the household is under 65 when it starts, and it's not over by then
    function medicareApplies(plan) {
        const last = lastDayOf(plan);
        return last !== null && addYears(plan.birthdate, 65) > plan.planStart && medicareDate(plan.birthdate) <= last;
    }

    // The estimate for a household of 1 or 2, a month: in whole dollars, and before rounding for its details. costs: one
    // person's { partB, partD, supplement }, which the page's markup holds (Core's MedicareCosts).
    function medicareEstimate({ partB, partD, supplement }, people) {
        const exact = Math.round((partB + partD + supplement) * people * 100) / 100;
        return { perPerson: Math.round((partB + partD + supplement) * 100) / 100, exact, total: Math.round(exact) };
    }

    // An event's change in monthly spending, signed: Medicare's is its costs less the premium that ends
    const monthlyChange = (event) => (event.kind === 'medicare' ? event.costs - event.premium : event.monthlyChange);

    // --- An event's age, beside its date (#189): a second way to enter the same date, never stored or sent ---

    const dayNumber = (date) => Date.UTC(...date.split('-').map((part, i) => Number(part) - (i === 1 ? 1 : 0)));

    // The birthday at an age (February 29 as February 28 in other years), or null without a plausible birthdate or a
    // whole age
    const dateAtAge = (birthdate, age) => (isPlausible(birthdate) && Number.isInteger(age) && age >= 0 ? addYears(birthdate, age) : null);

    // The age on a date to the nearest whole year: the birthdays had by then, and one more when the next is nearer than
    // the last. Null as wholeAge.
    function nearestAge(birthdate, date) {
        const had = wholeAge(birthdate, date);
        if (had === null) return null;
        const sinceLast = dayNumber(date) - dayNumber(addYears(birthdate, had));
        const untilNext = dayNumber(addYears(birthdate, had + 1)) - dayNumber(date);
        return untilNext < sinceLast ? had + 1 : had;
    }

    // The date a Later-life care event starts with: the birthday at the tab's Later-life care age, or the day the plan
    // starts for someone already past it. Null without a plausible birthdate.
    function careDate({ birthdate, planStart, laterLifeAge }) {
        const birthday = dateAtAge(birthdate, laterLifeAge);
        return birthday !== null && isPlausible(planStart) && birthday < planStart ? planStart : birthday;
    }

    return {
        DEFAULT_AGES, januaryAtAge, ageRange, phases, medicareDate, medicareApplies, medicareEstimate, monthlyChange,
        dateAtAge, nearestAge, careDate,
    };
})();
