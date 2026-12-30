using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web
{
    // The inputs both pages send (RunRequest, OptimalRequest) that paid tiers unlock, and the filing status that sets
    // a Free visitor's standard deduction.
    public interface IPlanInputs
    {
        string? FilingStatus { get; }
        bool EnableRothConversions { get; set; }
        List<MoneyArrivalRequest> MoneyArrivals { get; }
        double AnnualStandardDeduction { get; set; }
        double InitialRothBasis { get; set; }
        double InitialRothUnrealizedGain { get; set; }
        double InitialBrokerageBasis { get; set; }
        double InitialBrokerageUnrealizedGain { get; set; }
    }

    // What a visitor without a paid feature may send. The pages hold a Free visitor's locked inputs at these values, so
    // only a hand-made request is refused - with a 403 naming each field, like a validation error.
    public static class FreeTier
    {
        public static Dictionary<string, string> LockedInputs<T>(T request, Access access, FreeDefaultsOptions free)
            where T : AssetMixRequest, IPlanInputs
        {
            var errors = new Dictionary<string, string>();
            if (!access.Can(Features.RothConversions) && request.EnableRothConversions)
                errors["enableRothConversions"] = "Roth conversions are a Plus feature.";
            if (!access.Can(Features.Inheritance) && request.MoneyArrivals is { } arrivals)
            {
                for (int i = 0; i < arrivals.Count; i++)
                {
                    if (arrivals[i] is { } row && row.Amount != 0) errors[$"moneyArrivals[{i}].amount"] = "Inheritance is a Plus feature.";
                }
            }
            if (!access.Can(Features.StandardDeduction)
                && Math.Abs(request.AnnualStandardDeduction - free.StandardDeductionFor(FilingStatusInput.Of(request))) > 0.005)
                errors["annualStandardDeduction"] = "Changing the standard deduction is a Plus feature.";
            if (!access.Can(Features.CustomReturns))
            {
                foreach (var (key, value, expected) in new[]
                {
                    ("stockReturn", request.StockReturn, AssetMixDefaults.StockReturn),
                    ("stockStdDev", request.StockStdDev, AssetMixDefaults.StockStdDev),
                    ("bondReturn", request.BondReturn, AssetMixDefaults.BondReturn),
                    ("bondStdDev", request.BondStdDev, AssetMixDefaults.BondStdDev),
                    ("cashReturn", request.CashReturn, AssetMixDefaults.CashReturn),
                    ("cashStdDev", request.CashStdDev, AssetMixDefaults.CashStdDev),
                    ("stockBondCorrelation", request.StockBondCorrelation, AssetMixDefaults.StockBondCorrelation),
                })
                {
                    if (Math.Abs(value - expected) > 1e-9) errors[key] = CustomReturnsMessage;
                }
            }
            return errors;
        }

        // The Scenario runner's Annuity tab: an annuity and its COLA are Plus
        public static Dictionary<string, string> LockedAnnuity(RunRequest request, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (!request.HasAnnuity) return errors;
            if (!access.Can(Features.Annuity))
                errors["annuities"] = "Annuities are a Plus feature.";
            if (!access.Can(Features.AnnuityCola))
            {
                for (int i = 0; i < request.Annuities.Count; i++)
                {
                    if (request.Annuities[i] is { Cola: true }) errors[$"annuities[{i}].cola"] = "An annuity COLA is a Plus feature.";
                }
            }
            return errors;
        }

        // The Graduated Withdrawals tab is Plus, on the Scenario runner and the Optimal page: every row is refused without it
        public static Dictionary<string, string> LockedWithdrawalChanges(RunRequest request, Access access) =>
            LockedWithdrawalChanges(request.WithdrawalChanges, access);

        public static Dictionary<string, string> LockedWithdrawalChanges(IReadOnlyList<WithdrawalChangeRequest> rows, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (access.Can(Features.GraduatedWithdrawals)) return errors;
            for (int i = 0; i < rows.Count; i++)
                errors[$"withdrawalChanges[{i}]"] = "Life Phases is a Plus feature.";
            return errors;
        }

        // The Annuity tab's suggested SPIA rate: the annuity is Plus, choosing the annuitant's gender Pro
        public static Dictionary<string, string> LockedSpiaRate(AnnuitantSex sex, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (!access.Can(Features.Annuity))
                errors["includeAnnuity"] = "Annuities are a Plus feature.";
            else if (sex == AnnuitantSex.Female && !access.Can(Features.AnnuityGender))
                errors["annuitySex"] = "Choosing the annuitant's gender is a Pro feature.";
            return errors;
        }

        // The Scenario runner's Optimize Social Security is the full Optimizer's choice of claiming age: Plus
        public static Dictionary<string, string> LockedSocialSecurityOptimizer(Access access)
        {
            var errors = new Dictionary<string, string>();
            if (!access.Can(Features.OptimizerFull))
                errors["socialSecurity"] = "Optimizing Social Security is a Plus feature.";
            return errors;
        }

        // The stop-work date solver is the full Optimizer run in reverse: Plus. Its first question is refused on the spend asked
        // about, its one-more-year question on the years.
        public static Dictionary<string, string> LockedStopWork(StopWorkInputs request, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (access.Can(Features.OptimizerFull)) return errors;
            if (request is OneMoreYearRequest) errors["workYears"] = "The stop-work date solver is a Plus feature.";
            else errors["monthlySpend"] = "The stop-work date solver is a Plus feature.";
            return errors;
        }

        // The Optimizer's suggested annuity: the rate for a woman needs annuity-gender (Pro). Only asked of a visitor
        // with the annuity feature: without it there's no purchase search, so the choice doesn't matter.
        public static Dictionary<string, string> LockedOptimizerAnnuity(OptimalRequest request, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (access.Can(Features.Annuity) && request.AnnuitantIsFemale && !access.Can(Features.AnnuityGender))
                errors["annuitySex"] = "Choosing the annuitant's gender is a Pro feature.";
            return errors;
        }

        // The Optimizer's survival range is the full Optimizer's (Plus): a Free visitor's page holds it at 80-85, so another
        // range is refused, each end that differs on its own key. /api/optimal's own check: the Scenario runner's
        // endpoints have no range. Asked after validation, so the range is whole and in order.
        public static Dictionary<string, string> LockedSurvivalRange(OptimalRequest request, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (access.Can(Features.OptimizerFull)) return errors;
            var range = request.ToSurvivalRange();
            if (range.MinPercent != SurvivalRange.Default.MinPercent) errors["survivalMin"] = "Choosing the confidence range is a Plus feature.";
            if (range.MaxPercent != SurvivalRange.Default.MaxPercent) errors["survivalMax"] = "Choosing the confidence range is a Plus feature.";
            return errors;
        }

        // Letting the Optimizer choose the mix is the full Optimizer's (Plus): a Free visitor's page holds the box unticked.
        // /api/optimal's own check, asked after validation.
        public static Dictionary<string, string> LockedOptimizeMix(OptimalRequest request, Access access)
        {
            var errors = new Dictionary<string, string>();
            if (request.OptimizeMix && !access.Can(Features.OptimizerFull))
                errors["optimizeMix"] = "Letting the Optimizer choose the mix is a Plus feature.";
            return errors;
        }

        public const string CustomReturnsMessage = "Changing returns, std. devs and the correlation is a Plus feature.";

        // A Free visitor enters one total per account, so whatever split the request carries, the server splits each total
        // by the FreeDefaults shares: Brokerage into unrealized gain and basis, Roth into basis (contributions) and gain.
        public static void SplitAccounts(IPlanInputs request, Access access, FreeDefaultsOptions free)
        {
            if (access.Can(Features.AccountBasisSplit)) return;

            double roth = request.InitialRothBasis + request.InitialRothUnrealizedGain;
            request.InitialRothBasis = roth * Math.Clamp(free.RothBasisShare, 0, 1);
            request.InitialRothUnrealizedGain = roth - request.InitialRothBasis;

            double brokerage = request.InitialBrokerageBasis + request.InitialBrokerageUnrealizedGain;
            request.InitialBrokerageUnrealizedGain = brokerage * Math.Clamp(free.BrokerageGainShare, 0, 1);
            request.InitialBrokerageBasis = brokerage - request.InitialBrokerageUnrealizedGain;
        }

        // The Free Optimizer: one Social Security amount, at 67 (the 62 and 70 amounts follow SSA's rules, whatever the
        // request says), and the fewest simulated markets. Applied before validation, so the derived amounts are checked.
        public static void LimitOptimizer(OptimalRequest request, Access access)
        {
            if (access.Can(Features.OptimizerFull)) return;
            var curve = SocialSecurityCurve.FromFullRetirementAmount(request.SocialSecurityAt67);
            request.SocialSecurityAt62 = curve.At62;
            request.SocialSecurityAt70 = curve.At70;
            request.Paths = SpendingOptimizer.PathChoices[^1];
        }

        // A refusal: the same problem shape as a validation error, so the pages show it the same way
        public static IResult Refused(Dictionary<string, string> errors) => Results.ValidationProblem(
            errors.ToDictionary(e => e.Key, e => new[] { e.Value }),
            title: "These inputs need a paid tier.",
            statusCode: StatusCodes.Status403Forbidden);
    }
}
