using System.Text.Json.Serialization;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // What to optimize. Template carries everything the main simulation needs except the parts being solved for:
    // its Withdrawal, Iterations and Social Security fields are ignored. Its market is the one optimized for: its
    // AssetMix when it has one (the Optimal page), else Mean/StdDev.
    public sealed class OptimizationInputs
    {
        public required SimulationParameters Template { get; init; }
        public required SocialSecurityCurve SocialSecurity { get; init; }
        public int Paths { get; init; } = SpendingOptimizer.DefaultPaths;
        // Annuity purchases to consider (AnnuityPurchase), or null for none: on the Retire On date with today's balances,
        // and with each money-arriving row its ArrivalRates price. Annuities the template already plans to buy count
        // towards the plan's limit (AnnuityPurchase.MaxAnnuities) but don't stop a purchase.
        public AnnuityPurchaseOptions? Purchase { get; init; }
        // The survival range aimed for: the search maximizes the spend at its midpoint, and every claiming age's
        // SpendAt85/SpendAtMidpoint/SpendAt80 hold the spends at its maximum, midpoint and minimum. 80-85 by default.
        public SurvivalRange Survival { get; init; } = SurvivalRange.Default;
        // Let the Optimizer choose the stocks/bonds/cash allocation too (the Optimal page's box, Plus): the template's own
        // mix is searched exactly as without it, then the grid's mixes (MixSearch), and the result is the whole plan at the
        // mix that allows the most spending at the range's midpoint - the template's own unless another is strictly better.
        // Needs Template.AssetMix. False by default: the search is exactly the one without it.
        public bool OptimizeMix { get; init; }
        // The survival share SpendAtMidpoint is read at instead of the range's midpoint, for the stop-work solver, whose
        // target can be one no range has as its midpoint (StopWorkSolver). Null everywhere else: the range's midpoint.
        internal double? AimAt { get; init; }
    }

    // A stocks/bonds/cash split, as fractions (0.75 = 75%)
    public sealed record MixWeights(double Stocks, double Bonds, double Cash)
    {
        public static MixWeights Of(AssetMix mix) => new(mix.StockWeight, mix.BondWeight, mix.CashWeight);
    }

    // What choosing the mix decided. Chosen is the mix the result was found at (a 5%-grid mix, or UserMix when Kept: no
    // searched mix's whole plan, annuity purchases included, allowed strictly more at the range's midpoint), and
    // ExpectedReturn/StdDev what it blends to with the user's returns. SpendAtUserMix is the recommendation at the user's
    // own mix (exactly the search without OptimizeMix) and SpendAtChosenMix the result's, both annual midpoint spends.
    // MixesScreened counts the grid mixes screened. FreshSurvivalRate is the share of FreshPaths markets the search never
    // saw (paths N to 2N-1, N its own count) that survive the whole recommended plan at its recommended spend.
    public sealed record MixDecision(
        MixWeights Chosen,
        double ExpectedReturn,
        double StdDev,
        MixWeights UserMix,
        bool Kept,
        double SpendAtUserMix,
        double SpendAtChosenMix,
        int MixesScreened,
        int FreshPaths,
        double FreshSurvivalRate);

    // A SPIA bought on the Retire On date with Tax Deferred money (a qualified annuity: no tax at purchase, every payment
    // ordinary income), in multiples of Step up to the whole Tax Deferred balance. MonthlyPer100k is the current best
    // payout per $100,000 for the household's age then, as of RateAsOf. ConsiderCola also weighs each size with the app's
    // COLA (2% a year, starting 10% lower), except a Tax Deferred purchase before 59½ on its purchase date
    // (Annuity.ColaAllowedFromTaxDeferred); ConsiderAfterTax also weighs a non-qualified one bought with Brokerage and
    // then Roth money (AnnuityPurchase).
    //
    // ArrivalRates prices a SPIA bought after money arrives (Template.MoneyArrivals, by index), on January 1 after it
    // arrives, from the account it landed in: today's payout per $100,000 at the household's age on that date. A null
    // list, a missing index, a null entry or a rate of 0 or less means no purchase after that money. Those purchases are
    // weighed level and, with ConsiderCola, with the COLA (Tax Deferred money only from 59½ on the purchase date); Tax
    // Deferred money buys a qualified annuity from Tax Deferred, after-tax money a non-qualified one from Brokerage.
    public sealed record AnnuityPurchaseOptions(
        double MonthlyPer100k, string RateAsOf, double Step = AnnuityPurchase.DefaultStep, bool ConsiderCola = false, bool ConsiderAfterTax = false,
        IReadOnlyList<double?>? ArrivalRates = null);

    // A chance to buy after money arrives: Template.MoneyArrivals[ArrivalIndex], on Date (January 1 after it arrives), at
    // MonthlyPer100k, up to Available (the row's amount), from the account it landed in, Funding saying which and how the
    // annuity is taxed (Tax Deferred: from Tax Deferred, qualified; after-tax: from Brokerage, its price is its basis).
    // ColaAllowed: whether the purchase may have the COLA - always for after-tax money, for Tax Deferred money only when Date is on or
    // after the household's 59½ date (Annuity.ColaAllowedFromTaxDeferred)
    public sealed record ArrivalOpportunity(
        int ArrivalIndex, DateOnly Date, double MonthlyPer100k, double Available, AnnuityFunding Funding, bool ColaAllowed = true);

    // Where a purchase's money comes from: Tax Deferred (a qualified annuity) or after-tax money, Brokerage then Roth
    // (a non-qualified one)
    public enum AnnuityFunding { TaxDeferred, AfterTax }

    // One purchase to weigh: a size, level or with the COLA, and how it's paid for
    public sealed record AnnuityCandidate(double Amount, bool Cola, AnnuityFunding Funding = AnnuityFunding.TaxDeferred);

    // What the search decided. Amount 0 means no purchase raised the spend (and MonthlyPayment is 0). SpendWithout and
    // SpendWith are the recommended midpoint (the survival range's, 82.5% by default) annual spends without and with the purchase (equal with none);
    // MoneyLeftWithout and MoneyLeftWith the median after-tax money left at the end of the window, over every path,
    // each at its own recommended spend (a failed path counts as 0). AmountsConsidered is how many purchases were tried
    // (each size once, or twice when COLAs were weighed too, for each way of paying). MonthlyPayment is the first payment;
    // AnnualIncrease the bought annuity's COLA (Annuity.ColaIncrease), 0 for a level one. Funding is the money that
    // pays (Tax Deferred, or after-tax money: Brokerage first, then Roth; null with none). PurchaseDate is the day it's
    // bought (the Retire On date for the purchase with today's balances); ArrivalIndex the money-arriving row it's bought
    // after, null for the Retire On purchase. Every purchase is a planned one that the plan's engine runs make in each
    // market on its date, so nothing is taken from the balances entered in advance (#159). A purchase after money
    // arrives is paid from the account that money landed in. Its spends and money left are the plan's before and after it.
    public sealed record AnnuityPurchaseDecision(
        double Amount,
        double MonthlyPayment,
        double MonthlyPer100k,
        string RateAsOf,
        double SpendWithout,
        double SpendWith,
        double MoneyLeftWithout,
        double MoneyLeftWith,
        int AmountsConsidered,
        double AnnualIncrease = 0,
        AnnuityFunding? Funding = null,
        DateOnly? PurchaseDate = null,
        int? ArrivalIndex = null);

    // One Social Security claiming age: the most annual spending (today's dollars) that survives the survival range's
    // maximum, midpoint and minimum share of the simulated market paths (OptimizationInputs.Survival): 85%, 82.5% and 80%
    // by default. The names say 85 and 80 for the default range, kept so its response is byte for byte what it was before
    // the range could be chosen. TotalSocialSecurity is every benefit payment received from the start date to
    // the end of the retirement window, in actual (inflated) dollars. WithdrawalStrategy and RothConversionTarget are
    // the order and conversion target these spends were found with (the best pair when the app chooses).
    public sealed record ClaimingAgeResult(
        int Age,
        DateOnly StartDate,
        double MonthlyBenefit,
        double TotalSocialSecurity,
        double SpendAt85,
        double SpendAtMidpoint,
        double SpendAt80,
        WithdrawalStrategy WithdrawalStrategy,
        RothConversionTarget RothConversionTarget);

    // The recommendation: the claiming age with the highest midpoint (the survival range's, 82.5% by default) spend, the share of paths that actually
    // survive at that spend, and every claiming age for comparison. When purchases were considered, Purchase says what
    // was decided on the Retire On date (Amount 0 when none helped), ArrivalPurchases each purchase kept after money
    // arrives (in date order), and the rest describes the plan with every kept purchase. Purchases lists them all.
    // ReplacedPurchases: the scenario's planned purchases Optimize replaced (#151), null when it kept them all.
    public sealed record SpendOptimum(
        ClaimingAgeResult Recommended,
        double VerifiedSurvivalRate,
        IReadOnlyList<ClaimingAgeResult> ClaimingAges,
        AnnuityPurchaseDecision? Purchase = null,
        IReadOnlyList<AnnuityPurchaseDecision>? ArrivalPurchases = null)
    {
        public IReadOnlyList<AnnuityPurchaseDecision> ArrivalPurchases { get; init; } = ArrivalPurchases ?? [];

        // The claiming ages not weighed because a job still pays then (SpendingOptimizer.AgesWeighed), in age order:
        // ClaimingAges holds only those weighed. Empty without a job.
        public IReadOnlyList<NotWeighedAge> NotWeighed { get; init; } = [];

        // Every annuity bought, in date order: the Retire On purchase (when one helped), then those after money arrives
        public IReadOnlyList<AnnuityPurchaseDecision> Purchases =>
            Purchase is { Amount: > 0 } bought ? [bought, .. ArrivalPurchases] : ArrivalPurchases;

        // The scenario's planned purchases (annuities with a Purchase) that Optimize replaced, in the order decided (by
        // purchase date): the plan described here doesn't hold them, and Purchase/ArrivalPurchases say what it bought
        // instead (nothing, possibly). Null, and then not written, when every planned purchase was kept or there were none,
        // so such a result serializes exactly as before.
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public IReadOnlyList<ReplacedPurchase>? ReplacedPurchases { get; init; }

        // The first calendar year whose spending events take off more than it spends at the recommended spend, so it spends
        // 0. Null, and then not written, when none does.
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public int? SpendingBelowZeroYear { get; init; }
    }

    // A planned purchase Optimize replaced: its place in the template's (the request's) annuities, counted from 0, the
    // midpoint annual spend of the plan keeping it and of the plan without it (with Optimize's own purchases), the share of
    // the search's paths on which the plan keeping it bought it in full, and Unbought when that share was below the line
    // (SpendingOptimizer.KeepBoughtInFullShare), so keeping it wasn't available whatever the spends (QE)
    public sealed record ReplacedPurchase(int AnnuityIndex, double SpendIfKept, double SpendIfReplaced, double BoughtInFullShare, bool Unbought);

    public sealed record BenefitAtAge(int Age, double MonthlyBenefit);

    // A claiming age the Optimizer didn't weigh, because its birthday comes before the job's last day worked and before
    // 67: its start date and monthly benefit (today's dollars)
    public sealed record NotWeighedAge(int Age, DateOnly StartDate, double MonthlyBenefit);

    // What SpendingOptimizer.Optimize reports while it runs. Called from worker threads, possibly at the same time,
    // so it must be thread-safe: StepDone gets the steps finished so far and the total. A step is one claiming age's
    // search (9 per plan searched: the plan without a purchase, then each finalist purchase), or screening one
    // opportunity's purchase sizes (one step).
    public sealed class OptimizationListener
    {
        public Action<int, int>? StepDone { get; init; }
    }

    // Mix: what choosing the mix decided (OptimizationInputs.OptimizeMix), null without it and then not written, so a
    // result without it serializes exactly as before
    public sealed record OptimizationResult(
        SpendOptimum Optimum,
        IReadOnlyList<BenefitAtAge> BenefitByAge,
        int Paths)
    {
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public MixDecision? Mix { get; init; }
    }
}
