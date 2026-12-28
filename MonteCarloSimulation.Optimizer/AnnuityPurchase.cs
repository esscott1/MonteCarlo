using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // An annuity bought on the Retire On date, paying the current rate for its size - payments for life (the horizon)
    // from the Retire On date, as the Scenario runner's SPIA pays, so a plan handed to it runs the same. Level, or with
    // the app's COLA (Annuity.ColaIncrease each January), which starts at Annuity.ColaFirstYearFactor of the level
    // payment. Bought one of two ways:
    //   - Tax Deferred money: a qualified annuity. Tax Deferred falls by the amount, no tax at purchase, and every
    //     payment is ordinary income (no basis).
    //   - After-tax money: a non-qualified annuity, its price the basis that comes back tax-free over its first 312
    //     payments. Brokerage pays first: enough is sold to net its part after an estimate of the tax on the gains the
    //     sale realizes (stacked on the first year's wages, if a job pays then, and otherwise as that year's only
    //     income, so it can share what's left of that year's 0% band), and
    //     the sale takes basis and gain in proportion, as Accounts.SellBrokerage does. Roth pays the rest, tax-free:
    //     its basis (contributions) first, then its gains, which are reachable only at 59.5 or older on the Retire On
    //     date (Accounts.EligibleRoth).
    // Before 59½ on the purchase date, a Tax Deferred purchase is weighed level only: payments from a Tax Deferred account
    // before 59½ must stay equal to avoid the early-withdrawal penalty (section 72(t)), and a COLA's payments rise each year.
    // After-tax purchases may have the COLA at any age (Annuity.ColaAllowedFromTaxDeferred).
    // A scenario's own planned purchases (annuities with a Purchase) keep their money (#151): the sizes and the accounts a
    // purchase draws on come from what they leave (SetAside), so Optimize never spends a planned purchase's money twice.
    // Pure: it changes a copy of the template.
    public static class AnnuityPurchase
    {
        public const double DefaultStep = 100_000;

        // The most annuities a plan holds, owned, planned and bought together: the Scenario runner's limit
        public const int MaxAnnuities = 3;

        // What the template's planned purchases keep for themselves: Free, a copy of the template with their prices off
        // the balances, and what each money-arriving row gives them (FromArrival, by row).
        public sealed record PlannedMoney(SimulationParameters Free, IReadOnlyList<double> FromArrival);

        // The planned purchases, by date (then their order), each take their price as entered (Q1): first from money
        // arriving into their account on or before their date (MoneyArrival.PurchaseDate; after-tax money lands in
        // Brokerage, Tax Deferred money in Tax Deferred), earliest first, then from today's balance, floored at 0. Brokerage
        // gives basis and gain in proportion; Roth gives its basis first before 59½ on the purchase date (only basis is
        // reachable then) and its gains first after, leaving basis for a purchase on the Retire On date. A planned purchase's
        // tax isn't set aside. Without planned purchases, Free is the template itself.
        public static PlannedMoney SetAside(SimulationParameters template)
        {
            var fromArrival = new double[template.MoneyArrivals.Count];
            var planned = template.Annuities
                .Select((annuity, index) => (annuity.Purchase, index))
                .Where(x => x.Purchase is not null)
                .OrderBy(x => x.Purchase!.Date).ThenBy(x => x.index)
                .Select(x => x.Purchase!)
                .ToList();
            if (planned.Count == 0) return new PlannedMoney(template, fromArrival);

            var free = ParametersCopy.Of(template);
            var arrivals = template.MoneyArrivals
                .Select((arrival, index) => (arrival, index, date: arrival.PurchaseDate(template.RetirementDate)))
                .OrderBy(x => x.date).ThenBy(x => x.index)
                .ToList();
            foreach (var purchase in planned)
            {
                var kind = purchase.Source == PurchaseSource.TaxDeferred ? MoneyKind.TaxDeferred : MoneyKind.AfterTax;
                double need = Math.Max(0, purchase.Price);
                if (purchase.Source != PurchaseSource.Roth)
                    foreach (var (arrival, index, date) in arrivals)
                    {
                        if (need <= 0 || date > purchase.Date || arrival.Kind != kind) continue;
                        double take = Math.Min(need, Math.Max(0, arrival.Amount - fromArrival[index]));
                        fromArrival[index] += take;
                        need -= take;
                    }
                if (need <= 0) continue;
                switch (purchase.Source)
                {
                    case PurchaseSource.TaxDeferred:
                        free.InitialTaxableBalance = Math.Max(0, free.InitialTaxableBalance - need);
                        break;
                    case PurchaseSource.Brokerage:
                        double brokerage = Brokerage(free);
                        double kept = brokerage > 0 ? Math.Max(0, brokerage - need) / brokerage : 0;
                        free.InitialBrokerageBasis = Math.Max(0, free.InitialBrokerageBasis) * kept;
                        free.InitialBrokerageUnrealizedGain = Math.Max(0, free.InitialBrokerageUnrealizedGain) * kept;
                        break;
                    case PurchaseSource.Roth:
                        double basis = Math.Max(0, free.InitialRothBasis), gain = Math.Max(0, free.InitialRothUnrealizedGain);
                        bool basisFirst = purchase.Date < Annuity.FiftyNineAndAHalf(template.Birthdate);
                        double first = Math.Min(need, basisFirst ? basis : gain);
                        double second = Math.Min(need - first, basisFirst ? gain : basis);
                        free.InitialRothBasis = basis - (basisFirst ? first : second);
                        free.InitialRothUnrealizedGain = gain - (basisFirst ? second : first);
                        break;
                }
            }
            return new PlannedMoney(free, fromArrival);
        }

        // The Tax Deferred sizes to try: every Step up to the Tax Deferred balance the planned purchases leave (SetAside);
        // none when the template already holds MaxAnnuities annuities (owned or planned), the rate isn't positive or the
        // step is
        public static IReadOnlyList<double> Amounts(SimulationParameters template, AnnuityPurchaseOptions options) =>
            Steps(template, options, SetAside(template).Free.InitialTaxableBalance);

        // The after-tax sizes: every Step up to what Brokerage nets after its sale's estimated tax, plus the Roth reachable,
        // from what the planned purchases leave (SetAside)
        public static IReadOnlyList<double> AfterTaxAmounts(SimulationParameters template, AnnuityPurchaseOptions options)
        {
            if (template.Annuities.Count >= MaxAnnuities) return [];
            template = SetAside(template).Free;
            var year = RetirementTimeline.Build(template)[0];
            // A working first year's wages are already in the brackets when the sale's gains are taxed
            double capacity = year.TaxYear.BrokerageNetCapacity(Brokerage(template), GainFraction(template), year.WageIncome, 0)
                + Math.Max(0, template.InitialRothBasis) + (year.AgeEligible ? Math.Max(0, template.InitialRothUnrealizedGain) : 0);
            return Steps(template, options, capacity);
        }

        private static IReadOnlyList<double> Steps(SimulationParameters template, AnnuityPurchaseOptions options, double limit)
        {
            if (template.Annuities.Count >= MaxAnnuities || !(options.MonthlyPer100k > 0)) return [];
            return StepsUpTo(limit, options.Step);
        }

        // Every multiple of `step` up to `limit`
        private static IReadOnlyList<double> StepsUpTo(double limit, double step)
        {
            if (!(step > 0)) return [];
            int count = (int)Math.Floor(limit / step + 1e-9);
            return Enumerable.Range(1, Math.Max(0, count)).Select(k => k * step).ToList();
        }

        // What to try: every Tax Deferred size as a level SPIA, each again with a COLA when the options say to and the
        // household is 59½ on the Retire On date, then the same for the after-tax sizes when the options weigh those (with
        // the COLA at any age)
        public static IReadOnlyList<AnnuityCandidate> Candidates(SimulationParameters template, AnnuityPurchaseOptions options)
        {
            var candidates = new List<AnnuityCandidate>();
            void Add(IReadOnlyList<double> amounts, AnnuityFunding funding, bool cola)
            {
                candidates.AddRange(amounts.Select(amount => new AnnuityCandidate(amount, Cola: false, funding)));
                if (cola) candidates.AddRange(amounts.Select(amount => new AnnuityCandidate(amount, Cola: true, funding)));
            }
            Add(Amounts(template, options), AnnuityFunding.TaxDeferred,
                options.ConsiderCola && Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, template.RetirementDate));
            if (options.ConsiderAfterTax) Add(AfterTaxAmounts(template, options), AnnuityFunding.AfterTax, options.ConsiderCola);
            return candidates;
        }

        // The chances to buy after money arrives (AnnuityPurchaseOptions.ArrivalRates), by date and then index: each
        // money-arriving row with a positive rate and at least one Step of money, on January 1 after it arrives
        // (MoneyArrival.PurchaseDate) when that's before the plan ends, paid from the account the money landed in
        // (Brokerage for after-tax money, Tax Deferred for Tax Deferred money). Up to the row's amount less what the
        // template's own planned purchases take from it (SetAside: those dated on or after it, from that account), so the
        // same money isn't spent twice (#151). None once the template holds MaxAnnuities annuities.
        // Tax Deferred money may buy a COLA only from 59½ on that date (ArrivalOpportunity.ColaAllowed).
        public static IReadOnlyList<ArrivalOpportunity> ArrivalOpportunities(SimulationParameters template, AnnuityPurchaseOptions options)
        {
            var rates = options.ArrivalRates;
            if (rates is null || template.Annuities.Count >= MaxAnnuities || !(options.Step > 0)) return [];
            var end = template.RetirementDate.AddYears(template.Years);
            var setAside = SetAside(template).FromArrival;
            var opportunities = new List<ArrivalOpportunity>();
            for (int i = 0; i < template.MoneyArrivals.Count && i < rates.Count; i++)
            {
                if (rates[i] is not { } rate || !(rate > 0)) continue;
                var arrival = template.MoneyArrivals[i];
                var date = arrival.PurchaseDate(template.RetirementDate);
                double available = arrival.Amount - setAside[i];
                if (date >= end || StepsUpTo(available, options.Step).Count == 0) continue;
                var funding = arrival.Kind == MoneyKind.TaxDeferred ? AnnuityFunding.TaxDeferred : AnnuityFunding.AfterTax;
                bool colaAllowed = funding == AnnuityFunding.AfterTax || Annuity.ColaAllowedFromTaxDeferred(template.Birthdate, date);
                opportunities.Add(new ArrivalOpportunity(i, date, rate, available, funding, colaAllowed));
            }
            return opportunities.OrderBy(o => o.Date).ThenBy(o => o.ArrivalIndex).ToList();
        }

        // What to try after one arrival: every Step up to its amount, level, then each again with the COLA when the options
        // weigh COLAs and the opportunity allows one (ArrivalOpportunity.ColaAllowed), from the account the money landed in
        public static IReadOnlyList<AnnuityCandidate> ArrivalCandidates(ArrivalOpportunity opportunity, AnnuityPurchaseOptions options)
        {
            var amounts = StepsUpTo(opportunity.Available, options.Step);
            var candidates = amounts.Select(amount => new AnnuityCandidate(amount, Cola: false, opportunity.Funding)).ToList();
            if (options.ConsiderCola && opportunity.ColaAllowed)
                candidates.AddRange(amounts.Select(amount => new AnnuityCandidate(amount, Cola: true, opportunity.Funding)));
            return candidates;
        }

        // The template with a SPIA bought after an arrival: a planned purchase (PlannedPurchase) from the account the money
        // landed in - Brokerage for after-tax money, Tax Deferred for Tax Deferred money - on the opportunity's date, as the
        // Scenario runner plans one, so the plan handed to it runs the same. The engine takes its price from that balance
        // in each market (the share it can pay when it falls short; a Brokerage sale keeps room for its gains tax and pays
        // it); it pays from the purchase date, at the rate for the household's age then, level or with the COLA. Tax
        // Deferred money buys a qualified annuity (no basis), after-tax money a non-qualified one (its price is its basis).
        // The annuities already there stay. Pure: it changes a copy of the template.
        public static SimulationParameters ApplyArrival(SimulationParameters template, ArrivalOpportunity opportunity, double amount, bool cola)
        {
            var bought = ParametersCopy.Of(template);
            bought.Annuities =
            [
                .. template.Annuities,
                new Annuity
                {
                    MonthlyPayment = MonthlyPayment(opportunity.MonthlyPer100k, amount, cola),
                    FirstPayment = opportunity.Date,
                    Basis = opportunity.Funding == AnnuityFunding.AfterTax ? amount : 0,
                    AnnualIncrease = cola ? Annuity.ColaIncrease : 0,
                    Purchase = new PlannedPurchase(opportunity.Date,
                        opportunity.Funding == AnnuityFunding.TaxDeferred ? PurchaseSource.TaxDeferred : PurchaseSource.Brokerage, amount)
                }
            ];
            return bought;
        }

        // The first payment, to the cent
        public static double MonthlyPayment(AnnuityPurchaseOptions options, double amount, bool cola = false) =>
            MonthlyPayment(options.MonthlyPer100k, amount, cola);

        // The first payment at a rate per $100,000, to the cent
        public static double MonthlyPayment(double monthlyPer100k, double amount, bool cola) =>
            Math.Round(monthlyPer100k * (cola ? Annuity.ColaFirstYearFactor : 1) * amount / 100_000, 2);

        // What a purchase of `amount` takes from each account (see the class comment), from the money the planned
        // purchases leave (SetAside)
        public static AnnuitySource Source(SimulationParameters template, double amount, AnnuityFunding funding)
        {
            if (funding == AnnuityFunding.TaxDeferred) return new AnnuitySource(funding, amount, 0, 0, 0, 0, 0);
            template = SetAside(template).Free;

            var year = RetirementTimeline.Build(template)[0];
            double brokerage = Brokerage(template);
            double gainFraction = GainFraction(template);
            // On top of a working first year's wages, if any
            double fromBrokerage = Math.Min(amount, year.TaxYear.BrokerageNetCapacity(brokerage, gainFraction, year.WageIncome, 0));
            double sale = fromBrokerage > 0 ? Math.Min(brokerage, year.TaxYear.GrossUpBrokerageSale(fromBrokerage, gainFraction, year.WageIncome, 0)) : 0;
            double rest = amount - fromBrokerage;
            double rothBasis = Math.Min(Math.Max(0, rest), Math.Max(0, template.InitialRothBasis));
            double rothGain = year.AgeEligible ? Math.Min(Math.Max(0, rest - rothBasis), Math.Max(0, template.InitialRothUnrealizedGain)) : 0;
            return new AnnuitySource(
                funding,
                FromTaxDeferred: 0,
                FromBrokerageBasis: sale * (1 - gainFraction),
                FromBrokerageGain: sale * gainFraction,
                BrokerageSaleTax: sale - fromBrokerage,
                FromRothBasis: rothBasis,
                FromRothGain: rothGain);
        }

        public static SimulationParameters Apply(
            SimulationParameters template, AnnuityPurchaseOptions options, double amount, bool cola = false,
            AnnuityFunding funding = AnnuityFunding.TaxDeferred)
        {
            var bought = ParametersCopy.Of(template);
            if (funding == AnnuityFunding.TaxDeferred)
            {
                bought.InitialTaxableBalance = template.InitialTaxableBalance - amount;
            }
            else
            {
                // Floored at 0: an account sold or drawn whole mustn't be left with float dust below it
                var source = Source(template, amount, funding);
                bought.InitialBrokerageBasis = Math.Max(0, template.InitialBrokerageBasis - source.FromBrokerageBasis);
                bought.InitialBrokerageUnrealizedGain = source.FromBrokerageGain > 0
                    ? Math.Max(0, template.InitialBrokerageUnrealizedGain - source.FromBrokerageGain)
                    : template.InitialBrokerageUnrealizedGain;
                bought.InitialRothBasis = Math.Max(0, template.InitialRothBasis - source.FromRothBasis);
                bought.InitialRothUnrealizedGain = source.FromRothGain > 0
                    ? Math.Max(0, template.InitialRothUnrealizedGain - source.FromRothGain)
                    : template.InitialRothUnrealizedGain;
            }
            // Added after the annuities the plan already owns or plans, which stay as they are
            bought.Annuities = [.. template.Annuities, new Annuity
            {
                MonthlyPayment = MonthlyPayment(options, amount, cola),
                FirstPayment = template.RetirementDate,
                Basis = funding == AnnuityFunding.AfterTax ? amount : 0,
                AnnualIncrease = cola ? Annuity.ColaIncrease : 0
            }];
            return bought;
        }

        private static double Brokerage(SimulationParameters p) => Math.Max(0, p.InitialBrokerageBasis + p.InitialBrokerageUnrealizedGain);

        // As Accounts.BrokerageGainFraction: the embedded gain's share, clamped so a loss is never a rebate
        private static double GainFraction(SimulationParameters p)
        {
            double brokerage = p.InitialBrokerageBasis + p.InitialBrokerageUnrealizedGain;
            return brokerage > 0 ? Math.Clamp(p.InitialBrokerageUnrealizedGain / brokerage, 0.0, 1.0) : 0;
        }
    }
}
