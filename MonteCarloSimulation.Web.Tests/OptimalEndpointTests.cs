using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/optimal's contract: invalid input is a 400 with field errors, as before; valid input streams
    // newline-delimited JSON - start, a progress event per claiming age, the result, then done - and the streamed
    // result is exactly what SpendingOptimizer.Optimize computes for the same inputs.
    public class OptimalEndpointTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Optimal page's default inputs, its default asset mix included
        private static OptimalRequest DefaultRequest() => new()
        {
            Years = 40,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = 100_000,
            InitialBrokerageUnrealizedGain = 300_000,
            MoneyArrivals = [new MoneyArrivalRequest { Amount = 1_000_000, Years = 10 }],
            SocialSecurityAt62 = 2_750,
            SocialSecurityAt67 = 3_900,
            SocialSecurityAt70 = 4_800,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = true,
            StockAllocation = 0.6,
            BondAllocation = 0.3,
            CashAllocation = 0.1,
            StockReturn = 0.08,
            StockStdDev = 0.19,
            BondReturn = 0.045,
            BondStdDev = 0.04,
            CashReturn = 0.035,
            CashStdDev = 0.01,
            StockBondCorrelation = 0.1
        };

        private JsonSerializerOptions AppJsonOptions => factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;

        private async Task<HttpResponseMessage> PostAsync(OptimalRequest request) =>
            await factory.CreateClient().PostAsync("/api/optimal",
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        private sealed record Streamed(HttpStatusCode Status, string? MediaType, string[] Lines);

        // The default request's stream for each path count, sent once for every test that reads it (tests in a class run one at a time)
        private static readonly Dictionary<int, Streamed> DefaultStreams = [];

        private async Task<Streamed> DefaultStreamAsync(int? paths)
        {
            if (DefaultStreams.TryGetValue(paths ?? 0, out var streamed)) return streamed;
            var request = DefaultRequest();
            request.Paths = paths;
            using var response = await PostAsync(request);
            return DefaultStreams[paths ?? 0] = new(response.StatusCode, response.Content.Headers.ContentType?.MediaType,
                (await response.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries));
        }

        [Fact]
        public async Task InvalidRequest_Returns400WithFieldErrors_NotAStream()
        {
            var request = DefaultRequest();
            request.Years = 0;
            request.SocialSecurityAt62 = 5_000; // more than at 67

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.True(errors.TryGetProperty("years", out _));
            Assert.True(errors.TryGetProperty("socialSecurity", out _));
        }

        // The Balances as of date's range, named as the page names it (#165)
        [Fact]
        public async Task APlanStartBeforeTheFirstTaxYear_IsA400_NamingTheField()
        {
            var request = DefaultRequest();
            request.RetirementDate = new DateOnly(2025, 6, 1);

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");

            Assert.Equal("The Balances as of date must be after your birthdate, no earlier than 2026, and before age 100.",
                errors.GetProperty("retirementDate")[0].GetString());
        }

        [Fact]
        public async Task AnAssetMixThatDoesNotTotal100Percent_OrABadCorrelation_IsA400()
        {
            var request = DefaultRequest();
            request.CashAllocation = 0.2;
            request.StockBondCorrelation = 1.5;

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.Equal("Allocations must total 100%.", errors.GetProperty("stockAllocation")[0].GetString());
            Assert.True(errors.TryGetProperty("stockBondCorrelation", out _));
        }

        [Fact]
        public void TheFilingStatus_IsTheOptimizersHousehold()
        {
            var request = DefaultRequest();
            Assert.Equal(Core.FilingStatus.Single, request.ToInputs().Template.FilingStatus);

            request.FilingStatus = "married";
            Assert.Equal(Core.FilingStatus.MarriedJoint, request.ToInputs().Template.FilingStatus);
        }

        [Fact]
        public async Task AnUnknownFilingStatus_IsA400()
        {
            var request = DefaultRequest();
            request.FilingStatus = "widowed";

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal(FilingStatusInput.Message, body.RootElement.GetProperty("errors").GetProperty("filingStatus")[0].GetString());
        }

        [Fact]
        public async Task BadMoneyArrivalRows_AreA400OnTheirOwnKeys()
        {
            var request = DefaultRequest();
            request.MoneyArrivals =
            [
                new MoneyArrivalRequest { Amount = -5, Years = 1 },
                new MoneyArrivalRequest { Amount = 10_000, Years = 41 },
                new MoneyArrivalRequest { Amount = 10_000, Years = 1, Kind = "cash" }
            ];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.True(errors.TryGetProperty("moneyArrivals[0].amount", out _));
            Assert.Equal("Must be between 0 and 39 years after the plan starts.", errors.GetProperty("moneyArrivals[1].years")[0].GetString());
            Assert.True(errors.TryGetProperty("moneyArrivals[2].kind", out _));

            request.MoneyArrivals = [.. Enumerable.Range(0, 4).Select(_ => new MoneyArrivalRequest { Amount = 1, Years = 1 })];
            using var four = await PostAsync(request);
            Assert.Equal(HttpStatusCode.BadRequest, four.StatusCode);
            using var fourBody = JsonDocument.Parse(await four.Content.ReadAsStringAsync());
            Assert.True(fourBody.RootElement.GetProperty("errors").TryGetProperty("moneyArrivals", out _));
        }

        [Fact]
        public async Task ABadJob_IsA400OnTheEmploymentKeys()
        {
            var request = DefaultRequest();
            request.Employment = new EmploymentRequest { MonthlyGross = 9_000, StartDate = new DateOnly(2027, 1, 1) };

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.True(body.RootElement.GetProperty("errors").TryGetProperty("employment.endDate", out _));
        }

        [Fact]
        public async Task AJob_IsTheTemplatesJob_AndOnlyTheAgesAfterItAreWeighed()
        {
            var request = DefaultRequest();
            request.Paths = 167;
            request.ConsiderAnnuities = false;
            // Born 1969-07-07: the job's last day is the 64th birthday
            request.Employment = new EmploymentRequest { MonthlyGross = 12_000, StartDate = new DateOnly(2027, 1, 1), EndDate = new DateOnly(2033, 7, 7) };

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var events = (await response.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonDocument.Parse(line).RootElement.Clone()).ToList();
            var inputs = request.ToInputs(); // considerAnnuities: false - no purchase weighed
            Assert.Equal(new Core.Employment(12_000, new DateOnly(2027, 1, 1), new DateOnly(2033, 7, 7)), inputs.Template.Employment);
            Assert.Equal(7, SpendingOptimizer.TotalSteps(inputs));
            Assert.Equal(7, events[0].GetProperty("totalSteps").GetInt32());
            var expected = SpendingOptimizer.Optimize(inputs);
            var streamed = events[^2].GetProperty("optimum");
            Assert.Equal(JsonSerializer.Serialize(expected.Optimum, AppJsonOptions), streamed.GetRawText());
            Assert.Equal(new[] { 62, 63 }, streamed.GetProperty("notWeighed").EnumerateArray().Select(a => a.GetProperty("age").GetInt32()));
            Assert.Equal(Enumerable.Range(64, 7), streamed.GetProperty("claimingAges").EnumerateArray().Select(a => a.GetProperty("age").GetInt32()));
            // The benefit curve still shows every age
            Assert.Equal(9, events[0].GetProperty("benefitByAge").GetArrayLength());
        }

        [Fact]
        public void MoneyArrivals_AreTheOptimizersArrivals()
        {
            var request = DefaultRequest();
            request.MoneyArrivals =
            [
                new MoneyArrivalRequest { Amount = 400_000, Years = 8, Kind = "taxDeferred" },
                new MoneyArrivalRequest { Amount = 100_000, Years = 2 }
            ];

            Assert.Equal(
                [new Core.MoneyArrival(400_000, 8, Core.MoneyKind.TaxDeferred), new Core.MoneyArrival(100_000, 2)],
                request.ToInputs().Template.MoneyArrivals);
        }

        [Fact]
        public void TheMix_IsTheMarketTheOptimizerRuns()
        {
            var template = DefaultRequest().ToInputs().Template;

            Assert.NotNull(template.AssetMix);
            Assert.Equal(0.6, template.AssetMix!.StockWeight);
            Assert.Equal(template.AssetMix.ExpectedReturn, template.Mean);
            Assert.Equal(template.AssetMix.StdDev, template.StdDev);
            Assert.Equal("60% stocks / 30% bonds / 10% cash", template.ScenarioDescription);
        }

        // Null: the request leaves Paths out, which runs the default 500
        [Theory]
        [InlineData(null)]
        [InlineData(167)]
        public async Task ValidRequest_StreamsStartProgressTheResultAndDone_MatchingTheOptimizer(int? paths)
        {
            var request = DefaultRequest();
            request.Paths = paths;

            var stream = await DefaultStreamAsync(paths);

            Assert.Equal(HttpStatusCode.OK, stream.Status);
            Assert.Equal(OptimalStream.ContentType, stream.MediaType);
            var events = stream.Lines.Select(line => JsonDocument.Parse(line).RootElement).ToList();
            string TypeOf(JsonElement e) => e.GetProperty("type").GetString()!;

            // start first, done last, the progress events and then the result between
            Assert.Equal("start", TypeOf(events[0]));
            Assert.Equal("done", TypeOf(events[^1]));
            Assert.Equal("result", TypeOf(events[^2]));
            Assert.All(events.Skip(1).SkipLast(2), e => Assert.Equal("progress", TypeOf(e)));

            // A Plus visitor: the Optimizer also weighs buying an annuity with Tax Deferred money, at the app's current rate
            var inputs = request.ToInputs(await TestSpiaRates.PurchaseFor(factory, request));
            Assert.NotNull(inputs.Purchase);
            Assert.Equal(paths ?? SpendingOptimizer.DefaultPaths, inputs.Paths);
            int total = SpendingOptimizer.TotalSteps(inputs);
            // Without a purchase, the screen, then a finalist of each kind: Tax Deferred level, after-tax level and after-tax
            // COLA (the household is 57½ on its plan start, and a Tax Deferred COLA isn't weighed before 59½); then the
            // money arriving in year 10, bought at 68: its screen and a level and a COLA finalist
            Assert.Equal(9 + 1 + 3 * 9 + 1 + 2 * 9, total);
            var start = events[0];
            Assert.Equal(inputs.Paths, start.GetProperty("paths").GetInt32());
            Assert.Equal(total, start.GetProperty("totalSteps").GetInt32());

            // One progress event per step, each count once (worker threads may report slightly out of order)
            var progress = events.Where(e => TypeOf(e) == "progress").ToList();
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.GetProperty("completed").GetInt32()).Order());
            Assert.All(progress, p => Assert.Equal(total, p.GetProperty("total").GetInt32()));

            // The result once, serialized exactly as the optimizer's own would be
            var expected = SpendingOptimizer.Optimize(inputs);
            var streamed = events[^2].GetProperty("optimum");
            Assert.Equal(JsonSerializer.Serialize(expected.Optimum, AppJsonOptions), streamed.GetRawText());
            Assert.Equal(JsonSerializer.Serialize(expected.BenefitByAge, AppJsonOptions), start.GetProperty("benefitByAge").GetRawText());

            // Enums travel as names, which optimal.js looks up
            Assert.Equal(JsonValueKind.String, streamed.GetProperty("recommended").GetProperty("withdrawalStrategy").ValueKind);
            // The purchases after money arrives, and every purchase together, are lists (empty when none helped)
            Assert.Equal(JsonValueKind.Array, streamed.GetProperty("arrivalPurchases").ValueKind);
            Assert.Equal(JsonValueKind.Array, streamed.GetProperty("purchases").ValueKind);
        }

        [Fact]
        public async Task EachArrival_IsPricedAtTodaysRate_ForTheAgeOnItsPurchaseDate()
        {
            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var request = DefaultRequest(); // born 1969-07-07, retiring 2027-01-01
            request.MoneyArrivals =
            [
                new MoneyArrivalRequest { Amount = 1_000_000, Years = 10 },                      // buys 2038-01-01, at 68.5
                new MoneyArrivalRequest { Amount = 500_000, Years = 25, Kind = "taxDeferred" }   // buys 2053-01-01, at 83.5
            ];

            var options = request.PurchaseOptions(figures, female: false, cola: true, afterTax: true)!;

            double age = (new DateOnly(2038, 1, 1).DayNumber - new DateOnly(1969, 7, 7).DayNumber) / 365.25;
            Assert.Equal(OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals)[0], age, 12);
            Assert.Equal(figures!.Model.MonthlyPer100k(age, AnnuitantSex.Male)!.Value.Monthly, options.ArrivalRates![0]);
            Assert.Null(options.ArrivalRates[1]); // past 80: the index has no rate, so no purchase then
            Assert.Equal(figures.Model.MonthlyPer100k(request.AgeAtRetirement, AnnuitantSex.Male)!.Value.Monthly, options.MonthlyPer100k);
            // A woman's rate for every purchase when asked
            var female = request.PurchaseOptions(figures, female: true, cola: true, afterTax: true)!;
            Assert.Equal(figures.Model.MonthlyPer100k(age, AnnuitantSex.Female)!.Value.Monthly, female.ArrivalRates![0]);
            Assert.True(female.ArrivalRates[0] < options.ArrivalRates[0]);
            // No money arriving: no arrival rates, exactly as before
            request.MoneyArrivals = [];
            Assert.Null(request.PurchaseOptions(figures, female: false)!.ArrivalRates);
        }

        [Fact]
        public async Task TheStream_IsNeverCompressed_SoEachEventArrivesAsItHappens()
        {
            // Only /api/run's response is compressed: compressing this one would hold events back until a block fills
            var request = DefaultRequest();
            request.Paths = SpendingOptimizer.PathChoices.Min();
            using var message = new HttpRequestMessage(HttpMethod.Post, "/api/optimal")
            {
                Content = new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json")
            };
            message.Headers.Add("Accept-Encoding", "gzip, br");

            // Headers only, then the first line: the start event arrives before the optimizer finishes
            using var response = await factory.CreateClient().SendAsync(message, HttpCompletionOption.ResponseHeadersRead);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Empty(response.Content.Headers.ContentEncoding);
            using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());
            using var first = JsonDocument.Parse((await reader.ReadLineAsync())!);
            Assert.Equal("start", first.RootElement.GetProperty("type").GetString());
        }

        // --- Choosing how many market paths to simulate ---

        [Fact]
        public void PathChoices_AreAllTwoThirdsAndOneThirdOfTheDefault()
        {
            Assert.Equal(new[] { 500, 333, 167 }, SpendingOptimizer.PathChoices);
            Assert.Equal(SpendingOptimizer.DefaultPaths, SpendingOptimizer.PathChoices[0]);
        }

        [Theory]
        [InlineData(null, 500)]
        [InlineData(500, 500)]
        [InlineData(333, 333)]
        [InlineData(167, 167)]
        public void Paths_EachChoiceIsAccepted_AndOmittedMeansTheDefault(int? paths, int expected)
        {
            var request = DefaultRequest();
            request.Paths = paths;

            Assert.Empty(request.Validate());
            Assert.Equal(expected, request.ToInputs().Paths);
        }

        [Theory]
        [InlineData(0)]
        [InlineData(250)]
        [InlineData(1_000)]
        [InlineData(-167)]
        public void Paths_AnythingElseIsAFieldError(int paths)
        {
            var request = DefaultRequest();
            request.Paths = paths;

            Assert.True(request.Validate().ContainsKey("paths"));
        }

        [Fact]
        public async Task InvalidPaths_Returns400WithAPathsError()
        {
            var request = DefaultRequest();
            request.Paths = 250;

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.True(body.RootElement.GetProperty("errors").TryGetProperty("paths", out _));
        }

        [Fact]
        public async Task OptimalPage_OffersExactlyThePathChoices_WithTheDefaultChecked()
        {
            string html = await factory.CreateClient().GetStringAsync("/optimal.html");

            var radios = Regex.Matches(html, @"<input type=""radio"" name=""paths"" value=""(\d+)""( checked)?>");
            Assert.Equal(SpendingOptimizer.PathChoices, radios.Select(m => int.Parse(m.Groups[1].Value)));
            var checkedValue = Assert.Single(radios, m => m.Groups[2].Success);
            Assert.Equal(SpendingOptimizer.DefaultPaths, int.Parse(checkedValue.Groups[1].Value));
        }

        // --- The survival range ---

        private async Task<string[]> StreamAsync(OptimalRequest request)
        {
            using var response = await PostAsync(request);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return (await response.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries);
        }

        // Both ends or neither, each a whole percent from 50 to 99, the minimum below the maximum; each error on its own end
        [Theory]
        [InlineData(null, null, null)]
        [InlineData(80d, 85d, null)]
        [InlineData(90d, 95d, null)]
        [InlineData(50d, 51d, null)]
        [InlineData(49d, 85d, "survivalMin")]
        [InlineData(90.5, 95d, "survivalMin")]
        [InlineData(null, 85d, "survivalMin")]
        [InlineData(80d, 100d, "survivalMax")]
        [InlineData(80d, 95.5, "survivalMax")]
        [InlineData(80d, null, "survivalMax")]
        [InlineData(85d, 85d, "survivalMin")]
        [InlineData(90d, 80d, "survivalMin")]
        public void TheSurvivalRange_IsCheckedOnTheEndAtFault(double? min, double? max, string? key)
        {
            var request = DefaultRequest();
            request.SurvivalMin = min;
            request.SurvivalMax = max;

            var survivalErrors = request.Validate().Keys.Where(k => k.StartsWith("survival")).ToList();

            if (key is null) Assert.Empty(survivalErrors);
            else Assert.Equal([key], survivalErrors);
        }

        [Fact]
        public void BothEndsOutOfRange_AreBothErrors()
        {
            var request = DefaultRequest();
            request.SurvivalMin = 30;
            request.SurvivalMax = 100;

            var errors = request.Validate();

            Assert.Equal("Confidence must be a whole percent from 50 to 99.", errors["survivalMin"]);
            Assert.Equal("Confidence must be a whole percent from 50 to 99.", errors["survivalMax"]);
        }

        // A fraction reaches validation (the fields are numbers, not integers), so its 400 names the field
        [Fact]
        public async Task AFractionalSurvival_IsA400OnItsField()
        {
            var request = DefaultRequest();
            request.SurvivalMin = 90.5;
            request.SurvivalMax = 95;

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.Equal("Confidence must be a whole percent from 50 to 99.", errors.GetProperty("survivalMin")[0].GetString());
            Assert.False(errors.TryGetProperty("survivalMax", out _));
        }

        [Fact]
        public void TheOptimizerRunsTheRangeSent_And80To85WithoutOne()
        {
            var request = DefaultRequest();
            Assert.Equal(SurvivalRange.Default, request.ToInputs().Survival);

            request.SurvivalMin = 90;
            request.SurvivalMax = 95;
            Assert.Equal(new SurvivalRange(90, 95), request.ToInputs().Survival);
        }

        // Sending 80 and 85 streams exactly what leaving the range out does: the start, the result and every progress event
        // (in whatever order the worker threads report them)
        [Fact]
        public async Task SendingTheDefaultRange_StreamsExactlyWhatLeavingItOutDoes()
        {
            var with = DefaultRequest();
            with.SurvivalMin = 80;
            with.SurvivalMax = 85;

            var expected = (await DefaultStreamAsync(null)).Lines;
            var streamed = await StreamAsync(with);

            Assert.Equal(expected[0], streamed[0]);
            Assert.Equal(expected[^2], streamed[^2]);
            Assert.Equal(expected[^1], streamed[^1]);
            Assert.Equal(expected.Skip(1).SkipLast(2).Order(), streamed.Skip(1).SkipLast(2).Order());
        }

        // 90-95: the streamed result is the Optimizer's for that range, in as many steps as 80-85 takes
        [Fact]
        public async Task A90To95Range_StreamsTheOptimizersResultForIt_InTheSameSteps()
        {
            var request = DefaultRequest();
            request.Paths = 167;
            request.SurvivalMin = 90;
            request.SurvivalMax = 95;

            var events = (await StreamAsync(request)).Select(line => JsonDocument.Parse(line).RootElement).ToList();

            var purchase = await TestSpiaRates.PurchaseFor(factory, request);
            var inputs = request.ToInputs(purchase);
            Assert.Equal(new SurvivalRange(90, 95), inputs.Survival);
            var expected = SpendingOptimizer.Optimize(inputs);
            Assert.Equal("result", events[^2].GetProperty("type").GetString());
            Assert.Equal(JsonSerializer.Serialize(expected.Optimum, AppJsonOptions), events[^2].GetProperty("optimum").GetRawText());
            Assert.InRange(expected.Optimum.VerifiedSurvivalRate, 0.90, 0.95);

            var usual = DefaultRequest();
            usual.Paths = 167;
            Assert.Equal(SpendingOptimizer.TotalSteps(usual.ToInputs(purchase)), events[0].GetProperty("totalSteps").GetInt32());
        }

        // --- Letting the Optimizer choose the mix ---

        [Fact]
        public void TheOptimizerChoosesTheMix_OnlyWhenAsked()
        {
            var request = DefaultRequest();
            Assert.False(request.ToInputs().OptimizeMix);
            request.OptimizeMix = true;
            Assert.True(request.ToInputs().OptimizeMix);
        }

        // Unticked, sent as false or left out, the stream is exactly what it was before the box: the same start and result
        // lines, the same progress, and no mix in the result
        [Fact]
        public async Task Unticked_OrLeftOut_StreamsExactlyTheSameLines_WithNoMix()
        {
            var request = DefaultRequest();
            request.Paths = 167;
            var json = System.Text.Json.Nodes.JsonNode.Parse(JsonSerializer.Serialize(request, AppJsonOptions))!.AsObject();
            Assert.False(json["optimizeMix"]!.GetValue<bool>());
            json.Remove("optimizeMix");
            using var response = await factory.CreateClient().PostAsync("/api/optimal", new StringContent(json.ToJsonString(), Encoding.UTF8, "application/json"));
            var leftOut = (await response.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries);

            var unticked = (await DefaultStreamAsync(167)).Lines;

            Assert.Equal(leftOut[0], unticked[0]);
            Assert.Equal(leftOut[^2], unticked[^2]);
            Assert.Equal(leftOut[^1], unticked[^1]);
            Assert.Equal(leftOut.Skip(1).SkipLast(2).Order(), unticked.Skip(1).SkipLast(2).Order());
            Assert.False(JsonDocument.Parse(unticked[^2]).RootElement.TryGetProperty("mix", out _));
        }

        // Ticked: 2 x 56 + 9 + 2 steps for the defaults, each heard once, and the result and its mix decision exactly the
        // Optimizer's
        [Fact]
        public async Task Ticked_StreamsEveryStepOfTheMixSearch_AndTheOptimizersResultAndMix()
        {
            var request = DefaultRequest();
            request.Paths = 167;
            request.OptimizeMix = true;

            var events = (await StreamAsync(request)).Select(line => JsonDocument.Parse(line).RootElement).ToList();

            var inputs = request.ToInputs(await TestSpiaRates.PurchaseFor(factory, request));
            int total = SpendingOptimizer.TotalSteps(inputs);
            Assert.Equal(2 * 56 + 9 + 2, total);
            Assert.Equal(total, events[0].GetProperty("totalSteps").GetInt32());
            var progress = events.Where(e => e.GetProperty("type").GetString() == "progress").ToList();
            Assert.Equal(Enumerable.Range(1, total), progress.Select(p => p.GetProperty("completed").GetInt32()).Order());

            var expected = SpendingOptimizer.Optimize(inputs);
            var result = events[^2];
            Assert.Equal("result", result.GetProperty("type").GetString());
            Assert.Equal(JsonSerializer.Serialize(expected.Optimum, AppJsonOptions), result.GetProperty("optimum").GetRawText());
            Assert.Equal(JsonSerializer.Serialize(expected.Mix, AppJsonOptions), result.GetProperty("mix").GetRawText());
            var mix = result.GetProperty("mix");
            Assert.Equal(0.6, mix.GetProperty("userMix").GetProperty("stocks").GetDouble());
            Assert.True(mix.GetProperty("spendAtChosenMix").GetDouble() >= mix.GetProperty("spendAtUserMix").GetDouble());
            Assert.Equal(167, mix.GetProperty("freshPaths").GetInt32());
        }
    }
}
