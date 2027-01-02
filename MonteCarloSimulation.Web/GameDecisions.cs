using System.Text.Json;
using MonteCarloSimulation.Core;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // Play the game's decisions (#190), turned into the plan they leave: the one place that knows what a decision made on
    // the road does, and which decisions are open in a year. A decision made in calendar year Y changes the plan only from
    // January 1 of Y+1, so the years already driven stay as they were when the same market is replayed
    // (MonteCarloEngine.Replay; Core's ReplayTests):
    //   spend          a spending event from January 1, Y+1: the month's change × 12 a year, in today's dollars
    //   stopWork       the job (or the return to it) ends on December 31, Y
    //   keepWorking    in the year the last day of work falls in: work goes on from January 1, Y+1 to the plan's last day
    //   returnToWork   after stopping, before 70: the same job at the same pay from January 1, Y+1 to the plan's last day
    //   claim          Social Security starts on January 1, Y+1, at the amount the plan's own claim gives for the age then
    //                  (SocialSecurityCurve.FromClaim, as Optimize reads a claim), in whole dollars
    //   annuity        a SPIA bought on January 1, Y+1 with the named money, paying today's rate for the age then
    // The plan's own dates play out unless a decision changes them.
    public sealed class GameDecisions
    {
        public const double MinAnnuity = 10_000, MaxAnnuity = 100_000_000;
        public const int MinClaimAge = SocialSecurityCurve.EarliestAge, MaxClaimAge = SocialSecurityCurve.LatestAge;
        public const int LastReturnAge = 70, MinAnnuityAge = 55, MaxAnnuityAge = 80;
        public const string DefaultSpendName = "Spending change";
        public const string LeftOutReturnToWork = "returnToWork", LeftOutSpendChanges = "spendChanges";

        private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

        private readonly RunRequest _plan;
        private readonly DateOnly _birth, _planEnd, _planLastDay;
        private readonly int _firstYear, _lastYear;
        private readonly SocialSecurityCurve _curve;
        private readonly Func<double, double> _ratePer100k;

        // The plan as driven so far
        private readonly List<WorkPeriod> _work = [];          // the job's stretch first; empty without a job
        private readonly List<(DateOnly Date, double Monthly, string Name)> _spends = [];
        private readonly List<AnnuityRequest> _bought = [];
        private DateOnly _claimStart;
        private double _claimMonthly;
        private double _desiredMonthly;
        private int _lastYearDecided = int.MinValue, _workDecided = int.MinValue, _spendDecided = int.MinValue;

        public Dictionary<string, string> Errors { get; } = [];

        // plan: a validated /api/run body. ratePer100k: today's best SPIA payout a month per $100,000 at an age.
        private GameDecisions(RunRequest plan, Func<double, double> ratePer100k)
        {
            _plan = plan;
            _ratePer100k = ratePer100k;
            _birth = plan.Birthdate;
            _planEnd = plan.RetirementDate.AddYears(plan.Years);
            _planLastDay = _planEnd.AddDays(-1);
            _firstYear = plan.RetirementDate.Year;
            _lastYear = _planLastDay.Year;
            _curve = SocialSecurityCurve.FromClaim(_birth, plan.SocialSecurityStartDate, plan.SocialSecurityMonthlyAmount);
            _claimStart = plan.SocialSecurityStartDate;
            _claimMonthly = plan.SocialSecurityMonthlyAmount;
            _desiredMonthly = plan.Withdrawal / 12;
            if (plan.Employment is { HasJob: true, StartDate: { } start, EndDate: { } end }) _work.Add(new WorkPeriod(start, end));
        }

        // The plan with the decisions applied in order, or Errors (keyed decisions[i].<field>) when one can't be made
        public static GameDecisions Apply(RunRequest plan, IReadOnlyList<GameDecision>? decisions, Func<double, double> ratePer100k)
        {
            var road = new GameDecisions(plan, ratePer100k);
            if (decisions is null) return road;
            if (decisions.Count > GameDriveRequest.MaxDecisions)
            {
                road.Errors["decisions"] = $"At most {GameDriveRequest.MaxDecisions} decisions.";
                return road;
            }
            for (int i = 0; i < decisions.Count && road.Errors.Count == 0; i++) road.Take(decisions[i], $"decisions[{i}]");
            return road;
        }

        // --- Which decisions are open ---

        private static DateOnly NextJanuary(int year) => new(year + 1, 1, 1);

        private bool InPlan(int year) => year >= _firstYear && year < _lastYear;

        private int MonthsOldOn(DateOnly date) =>
            (date.Year - _birth.Year) * 12 + date.Month - _birth.Month - (date.Day < _birth.Day ? 1 : 0);

        // Social Security's monthly amount for a claim on `date`, in whole dollars of today
        private double BenefitOn(DateOnly date) =>
            Math.Round(_curve.MonthlyBenefitAtMonths(MonthsOldOn(date)), MidpointRounding.AwayFromZero);

        private string? WorkOpen(int year)
        {
            if (_work.Count == 0 || _workDecided == year) return null;
            var current = _work[^1];
            var yearEnd = new DateOnly(year, 12, 31);
            if (current.Start <= yearEnd && current.End > yearEnd) return GameDecision.StopWork;
            if (current.End.Year == year && current.End < _planLastDay) return GameDecision.KeepWorking;
            if (current.End.Year < year && year - _birth.Year < LastReturnAge) return GameDecision.ReturnToWork;
            return null;
        }

        private bool ClaimOpen(int year)
        {
            var date = NextJanuary(year);
            return _claimMonthly > 0 && _plan.SocialSecurityMonthlyAmount > 0
                && date >= _birth.AddYears(MinClaimAge) && date <= _birth.AddYears(MaxClaimAge) && _claimStart > date;
        }

        // The age on the next January 1, as the rate takes it (days / 365.25, priced at the nearest birthday)
        private double AnnuityAge(int year) => (NextJanuary(year).DayNumber - _birth.DayNumber) / 365.25;

        private bool AnnuityOpen(int year)
        {
            double nearest = Math.Round(AnnuityAge(year), MidpointRounding.AwayFromZero);
            return (_plan.Annuities?.Count ?? 0) + _bought.Count < AnnuityRequest.MaxRows && nearest >= MinAnnuityAge && nearest <= MaxAnnuityAge;
        }

        private bool PaidIn(int year)
        {
            var from = new DateOnly(year, 1, 1);
            var to = new DateOnly(year, 12, 31);
            return _work.Any(stretch => stretch.Start <= to && stretch.End >= from);
        }

        // What the road offers in each year from the last decision's on (all of them before any), as the plan now stands
        public IReadOnlyList<GameOffer> Offers()
        {
            var offers = new List<GameOffer>();
            for (int year = Math.Max(_firstYear, _lastYearDecided); year < _lastYear; year++)
            {
                var next = NextJanuary(year);
                ClaimOffer? claim = null;
                if (ClaimOpen(year))
                {
                    // Driving past leaves the plan's own claim, so waiting a year can't go beyond it
                    var wait = NextJanuary(year + 1);
                    if (wait > _claimStart) wait = _claimStart;
                    claim = new ClaimOffer(
                        next, MonthsOldOn(next) / 12, BenefitOn(next), wait,
                        wait == _claimStart ? Math.Round(_claimMonthly, MidpointRounding.AwayFromZero) : BenefitOn(wait),
                        _claimStart, PaidIn(year + 1) && MonthsOldOn(next) < SocialSecurityCurve.FullRetirementAge * 12);
                }
                string? work = WorkOpen(year);
                offers.Add(new GameOffer(
                    year, Spend: true,
                    work is null ? null : new WorkOffer(work, work == GameDecision.ReturnToWork ? null : _work[^1].End),
                    claim,
                    AnnuityOpen(year) ? new AnnuityOffer(next, AnnuityAge(year)) : null));
            }
            return offers;
        }

        // --- Taking a decision ---

        private void Take(GameDecision? decision, string key)
        {
            if (decision is null)
            {
                Errors[key] = "A decision needs a year and a kind.";
                return;
            }
            int year = decision.Year;
            if (!InPlan(year))
            {
                Errors[$"{key}.year"] = "The year must be inside the plan and before its last year.";
                return;
            }
            if (year < _lastYearDecided)
            {
                Errors[$"{key}.year"] = "Decisions must be in year order.";
                return;
            }
            _lastYearDecided = year;
            var next = NextJanuary(year);

            switch (decision.Kind)
            {
                case GameDecision.Spend:
                    double change = decision.MonthlyChange;
                    if (_spendDecided == year) Errors[$"{key}.kind"] = "The spend was already changed in that year: send the year's whole change once.";
                    else if (!double.IsFinite(change) || change == 0 || Math.Abs(change / 100 - Math.Round(change / 100)) > 1e-9)
                        Errors[$"{key}.monthlyChange"] = "The change must be a multiple of 100, and not 0.";
                    else if (_desiredMonthly + change < -0.005)
                        Errors[$"{key}.monthlyChange"] = "The monthly spend can't go below 0.";
                    else if (decision.Name is { } given && (string.IsNullOrWhiteSpace(given) || given.Length > SpendingEventRequest.MaxNameLength))
                        Errors[$"{key}.name"] = $"Enter a name of up to {SpendingEventRequest.MaxNameLength} characters.";
                    if (Errors.Count > 0) return;
                    _spendDecided = year;
                    _desiredMonthly += change;
                    _spends.Add((next, change, decision.Name?.Trim() ?? DefaultSpendName));
                    return;

                case GameDecision.StopWork or GameDecision.KeepWorking or GameDecision.ReturnToWork:
                    if (WorkOpen(year) != decision.Kind)
                    {
                        Errors[$"{key}.kind"] = "That isn't open in that year.";
                        return;
                    }
                    _workDecided = year;
                    var current = _work[^1];
                    var yearEnd = new DateOnly(year, 12, 31);
                    if (decision.Kind == GameDecision.StopWork) _work[^1] = current with { End = yearEnd };
                    // Keeping on past a last day that is the year's own last day is the same job, a day on
                    else if (decision.Kind == GameDecision.KeepWorking && current.End == yearEnd) _work[^1] = current with { End = _planLastDay };
                    else _work.Add(new WorkPeriod(next, _planLastDay));
                    return;

                case GameDecision.Claim:
                    if (!ClaimOpen(year))
                    {
                        Errors[$"{key}.kind"] = "That isn't open in that year.";
                        return;
                    }
                    _claimMonthly = BenefitOn(next);
                    _claimStart = next;
                    return;

                case GameDecision.BuyAnnuity:
                    var source = decision.PaidWith?.ToLowerInvariant() switch
                    {
                        "taxdeferred" => PurchaseSource.TaxDeferred,
                        "aftertax" => (PurchaseSource?)PurchaseSource.AfterTax,
                        _ => null
                    };
                    if (!AnnuityOpen(year)) Errors[$"{key}.kind"] = "That isn't open in that year.";
                    else if (source is null) Errors[$"{key}.paidWith"] = "Must be Tax Deferred or After-tax.";
                    else if (!(decision.Amount >= MinAnnuity && decision.Amount <= MaxAnnuity))
                        Errors[$"{key}.amount"] = $"The amount must be at least {MinAnnuity:N0}.";
                    else if (decision.Cola && source == PurchaseSource.TaxDeferred && !Annuity.ColaAllowedFromTaxDeferred(_birth, next))
                        Errors[$"{key}.cola"] = "A COLA annuity bought with Tax Deferred money can't start paying before 59½: payments before 59½ must stay equal.";
                    if (Errors.Count > 0) return;
                    double payment = _ratePer100k(AnnuityAge(year)) * decision.Amount / 100_000 * (decision.Cola ? Annuity.ColaFirstYearFactor : 1);
                    _bought.Add(new AnnuityRequest
                    {
                        MonthlyAmount = Math.Round(payment, MidpointRounding.AwayFromZero),
                        Investment = decision.Amount,
                        Type = "spia",
                        Cola = decision.Cola,
                        PaidWith = source == PurchaseSource.TaxDeferred ? "taxDeferred" : "afterTax",
                        PurchaseDate = next
                    });
                    return;

                default:
                    Errors[$"{key}.kind"] = "Must be spend, stopWork, keepWorking, returnToWork, claim or annuity.";
                    return;
            }
        }

        // --- The plan they leave ---

        // The desired monthly spend in today's dollars, after every spend change
        public double DesiredMonthly => _desiredMonthly;

        // Social Security's monthly amount at each whole claiming age, from the plan's own claim; none without a benefit
        public IReadOnlyList<ClaimAge> ClaimOffers() =>
            _plan.SocialSecurityMonthlyAmount > 0
                ? Enumerable.Range(MinClaimAge, MaxClaimAge - MinClaimAge + 1)
                    .Select(age => new ClaimAge(age, Math.Round(_curve.MonthlyBenefitAtAge(age), MidpointRounding.AwayFromZero))).ToList()
                : [];

        // The plan as driven: a /api/run body holding every decision the planner can hold, the parameters the engine
        // replays (which hold them all), and what the body had to leave out - going back to work after a gap (the planner
        // has one job with one last day) and spend changes beyond the Life Phases tab's events.
        public (RunRequest PlanAsDriven, SimulationParameters Parameters, IReadOnlyList<string> LeftOut) Driven()
        {
            var driven = JsonSerializer.Deserialize<RunRequest>(JsonSerializer.Serialize(_plan, Json), Json)!;
            var leftOut = new List<string>();

            // One job: the first stretch, with those that follow it without a day between
            var later = new List<WorkPeriod>();
            if (_work.Count > 0)
            {
                var job = _work[0];
                foreach (var stretch in _work.Skip(1))
                {
                    if (later.Count == 0 && stretch.Start == job.End.AddDays(1)) job = job with { End = stretch.End };
                    else later.Add(stretch);
                }
                driven.Employment!.EndDate = job.End;
                if (later.Count > 0) leftOut.Add(LeftOutReturnToWork);
            }

            driven.SocialSecurityStartDate = _claimStart;
            driven.SocialSecurityMonthlyAmount = _claimMonthly;

            driven.SpendingEvents ??= [];
            int room = Math.Max(0, SpendingEvent.MaxEvents - driven.SpendingEvents.Count);
            foreach (var (date, monthly, name) in _spends.Take(room))
                driven.SpendingEvents.Add(new SpendingEventRequest { Kind = "other", Name = name, Date = date, MonthlyChange = monthly });
            var beyond = _spends.Skip(room).Select(spend => new SpendingEvent(spend.Date, spend.Monthly * 12, false)).ToList();
            if (beyond.Count > 0) leftOut.Add(LeftOutSpendChanges);

            driven.Annuities ??= [];
            driven.Annuities.AddRange(_bought);

            var parameters = driven.ToParameters();
            parameters.ReturnToWork = later;
            if (beyond.Count > 0) parameters.SpendingEvents = [.. parameters.SpendingEvents, .. beyond];
            return (driven, parameters, leftOut);
        }
    }

    // What one year of the road offers (GameDecisions.Offers): Spend, the − and + under the speedometer; Work, the
    // off-ramp, its "keep working" or the on-ramp; Claim, the Social Security turn; Annuity, the station.
    public sealed record GameOffer(int Year, bool Spend, WorkOffer? Work, ClaimOffer? Claim, AnnuityOffer? Annuity);

    // Kind: stopWork, keepWorking or returnToWork. LastDay: the last day of work as the plan now has it (none once stopped).
    public sealed record WorkOffer(string Kind, DateOnly? LastDay);

    // Taking the turn starts Social Security on Start, at Age (whole years then), paying Monthly in today's dollars.
    // Driving past and taking it a year on would start it on WaitStart at WaitMonthly. PlannedStart is when the plan
    // itself claims. Working: pay is still coming that year and the claim is before 67, when the earnings test (not
    // modeled) can hold benefits back.
    public sealed record ClaimOffer(
        DateOnly Start, int Age, double Monthly, DateOnly WaitStart, double WaitMonthly, DateOnly PlannedStart, bool Working);

    // The annuity would be bought on Date, priced for Age (as GET /api/spia-rate takes an age)
    public sealed record AnnuityOffer(DateOnly Date, double Age);

    public sealed record ClaimAge(int Age, double Monthly);
}
