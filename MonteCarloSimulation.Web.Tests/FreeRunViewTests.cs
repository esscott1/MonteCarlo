using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web.Tests
{
    // A Free visitor's results are written in one pass (FreeRunView's options skip the tax detail as they go). They must
    // be byte for byte what the old way produced - serialize to a JsonNode tree, remove the detail, add the flags -
    // which is kept here as the reference.
    public class FreeRunViewTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        private JsonSerializerOptions AppOptions => factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;

        private sealed record Response(SimulationParameters Parameters, SimulationRunOutput Output);

        // The previous FreeRunView.From, verbatim apart from returning the bytes Results.Json wrote
        // (since the Game tab, a year also loses its class returns, in every year, unless the visitor has that feature; and
        // teaserYears null is a visitor with the tax detail, whose response keeps it all and has no flags)
        private static byte[] Reference(
            SimulationParameters parameters, SimulationRunOutput output, JsonSerializerOptions options, int? teaserYears, bool classReturns = false)
        {
            string lifetimeIrmaa = JsonNamingPolicy.CamelCase.ConvertName(nameof(RunSummary.LifetimeIrmaaSurcharges));
            string yearField = JsonNamingPolicy.CamelCase.ConvertName(nameof(RunYearDetail.Year));
            void Strip(JsonObject year)
            {
                if (!classReturns) foreach (var field in FreeRunView.ClassReturnFields) year.Remove(field);
                if (teaserYears is null || year[yearField]!.GetValue<int>() < teaserYears) return;
                foreach (var field in FreeRunView.TaxDetailFields) year.Remove(field);
            }

            var root = JsonSerializer.SerializeToNode(new Response(parameters, output), options)!.AsObject();
            var result = root["output"]!.AsObject();
            foreach (var run in result["result"]!["runs"]!.AsArray())
            {
                if (teaserYears is not null) run!.AsObject().Remove(lifetimeIrmaa);
                foreach (var year in run["years"]!.AsArray()) Strip(year!.AsObject());
                // (since issue #187, a run that fell short also lists the years after it)
                foreach (var year in run["laterYears"]!.AsArray()) Strip(year!.AsObject());
            }
            if (result["lastSuccessfulRun"] is JsonArray last)
            {
                foreach (var year in last) Strip(year!.AsObject());
            }
            if (teaserYears is not null)
            {
                root["taxDetail"] = false;
                root["taxDetailYears"] = teaserYears;
            }
            return JsonSerializer.SerializeToUtf8Bytes(root, options);
        }

        private byte[] Direct(SimulationParameters parameters, SimulationRunOutput output, int teaserYears) =>
            JsonSerializer.SerializeToUtf8Bytes(
                new FreeRunResponse(parameters, output, TaxDetail: false, teaserYears), FreeRunView.OptionsFor(AppOptions, teaserYears));

        private static SimulationParameters Parameters(double withdrawal, bool conversions, FilingStatus filing, bool job = false) => new()
        {
            Years = 30,
            Iterations = 20,
            Withdrawal = withdrawal,
            Birthdate = new DateOnly(1962, 4, 20),
            RetirementDate = new DateOnly(2027, 1, 1),
            FilingStatus = filing,
            InitialTaxableBalance = 1_400_000,
            InitialRothBasis = 50_000,
            InitialRothUnrealizedGain = 30_000,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 250_000,
            AssetMix = new AssetMix
            {
                StockWeight = 0.6, BondWeight = 0.3, CashWeight = 0.1, StockMean = 0.08, StockStdDev = 0.19,
                BondMean = 0.045, BondStdDev = 0.04, CashMean = 0.035, CashStdDev = 0.01, StockBondCorrelation = 0.1
            },
            SocialSecurityStartDate = new DateOnly(2029, 4, 20),
            SocialSecurityMonthlyAmount = 3_000,
            AnnualStandardDeduction = filing == FilingStatus.MarriedJoint ? 32_000 : 16_000,
            EnableRothConversions = conversions,
            Employment = job ? new Employment(12_000, new DateOnly(2027, 1, 1), new DateOnly(2032, 6, 30)) : null,
            ScenarioDescription = "Free view"
        };

        // Low spending (every run survives, so there's a last successful run), middling (some fail), and so high that
        // every run fails (no last successful run); conversions on and off; single and married; teasers from none of the
        // years to more than all of them; and a job (its wage tax is tax detail, its payroll tax isn't)
        [Theory]
        [InlineData(40_000, true, FilingStatus.Single)]
        [InlineData(110_000, true, FilingStatus.Single)]
        [InlineData(110_000, false, FilingStatus.Single)]
        [InlineData(110_000, true, FilingStatus.MarriedJoint)]
        [InlineData(900_000, true, FilingStatus.Single)]
        [InlineData(110_000, true, FilingStatus.Single, true)]
        public void TheFreeResponse_IsByteForByteWhatTheOldWayWrote(double withdrawal, bool conversions, FilingStatus filing, bool job = false)
        {
            var parameters = Parameters(withdrawal, conversions, filing, job);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);

            foreach (int teaserYears in new[] { 0, 1, 3, 100 })
                Assert.Equal(Reference(parameters, output, AppOptions, teaserYears), Direct(parameters, output, teaserYears));
        }

        // The tax detail and the class returns are separate features: each combination a visitor can have is written in one
        // pass and matches the reference, and both together is the app's own plain response
        [Theory]
        [InlineData(110_000)]
        [InlineData(900_000)]
        public void EachCombinationOfTheTwoFeatures_MatchesTheReference(double withdrawal)
        {
            var parameters = Parameters(withdrawal, true, FilingStatus.Single);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);
            byte[] Written(int? teaserYears, bool classReturns) => teaserYears is int years
                ? JsonSerializer.SerializeToUtf8Bytes(
                    new FreeRunResponse(parameters, output, TaxDetail: false, years), FreeRunView.OptionsFor(AppOptions, years, classReturns))
                : JsonSerializer.SerializeToUtf8Bytes(
                    new TrimmedRunResponse(parameters, output), FreeRunView.OptionsFor(AppOptions, null, classReturns));

            foreach (int? teaserYears in new int?[] { 3, null })
                foreach (bool classReturns in new[] { false, true })
                    Assert.Equal(Reference(parameters, output, AppOptions, teaserYears, classReturns), Written(teaserYears, classReturns));
            Assert.Equal(
                JsonSerializer.SerializeToUtf8Bytes(new Response(parameters, output), AppOptions), Written(null, true));
        }

        // Issue #187: the years after a run's first short year follow the same rules as the rest
        [Fact]
        public void AFreeVisitorsLaterYears_LoseTheTaxDetailAndTheClassReturns_LikeTheRest()
        {
            var parameters = Parameters(900_000, true, FilingStatus.Single);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);
            using var json = JsonDocument.Parse(Direct(parameters, output, 3));

            int later = 0;
            foreach (var run in json.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray())
            {
                foreach (var year in run.GetProperty("laterYears").EnumerateArray())
                {
                    later++;
                    bool teaser = year.GetProperty("year").GetInt32() < 3;
                    Assert.All(FreeRunView.TaxDetailFields, field => Assert.Equal(teaser, year.TryGetProperty(field, out _)));
                    Assert.All(FreeRunView.ClassReturnFields, field => Assert.False(year.TryGetProperty(field, out _), field));
                }
                Assert.True(run.GetProperty("shortYears").GetArrayLength() > 0);
            }
            Assert.True(later > 100);
        }

        [Fact]
        public void WithoutTheGameFeature_NoYearHasAClassReturn_AndWithIt_EveryYearDoes()
        {
            var parameters = Parameters(110_000, true, FilingStatus.Single);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);
            IEnumerable<JsonElement> Years(JsonDocument json)
            {
                var result = json.RootElement.GetProperty("output");
                foreach (var run in result.GetProperty("result").GetProperty("runs").EnumerateArray())
                    foreach (var year in run.GetProperty("years").EnumerateArray()) yield return year;
                if (result.GetProperty("lastSuccessfulRun").ValueKind == JsonValueKind.Array)
                    foreach (var year in result.GetProperty("lastSuccessfulRun").EnumerateArray()) yield return year;
            }

            using var free = JsonDocument.Parse(Direct(parameters, output, 3));
            Assert.All(Years(free), year => Assert.All(FreeRunView.ClassReturnFields, field => Assert.False(year.TryGetProperty(field, out _), field)));

            using var plus = JsonDocument.Parse(JsonSerializer.SerializeToUtf8Bytes(new Response(parameters, output), AppOptions));
            var mix = parameters.AssetMix!;
            Assert.All(Years(plus), year =>
            {
                double blended = mix.StockWeight * year.GetProperty("stockReturn").GetDouble()
                    + mix.BondWeight * year.GetProperty("bondReturn").GetDouble()
                    + mix.CashWeight * year.GetProperty("cashReturn").GetDouble();
                Assert.Equal(year.GetProperty("rateOfReturn").GetDouble(), blended);
            });
        }

        [Fact]
        public void EachTeaserSetting_GetsItsOwnOptions()
        {
            var parameters = Parameters(80_000, true, FilingStatus.Single);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);
            int YearsWithDetail(int teaserYears)
            {
                using var json = JsonDocument.Parse(Direct(parameters, output, teaserYears));
                return json.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs")[0].GetProperty("years")
                    .EnumerateArray().Count(year => year.TryGetProperty("magi", out _));
            }

            Assert.NotSame(FreeRunView.OptionsFor(AppOptions, 1), FreeRunView.OptionsFor(AppOptions, 3));
            Assert.Same(FreeRunView.OptionsFor(AppOptions, 3), FreeRunView.OptionsFor(AppOptions, 3));
            Assert.Equal(1, YearsWithDetail(1));
            Assert.Equal(3, YearsWithDetail(3));
        }

        // A working year's Roth contribution isn't tax detail: a Free visitor sees it in every year
        [Fact]
        public void TheRothContribution_IsInEveryYear_ForFree()
        {
            Assert.DoesNotContain("rothContribution", FreeRunView.TaxDetailFields);
            Assert.DoesNotContain("rothContributionFromBrokerage", FreeRunView.TaxDetailFields);
            var parameters = Parameters(110_000, true, FilingStatus.Single, job: true);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);

            using var json = JsonDocument.Parse(Direct(parameters, output, 0));
            var years = json.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs")[0].GetProperty("years");
            Assert.All(years.EnumerateArray(), year =>
            {
                Assert.True(year.TryGetProperty("rothContribution", out _));
                Assert.True(year.TryGetProperty("rothContributionFromBrokerage", out _));
            });
        }

        [Fact]
        public void TheAppsOwnOptions_StillWriteEveryField()
        {
            var parameters = Parameters(80_000, true, FilingStatus.Single);
            var output = MonteCarloEngine.Run(parameters, carryOn: true);
            _ = Direct(parameters, output, 3);

            using var json = JsonDocument.Parse(JsonSerializer.SerializeToUtf8Bytes(new Response(parameters, output), AppOptions));
            var run = json.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs")[0];
            Assert.True(run.TryGetProperty("lifetimeIrmaaSurcharges", out _));
            Assert.All(run.GetProperty("years").EnumerateArray(),
                year => Assert.All(FreeRunView.TaxDetailFields, field => Assert.True(year.TryGetProperty(field, out _), field)));
        }
    }
}
