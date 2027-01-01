using System.Collections.Concurrent;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Optimizer
{
    // Finds the annual spending that survives a range of simulated market paths (OptimizationInputs.Survival: 80-85% by
    // default) in the template's market (its asset mix), and the Social Security claiming age (each birthday 62-70) that
    // allows the most of it at the range's midpoint.
    //
    // For each claiming age, every path's break-even spend - the most it survives - is found by
    // bisection. A spend W then survives exactly the share of paths whose break-even is at least W, so the spend
    // for any survival target is read straight off the sorted break-evens: no separate search per target.
    public static class SpendingOptimizer
    {
        public const int DefaultPaths = 500;

        // The market path counts the Optimal page offers: all of DefaultPaths (the most precise), two-thirds and
        // one-third of it (faster; run time scales with the count). Path i is the same market in each, so a smaller
        // count runs the first paths of the larger one.
        public static IReadOnlyList<int> PathChoices { get; } =
            [DefaultPaths, (int)Math.Round(DefaultPaths * 2 / 3.0), (int)Math.Round(DefaultPaths / 3.0)];

        // The Social Security claiming ages compared: each birthday from 62 to 70.
        public static IReadOnlyList<int> ClaimingAges { get; } =
            Enumerable.Range(SocialSecurityCurve.EarliestAge, SocialSecurityCurve.LatestAge - SocialSecurityCurve.EarliestAge + 1).ToList();

        // The claiming ages weighed for this household: every one, but while a job pays (Employment) only those whose
        // birthday is on or after the job's last day worked, or at full retirement age (67) or later. Social Security's
        // earnings test, which holds back benefits claimed early while working, isn't modeled, so claiming early while still
        // working isn't offered.
        public static IReadOnlyList<int> AgesWeighed(SimulationParameters template) =>
            template.Employment is { } job
                ? ClaimingAges.Where(age => age >= SocialSecurityCurve.FullRetirementAge || template.Birthdate.AddYears(age) >= job.End).ToList()
                : ClaimingAges;

        // The claiming ages left out (AgesWeighed), each with its start date and benefit, for the Optimal page's table
        public static IReadOnlyList<NotWeighedAge> NotWeighed(SimulationParameters template, SocialSecurityCurve curve)
        {
            if (template.Employment is null) return [];
            var weighed = AgesWeighed(template);
            return ClaimingAges.Where(age => !weighed.Contains(age))
                .Select(age => new NotWeighedAge(age, template.Birthdate.AddYears(age), curve.MonthlyBenefitAtAge(age)))
                .ToList();
        }

        // The monthly benefit at each claiming age, from the user's 62/67/70 amounts.
        public static IReadOnlyList<BenefitAtAge> BenefitByAge(SocialSecurityCurve curve) =>
            ClaimingAges.Select(age => new BenefitAtAge(age, curve.MonthlyBenefitAtAge(age))).ToList();

        public static OptimizationResult Optimize(OptimizationInputs inputs) => Optimize(inputs, null, CancellationToken.None);

        // How many screened purchases get a full search when only level Tax Deferred SPIAs are weighed: the top two. With
        // COLAs or after-tax money weighed, it's the best of each kind instead (level or COLA, Tax Deferred or after-tax),
        // so each kind is searched in full: up to four.
        internal const int PurchaseFinalists = 2;

        private static bool ByKind(AnnuityPurchaseOptions options) => options.ConsiderCola || options.ConsiderAfterTax;

        private static int FinalistCount(IReadOnlyList<AnnuityCandidate> candidates, AnnuityPurchaseOptions options) =>
            ByKind(options) ? candidates.Select(c => (c.Funding, c.Cola)).Distinct().Count() : Math.Min(PurchaseFinalists, candidates.Count);

        // How many steps Optimize reports: 9 claiming ages (fewer while working: AgesWeighed) for the plan without a purchase, and with purchases to try on
        // the Retire On date, one for screening them and 9 for each finalist; then for each chance to buy after money
        // arrives, one for screening and 9 for each of its finalists (the best level purchase and, with COLAs weighed,
        // the best COLA one). The finalists are one per kind of candidate present, so a Tax Deferred COLA left out before
        // 59½ (Annuity.ColaAllowedFromTaxDeferred) is a kind fewer. Known before the run: a stage the plan's annuity limit
        // cuts reports its steps at once.
        //
        // Choosing the mix too (OptimizeMix) takes 2T + A + 2 steps, T being the count without it and A the claiming ages
        // weighed: today's whole search at the user's mix (T), the coarse and fine screens of the grid (1 each), the two
        // finalist mixes searched before purchases (A each), and the purchase stages at the better one (T - A, reported at
        // once when it doesn't beat the user's mix before purchases). The purchase stages' steps don't depend on the mix.
        public static int TotalSteps(OptimizationInputs inputs)
        {
            int steps = PlanSteps(inputs);
            return inputs.OptimizeMix ? 2 * steps + AgesWeighed(inputs.Template).Count + 2 : steps;
        }

        //
        // With planned purchases in the template (#151), each is also searched without it: the plan without a purchase (A)
        // plus the purchase stages, counted on their upper bound, the stages of the template with no planned purchase
        // (it has the most money, purchase kinds and free slots any search here can have). The stages keeping every planned
        // purchase are counted on that bound too. Steps a search doesn't use are reported at once. Without planned purchases
        // the count is exactly what it was.
        private static int PlanSteps(OptimizationInputs inputs)
        {
            var template = inputs.Template;
            int ages = AgesWeighed(template).Count;
            int planned = PlannedByDate(template).Count;
            if (planned == 0) return ages + PurchaseSteps(inputs, template);
            int bound = PurchaseSteps(inputs, WithoutPlanned(template));
            return ages + bound + planned * (ages + bound);
        }

        // The purchase stages' steps for this template (BuyAll): the Retire On screen and its finalists' searches, then
        // each arrival's stage. None without purchase options.
        private static int PurchaseSteps(OptimizationInputs inputs, SimulationParameters template)
        {
            if (inputs.Purchase is not { } options) return 0;
            int ages = AgesWeighed(template).Count;
            var candidates = AnnuityPurchase.Candidates(template, options);
            int steps = ages * FinalistCount(candidates, options) + (candidates.Count > 0 ? 1 : 0);
            foreach (var opportunity in AnnuityPurchase.ArrivalOpportunities(template, options))
                steps += ArrivalSteps(AnnuityPurchase.ArrivalCandidates(opportunity, options), ages);
            return steps;
        }

        // The template's planned purchases (every annuity is one, #159), as indexes into its annuities, by purchase date
        // and then their order (QC)
        private static List<int> PlannedByDate(SimulationParameters template) =>
            template.Annuities
                .Select((annuity, index) => (annuity.Purchase, index))
                .OrderBy(x => x.Purchase.Date).ThenBy(x => x.index)
                .Select(x => x.index)
                .ToList();

        // The template without any planned purchase: every annuity is one (#159), so without any annuity
        private static SimulationParameters WithoutPlanned(SimulationParameters template)
        {
            var without = ParametersCopy.Of(template);
            without.Annuities = [];
            return without;
        }

        // One arrival's stage: its screen, then a full search of each finalist (the best of each kind present: level, and
        // with the COLA when it's weighed and allowed)
        private static int ArrivalSteps(IReadOnlyList<AnnuityCandidate> candidates, int ages) =>
            candidates.Count == 0 ? 0 : 1 + ages * candidates.Select(c => c.Cola).Distinct().Count();

        // The same result, reporting as it goes: `listener` hears each finished step (from worker threads), and
        // cancelling the token stops the work, throwing OperationCanceledException.
        //
        // With purchase options, the plan without a purchase is searched first (exactly as without options), then every
        // purchase (each size, level and, when COLAs are weighed, with one - but a Tax Deferred one only from 59½ on the
        // Retire On date; with Tax Deferred money and, when weighed, with after-tax money) is screened at that plan's
        // recommended spend -
        // at each claiming age, with that age's order and conversion target, the purchases that let the most paths
        // survive (then the most after-tax money left) - and the PurchaseFinalists are searched in full. The plan with
        // the highest midpoint spend wins; a purchase is recommended only if it beats the plan without one.
        //
        // Then each chance to buy after money arrives (AnnuityPurchase.ArrivalOpportunities), in date order, on top of the
        // best plan so far: its purchases from the account the money landed in (each size up to the row's amount, level
        // and with the COLA, which Tax Deferred money may have only from 59½ on its purchase date) are screened the same way at that plan's recommended
        // spend, the best level one and the best COLA one are searched in full,
        // and the better is kept only if it raises the midpoint spend. Stages stop once the plan holds
        // AnnuityPurchase.MaxAnnuities annuities.
        //
        // A scenario's own planned purchases (annuities with a Purchase) keep their money while Optimize buys
        // (AnnuityPurchase.SetAside), and each, by purchase date, is then weighed against the same search without it: it's
        // replaced (removed, Optimize's own purchases, or none, in its place) only when that strictly raises the midpoint
        // spend (Purchases, #151).
        //
        // With OptimizeMix, that whole search runs first at the user's mix, exactly as without it, and then ChooseMix
        // weighs the grid's mixes (MixSearch) against it.
        public static OptimizationResult Optimize(OptimizationInputs inputs, OptimizationListener? listener, CancellationToken cancellationToken)
        {
            var template = inputs.Template;
            if (inputs.OptimizeMix && template.AssetMix is null)
                throw new ArgumentException("Choosing the mix needs the template's asset mix.", nameof(inputs));
            var progress = new Progress(listener, TotalSteps(inputs));
            return Cancellable(cancellationToken, () =>
            {
                var (without, whole) = SearchPlan(inputs, progress, cancellationToken);
                if (!inputs.OptimizeMix)
                    return new OptimizationResult(whole.Optimum, BenefitByAge(inputs.SocialSecurity), inputs.Paths);
                return ChooseMix(inputs, without, whole, progress, cancellationToken);
            });
        }

        // The plan Optimize recommends for these inputs, at their own mix, with the template that holds its annuities: for
        // the stop-work solver, which runs it once more at another spend
        internal static WholePlan OptimizePlan(OptimizationInputs inputs, CancellationToken cancellationToken)
        {
            if (inputs.OptimizeMix) throw new ArgumentException("The plan is searched at the template's own mix.", nameof(inputs));
            return Cancellable(cancellationToken, () => SearchPlan(inputs, new Progress(null, 0), cancellationToken).Whole);
        }

        // The whole search at the template's own mix: the plan without a purchase, then with every purchase decided. The
        // market's paths are drawn once for every spend, claiming age, candidate and purchase.
        private static (PlanResult Without, WholePlan Whole) SearchPlan(
            OptimizationInputs inputs, Progress progress, CancellationToken cancellationToken)
        {
            var paths = PathSimulator.SeededPaths(inputs.Template, inputs.Paths);
            var without = Plan(inputs, inputs.Template, paths, progress, cancellationToken);
            return (without, Purchases(inputs, inputs.Template, without, paths, progress, cancellationToken));
        }

        // A cancelled search throws OperationCanceledException, however many workers the cancellation stopped
        internal static T Cancellable<T>(CancellationToken cancellationToken, Func<T> search)
        {
            try
            {
                return search();
            }
            catch (AggregateException e) when (cancellationToken.IsCancellationRequested
                && e.Flatten().InnerExceptions.All(inner => inner is OperationCanceledException))
            {
                throw new OperationCanceledException(cancellationToken);
            }
        }

        // A whole plan: the search of the plan with every purchase kept (Best), its template with those annuities, and its
        // recommendation with the purchase decisions
        internal sealed record WholePlan(PlanResult Best, SimulationParameters Template, SpendOptimum Optimum);

        // Keep or replace each planned purchase (#151), on top of `without` (the plan without a purchase, searched on
        // `template` and `paths`). Without planned purchases, exactly BuyAll. With them: BuyAll keeping every one (their
        // money set aside), then for each, by purchase date (QC), the plan as decided so far without it - its plan without a
        // purchase, then BuyAll, which may buy nothing (QD). It's replaced when the plan keeping it doesn't buy it in full on
        // at least KeepBoughtInFullShare of the search's paths (QE: keeping isn't available then), and otherwise only on a
        // strictly higher midpoint spend (ReplaceWins; a tie keeps it, QB). Each search's purchase stages report the steps
        // they don't use at once, so the steps heard are PlanSteps less the first plan's ages.
        private static WholePlan Purchases(
            OptimizationInputs inputs, SimulationParameters template, PlanResult without, double[][] paths, Progress progress,
            CancellationToken cancellationToken)
        {
            var planned = PlannedByDate(template);
            if (planned.Count == 0) return BuyAll(inputs, template, without, paths, progress, cancellationToken);

            int bound = PurchaseSteps(inputs, WithoutPlanned(template));
            var whole = BuyAll(inputs, template, without, paths, progress, cancellationToken);
            progress.Done(bound - PurchaseSteps(inputs, template));

            // Each annuity of `current` as an index into the template's (the request's) annuities
            var indexes = Enumerable.Range(0, template.Annuities.Count).ToList();
            var current = template;
            var replaced = new List<ReplacedPurchase>();
            foreach (int original in planned)
            {
                int at = indexes.IndexOf(original);
                var trial = ParametersCopy.Of(current);
                trial.Annuities = current.Annuities.Where((_, i) => i != at).ToList();
                var trialWithout = Plan(inputs, trial, paths, progress, cancellationToken);
                var trialWhole = BuyAll(inputs, trial, trialWithout, paths, progress, cancellationToken);
                progress.Done(bound - PurchaseSteps(inputs, trial));
                int inFull = BoughtInFull(inputs, whole, at, cancellationToken);
                bool keepable = Keepable(inFull, inputs.Paths);
                if (keepable && !ReplaceWins(whole.Optimum, trialWhole.Optimum)) continue;

                replaced.Add(new ReplacedPurchase(original,
                    whole.Optimum.Recommended.SpendAtMidpoint, trialWhole.Optimum.Recommended.SpendAtMidpoint,
                    (double)inFull / inputs.Paths, Unbought: !keepable));
                (current, whole) = (trial, trialWhole);
                indexes.RemoveAt(at);
            }
            return replaced.Count == 0 ? whole : whole with { Optimum = whole.Optimum with { ReplacedPurchases = replaced } };
        }

        // On how many of the search's paths the whole plan buys its annuity `annuity` (a planned purchase) in full on its
        // date: each path run once through the engine (MonteCarloEngine.Run with that path's seed, so the search's own
        // markets) at the plan's recommended claiming age, order, conversion line and midpoint spend, reading the year's
        // AnnuityPurchaseShareEach. A path that fails before the purchase date didn't buy it.
        private static int BoughtInFull(OptimizationInputs inputs, WholePlan plan, int annuity, CancellationToken cancellationToken)
        {
            var r = plan.Optimum.Recommended;
            int count = 0;
            Parallel.For(0, inputs.Paths,
                new ParallelOptions { CancellationToken = cancellationToken, MaxDegreeOfParallelism = Environment.ProcessorCount },
                () => new PathSimulator(plan.Template, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget),
                (path, _, simulator) =>
                {
                    foreach (var year in simulator.RunViaEngine(r.SpendAtMidpoint, path).Result.Runs[0].Years)
                    {
                        if (year.AnnuityPurchasedEach.Count <= annuity || !(year.AnnuityPurchasedEach[annuity] > 0)) continue;
                        if (year.AnnuityPurchaseShareEach[annuity] >= 1 - 1e-9) Interlocked.Increment(ref count);
                        break;
                    }
                    return simulator;
                },
                _ => { });
            return count;
        }

        // The purchase stages on top of `without` (the plan without a purchase, searched on `template` and `paths`): the
        // Retire On purchase, then one after each money arrival, each sized from the money the template's planned purchases
        // leave (AnnuityPurchase.SetAside). Without purchase options, the plan as it is.
        private static WholePlan BuyAll(
            OptimizationInputs inputs, SimulationParameters template, PlanResult without, double[][] paths, Progress progress,
            CancellationToken cancellationToken)
        {
            var options = inputs.Purchase;
            if (options is null) return new WholePlan(without, template, without.Optimum);

            var candidates = AnnuityPurchase.Candidates(template, options);
            var (best, current, decision) = candidates.Count == 0
                ? (without, template, null)
                : BuyOnRetireOn(inputs, template, options, candidates, without, paths, progress, cancellationToken);
            var bought = new List<AnnuityPurchaseDecision>();
            foreach (var opportunity in AnnuityPurchase.ArrivalOpportunities(template, options))
            {
                var stage = AnnuityPurchase.ArrivalCandidates(opportunity, options);
                if (current.Annuities.Count >= AnnuityPurchase.MaxAnnuities)
                {
                    progress.Done(ArrivalSteps(stage, AgesWeighed(template).Count));
                    continue;
                }
                if (BuyWithArrival(inputs, options, opportunity, stage, current, best, paths, progress, cancellationToken) is not { } kept) continue;
                (best, current) = (kept.Plan, kept.Template);
                bought.Add(kept.Decision);
            }
            return new WholePlan(best, current,
                best.Optimum with { Purchase = decision, ArrivalPurchases = bought.Count == 0 ? [] : bought.ToArray() });
        }

        // Choosing the mix, after the user's mix's whole search (`userWithout` before purchases, `user` with them): screen
        // the 10% grid's mixes, then the 5% neighbours of the best few, at the user's plan's recommended claiming age, order,
        // conversion line and spend (one run per path, each mix on its own paths: path i draws the same random numbers at
        // every mix, only the blend differs); search the best two other than the user's in full before purchases; when the
        // better beats the user's mix before purchases, run the purchase stages at it; and keep its whole plan only when its
        // midpoint spend is strictly higher than the user's. Then the kept plan's survival on fresh markets.
        private static OptimizationResult ChooseMix(
            OptimizationInputs inputs, PlanResult userWithout, WholePlan user, Progress progress, CancellationToken cancellationToken)
        {
            var template = inputs.Template;
            var userMix = MixWeights.Of(template.AssetMix!);
            var probe = userWithout.Optimum.Recommended;

            var coarse = ScreenMixes(inputs, MixSearch.Grid(MixSearch.CoarseStep), probe, cancellationToken);
            progress.Done();
            var near = MixSearch.Rank(coarse).Take(MixSearch.CoarseFinalists)
                .SelectMany(score => MixSearch.Neighbours(score.Mix))
                .Distinct()
                .OrderBy(mix => mix.Stocks).ThenBy(mix => mix.Bonds)
                .ToList();
            var fine = ScreenMixes(inputs, near, probe, cancellationToken);
            progress.Done();

            var finalists = MixSearch.Rank([.. coarse, .. fine]).Where(score => score.Mix != userMix).Take(MixSearch.Finalists).ToList();
            var at = finalists.Select(score => MixSearch.At(template, score.Mix)).ToList();
            var atPaths = at.Select(t => PathSimulator.SeededPaths(t, inputs.Paths)).ToList();
            var searched = Plans(inputs, at, atPaths, progress, cancellationToken);

            // The better finalist before purchases: the higher midpoint spend, then the steadier mix, then the grid order
            int best = 0;
            for (int i = 1; i < searched.Length; i++)
            {
                double spend = searched[i].Optimum.Recommended.SpendAtMidpoint, bestSpend = searched[best].Optimum.Recommended.SpendAtMidpoint;
                if (spend > bestSpend || (spend == bestSpend && Steadier(finalists[i], finalists[best]))) best = i;
            }

            var winner = user;
            var chosenMix = userMix;
            if (searched[best].Optimum.Recommended.SpendAtMidpoint > userWithout.Optimum.Recommended.SpendAtMidpoint)
            {
                var chosen = Purchases(inputs, at[best], searched[best], atPaths[best], progress, cancellationToken);
                if (ChosenWins(user.Optimum, chosen.Optimum)) (winner, chosenMix) = (chosen, finalists[best].Mix);
            }
            else
            {
                progress.Done(PlanSteps(inputs) - AgesWeighed(template).Count);
            }

            var chosenAssetMix = winner.Template.AssetMix!;
            return new OptimizationResult(winner.Optimum, BenefitByAge(inputs.SocialSecurity), inputs.Paths)
            {
                Mix = new MixDecision(
                    chosenMix,
                    chosenAssetMix.ExpectedReturn,
                    chosenAssetMix.StdDev,
                    userMix,
                    Kept: ReferenceEquals(winner, user),
                    user.Optimum.Recommended.SpendAtMidpoint,
                    winner.Optimum.Recommended.SpendAtMidpoint,
                    coarse.Count + fine.Count,
                    inputs.Paths,
                    FreshSurvival(inputs, winner, cancellationToken))
            };
        }

        // A finalist tie: the lower blended standard deviation, then the lower stock and bond shares
        private static bool Steadier(MixSearch.Score a, MixSearch.Score b) =>
            a.StdDev != b.StdDev ? a.StdDev < b.StdDev
                : a.Mix.Stocks != b.Mix.Stocks ? a.Mix.Stocks < b.Mix.Stocks
                : a.Mix.Bonds < b.Mix.Bonds;

        // Whether the chosen mix's whole plan replaces the user's: only a strictly higher midpoint spend (a tie keeps the
        // user's mix), so choosing the mix never recommends less than the search without it
        internal static bool ChosenWins(SpendOptimum user, SpendOptimum chosen) =>
            chosen.Recommended.SpendAtMidpoint > user.Recommended.SpendAtMidpoint;

        // Whether the plan without a planned purchase replaces the plan keeping it (#151): only a strictly higher midpoint
        // spend (a tie keeps the visitor's planned purchase, QB)
        internal static bool ReplaceWins(SpendOptimum kept, SpendOptimum replaced) =>
            replaced.Recommended.SpendAtMidpoint > kept.Recommended.SpendAtMidpoint;

        // A planned purchase can be kept only when the plan keeping it buys it in full on at least this share of the
        // search's paths (QE, the owner: "only keep the planned purchase if it actually gets bought"): the survival range's
        // default midpoint, 82.5%
        internal const double KeepBoughtInFullShare = 0.825;

        // Whether `boughtInFull` of `paths` reaches the line (float dust aside, so 33 of 40 is exactly 82.5%)
        internal static bool Keepable(int boughtInFull, int paths) => boughtInFull >= KeepBoughtInFullShare * paths - 1e-9;

        // Each mix, every path run once at the probe's claiming age, order, conversion line and midpoint spend, on that mix's
        // own paths: the paths surviving and the after-tax money they left
        private static List<MixSearch.Score> ScreenMixes(
            OptimizationInputs inputs, IReadOnlyList<MixWeights> mixes, ClaimingAgeResult probe, CancellationToken cancellationToken)
        {
            var scores = new MixSearch.Score[mixes.Count];
            Parallel.For(0, mixes.Count,
                new ParallelOptions { CancellationToken = cancellationToken, MaxDegreeOfParallelism = Environment.ProcessorCount },
                m =>
                {
                    var at = MixSearch.At(inputs.Template, mixes[m]);
                    var simulator = new PathSimulator(at, probe.StartDate, probe.MonthlyBenefit, probe.WithdrawalStrategy, probe.RothConversionTarget,
                        PathSimulator.SeededPaths(at, inputs.Paths));
                    int survivors = 0;
                    double left = 0;
                    for (int path = 0; path < inputs.Paths; path++)
                    {
                        cancellationToken.ThrowIfCancellationRequested();
                        var (survived, afterTax) = simulator.Probe(probe.SpendAtMidpoint, path);
                        if (!survived) continue;
                        survivors++;
                        left += afterTax;
                    }
                    scores[m] = new MixSearch.Score(mixes[m], survivors, left, at.AssetMix!.StdDev);
                });
            return [.. scores];
        }

        // The whole recommended plan (its annuities, claiming age, order and conversion line) at its recommended spend, on
        // markets the search never saw: paths N to 2N-1, drawn at its mix. The share that survives.
        private static double FreshSurvival(OptimizationInputs inputs, WholePlan plan, CancellationToken cancellationToken)
        {
            var r = plan.Optimum.Recommended;
            int n = inputs.Paths;
            var fresh = RunSimulator.SeededReturns(plan.Template, RetirementTimeline.Build(plan.Template).Count, n, n);
            var check = new PathSimulator(plan.Template, r.StartDate, r.MonthlyBenefit, r.WithdrawalStrategy, r.RothConversionTarget, fresh);
            int survivors = 0;
            for (int path = 0; path < n; path++)
            {
                cancellationToken.ThrowIfCancellationRequested();
                if (check.Survives(r.SpendAtMidpoint, path)) survivors++;
            }
            return (double)survivors / n;
        }

        // The Retire On stage: the best plan with or without a purchase from today's balances, its template, and the
        // decision
        private static (PlanResult Best, SimulationParameters Template, AnnuityPurchaseDecision Decision) BuyOnRetireOn(
            OptimizationInputs inputs, SimulationParameters template, AnnuityPurchaseOptions options, IReadOnlyList<AnnuityCandidate> candidates,
            PlanResult without, double[][] paths, Progress progress, CancellationToken cancellationToken)
        {
            var finalists = ScreenPurchases(inputs, candidates,
                c => AnnuityPurchase.Apply(template, options, c.Amount, c.Cola, c.Funding), without,
                ranked => ByKind(options)
                    ? ranked.GroupBy(c => (c.Funding, c.Cola)).Select(kind => kind.First()).ToList()
                    : ranked.Take(PurchaseFinalists).ToList(),
                paths, cancellationToken);
            progress.Done();

            var best = without;
            var bestTemplate = template;
            AnnuityCandidate? bought = null;
            foreach (var candidate in finalists)
            {
                var plan = AnnuityPurchase.Apply(template, options, candidate.Amount, candidate.Cola, candidate.Funding);
                var with = Plan(inputs, plan, paths, progress, cancellationToken);
                if (with.Optimum.Recommended.SpendAtMidpoint > best.Optimum.Recommended.SpendAtMidpoint)
                    (best, bought, bestTemplate) = (with, candidate, plan);
            }

            var decision = new AnnuityPurchaseDecision(
                bought?.Amount ?? 0,
                bought is null ? 0 : AnnuityPurchase.MonthlyPayment(options, bought.Amount, bought.Cola),
                options.MonthlyPer100k,
                options.RateAsOf,
                without.Optimum.Recommended.SpendAtMidpoint,
                best.Optimum.Recommended.SpendAtMidpoint,
                without.MoneyLeft,
                best.MoneyLeft,
                candidates.Count,
                bought is { Cola: true } ? Annuity.ColaIncrease : 0,
                bought?.Funding,
                PurchaseDate: template.RetirementDate);
            return (best, bestTemplate, decision);
        }

        // A purchase kept after money arrives: the plan with it, its template and the decision
        private sealed record ArrivalPurchase(PlanResult Plan, SimulationParameters Template, AnnuityPurchaseDecision Decision);

        // One arrival's stage, on top of `current` (whose search is `basePlan`): the purchase that raises the midpoint spend
        // most, or null when none does
        private static ArrivalPurchase? BuyWithArrival(
            OptimizationInputs inputs, AnnuityPurchaseOptions options, ArrivalOpportunity opportunity, IReadOnlyList<AnnuityCandidate> candidates,
            SimulationParameters current, PlanResult basePlan, double[][] paths, Progress progress, CancellationToken cancellationToken)
        {
            if (candidates.Count == 0) return null;
            var finalists = ScreenPurchases(inputs, candidates,
                c => AnnuityPurchase.ApplyArrival(current, opportunity, c.Amount, c.Cola), basePlan,
                ranked => ranked.GroupBy(c => c.Cola).Select(kind => kind.First()).ToList(),
                paths, cancellationToken);
            progress.Done();

            ArrivalPurchase? kept = null;
            double bestSpend = basePlan.Optimum.Recommended.SpendAtMidpoint;
            foreach (var candidate in finalists)
            {
                var plan = AnnuityPurchase.ApplyArrival(current, opportunity, candidate.Amount, candidate.Cola);
                var with = Plan(inputs, plan, paths, progress, cancellationToken);
                double spend = with.Optimum.Recommended.SpendAtMidpoint;
                if (spend <= bestSpend) continue;
                bestSpend = spend;
                kept = new ArrivalPurchase(with, plan, new AnnuityPurchaseDecision(
                    candidate.Amount,
                    AnnuityPurchase.MonthlyPayment(opportunity.MonthlyPer100k, candidate.Amount, candidate.Cola),
                    opportunity.MonthlyPer100k,
                    options.RateAsOf,
                    basePlan.Optimum.Recommended.SpendAtMidpoint,
                    spend,
                    basePlan.MoneyLeft,
                    with.MoneyLeft,
                    candidates.Count,
                    candidate.Cola ? Annuity.ColaIncrease : 0,
                    opportunity.Funding,
                    opportunity.Date,
                    opportunity.ArrivalIndex));
            }
            return kept;
        }

        // Counts finished steps for the listener, from any thread
        private sealed class Progress(OptimizationListener? listener, int total)
        {
            private int _completed;
            public void Done() => listener?.StepDone?.Invoke(Interlocked.Increment(ref _completed), total);

            // Several steps at once: a stage that didn't need to run
            public void Done(int steps)
            {
                for (int i = 0; i < steps; i++) Done();
            }
        }

        // One plan searched: its recommendation and the median money left at its recommended spend
        internal sealed record PlanResult(SpendOptimum Optimum, double MoneyLeft);

        // For tests: the plan search alone on the inputs' template (every claiming age, then its recommendation), with no
        // purchase stages and no keep-or-replace of its planned purchases
        internal static SpendOptimum PlanOnly(OptimizationInputs inputs) =>
            Plan(inputs, inputs.Template, PathSimulator.SeededPaths(inputs.Template, inputs.Paths), new Progress(null, 0), CancellationToken.None).Optimum;

        // Every claiming age's best spend for this template (one step each), then its recommendation
        private static PlanResult Plan(
            OptimizationInputs inputs, SimulationParameters template, double[][] paths, Progress progress, CancellationToken cancellationToken) =>
            Plans(inputs, [template], [paths], progress, cancellationToken)[0];

        // The same for several templates (each with its own paths) at once: one loop over every (template, claiming age),
        // so more claiming ages share the cores. Each age is searched exactly as for one template alone.
        private static PlanResult[] Plans(
            OptimizationInputs inputs, IReadOnlyList<SimulationParameters> templates, IReadOnlyList<double[][]> paths, Progress progress,
            CancellationToken cancellationToken)
        {
            var curve = inputs.SocialSecurity;
            var ages = templates.Select(AgesWeighed).ToArray();
            var byAge = ages.Select(a => new ClaimingAgeResult[a.Count]).ToArray();
            // The app's Automatic choices expand to every (order, conversion target) pair, up to 8.
            var candidates = templates.Select(AutomaticStrategy.Candidates).ToArray();
            var work = new List<(int Plan, int Age)>();
            for (int p = 0; p < templates.Count; p++)
                for (int i = 0; i < ages[p].Count; i++) work.Add((p, i));

            // NoBuffering hands out the claiming ages one at a time, in order. Capped at one worker per core:
            // uncapped, the loop takes every thread-pool thread it can get, starving the web server's own work
            // (including streaming these results) until it finishes.
            Parallel.ForEach(
                Partitioner.Create(work, EnumerablePartitionerOptions.NoBuffering),
                new ParallelOptions { CancellationToken = cancellationToken, MaxDegreeOfParallelism = Environment.ProcessorCount },
                item =>
                {
                    var (p, i) = item;
                    int age = ages[p][i];
                    var start = templates[p].Birthdate.AddYears(age);
                    double monthly = curve.MonthlyBenefitAtAge(age);
                    byAge[p][i] = BestCandidate(inputs, templates[p], age, start, monthly, candidates[p], paths[p], cancellationToken);
                    progress.Done();
                });

            return templates.Select((template, p) => OptimumFor(inputs, template, byAge[p], paths[p])).ToArray();
        }

        // The purchases worth a full search: each one (`apply` gives the plan with it) at each claiming age (that age's
        // order and conversion target in the plan without it, `basePlan`), every path run at that plan's recommended spend.
        // Ranked by the most paths surviving at any one age, then the after-tax money left there; `pick` takes the
        // finalists from that ranking, in rank order.
        private static IReadOnlyList<AnnuityCandidate> ScreenPurchases(
            OptimizationInputs inputs, IReadOnlyList<AnnuityCandidate> candidates, Func<AnnuityCandidate, SimulationParameters> apply,
            PlanResult basePlan, Func<IReadOnlyList<AnnuityCandidate>, IReadOnlyList<AnnuityCandidate>> pick,
            double[][] paths, CancellationToken cancellationToken)
        {
            double probe = basePlan.Optimum.Recommended.SpendAtMidpoint;
            var ages = basePlan.Optimum.ClaimingAges;
            var scores = new (int Survivors, double AfterTaxLeft)[candidates.Count, ages.Count];

            Parallel.For(0, candidates.Count * ages.Count,
                new ParallelOptions { CancellationToken = cancellationToken, MaxDegreeOfParallelism = Environment.ProcessorCount },
                k =>
                {
                    int a = k / ages.Count, i = k % ages.Count;
                    var age = ages[i];
                    var simulator = new PathSimulator(apply(candidates[a]),
                        age.StartDate, age.MonthlyBenefit, age.WithdrawalStrategy, age.RothConversionTarget, paths);
                    int survivors = 0;
                    double left = 0;
                    for (int path = 0; path < inputs.Paths; path++)
                    {
                        cancellationToken.ThrowIfCancellationRequested();
                        var (survived, afterTax) = simulator.Probe(probe, path);
                        if (!survived) continue;
                        survivors++;
                        left += afterTax;
                    }
                    scores[a, i] = (survivors, left);
                });

            var ranked = Enumerable.Range(0, candidates.Count)
                .Select(a => (Candidate: candidates[a], Best: Enumerable.Range(0, ages.Count).Select(i => scores[a, i])
                    .OrderByDescending(s => s.Survivors).ThenByDescending(s => s.AfterTaxLeft).First()))
                .OrderByDescending(x => x.Best.Survivors).ThenByDescending(x => x.Best.AfterTaxLeft)
                .Select(x => x.Candidate)
                .ToList();
            return pick(ranked);
        }

        // The recommendation from the claiming ages: the highest midpoint spend (ties go to the earlier age),
        // re-simulated on every path to report the share that really survives at that spend and the median after-tax
        // money left (a failed path counting as 0).
        private static PlanResult OptimumFor(
            OptimizationInputs inputs, SimulationParameters template, IReadOnlyList<ClaimingAgeResult> claimingAges, double[][] paths)
        {
            var recommended = claimingAges[0];
            foreach (var candidate in claimingAges.Skip(1))
                if (candidate.SpendAtMidpoint > recommended.SpendAtMidpoint) recommended = candidate;

            var check = new PathSimulator(template, recommended.StartDate, recommended.MonthlyBenefit,
                recommended.WithdrawalStrategy, recommended.RothConversionTarget, paths);
            var left = new double[inputs.Paths];
            int survivors = 0;
            for (int path = 0; path < inputs.Paths; path++)
            {
                var (survived, afterTax) = check.Probe(recommended.SpendAtMidpoint, path);
                if (survived) survivors++;
                left[path] = afterTax;
            }
            Array.Sort(left);
            int n = inputs.Paths;
            double median = n % 2 == 1 ? left[n / 2] : (left[n / 2 - 1] + left[n / 2]) / 2;

            return new PlanResult(new SpendOptimum(recommended, (double)survivors / n, claimingAges)
            {
                NotWeighed = NotWeighed(template, inputs.SocialSecurity),
                SpendingBelowZeroYear = check.SpendingBelowZeroYear(recommended.SpendAtMidpoint)
            }, median);
        }

        // How many screened candidates get a full break-even search besides the first.
        internal const int Finalists = 2;

        // The candidate with the highest midpoint spend (the survival range's midpoint) for one claiming age. A full break-even search
        // for all 8 candidates would take ~4x today's time, so it's two-stage: the first candidate (Tax-optimized,
        // the 12% line) is searched in full, and its midpoint spend becomes the probe; every other candidate is
        // screened with one run per path at that spend (survivors, then after-tax money left); the top Finalists
        // are searched in full, warm-started from the first candidate's break-evens on the same paths.
        private static ClaimingAgeResult BestCandidate(
            OptimizationInputs inputs, SimulationParameters template, int age, DateOnly start, double monthly,
            IReadOnlyList<(WithdrawalStrategy Order, RothConversionTarget Target)> candidates, double[][] paths,
            CancellationToken cancellationToken)
        {
            ClaimingAgeResult FullSearch((WithdrawalStrategy Order, RothConversionTarget Target) c, double[]? hints, out double[] breakEvens)
            {
                var simulator = new PathSimulator(template, start, monthly, c.Order, c.Target, paths);
                breakEvens = new double[inputs.Paths];
                for (int path = 0; path < inputs.Paths; path++)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    breakEvens[path] = simulator.BreakEven(path, hints?[path]);
                }
                var sorted = (double[])breakEvens.Clone();
                Array.Sort(sorted);
                return new ClaimingAgeResult(
                    age, start, monthly, simulator.TotalSocialSecurity,
                    SpendAtSurvival(sorted, inputs.Survival.High),
                    SpendAtSurvival(sorted, inputs.AimAt ?? inputs.Survival.Midpoint),
                    SpendAtSurvival(sorted, inputs.Survival.Low),
                    c.Order, c.Target);
            }

            var best = FullSearch(candidates[0], null, out var firstBreakEvens);
            if (candidates.Count == 1) return best;

            double probe = best.SpendAtMidpoint;
            var finalists = candidates.Skip(1)
                .Select(c =>
                {
                    var simulator = new PathSimulator(template, start, monthly, c.Order, c.Target, paths);
                    int survivors = 0;
                    double afterTaxLeft = 0;
                    for (int path = 0; path < inputs.Paths; path++)
                    {
                        cancellationToken.ThrowIfCancellationRequested();
                        var (survived, left) = simulator.Probe(probe, path);
                        if (!survived) continue;
                        survivors++;
                        afterTaxLeft += left;
                    }
                    return (Candidate: c, Survivors: survivors, AfterTaxLeft: afterTaxLeft);
                })
                .OrderByDescending(s => s.Survivors).ThenByDescending(s => s.AfterTaxLeft)
                .Take(Finalists)
                .ToList();

            foreach (var finalist in finalists)
            {
                var result = FullSearch(finalist.Candidate, firstBreakEvens, out _);
                if (result.SpendAtMidpoint > best.SpendAtMidpoint) best = result;
            }
            return best;
        }

        // The largest spend that at least `survival` of the paths survive, given their break-evens sorted ascending:
        // a spend survives every path whose break-even is at least it, so it's the break-even that leaves
        // ceil(survival * n) paths at or above it.
        internal static double SpendAtSurvival(double[] sortedBreakEvens, double survival)
        {
            int n = sortedBreakEvens.Length;
            int survivorsNeeded = (int)Math.Ceiling(survival * n - 1e-9);
            int index = Math.Clamp(n - survivorsNeeded, 0, n - 1);
            return sortedBreakEvens[index];
        }
    }
}
