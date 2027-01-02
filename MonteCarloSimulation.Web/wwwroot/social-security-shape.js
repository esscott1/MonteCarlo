// Social Security's adjustment for when a benefit starts, as SocialSecurityCurve (the Optimizer) reads a claim: the
// share of the benefit at full retirement age (67) that a claim at another age gets. The Scenario runner's Optimize
// Social Security, Gordon and Play the game's advisor all move a benefit along it. No DOM and no text;
// tools/social-security-shape/social-security-shape.test.mjs pins it.
window.SocialSecurityShape = (() => {
    const FULL_AGE = 67;
    const EARLIEST = 62;
    const LATEST = 70;

    // The share a claim at this age in months gets: 5/9% less a month for the first 36 months early, 5/12% after (30%
    // less at 62), and 2/3% more a month to 70 (24% more)
    function shareAtMonths(months) {
        const early = Math.min(Math.max(FULL_AGE * 12 - months, 0), 60);
        if (early > 0) return 1 - (5 / 9 * Math.min(early, 36) + 5 / 12 * Math.max(0, early - 36)) / 100;
        return 1 + 0.24 * Math.min(Math.max(months - FULL_AGE * 12, 0), 36) / 36;
    }

    // The share a claim starting on this date gets (yyyy-mm-dd dates): the age in whole months on it, held to 62-70
    function shareOnDate(birth, start) {
        const [by, bm, bd] = birth.split('-').map(Number);
        const [sy, sm, sd] = start.split('-').map(Number);
        const months = Math.min(Math.max((sy - by) * 12 + sm - bm - (sd < bd ? 1 : 0), EARLIEST * 12), LATEST * 12);
        return shareAtMonths(months);
    }

    return { FULL_AGE, EARLIEST, LATEST, shareAtMonths, shareOnDate };
})();
