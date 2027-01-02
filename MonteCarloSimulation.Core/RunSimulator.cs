namespace MonteCarloSimulation.Core
{
    // Simulates one run (one Monte Carlo iteration) year by year over the retirement timeline until it ends or fails.
    internal static class RunSimulator
    {
        public static RunSummary Simulate(
            SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, IWithdrawalStrategy strategy, Random random) =>
            Simulate(parameters, timeline, strategy, random, RothConversion.DefaultCeiling, out _);

        // The same run with a given Roth conversion ceiling (null: no conversions), also handing back the final
        // balances (AutomaticStrategy and the Strategy Lab value what's left after tax). Conversions still happen
        // only when EnableRothConversions is set. A conversion schedule (the Strategy Lab's) replaces the ceiling
        // with a choice made each year.
        public static RunSummary Simulate(
            SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, IWithdrawalStrategy strategy, Random random,
            ConversionCeiling? conversionCeiling, out Accounts finalAccounts, ConversionSchedule? conversionSchedule = null,
            Random? afterShortfall = null)
        {
            finalAccounts = Accounts.FromParameters(parameters);
            var years = new List<RunYearDetail>(timeline.Count);
            var carryOn = afterShortfall is null ? null : new CarryOn(afterShortfall);
            int? failureYear = Run(parameters, timeline, strategy, random, default, conversionCeiling, conversionSchedule, finalAccounts, years, carryOn);
            return carryOn is null || failureYear is null
                ? new RunSummary { Years = years, FailureYear = failureYear }
                : new RunSummary { Years = years, FailureYear = failureYear, LaterYears = carryOn.LaterYears, ShortYears = carryOn.ShortYears };
        }

        // A run that carries on past its first short year (the Scenario runner's, issue #187): the years after it, which of
        // its years fell short, and where the later years' returns come from. They're drawn apart from the run's own Random,
        // which the engine shares between iterations, so every run sees the market it always did up to its first short year.
        // A replay (Replay) has no Random: its later years' returns are given, like the rest.
        private sealed class CarryOn(Random? random)
        {
            public Random? Random { get; } = random;
            public List<RunYearDetail> LaterYears { get; } = [];
            public List<ShortYear> ShortYears { get; } = [];
            // The balances (and annuity shares) at the start of the year being simulated, to run it again as a short year
            public Accounts Saved { get; } = Accounts.Empty();
            public double[]? SavedShares { get; set; }
        }

        // The same run, for searches that rerun a market path many times and need only its outcome: `returns` holds
        // the path's annual returns (SeededReturns), and no year-by-year report is built. Survives exactly when
        // Simulate with the Random that drew those returns doesn't fail.
        public static bool Survives(
            SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, IWithdrawalStrategy strategy, ReadOnlySpan<double> returns,
            ConversionCeiling? conversionCeiling, out Accounts finalAccounts, ConversionSchedule? conversionSchedule = null)
        {
            finalAccounts = Accounts.FromParameters(parameters);
            return Run(parameters, timeline, strategy, null, returns, conversionCeiling, conversionSchedule, finalAccounts, null) is null;
        }

        // A market already drawn, run again in full (MonteCarloEngine.Replay, Play the game): `returns` holds every model
        // year's annual return and `classes` what to report as each year's return per asset class. It carries on past a
        // shortfall on the same returns. Given the returns and class returns of a run Simulate made with the same
        // strategy and ceiling, it gives that run again.
        public static RunSummary Replay(
            SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, IWithdrawalStrategy strategy,
            ReadOnlySpan<double> returns, ClassReturns?[] classes, ConversionCeiling? conversionCeiling)
        {
            var accounts = Accounts.FromParameters(parameters);
            var years = new List<RunYearDetail>(timeline.Count);
            var carryOn = new CarryOn(null);
            int? failureYear = Run(parameters, timeline, strategy, null, returns, conversionCeiling, null, accounts, years, carryOn, classes);
            return failureYear is null
                ? new RunSummary { Years = years, FailureYear = null }
                : new RunSummary { Years = years, FailureYear = failureYear, LaterYears = carryOn.LaterYears, ShortYears = carryOn.ShortYears };
        }

        // The annual returns `new Random(path)` draws for each path, one per timeline year: what Simulate would draw
        // for a run seeded with the path number. Searches compute them once instead of on every run.
        public static double[][] SeededReturns(double mean, double standardDeviation, int years, int paths)
        {
            var returns = new double[paths][];
            for (int path = 0; path < paths; path++)
                returns[path] = SeededReturns(mean, standardDeviation, years, path, 1)[0];
            return returns;
        }

        // The same for these parameters' market: their asset mix when they have one, else Mean/StdDev.
        public static double[][] SeededReturns(SimulationParameters parameters, int years, int paths) =>
            SeededReturns(parameters, years, 0, paths);

        // Just paths first..first+count-1, for these parameters' market.
        public static double[][] SeededReturns(SimulationParameters parameters, int years, int first, int count)
        {
            var returns = new double[count][];
            for (int i = 0; i < count; i++)
            {
                var random = new Random(first + i);
                returns[i] = new double[years];
                for (int year = 0; year < years; year++)
                    returns[i][year] = DrawReturn(parameters, random);
            }
            return returns;
        }

        // Just paths first..first+count-1.
        public static double[][] SeededReturns(double mean, double standardDeviation, int years, int first, int count)
        {
            var returns = new double[count][];
            for (int i = 0; i < count; i++)
            {
                var random = new Random(first + i);
                returns[i] = new double[years];
                for (int year = 0; year < years; year++)
                    returns[i][year] = DrawReturn(mean, standardDeviation, random);
            }
            return returns;
        }

        // The year loop shared by both modes. Each year's return comes from `random` when given, else from `returns`;
        // `years` collects the year-by-year report when given. Returns the failure year, or null if the run survives.
        // Without `carryOn` the run ends with its failure year; with it, the run goes on to the end of the plan, each later
        // year reported in carryOn.LaterYears, and the failure year is the first year that fell short.
        private static int? Run(
            SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, IWithdrawalStrategy strategy,
            Random? random, ReadOnlySpan<double> returns, ConversionCeiling? conversionCeiling, ConversionSchedule? conversionSchedule,
            Accounts accounts, List<RunYearDetail>? years, CarryOn? carryOn = null, ClassReturns?[]? givenClasses = null)
        {
            int? failureYear = null;
            // Medicare IRMAA looks back two years (MedicareIrmaa.LookbackYears); the model's first two years have no
            // lookback inside it
            double magiLastYear = 0, magiTwoYearsAgo = 0;
            // The share of each annuity this run bought (0 until bought); only for plans with annuities
            double[]? shares = timeline.Count > 0 && timeline[0].Planned is not null ? new double[parameters.Annuities.Count] : null;

            foreach (var retirementYear in timeline)
            {
                // The report keeps each asset class's return; the draws are the same either way
                ClassReturns? classes = null;
                double rate;
                var source = failureYear is null ? random : carryOn!.Random;
                if (source is null)
                {
                    rate = returns[retirementYear.Index];
                    if (givenClasses is not null) classes = givenClasses[retirementYear.Index];
                }
                else if (years is not null && parameters.AssetMix is { } mix)
                {
                    rate = mix.DrawReturn(source, out var drawn);
                    classes = drawn;
                }
                else
                    rate = DrawReturn(parameters, source);
                double? lookbackMagi = retirementYear.Index >= MedicareIrmaa.LookbackYears ? magiTwoYearsAgo : null;
                if (carryOn is not null)
                {
                    carryOn.Saved.CopyFrom(accounts);
                    if (shares is not null) shares.CopyTo(carryOn.SavedShares ??= new double[shares.Length], 0);
                }

                var step = SimulateYear(
                    parameters, strategy, conversionCeiling, conversionSchedule, accounts, retirementYear,
                    BridgeNeed(parameters, timeline, retirementYear), lookbackMagi, rate, shares);
                // Whether the year fails is judged exactly as without carrying on. A year that does is then run again from
                // its starting balances as a short year: it takes what each account really holds, converts, harvests and
                // contributes nothing, and leaves nothing below $0 for the next year to start from.
                if (step.Failed && carryOn is not null)
                {
                    accounts.CopyFrom(carryOn.Saved);
                    if (shares is not null) carryOn.SavedShares!.CopyTo(shares, 0);
                    step = SimulateYear(
                        parameters, strategy, conversionCeiling, conversionSchedule, accounts, retirementYear,
                        BridgeNeed(parameters, timeline, retirementYear), lookbackMagi, rate, shares, shortYear: true);
                    accounts.FloorAtZero();
                }
                magiTwoYearsAgo = magiLastYear;
                magiLastYear = step.Magi;
                (failureYear is null ? years : carryOn!.LaterYears)?.Add(Report(retirementYear, rate, classes, step, accounts, shares));

                // A run fails the instant any bucket (or the total) goes negative, or the eligible buckets
                // can't cover the year's need - even while age-locked money keeps the total positive.
                if (step.Failed)
                {
                    if (carryOn is null) return retirementYear.Index;
                    failureYear ??= retirementYear.Index;
                    carryOn.ShortYears.Add(new ShortYear(retirementYear.Index, step.Spent));
                }
            }

            return failureYear;
        }

        // What one year did, for the report: everything Report needs that the balances don't show.
        private readonly record struct YearStep(
            double Spending,
            double Irmaa,
            WageYear Wage,
            SocialSecurityYear SocialSecurity,
            AnnuityYear Annuity,
            RequiredDistributionYear Rmd,
            double PeriodRate,
            double TaxableStartOfYear,
            WithdrawalPlan Plan,
            RothConversion Conversion,
            double OrdinaryIncome,
            double RealizedGains,
            double HarvestedGains,
            PurchaseYear Purchase,
            RothContributionYear Contribution,
            bool Failed)
        {
            public double Magi => OrdinaryIncome + RealizedGains + HarvestedGains;

            // What the year actually spent: its planned spending less whatever of the year's need (spending plus any
            // Medicare surcharge, which is paid first) its income and withdrawals left unmet
            public double Spent => Math.Max(0, Spending - Math.Max(0, Rmd.Need - Plan.NetTaxable - Plan.NetBrokerage - Plan.Roth));
        }

        // Advances the balances through one year. Everything that changes the run's state happens here; Report only
        // describes it.
        private static YearStep SimulateYear(
            SimulationParameters parameters, IWithdrawalStrategy strategy, ConversionCeiling? conversionCeiling, ConversionSchedule? conversionSchedule,
            Accounts accounts, RetirementYear year, double bridgeNeed, double? lookbackMagi, double rate, double[]? shares,
            bool shortYear = false)
        {
            // Today's-dollar inputs, inflated to this calendar year. Spending and returns are prorated for a partial
            // year; the tax year's deduction and brackets are not (they're annual). Social Security counts the
            // monthly payments that actually fall in this year.
            var taxYear = year.TaxYear;
            double spending = PlannedSpending(parameters, year);
            double socialSecurity = parameters.SocialSecurityMonthlyAmount * year.InflationFactor * year.SocialSecurityPayments;
            // Medicare IRMAA surcharges are a cost of the year on top of spending
            double irmaa = MedicareIrmaa.YearSurcharge(lookbackMagi, year);
            // A job's pay comes first: it's taxed at the bottom of the brackets, and its after-tax amount covers the year's
            // spending before Social Security
            var wage = year.WageIncome > 0
                ? WageYear.Compute(year.WageIncome, year.PayrollTax, taxYear, spending + irmaa)
                : WageYear.None(spending + irmaa);
            var ss = SocialSecurityYear.Compute(socialSecurity, taxYear, wage.Need, wage.Gross);
            double periodRate = rate * year.Fraction;
            bool ageEligible = year.AgeEligible;

            // Start-of-year (prior year-end) Tax Deferred balance: the RMD is based on it, and the "% of balance" figure
            double taxableStartOfYear = accounts.Taxable;

            // All three buckets grow by the same rate, then this year's withdrawal is taken
            accounts.ApplyReturn(periodRate);

            // Annuities bought this year (PlannedPurchase): each takes its price, or the share its money
            // can pay, which its payments follow from now on
            var purchase = year.Planned is { Purchases.Length: > 0 } planned && shares is not null
                ? PurchaseYear.Buy(accounts, planned.Purchases, rate, shares, ageEligible)
                : PurchaseYear.None;

            // Annuity payments are income too, their taxable part stacked on taxable Social Security. Each annuity pays the
            // share of its payments this run bought.
            double annuityIncome = 0, annuityTaxable = 0;
            if (shares is not null && year.Planned!.Income.Length > 0)
            {
                var plannedIncome = year.Planned.Income;
                for (int i = 0; i < plannedIncome.Length; i++)
                {
                    annuityIncome += plannedIncome[i].Income * shares[i];
                    annuityTaxable += plannedIncome[i].Taxable * shares[i];
                }
            }
            var annuity = annuityIncome > 0
                ? AnnuityYear.Compute(annuityIncome, annuityTaxable, taxYear, wage.Gross + ss.Taxable, ss.Need)
                : AnnuityYear.None(ss.Need);

            // The required minimum distribution comes out first, stacked on wages, taxable Social Security and the annuity: last year-end's
            // Tax Deferred balance over the year's divisor, prorated for a partial model year like spending. Its
            // after-tax amount covers spending before anything else is drawn. Money moved into an annuity this year no longer
            // counts: the annuity pays its own way.
            var rmd = year.RmdDivisor is double divisor
                ? RequiredDistributionYear.Compute(
                    Math.Min(Math.Max(0, taxableStartOfYear - purchase.TaxDeferredPrice) / divisor * year.Fraction, Math.Max(0, accounts.Taxable)), taxYear,
                    wage.Gross + ss.Taxable + annuity.Taxable, annuity.Need)
                : RequiredDistributionYear.None(annuity.Need);
            accounts.WithdrawTaxable(rmd.Gross);
            double baseOrdinaryIncome = wage.Gross + ss.Taxable + annuity.Taxable + rmd.Gross;

            var plan = strategy.Plan(new WithdrawalContext(
                rmd.Need, baseOrdinaryIncome, taxYear,
                accounts.EligibleTaxable(ageEligible), accounts.Brokerage, accounts.BrokerageGainFraction, accounts.EligibleRoth(ageEligible)));
            // A short year of a run that carries on takes no more from an account than it holds (after a loss, Roth can hold
            // less than its basis)
            if (shortYear)
                plan = plan.Capped(new WithdrawalContext(
                    rmd.Need, baseOrdinaryIncome, taxYear,
                    accounts.EligibleTaxable(ageEligible), accounts.Brokerage, accounts.BrokerageGainFraction,
                    Math.Min(accounts.Roth, accounts.EligibleRoth(ageEligible))));

            accounts.WithdrawTaxable(plan.GrossTaxable);
            accounts.SellBrokerage(plan.GrossBrokerage);
            accounts.WithdrawRoth(plan.Roth);
            // A short year makes no conversion, harvest or Roth contribution: the run no longer ends there, and a conversion
            // lands in Roth as basis, which would open locked money to the years after

            // The RMD itself is never converted: the conversion fills on top of it. A schedule picks this year's ceiling.
            var ceiling = !parameters.EnableRothConversions ? null
                : conversionSchedule is null ? conversionCeiling
                : conversionSchedule(year, accounts);
            var conversion = ceiling is not null && !shortYear
                ? RothConversion.Apply(accounts, taxYear, baseOrdinaryIncome + plan.GrossTaxable, plan.RealizedGains, ceiling,
                    new ConversionFunding(parameters.ConversionTaxFunding, ageEligible, bridgeNeed))
                : RothConversion.None;

            // The year's income totals: ordinary income (wages, taxable Social Security and annuity, the RMD, Tax Deferred draws, the
            // conversion) with all realized gains stacked on top - so they include the conversion and the sale funding
            // its tax.
            double ordinaryIncome = baseOrdinaryIncome + plan.GrossTaxable + conversion.Amount;
            double realizedGains = plan.RealizedGains + conversion.RealizedGains;

            // A Brokerage-funded purchase's gains, on top of every other gain this year: their tax is paid now
            if (purchase.Gains > 0)
            {
                purchase = purchase.PayGainsTax(accounts, taxYear, ordinaryIncome, realizedGains, ageEligible);
                realizedGains += purchase.Gains + purchase.TaxSaleGains;
            }

            // A working year puts the most it may into Roth (RothContributionYear): from the year's surplus first, then (the
            // app's rule) a Brokerage sale while its gains are taxed at 0%, those gains joining the year's. Not in a year
            // that has already failed.
            var contribution = wage.Gross > 0 && parameters.RothContributions != RothContributionRule.None
                && !shortYear && !plan.IsShortfall && !purchase.Short && !accounts.AnyNegative
                ? RothContributionYear.Contribute(accounts, year, taxYear, wage.Gross,
                    wage.Surplus + ss.Surplus + annuity.Surplus + rmd.Surplus, ordinaryIncome, conversion.Amount, realizedGains,
                    parameters.RothContributions)
                : RothContributionYear.None;
            if (contribution.SaleGains != 0) realizedGains += contribution.SaleGains;

            // Leftover 0% room: realize more gains tax-free by selling and rebuying (a basis step-up, no cash)
            double harvestedGains = strategy.HarvestsZeroRateGains && !shortYear
                ? GainHarvest.Apply(accounts, taxYear, ordinaryIncome, realizedGains)
                : 0;

            // Money arriving this year (MoneyArrival): after-tax money (an inheritance) into Brokerage as basis, Tax Deferred
            // money (a rollover) into Tax Deferred. Then any pay, Social Security, annuity income and RMD beyond this year's
            // spending is saved as after-tax cash, less any part of it that went to Roth.
            accounts.DepositBrokerageCash(year.ArrivalAfterTax);
            accounts.DepositTaxable(year.ArrivalTaxDeferred);
            if (contribution.FromSurplus > 0)
            {
                var deposits = contribution.Deposits(wage.Surplus, ss.Surplus, annuity.Surplus, rmd.Surplus);
                accounts.DepositBrokerageCash(deposits.Wage);
                accounts.DepositBrokerageCash(deposits.SocialSecurity);
                accounts.DepositBrokerageCash(deposits.Annuity);
                accounts.DepositBrokerageCash(deposits.Rmd);
            }
            else
            {
                accounts.DepositBrokerageCash(wage.Surplus);
                accounts.DepositBrokerageCash(ss.Surplus);
                accounts.DepositBrokerageCash(annuity.Surplus);
                accounts.DepositBrokerageCash(rmd.Surplus);
            }

            return new YearStep(
                spending, irmaa, wage, ss, annuity, rmd, periodRate, taxableStartOfYear, plan, conversion, ordinaryIncome, realizedGains, harvestedGains,
                purchase, contribution, Failed: shortYear || accounts.AnyNegative || plan.IsShortfall || purchase.Short);
        }

        // The year-by-year report for a year SimulateYear just advanced: `accounts` hold its year-end balances.
        private static RunYearDetail Report(
            RetirementYear year, double rate, ClassReturns? classes, in YearStep step, Accounts accounts, double[]? shares)
        {
            var taxYear = year.TaxYear;
            var plan = step.Plan;
            var conversion = step.Conversion;
            var wage = step.Wage;
            var ss = step.SocialSecurity;
            var annuity = step.Annuity;
            var rmd = step.Rmd;
            // Everything drawn from Tax Deferred this year: the RMD and the strategy's own draw
            double taxDeferredWithdrawal = rmd.Gross + plan.GrossTaxable;
            double ordinaryIncome = step.OrdinaryIncome;
            double realizedGains = step.RealizedGains;
            double harvestedGains = step.HarvestedGains;

            // The year's taxes come straight from its final income totals, so they include the conversion and the
            // sale funding its tax
            double ordinaryTax = taxYear.OrdinaryTax(ordinaryIncome);
            double capitalGainsTax = taxYear.CapitalGainsTax(ordinaryIncome, realizedGains);
            // A purchase's price isn't a withdrawal (it buys the annuity); the sale paying its gains tax is
            var purchase = step.Purchase;
            double brokerageWithdrawal = plan.GrossBrokerage + conversion.TaxSale;
            if (purchase.TaxSale != 0) brokerageWithdrawal += purchase.TaxSale;
            var contribution = step.Contribution;
            if (contribution.Sale != 0) brokerageWithdrawal += contribution.Sale;
            // What was saved to Brokerage: each surplus less the part that went to Roth
            var deposited = contribution.Deposits(wage.Surplus, ss.Surplus, annuity.Surplus, rmd.Surplus);
            double rothWithdrawal = plan.Roth;
            if (purchase.TaxFromRoth != 0) rothWithdrawal += purchase.TaxFromRoth;
            var purchases = Purchases.For(year, shares);

            // Blended effective tax rate across all buckets and income (Roth always contributes 0), payroll tax included
            double totalGross = taxDeferredWithdrawal + brokerageWithdrawal + rothWithdrawal + ss.Gross + annuity.Gross + wage.Gross;
            double taxRate = totalGross > 0 ? (ordinaryTax + capitalGainsTax + wage.PayrollTax) / totalGross : 0;

            var (bracketRate, amountUntilNextBracket, nextBracketRate) = taxYear.BracketRoom(ordinaryIncome);
            var (gainsBracketRate, amountUntilNextGainsBracket, nextGainsBracketRate) =
                taxYear.CapitalGainsBracketRoom(ordinaryIncome, realizedGains + harvestedGains);

            // Reported return, backed out of the year-end balances
            double periodRate = step.PeriodRate;
            double returnAmount = accounts.Total
                - (accounts.Taxable / (1 + periodRate) + accounts.Brokerage / (1 + periodRate) + accounts.Roth / (1 + periodRate));

            return new RunYearDetail
            {
                Year = year.Index,
                CalendarYear = year.CalendarYear,
                YearFraction = year.Fraction,
                RateOfReturn = rate,
                StockReturn = classes?.Stock,
                BondReturn = classes?.Bond,
                CashReturn = classes?.Cash,
                ReturnAmount = returnAmount,
                Withdrawal = step.Spending,
                TaxableWithdrawal = taxDeferredWithdrawal,
                BrokerageWithdrawal = brokerageWithdrawal,
                RothWithdrawal = rothWithdrawal,
                TaxRate = taxRate,
                Balance = accounts.Total,
                TaxableBalance = accounts.Taxable,
                BrokerageBalance = accounts.Brokerage,
                RothBalance = accounts.Roth,
                OrdinaryTaxAmount = ordinaryTax,
                CapitalGainsTaxAmount = capitalGainsTax,
                OrdinaryBracketRate = bracketRate,
                AmountUntilNextBracket = amountUntilNextBracket,
                NextBracketRate = nextBracketRate,
                CapitalGainsBracketRate = gainsBracketRate,
                AmountUntilNextCapitalGainsBracket = amountUntilNextGainsBracket,
                NextCapitalGainsBracketRate = nextGainsBracketRate,
                HarvestedGains = harvestedGains,
                RealizedGains = realizedGains,
                ZeroRateGains = taxYear.ZeroRateGains(ordinaryIncome, realizedGains + harvestedGains),
                IrmaaSurcharge = step.Irmaa,
                Magi = step.Magi,
                AgeEligible = year.AgeEligible,
                RothConversionAmount = conversion.Amount,
                RothConversionTax = conversion.Tax,
                RothConversionTaxWithheld = conversion.Withheld,
                RothConversionOrdinaryTaxFromBrokerage = conversion.OrdinaryTaxFromBrokerage,
                RothConversionOrdinaryTaxFromConversion = conversion.OrdinaryTaxFromConversion,
                TaxDeferredWithdrawalTax = rmd.Tax + plan.TaxableTax,
                AgeInYear = year.AgeAtStart,
                TaxableWithdrawalPercentOfBalance = step.TaxableStartOfYear > 0 ? taxDeferredWithdrawal / step.TaxableStartOfYear : 0,
                SocialSecurityIncome = ss.Gross,
                SocialSecurityTax = ss.Tax,
                SocialSecurityMonths = year.SocialSecurityPayments,
                AnnuityIncome = annuity.Gross,
                AnnuityTaxableIncome = annuity.Taxable,
                AnnuityTax = annuity.Tax,
                AnnuityPayments = purchases.Payments,
                AnnuityIncomeEach = purchases.IncomeEach,
                AnnuityPaymentsEach = purchases.PaymentsEach,
                AnnuityPurchasedEach = purchases.PurchasedEach,
                AnnuityPurchaseShareEach = purchases.ShareEach,
                AnnuityPurchaseTax = purchase.Tax,
                AnnuityPurchaseFromRoth = purchase.FromRoth,
                MoneyArrivedAfterTax = year.ArrivalAfterTax,
                MoneyArrivedTaxDeferred = year.ArrivalTaxDeferred,
                RequiredMinimumDistribution = rmd.Gross,
                RmdDivisor = year.RmdDivisor,
                RmdSurplusToBrokerage = deposited.Rmd,
                WageIncome = wage.Gross,
                WageMonths = year.WageMonths,
                WageTax = wage.Tax,
                PayrollTax = wage.PayrollTax,
                IncomeSurplusToBrokerage = deposited.SocialSecurity + deposited.Annuity + deposited.Wage,
                RothContribution = contribution.Amount,
                RothContributionFromBrokerage = contribution.Sale
            };
        }

        // The year's annuity figures for the report: none without annuities, else each annuity's payments at the share this
        // run bought, and the price each purchase paid this year.
        private readonly record struct Purchases(int Payments, AmountList IncomeEach, AmountList PaymentsEach, AmountList PurchasedEach, AmountList ShareEach)
        {
            public static Purchases For(RetirementYear year, double[]? shares)
            {
                if (year.Planned is not { } planned || shares is null)
                    return new Purchases(0, AmountList.Empty, AmountList.Empty, AmountList.Empty, AmountList.Empty);

                int count = planned.Income.Length, payments = 0;
                var income = new double[count];
                var paid = new double[count];
                var purchased = new double[count];
                var share = new double[count];
                for (int i = 0; i < count; i++)
                {
                    if (shares[i] > 0)
                    {
                        income[i] = planned.Income[i].Income * shares[i];
                        if (planned.Income[i].Income > 0)
                        {
                            payments = Math.Max(payments, planned.Income[i].Payments);
                            paid[i] = planned.Income[i].Payments;
                        }
                    }
                }
                foreach (var scheduled in planned.Purchases)
                {
                    purchased[scheduled.AnnuityIndex] += shares[scheduled.AnnuityIndex] * scheduled.Price;
                    share[scheduled.AnnuityIndex] = shares[scheduled.AnnuityIndex];
                }
                return new Purchases(payments, new AmountList(income), new AmountList(paid), new AmountList(purchased), new AmountList(share));
            }
        }

        // Spending still to come before the 59.5 gate opens, after this year (today's-dollar spending, inflated):
        // what the BridgeAware conversion-tax rule keeps in Brokerage. 0 once the gate is open.
        internal static double BridgeNeed(SimulationParameters parameters, IReadOnlyList<RetirementYear> timeline, RetirementYear year)
        {
            if (year.AgeEligible || parameters.ConversionTaxFunding != ConversionTaxFunding.BridgeAware) return 0;
            double need = 0;
            for (int i = year.Index + 1; i < timeline.Count && !timeline[i].AgeEligible; i++)
                need += PlannedSpending(parameters, timeline[i]);
            return need;
        }

        // The year's planned spending, in its own dollars: Withdrawal inflated and prorated, plus the year's spending events,
        // never below 0. Without events the sum is exactly the first term.
        private static double PlannedSpending(SimulationParameters parameters, RetirementYear year) =>
            Math.Max(0, parameters.Withdrawal * year.InflationFactor * year.Fraction + year.EventSpending);

        // One simulated year's return: the asset mix's blended return when the parameters have one, else a single
        // normal draw from Mean/StdDev (the Optimal page's and the Strategy Lab's presets).
        private static double DrawReturn(SimulationParameters parameters, Random random) =>
            parameters.AssetMix is { } mix ? mix.DrawReturn(random) : DrawReturn(parameters.Mean, parameters.StdDev, random);

        // Normally distributed annual return. One draw per simulated year.
        private static double DrawReturn(double mean, double standardDeviation, Random random) =>
            mean + standardDeviation * StandardNormal(random);

        // A standard normal value via the Box-Muller transform, from two uniform draws.
        internal static double StandardNormal(Random random)
        {
            double u1 = 1.0 - random.NextDouble();
            double u2 = 1.0 - random.NextDouble();
            return Math.Sqrt(-2.0 * Math.Log(u1)) * Math.Sin(2.0 * Math.PI * u2);
        }
    }
}
