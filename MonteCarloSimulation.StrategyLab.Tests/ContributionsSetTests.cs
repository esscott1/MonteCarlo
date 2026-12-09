using System.Text.Json;
using System.Text.Json.Nodes;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.StrategyLab.Tests
{
    // The contributions set: the app's pairs with and without Roth contributions in working years, on the main set's
    // households each given a job, and how its comparison joins the published summary.
    public class ContributionsSetTests
    {
        [Fact]
        public void TheSet_IsTheAppsEightPairs_UnderEachContributionRule_AgainstW2C1WithNone()
        {
            var set = Candidates.Contributions;
            Assert.Equal("W2+C1+R0", set.Baseline.Code);
            Assert.True(set.WithJobs);
            Assert.Equal(32, set.All.Count);
            Assert.Equal(32, set.All.Select(c => c.Code).Distinct().Count());
            foreach (var order in new[] { Candidates.ProRata, Candidates.TaxOptimized })
                foreach (var policy in Candidates.AppPolicies)
                    foreach (var rule in new[] { "R0", "R1", "R2", "R3" })
                        Assert.Contains(set.All, c => c.Code == $"{order.Code}+{policy.Code}+{rule}");
            Assert.Contains(set.All, c => c.Code == set.ProRataCode);
            Assert.Same(set, Candidates.SetNamed("contributions"));
            Assert.False(Candidates.Main.WithJobs);
            // R3 is the app's own rule
            Assert.Equal(new SimulationParameters { ScenarioDescription = "" }.RothContributions, Candidates.ZeroRateSale.Value);
            Assert.Equal(Enum.GetValues<RothContributionRule>().Length, Candidates.ContributionRules.Select(r => r.Value).Distinct().Count());
        }

        [Fact]
        public void WithJob_IsReproducible_AddsOnlyAJob_InsideTheWindow()
        {
            var households = ScenarioGenerator.Generate(200, seed: 2026);
            var again = ScenarioGenerator.Generate(200, seed: 2026);
            foreach (var (household, copy) in households.Zip(again))
            {
                var withJob = ScenarioGenerator.WithJob(household, seed: 2026);
                Assert.Equal(withJob.Parameters.Employment, ScenarioGenerator.WithJob(copy, seed: 2026).Parameters.Employment);

                // The household is the same but for its job, and the original isn't touched
                Assert.Null(household.Parameters.Employment);
                var expected = Scenario.Copy(household.Parameters);
                expected.Employment = withJob.Parameters.Employment;
                Assert.Equivalent(expected, withJob.Parameters, strict: true);
                Assert.Equal(household with { Parameters = withJob.Parameters }, withJob);

                var job = withJob.Parameters.Employment!;
                Assert.InRange(job.MonthlyGross, 3_000, 20_000);
                Assert.Equal(household.Parameters.RetirementDate, job.Start);
                int years = job.End.AddDays(1).Year - job.Start.Year;
                Assert.Equal(job.Start.AddYears(years), job.End.AddDays(1));
                Assert.InRange(years, 1, Math.Min(15, household.Parameters.Years));
            }
            // Pay and length vary across households
            var jobs = households.Select(h => ScenarioGenerator.WithJob(h, 2026).Parameters.Employment!).ToList();
            Assert.True(jobs.Select(j => j.End.Year - j.Start.Year).Distinct().Count() > 10);
            Assert.True(jobs.Min(j => j.MonthlyGross) < 5_000 && jobs.Max(j => j.MonthlyGross) > 15_000);
        }

        [Theory]
        [InlineData("W2+C1+R0", RothContributionRule.None)]
        [InlineData("W2+C1+R1", RothContributionRule.AnySale)]
        [InlineData("W2+C1+R2", RothContributionRule.SurplusOnly)]
        [InlineData("W2+C1+R3", RothContributionRule.ZeroRateSale)]
        public void AContributionCombination_RunsExactlyLikeTheEngineWithThatRule(string code, RothContributionRule rule)
        {
            var combination = Candidates.Contributions.All.Single(c => c.Code == code);
            foreach (var household in ScenarioGenerator.Generate(8, seed: 3))
            {
                var scenario = ScenarioGenerator.WithJob(household, seed: 3);
                var runner = new PathRunner(scenario.Parameters, combination);
                var p = Scenario.Copy(scenario.Parameters);
                p.Withdrawal = scenario.TotalAssets * 0.045;
                p.Iterations = 1;
                p.EnableRothConversions = true;
                p.RothContributions = rule;
                p.RothConversionTarget = RothConversionTarget.Bracket12;
                p.WithdrawalStrategy = WithdrawalStrategy.TaxOptimized;
                for (int path = 0; path < 5; path++)
                    Assert.Equal(MonteCarloEngine.Run(p, new Random(path)).Result.Runs[0].Years, runner.Run(p.Withdrawal, path, out _).Years);
            }
        }

        [Fact]
        public void TheComparison_TakesEachHouseholdsBestWithAgainstBestWithout()
        {
            ResultRow Row(int id, string code, double spend) => new(id, code, spend, spend, 0, 0, 0, 0);
            var rows = new List<ResultRow>();
            // Raised 2%, lowered 1%, unchanged, lowered 0.4% (inside the threshold); the best of each side counts
            void Household(int id, double without, double with)
            {
                rows.Add(Row(id, "W2+C1+R0", without));
                rows.Add(Row(id, "W1+C1+R0", without * 0.9));
                rows.Add(Row(id, "W2+C1+R3", with));
                rows.Add(Row(id, "W1+C3+R3", with * 0.8));
                // Another rule's rows count only when it's asked for
                rows.Add(Row(id, "W2+C1+R1", with * 1.5));
            }
            Household(0, 100_000, 102_000);
            Household(1, 100_000, 99_000);
            Household(2, 50_000, 50_000);
            Household(3, 50_000, 49_800);
            // Too little to compare
            Household(4, 500, 600);

            var c = Analysis.CompareContributions(rows, seed: 1);

            Assert.Equal("R3", c.Rule);
            Assert.Equal("R0", c.Against);
            Assert.Null(c.Alternatives);
            Assert.Equal(4, c.ScenariosCompared);
            Assert.Equal((0.02 - 0.01 + 0 - 0.004) / 4, c.MeanSpendDiff, 12);
            Assert.True(c.MeanCi[0] <= c.MeanSpendDiff && c.MeanSpendDiff <= c.MeanCi[1]);
            Assert.Equal(0.25, c.ShareLowered);
            Assert.Equal(0.25, c.ShareRaised);
            Assert.Equal(0.005, c.LossThreshold);
            Assert.Equal(0.05, c.LossShareLimit);
            // A quarter lowered is past the 5% bar
            Assert.False(c.PassesBar);

            rows.RemoveAll(r => r.ScenarioId == 1);
            Assert.True(Analysis.CompareContributions(rows, seed: 1).PassesBar);

            // Any two rules: R1 is 50% above R3 in every household
            var r1 = Analysis.CompareContributions(rows, seed: 1, "R1", "R3");
            Assert.Equal(("R1", "R3", 3), (r1.Rule, r1.Against, r1.ScenariosCompared));
            Assert.Equal(0.5, r1.MeanSpendDiff, 12);
            Assert.Equal(1.0, r1.ShareRaised);
        }

        [Fact]
        public void TheSummary_IsTheAppsRuleAgainstNone_WithTheOtherRulesBesideIt()
        {
            ResultRow Row(int id, string code, double spend) => new(id, code, spend, spend, 0, 0, 0, 0);
            var rows = new List<ResultRow>();
            for (int id = 0; id < 4; id++)
            {
                rows.Add(Row(id, "W2+C1+R0", 100_000));
                rows.Add(Row(id, "W2+C1+R1", 99_000));
                rows.Add(Row(id, "W2+C1+R2", 100_000));
                rows.Add(Row(id, "W2+C1+R3", 100_200));
            }

            var summary = Analysis.ContributionsSummary(rows, seed: 1);

            Assert.Equal(("R3", "R0"), (summary.Rule, summary.Against));
            Assert.Equal(0.002, summary.MeanSpendDiff, 12);
            Assert.True(summary.PassesBar);
            Assert.Equal(["R1", "R2"], summary.Alternatives!.Select(a => a.Rule));
            Assert.All(summary.Alternatives!, a => Assert.Equal("R0", a.Against));
            Assert.All(summary.Alternatives!, a => Assert.Null(a.Alternatives));
            Assert.Equal(-0.01, summary.Alternatives![0].MeanSpendDiff, 12);
            Assert.False(summary.Alternatives[0].PassesBar);
            Assert.Equal(0, summary.Alternatives[1].MeanSpendDiff, 12);
        }

        [Fact]
        public void PublishingTheSet_ChangesOnlyItsSection()
        {
            // A summary as the lab writes it: its serializer's escapes (+ and non-ASCII letters) included
            string published = JsonSerializer.Serialize(new
            {
                config = new { scenarios = 1000, seed = 2026 },
                set = "main",
                baseline = "W2+C1",
                definitions = new[] { new { code = "W1", name = "Retire at 59½ or later", line2026 = 66400.5 } },
                scheduleStudy = (object?)null
            }, SummaryJson.Options);
            var comparison = new ContributionComparison("R3", "R0", 1000, 0.012, [0.01, 0.014], 0.02, 0.3, 0.005, 0.05, true);

            string merged = SummaryJson.WithSection(published, "contributions", JsonSerializer.SerializeToNode(comparison, SummaryJson.Options));

            // Everything else is byte for byte as it was; the section is added at the end
            var lines = merged.ReplaceLineEndings("\n");
            string before = published.ReplaceLineEndings("\n");
            Assert.StartsWith(before[..before.LastIndexOf('\n')] + ",\n  \"contributions\": {", lines);
            var section = JsonNode.Parse(merged)!["contributions"]!;
            Assert.Equal(0.012, section["meanSpendDiff"]!.GetValue<double>());
            Assert.True(section["passesBar"]!.GetValue<bool>());

            // Replacing it again changes only it, and the main set's own publish keeps it
            string replaced = SummaryJson.WithSection(merged, "contributions", JsonSerializer.SerializeToNode(comparison with { MeanSpendDiff = 0.02 }, SummaryJson.Options));
            Assert.Equal(0.02, JsonNode.Parse(replaced)!["contributions"]!["meanSpendDiff"]!.GetValue<double>());
            Assert.Equal(merged.Replace("\"meanSpendDiff\": 0.012", "\"meanSpendDiff\": 0.02"), replaced);
            var kept = SummaryJson.Section(merged, "contributions");
            Assert.Equal(merged, SummaryJson.WithSection(published, "contributions", kept));
        }
    }
}
