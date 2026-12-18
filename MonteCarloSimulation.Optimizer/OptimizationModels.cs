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
        // and with each money-arriving row its ArrivalRates price. Annuities the template already owns or plans count
        // towards the plan's limit (AnnuityPurchase.MaxAnnuities) but don't stop a purchase.
        public AnnuityPurchaseOptions? Purchase { get; init; }
        // The survival range aimed for: the search maximizes the spend at its midpoint, and every claiming age's
        // SpendAt85/SpendAtMidpoint/SpendAt80 hold the spends at its maximum, midpoint and minimum. 80-85 by default.
        public SurvivalRange Survival { get; init; } = SurvivalRange.Default;
    }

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

    // What a purchase takes from each of the household's balances (as SimulationParameters holds them): BrokerageSaleTax
    // is the estimated tax on the gains the Brokerage sale realizes, part of what it takes from Brokerage
    public sealed record AnnuitySource(
        AnnuityFunding Funding,
        double FromTaxDeferred,
        double FromBrokerageBasis,
        double FromBrokerageGain,
        double BrokerageSaleTax,
        double FromRothBasis,
        double FromRothGain);

    // What the search decided. Amount 0 means no purchase raised the spend (and MonthlyPayment is 0). SpendWithout and
    // SpendWith are the recommended midpoint (the survival range's, 82.5% by default) annual spends without and with the purchase (equal with none);
    // MoneyLeftWithout and MoneyLeftWith the median after-tax money left at the end of the window, over every path,
    // each at its own recommended spend (a failed path counts as 0). AmountsConsidered is how many purchases were tried
    // (each size once, or twice when COLAs were weighed too, for each way of paying). MonthlyPayment is the first payment;
    // AnnualIncrease the bought annuity's COLA (Annuity.ColaIncrease), 0 for a level one. Source says what the purchase
    // took from each balance (null with none), so a page can show it and add it back. PurchaseDate is the day it's bought
    // (the Retire On date for a purchase with today's balances); ArrivalIndex the money-arriving row it's bought after,
    // null for the Retire On purchase. A purchase after money arrives is paid from the account that money landed in, in
    // each market, so it takes nothing from the balances entered for the Retire On date: its Source amounts are 0, its
    // Funding saying which account pays (Tax Deferred, or Brokerage for after-tax money). Its spends and money left are
    // the plan's before and after it.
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
        AnnuitySource? Source = null,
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
    }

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

    public sealed record OptimizationResult(
        SpendOptimum Optimum,
        IReadOnlyList<BenefitAtAge> BenefitByAge,
        int Paths);
}
