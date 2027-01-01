using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MonteCarloSimulation.Optimizer;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/run/optimize, the Scenario runner's Optimize: the Optimizer on the runner's own inputs, with 167 simulated
    // markets, every claiming age through the runner's one Social Security claim, and annuity purchases while the plan holds
    // fewer than three - streamed like /api/optimal, and exactly what SpendingOptimizer.Optimize computes for those inputs.
    public class RunOptimizeEndpointTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Scenario runner's defaults
        private static RunRequest DefaultRequest() => new()
        {
            Years = 40,
            Iterations = 20,
            Withdrawal = 96_000,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = 100_000,
            InitialBrokerageUnrealizedGain = 300_000,
            MoneyArrivals = [new MoneyArrivalRequest { Amount = 1_000_000, Years = 10 }],
            SocialSecurityStartDate = new DateOnly(2031, 7, 7),
            SocialSecurityMonthlyAmount = 2_750,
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

        // A scenario with a planned purchase runs a second search for each one (keep or replace, #151), which in a Debug
        // build beside the other suites can pass HttpClient's default 100 seconds
        private async Task<HttpResponseMessage> PostAsync(string path, RunRequest request)
        {
            var client = factory.CreateClient();
            client.Timeout = TimeSpan.FromMinutes(10);
            return await client.PostAsync(path,
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));
        }

        private static List<JsonElement> Events(string body) =>
            body.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => JsonDocument.Parse(line).RootElement.Clone()).ToList();

        private static string TypeOf(JsonElement e) => e.GetProperty("type").GetString()!;

        [Fact]
        public async Task InvalidRequest_Returns400WithFieldErrors_NotAStream()
        {
            var request = DefaultRequest();
            request.Years = 0;
            request.SocialSecurityStartDate = new DateOnly(2029, 7, 7); // before 62

            using var response = await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.True(errors.TryGetProperty("years", out _));
            Assert.True(errors.TryGetProperty("socialSecurityStartDate", out _));
        }

        // Only Tax Deferred and after-tax money pay for an annuity: Optimize refuses anything else like the run does
        [Fact]
        public async Task AnAnnuityPaidWithMoneyArriving_IsA400()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "arrival1", PurchaseDate = new DateOnly(2038, 1, 1) }
            ];

            using var response = await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal("Must be Tax Deferred or After-tax.",
                body.RootElement.GetProperty("errors").GetProperty("annuities[0].paidWith")[0].GetString());
        }

        // The runner's validation refuses a COLA annuity planned with Tax Deferred money before 59½ (here 2029-01-07) for
        // Optimize and Optimize Social Security too
        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public async Task AColaBoughtWithTaxDeferredMoneyBeforeFiftyNineAndAHalf_IsA400(bool socialSecurity)
        {
            List<AnnuityRequest> annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", Cola = true, PaidWith = "taxDeferred",
                    PurchaseDate = new DateOnly(2028, 1, 1)
                }
            ];
            var request = DefaultRequest();
            request.Annuities = annuities;
            var asSocialSecurity = SocialSecurityRequestFor(request);
            asSocialSecurity.Annuities = annuities;

            using var response = socialSecurity
                ? await PostSocialSecurityAsync(asSocialSecurity)
                : await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.True(body.RootElement.GetProperty("errors").TryGetProperty("annuities[0].cola", out _));
        }

        [Fact]
        public async Task TheRunnersInputs_StreamTheOptimizersResult_From167Markets_WeighingAnAnnuityPurchase()
        {
            var request = DefaultRequest();

            using var response = await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal(OptimalStream.ContentType, response.Content.Headers.ContentType?.MediaType);
            var events = Events(await response.Content.ReadAsStringAsync());
            Assert.Equal("start", TypeOf(events[0]));
            Assert.Equal(new[] { "result", "done" }, events.TakeLast(2).Select(TypeOf));
            Assert.Equal(167, events[0].GetProperty("paths").GetInt32());

            // What it ran: the runner's own plan, its claim's curve through every age, a purchase weighed as for Plus
            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var purchase = OptimalRequest.PurchaseOptionsAt(figures, request.AgeAtRetirement, female: false, cola: true, afterTax: true,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals));
            var inputs = request.ToOptimizerInputs(purchase);
            Assert.NotNull(inputs.Purchase);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events[0].GetProperty("totalSteps").GetInt32());
            // The runner's money arriving ($1,000,000 after-tax in year 10) is weighed for a purchase too: its own stage
            Assert.Single(AnnuityPurchase.ArrivalOpportunities(inputs.Template, inputs.Purchase!));
            Assert.Equal(SpendingOptimizer.TotalSteps(request.ToOptimizerInputs(purchase! with { ArrivalRates = null })) + 1 + 2 * 9,
                events[0].GetProperty("totalSteps").GetInt32());
            Assert.Equal(2_750, inputs.SocialSecurity.MonthlyBenefitAtAge(62), 6); // the runner's own claim, at 62
            var expected = SpendingOptimizer.Optimize(inputs);
            Assert.Equal(JsonSerializer.Serialize(expected.Optimum, AppJsonOptions), events[^2].GetProperty("optimum").GetRawText());
            // It buys on the plan start date, and the decision names its money: no source, nothing taken in advance (#159)
            var bought = events[^2].GetProperty("optimum").GetProperty("purchase");
            Assert.True(bought.GetProperty("amount").GetDouble() > 0);
            Assert.Equal("TaxDeferred", bought.GetProperty("funding").GetString());
            Assert.False(bought.TryGetProperty("source", out _));
        }

        // #159: every annuity is a planned purchase, so the keep-or-replace check (#151) weighs a row on the plan start date
        // too. One its money buys in every market, priced well above today's rate, is kept; one its money can never buy in
        // full (after-tax money: Brokerage can pay about $340,000 after its tax room, Roth $20,000 before 59 1/2) is replaced.
        [Fact]
        public async Task ARowOnThePlanStartDate_IsKeptWhenItsMoneyBuysIt_AndReplacedWhenItCant()
        {
            var keep = DefaultRequest();
            keep.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 2_000, Investment = 200_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = keep.RetirementDate
                }
            ];
            var replace = DefaultRequest();
            replace.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 5_700, Investment = 900_000, Type = "spia", PaidWith = "afterTax", PurchaseDate = replace.RetirementDate
                }
            ];

            var kept = await OptimumAsync(keep);
            var replaced = await OptimumAsync(replace);

            Assert.False(kept.TryGetProperty("replacedPurchases", out _), "the well-priced Tax Deferred row came back replaced");
            var row = Assert.Single(replaced.GetProperty("replacedPurchases").EnumerateArray());
            Assert.Equal(0, row.GetProperty("annuityIndex").GetInt32());
            Assert.True(row.GetProperty("unbought").GetBoolean());
            Assert.Equal(0, row.GetProperty("boughtInFullShare").GetDouble());

            async Task<JsonElement> OptimumAsync(RunRequest request)
            {
                using var response = await PostAsync("/api/run/optimize", request);
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                var events = Events(await response.Content.ReadAsStringAsync());
                Assert.Equal("result", TypeOf(events[^2]));
                return events[^2].GetProperty("optimum").Clone();
            }
        }

        // The defaults with a 400,000 Tax Deferred SPIA planned for 2030-01-01
        private static RunRequest PlannedIn2030()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 2_600, Investment = 400_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2030, 1, 1)
                }
            ];
            return request;
        }

        // What Optimize streams for it, sent once for both tests that read it (tests in a class run one at a time)
        private static List<JsonElement>? plannedIn2030Events;

        private async Task<List<JsonElement>> PlannedIn2030EventsAsync()
        {
            if (plannedIn2030Events is not null) return plannedIn2030Events;
            using var response = await PostAsync("/api/run/optimize", PlannedIn2030());
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return plannedIn2030Events = Events(await response.Content.ReadAsStringAsync());
        }

        // #151: a planned purchase from Tax Deferred three years out. Whatever Optimize decides - keep it and buy only with
        // the rest, or replace it with its own purchase - the Tax Deferred money it hands back spoken for (its own
        // purchases plus the planned rows it keeps) never exceeds what Tax Deferred holds, so no row it returns is starved.
        // Read from the result's JSON only.
        [Fact]
        public async Task OptimizeWithAPlannedTaxDeferredPurchase_NeverStarvesIt()
        {
            var request = PlannedIn2030();
            var events = await PlannedIn2030EventsAsync();
            Assert.Equal("result", TypeOf(events[^2]));
            var optimum = events[^2].GetProperty("optimum");

            var replaced = optimum.TryGetProperty("replacedPurchases", out var list) && list.ValueKind == JsonValueKind.Array
                ? list.EnumerateArray().Select(r => r.GetProperty("annuityIndex").GetInt32()).ToHashSet()
                : [];
            double planned = request.Annuities
                .Select((annuity, i) => (annuity, i))
                .Where(x => x.annuity.PaidWith == "taxDeferred" && !replaced.Contains(x.i))
                .Sum(x => x.annuity.Investment);
            double own = 0;
            if (optimum.TryGetProperty("purchase", out var purchase) && purchase.ValueKind == JsonValueKind.Object
                && purchase.TryGetProperty("funding", out var funding) && funding.GetString() == "TaxDeferred")
                own += purchase.GetProperty("amount").GetDouble();
            if (optimum.TryGetProperty("arrivalPurchases", out var arrivals))
                foreach (var bought in arrivals.EnumerateArray())
                    if (bought.GetProperty("funding").GetString() == "TaxDeferred")
                        own += bought.GetProperty("amount").GetDouble();
            // The runner's money arriving is after-tax, so Tax Deferred holds only its balance
            double capacity = request.InitialTaxableBalance
                + request.MoneyArrivals.Where(a => a.ParsedKind == Core.MoneyKind.TaxDeferred).Sum(a => a.Amount);

            Assert.True(own + planned <= capacity + 0.01,
                $"Tax Deferred spoken for: {own + planned:N0} (Optimize's own {own:N0} + planned {planned:N0}), " +
                $"more than the {capacity:N0} Tax Deferred holds");
        }

        // #151: a planned Tax Deferred purchase at a poor rate (400,000 paying 400 a month) on the plan start date, so it's
        // bought in every market (one dated later can find Tax Deferred already spent, and then keeping it ties), is replaced. The result names it
        // (its index in the request's annuities, and the spend kept and replaced), counts the replace check in its steps, and
        // is exactly what SpendingOptimizer.Optimize computes for these inputs.
        [Fact]
        public async Task Optimize_ReportsReplacedPurchases_AndEqualsTheOptimizer()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 400, Investment = 400_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1)
                }
            ];

            using var response = await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var events = Events(await response.Content.ReadAsStringAsync());
            Assert.Equal(new[] { "result", "done" }, events.TakeLast(2).Select(TypeOf));
            var optimum = events[^2].GetProperty("optimum");
            Assert.True(optimum.TryGetProperty("replacedPurchases", out var replaced), "no replacedPurchases in the result");
            var only = Assert.Single(replaced.EnumerateArray());
            Assert.Equal(0, only.GetProperty("annuityIndex").GetInt32());
            Assert.True(only.GetProperty("spendIfReplaced").GetDouble() > only.GetProperty("spendIfKept").GetDouble());

            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var purchase = OptimalRequest.PurchaseOptionsAt(figures, request.AgeAtRetirement, female: false, cola: true, afterTax: true,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals));
            var inputs = request.ToOptimizerInputs(purchase);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events[0].GetProperty("totalSteps").GetInt32());
            // Every step counted is heard
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events.Count(e => TypeOf(e) == "progress"));
            Assert.Equal(JsonSerializer.Serialize(SpendingOptimizer.Optimize(inputs).Optimum, AppJsonOptions), optimum.GetRawText());
        }

        // #151, QE: the owner's scenario - a planned 400,000 Tax Deferred SPIA on 2030-01-01, which the plan's withdrawals
        // and conversions leave unpaid in most markets - must never come back with that row kept. It's replaced or removed,
        // marked as not bought often enough (bought in full on under 82.5% of Optimize's own paths, which the Optimizer's
        // tests measure path by path).
        [Fact]
        public async Task OwnersScenario_ThePlannedRowIsReplaced_NotKeptUnbought()
        {
            var events = await PlannedIn2030EventsAsync();
            Assert.Equal("result", TypeOf(events[^2]));
            var optimum = events[^2].GetProperty("optimum");
            JsonElement? row = optimum.TryGetProperty("replacedPurchases", out var list)
                ? list.EnumerateArray().Where(r => r.GetProperty("annuityIndex").GetInt32() == 0).Cast<JsonElement?>().FirstOrDefault()
                : null;
            Assert.True(row is not null, "the planned 2030 Tax Deferred row came back kept");
            Assert.True(row!.Value.TryGetProperty("unbought", out var unbought) && unbought.GetBoolean(), "replaced, but not marked unbought");
            Assert.True(row.Value.GetProperty("boughtInFullShare").GetDouble() < 0.825);
        }

        [Fact]
        public async Task AScenarioWithTwoAnnuities_StillWeighsBuyingMore_AddedBesideThem()
        {
            // A Tax Deferred SPIA on the plan start date and an after-tax one in 2032: two of the three annuities a plan may hold
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 2_600, Investment = 400_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1) },
                new AnnuityRequest { MonthlyAmount = 1_500, Investment = 300_000, Type = "spia", PaidWith = "afterTax", PurchaseDate = new DateOnly(2032, 1, 1) }
            ];

            using var response = await PostAsync("/api/run/optimize", request);

            var events = Events(await response.Content.ReadAsStringAsync());
            Assert.True(events[0].GetProperty("totalSteps").GetInt32() > SpendingOptimizer.ClaimingAges.Count);
            var optimum = events[^2].GetProperty("optimum");
            Assert.Equal(JsonValueKind.Object, optimum.GetProperty("purchase").ValueKind);
            // Both are purchases the Optimizer keeps or replaces (#151), and the result is the Optimizer's on that plan
            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var purchase = OptimalRequest.PurchaseOptionsAt(figures, request.AgeAtRetirement, female: false, cola: true, afterTax: true,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals));
            var inputs = request.ToOptimizerInputs(purchase);
            Assert.Equal(2, inputs.Template.Annuities.Count);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events[0].GetProperty("totalSteps").GetInt32());
            Assert.Equal(JsonSerializer.Serialize(SpendingOptimizer.Optimize(inputs).Optimum, AppJsonOptions), optimum.GetRawText());
            // The plan holds three annuities at most: one more beside the two, or more when one was replaced (#151)
            int replaced = optimum.TryGetProperty("replacedPurchases", out var list) ? list.GetArrayLength() : 0;
            int bought = (optimum.GetProperty("purchase").GetProperty("amount").GetDouble() > 0 ? 1 : 0)
                + optimum.GetProperty("arrivalPurchases").GetArrayLength();
            Assert.True(bought <= 1 + replaced);
        }

        [Fact]
        public async Task AScenarioWithThreeAnnuities_BuysOnlyIntoASlotAReplacedOneFrees()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 2_600, Investment = 400_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1) },
                new AnnuityRequest
                {
                    MonthlyAmount = 1_500, Investment = 250_000, Type = "dia", PaidWith = "afterTax",
                    PurchaseDate = new DateOnly(2027, 1, 1), StartDate = new DateOnly(2029, 1, 1)
                },
                new AnnuityRequest { MonthlyAmount = 1_500, Investment = 300_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2030, 1, 1) }
            ];

            using var response = await PostAsync("/api/run/optimize", request);

            var events = Events(await response.Content.ReadAsStringAsync());
            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var purchase = OptimalRequest.PurchaseOptionsAt(figures, request.AgeAtRetirement, female: false, cola: true, afterTax: true,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals));
            var inputs = request.ToOptimizerInputs(purchase);
            Assert.Equal(3, inputs.Template.Annuities.Count);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events[0].GetProperty("totalSteps").GetInt32());
            var optimum = events[^2].GetProperty("optimum");
            Assert.Equal(JsonSerializer.Serialize(SpendingOptimizer.Optimize(inputs).Optimum, AppJsonOptions), optimum.GetRawText());
            int replaced = optimum.TryGetProperty("replacedPurchases", out var list) ? list.GetArrayLength() : 0;
            int bought = (optimum.GetProperty("purchase").ValueKind == JsonValueKind.Object && optimum.GetProperty("purchase").GetProperty("amount").GetDouble() > 0 ? 1 : 0)
                + optimum.GetProperty("arrivalPurchases").GetArrayLength();
            Assert.True(bought <= replaced, $"{bought} bought beside {3 - replaced} kept");
        }

        [Fact]
        public async Task TheRunsOwnResults_AreUnchanged_ByTheSharedParameters()
        {
            // /api/run builds the same SimulationParameters it always did (RunRequest.ToParameters)
            var request = DefaultRequest();
            var parameters = request.ToParameters();

            Assert.Equal(request.Withdrawal, parameters.Withdrawal);
            Assert.Equal(request.Iterations, parameters.Iterations);
            Assert.Equal(request.SocialSecurityStartDate, parameters.SocialSecurityStartDate);
            Assert.Equal(0.6, parameters.AssetMix!.StockWeight);
            Assert.Equal(Core.WithdrawalStrategy.Automatic, parameters.WithdrawalStrategy);
            using var response = await PostAsync("/api/run", request);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        [Fact]
        public async Task AJob_IsPartOfThePlanOptimizeRuns_AndItsSocialSecurityAges()
        {
            var request = DefaultRequest();
            request.SocialSecurityStartDate = new DateOnly(2036, 7, 7); // 67
            request.SocialSecurityMonthlyAmount = 3_900;
            // Born 1969-07-07: the job's last day is the 65th birthday
            request.Employment = new EmploymentRequest { MonthlyGross = 12_000, StartDate = new DateOnly(2027, 1, 1), EndDate = new DateOnly(2034, 7, 7) };

            using var response = await PostAsync("/api/run/optimize", request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var events = Events(await response.Content.ReadAsStringAsync());
            var figures = await factory.Services.GetRequiredService<SpiaPayoutIndex>().CurrentAsync();
            var purchase = OptimalRequest.PurchaseOptionsAt(figures, request.AgeAtRetirement, female: false, cola: true, afterTax: true,
                OptimalRequest.ArrivalAges(request.Birthdate, request.RetirementDate, request.MoneyArrivals));
            var inputs = request.ToOptimizerInputs(purchase);
            Assert.NotNull(inputs.Template.Employment);
            Assert.Equal(SpendingOptimizer.TotalSteps(inputs), events[0].GetProperty("totalSteps").GetInt32());
            var optimum = events[^2].GetProperty("optimum");
            Assert.Equal(new[] { 62, 63, 64 }, optimum.GetProperty("notWeighed").EnumerateArray().Select(a => a.GetProperty("age").GetInt32()));
            Assert.Equal(JsonSerializer.Serialize(SpendingOptimizer.Optimize(inputs).Optimum, AppJsonOptions), optimum.GetRawText());

            // Optimize Social Security weighs the same ages
            var ss = SocialSecurityRequestFor(request);
            ss.Employment = request.Employment;
            using var ssResponse = await PostSocialSecurityAsync(ss);
            Assert.Equal(HttpStatusCode.OK, ssResponse.StatusCode);
            using var choice = JsonDocument.Parse(await ssResponse.Content.ReadAsStringAsync());
            Assert.Equal(Enumerable.Range(65, 6), choice.RootElement.GetProperty("byAge").EnumerateArray().Select(a => a.GetProperty("age").GetInt32()));
            Assert.InRange(choice.RootElement.GetProperty("best").GetProperty("age").GetInt32(), 65, 70);
        }

        // --- Optimize Social Security: the best birthday 62-70 at the runner's own spend ---

        private static SocialSecurityRequest SocialSecurityRequestFor(RunRequest run) => new()
        {
            Years = run.Years, Iterations = run.Iterations, Withdrawal = run.Withdrawal, Birthdate = run.Birthdate,
            RetirementDate = run.RetirementDate, InitialTaxableBalance = run.InitialTaxableBalance,
            InitialRothBasis = run.InitialRothBasis, InitialRothUnrealizedGain = run.InitialRothUnrealizedGain,
            InitialBrokerageBasis = run.InitialBrokerageBasis, InitialBrokerageUnrealizedGain = run.InitialBrokerageUnrealizedGain,
            MoneyArrivals = run.MoneyArrivals, SocialSecurityStartDate = run.SocialSecurityStartDate,
            SocialSecurityMonthlyAmount = run.SocialSecurityMonthlyAmount, AnnualStandardDeduction = run.AnnualStandardDeduction,
            EnableRothConversions = run.EnableRothConversions, StockAllocation = run.StockAllocation, BondAllocation = run.BondAllocation,
            CashAllocation = run.CashAllocation, StockReturn = run.StockReturn, StockStdDev = run.StockStdDev,
            BondReturn = run.BondReturn, BondStdDev = run.BondStdDev, CashReturn = run.CashReturn, CashStdDev = run.CashStdDev,
            StockBondCorrelation = run.StockBondCorrelation,
            SocialSecurityAt62 = 2_750, SocialSecurityAt67 = 3_900, SocialSecurityAt70 = 4_800,
        };

        private async Task<HttpResponseMessage> PostSocialSecurityAsync(SocialSecurityRequest request) =>
            await factory.CreateClient().PostAsync("/api/run/optimize-social-security",
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        [Fact]
        public async Task OptimizeSocialSecurity_RefusesEstimatesThatFallWithAge()
        {
            var request = SocialSecurityRequestFor(DefaultRequest());
            request.SocialSecurityAt62 = 5_000;

            using var response = await PostSocialSecurityAsync(request);

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal("Social Security amounts should increase with age: 62 <= 67 <= 70.",
                body.RootElement.GetProperty("errors").GetProperty("socialSecurity")[0].GetString());
        }

        [Fact]
        public async Task OptimizeSocialSecurity_IsTheBestBirthday_At167Markets_AtTheRunnersOwnSpend()
        {
            var request = SocialSecurityRequestFor(DefaultRequest());

            using var response = await PostSocialSecurityAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            string body = await response.Content.ReadAsStringAsync();
            var expected = SocialSecurityOptimizer.BestClaim(request.ToParameters(), request.Curve, request.Withdrawal, 167);
            Assert.Equal(JsonSerializer.Serialize(expected, AppJsonOptions), body);
            using var json = JsonDocument.Parse(body);
            Assert.Equal(167, json.RootElement.GetProperty("paths").GetInt32());
            Assert.Equal(expected.Improves, json.RootElement.GetProperty("improves").GetBoolean());
        }

        [Fact]
        public async Task OptimizeSocialSecurity_KeepsAnAnnuityPurchaseAsIncome()
        {
            var run = DefaultRequest();
            var request = SocialSecurityRequestFor(run);
            request.Annuities = [new AnnuityRequest
            {
                MonthlyAmount = 2_600, Investment = 400_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1)
            }];

            using var response = await PostSocialSecurityAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Single(request.ToParameters().Annuities);
            var expected = SocialSecurityOptimizer.BestClaim(request.ToParameters(), request.Curve, request.Withdrawal, 167);
            Assert.Equal(JsonSerializer.Serialize(expected, AppJsonOptions), await response.Content.ReadAsStringAsync());
            // The annuity's generous income (7.8% a year) makes more markets survive than the same plan without it
            var without = SocialSecurityOptimizer.BestClaim(SocialSecurityRequestFor(run).ToParameters(), request.Curve, request.Withdrawal, 167);
            Assert.True(expected.Best.Survivors >= without.Best.Survivors);
        }

        [Fact]
        public async Task TheStream_IsNeverCompressed()
        {
            using var message = new HttpRequestMessage(HttpMethod.Post, "/api/run/optimize")
            {
                Content = new StringContent(JsonSerializer.Serialize(DefaultRequest(), AppJsonOptions), Encoding.UTF8, "application/json")
            };
            message.Headers.Add("Accept-Encoding", "gzip, br");

            using var response = await factory.CreateClient().SendAsync(message, HttpCompletionOption.ResponseHeadersRead);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Empty(response.Content.Headers.ContentEncoding);
        }
    }
}
