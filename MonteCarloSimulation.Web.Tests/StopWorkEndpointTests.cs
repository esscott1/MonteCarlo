using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/run/stop-work and /api/run/stop-work/one-more-year (specs/025-stop-work-solver/contracts/stop-work-api.md):
    // the solver's answers as JSON, agreeing with POST /api/run/optimize on the same inputs, and what each refuses.
    public class StopWorkEndpointTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        private const string Solve = "/api/run/stop-work", OneMoreYear = "/api/run/stop-work/one-more-year";

        // The Scenario runner's default household on a shorter plan, with a job and no end date for it
        private JsonObject Body(params (string Field, JsonNode? Value)[] fields)
        {
            var request = new RunRequest
            {
                Years = 12,
                Iterations = 20,
                Withdrawal = 96_000,
                Birthdate = new DateOnly(1969, 7, 7),
                RetirementDate = new DateOnly(2027, 1, 1),
                InitialTaxableBalance = 1_000_000,
                InitialRothBasis = 15_000,
                InitialRothUnrealizedGain = 5_000,
                InitialBrokerageBasis = 100_000,
                InitialBrokerageUnrealizedGain = 300_000,
                SocialSecurityStartDate = new DateOnly(2031, 7, 7),
                SocialSecurityMonthlyAmount = 2_750,
                AnnualStandardDeduction = 16_000,
                EnableRothConversions = true,
                StockAllocation = 0.6, BondAllocation = 0.3, CashAllocation = 0.1,
                StockReturn = 0.08, StockStdDev = 0.19,
                BondReturn = 0.045, BondStdDev = 0.04,
                CashReturn = 0.035, CashStdDev = 0.01,
                StockBondCorrelation = 0.1,
                Employment = new EmploymentRequest { MonthlyGross = 10_000, StartDate = new DateOnly(2027, 1, 1) }
            };
            var body = JsonSerializer.SerializeToNode(request, factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions)!.AsObject();
            foreach (var (field, value) in fields) body[field] = value;
            return body;
        }

        private static JsonObject Job(double monthlyGross, string? start = "2027-01-01", string? end = null) =>
            new() { ["monthlyGross"] = monthlyGross, ["startDate"] = start, ["endDate"] = end };

        private static async Task<(HttpStatusCode Status, string Body)> PostAsync(WebApplicationFactory<Program> app, string path, JsonObject body)
        {
            using var client = app.CreateClient();
            client.Timeout = TimeSpan.FromMinutes(10);
            using var response = await client.PostAsync(path, new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json"));
            return (response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private async Task<JsonElement> AnswerAsync(string path, JsonObject body)
        {
            var (status, text) = await PostAsync(factory, path, body);
            Assert.True(status == HttpStatusCode.OK, text);
            return JsonDocument.Parse(text).RootElement;
        }

        // What the Scenario runner's Optimize recommends with the job ending on `lastDay`
        private async Task<JsonElement> OptimizeAsync(string lastDay, int years = 12)
        {
            string stream = (await PostAsync(factory, "/api/run/optimize", Body(("years", years), ("employment", Job(10_000, end: lastDay))))).Body;
            return stream.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => JsonDocument.Parse(line).RootElement)
                .Single(e => e.GetProperty("type").GetString() == "result").GetProperty("optimum");
        }

        private static double Monthly(JsonElement optimum) =>
            Math.Floor(optimum.GetProperty("recommended").GetProperty("spendAtMidpoint").GetDouble() / 12 + 0.5);

        private static readonly string[] AnswerFields =
        [
            "outcome", "monthlySpend", "survivalTarget", "workYears", "lastDayWorked", "ageThen", "survival", "socialSecurity",
            "annuities", "replacedPlannedAnnuities", "planEnd", "best", "notModeled"
        ];

        [Fact]
        public async Task Years_AnswersWithEveryField_AndAgreesWithOptimize()
        {
            // Long enough a plan that Optimize buys an annuity
            var optimum = await OptimizeAsync("2029-12-31", years: 25);
            double spend = Monthly(optimum);

            var answer = await AnswerAsync(Solve, Body(("years", 25), ("monthlySpend", spend)));

            Assert.Equal(AnswerFields, answer.EnumerateObject().Select(p => p.Name));
            Assert.Equal("years", answer.GetProperty("outcome").GetString());
            Assert.Equal(spend, answer.GetProperty("monthlySpend").GetDouble());
            Assert.Equal(82.5, answer.GetProperty("survivalTarget").GetDouble());
            Assert.Equal(3, answer.GetProperty("workYears").GetInt32());
            Assert.Equal("2029-12-31", answer.GetProperty("lastDayWorked").GetString());
            Assert.Equal(60, answer.GetProperty("ageThen").GetInt32());
            Assert.InRange(answer.GetProperty("survival").GetDouble(), 0.825, 1);
            var recommended = optimum.GetProperty("recommended");
            var claim = answer.GetProperty("socialSecurity");
            Assert.Equal(["age", "startDate", "monthlyAmount"], claim.EnumerateObject().Select(p => p.Name));
            Assert.Equal(recommended.GetProperty("age").GetInt32(), claim.GetProperty("age").GetInt32());
            Assert.Equal(recommended.GetProperty("startDate").GetString(), claim.GetProperty("startDate").GetString());
            Assert.Equal(recommended.GetProperty("monthlyBenefit").GetDouble(), claim.GetProperty("monthlyAmount").GetDouble());
            var annuity = Assert.Single(answer.GetProperty("annuities").EnumerateArray());
            var bought = optimum.GetProperty("purchase");
            Assert.Equal(["purchaseDate", "amount", "monthlyPayment", "cola", "funding", "rateAsOf"], annuity.EnumerateObject().Select(p => p.Name));
            Assert.Equal("2027-01-01", annuity.GetProperty("purchaseDate").GetString());
            Assert.Equal(bought.GetProperty("amount").GetDouble(), annuity.GetProperty("amount").GetDouble());
            Assert.Equal(bought.GetProperty("monthlyPayment").GetDouble(), annuity.GetProperty("monthlyPayment").GetDouble());
            Assert.Equal(bought.GetProperty("annualIncrease").GetDouble() > 0, annuity.GetProperty("cola").GetBoolean());
            Assert.Contains(annuity.GetProperty("funding").GetString(), new[] { "taxDeferred", "afterTax" });
            Assert.Equal(bought.GetProperty("rateAsOf").GetString(), annuity.GetProperty("rateAsOf").GetString());
            Assert.Empty(answer.GetProperty("replacedPlannedAnnuities").EnumerateArray());
            Assert.Equal("""{"date":"2052-01-01","age":82}""", answer.GetProperty("planEnd").GetRawText());
            Assert.Equal(JsonValueKind.Null, answer.GetProperty("best").ValueKind);
            Assert.Equal("""["401k","stateTax","preMedicareHealthcare"]""", answer.GetProperty("notModeled").GetRawText());

            // A year less isn't enough
            Assert.True(Monthly(await OptimizeAsync("2028-12-31", years: 25)) < spend);
        }

        private static void AssertNoPlan(JsonElement answer)
        {
            foreach (string field in new[] { "workYears", "lastDayWorked", "ageThen", "survival", "socialSecurity" })
                Assert.Equal(JsonValueKind.Null, answer.GetProperty(field).ValueKind);
            foreach (string field in new[] { "annuities", "replacedPlannedAnnuities" }) Assert.Empty(answer.GetProperty(field).EnumerateArray());
            Assert.Equal(69, answer.GetProperty("planEnd").GetProperty("age").GetInt32());
            Assert.Equal(3, answer.GetProperty("notModeled").GetArrayLength());
        }

        [Fact]
        public async Task StopNow_HasNoLastDayWorked()
        {
            var answer = await AnswerAsync(Solve, Body(("monthlySpend", 3_000)));

            Assert.Equal("stopNow", answer.GetProperty("outcome").GetString());
            Assert.Equal(0, answer.GetProperty("workYears").GetInt32());
            Assert.Equal(JsonValueKind.Null, answer.GetProperty("lastDayWorked").ValueKind);
            Assert.Equal(57, answer.GetProperty("ageThen").GetInt32());
        }

        [Fact]
        public async Task NotReachable_HasOnlyTheBestSurvival()
        {
            var answer = await AnswerAsync(Solve, Body(("monthlySpend", 24_000)));

            Assert.Equal("notReachable", answer.GetProperty("outcome").GetString());
            AssertNoPlan(answer);
            Assert.Equal(["survival", "workYears"], answer.GetProperty("best").EnumerateObject().Select(p => p.Name));
        }

        [Fact]
        public async Task NoJob_HasNoFigures()
        {
            foreach (var job in new[] { null, Job(0, start: null) })
            {
                var answer = await AnswerAsync(Solve, Body(("monthlySpend", 24_000), ("employment", job)));

                Assert.Equal("noJob", answer.GetProperty("outcome").GetString());
                AssertNoPlan(answer);
                Assert.Equal(JsonValueKind.Null, answer.GetProperty("best").ValueKind);
            }
        }

        [Fact]
        public async Task TheTargetUsedIsEchoed_ADecimalOneIncluded()
        {
            var answer = await AnswerAsync(Solve, Body(("monthlySpend", 3_000), ("survivalTarget", 90.5)));

            Assert.Equal(90.5, answer.GetProperty("survivalTarget").GetDouble());
            Assert.True(answer.GetProperty("survival").GetDouble() >= 0.905);
        }

        [Fact]
        public async Task OneMoreYear_IsOptimizesMonthlySpendForBoth()
        {
            double three = Monthly(await OptimizeAsync("2029-12-31")), four = Monthly(await OptimizeAsync("2030-12-31"));

            var answer = await AnswerAsync(OneMoreYear, Body(("workYears", 3)));

            Assert.Equal(["outcome", "survivalTarget", "workYears", "monthlySpend", "monthlySpendOneMoreYear", "difference", "notModeled"],
                answer.EnumerateObject().Select(p => p.Name));
            Assert.Equal("compared", answer.GetProperty("outcome").GetString());
            Assert.Equal(82.5, answer.GetProperty("survivalTarget").GetDouble());
            Assert.Equal(3, answer.GetProperty("workYears").GetInt32());
            Assert.Equal(three, answer.GetProperty("monthlySpend").GetDouble());
            Assert.Equal(four, answer.GetProperty("monthlySpendOneMoreYear").GetDouble());
            Assert.Equal(four - three, answer.GetProperty("difference").GetDouble());
            Assert.Equal(3, answer.GetProperty("notModeled").GetArrayLength());
        }

        [Fact]
        public async Task OneMoreYear_AtTheHorizon_OrWithoutAJob_HasNoSecondFigure()
        {
            var atHorizon = await AnswerAsync(OneMoreYear, Body(("workYears", 12)));
            Assert.Equal("noLongerFits", atHorizon.GetProperty("outcome").GetString());
            Assert.Equal(JsonValueKind.Number, atHorizon.GetProperty("monthlySpend").ValueKind);

            var noJob = await AnswerAsync(OneMoreYear, Body(("workYears", 12), ("employment", null)));
            Assert.Equal("noJob", noJob.GetProperty("outcome").GetString());
            Assert.Equal(JsonValueKind.Null, noJob.GetProperty("monthlySpend").ValueKind);

            foreach (var answer in new[] { atHorizon, noJob })
            {
                Assert.Equal(JsonValueKind.Null, answer.GetProperty("monthlySpendOneMoreYear").ValueKind);
                Assert.Equal(JsonValueKind.Null, answer.GetProperty("difference").ValueKind);
            }
        }

        // --- Refusals ---

        private static void AssertError(string body, string key, string message) =>
            Assert.Equal(message, JsonDocument.Parse(body).RootElement.GetProperty("errors").GetProperty(key)[0].GetString());

        private const string SpendMessage = "Monthly spend must be greater than 0.", TargetMessage = "Survival target must be from 50 to 99.",
            YearsMessage = "Work years must be from 0 to the plan's horizon.";

        [Theory]
        [InlineData(Solve, "monthlySpend", null, SpendMessage)]
        [InlineData(Solve, "monthlySpend", 0.0, SpendMessage)]
        [InlineData(Solve, "monthlySpend", -5.0, SpendMessage)]
        [InlineData(Solve, "survivalTarget", 49.0, TargetMessage)]
        [InlineData(Solve, "survivalTarget", 100.0, TargetMessage)]
        [InlineData(OneMoreYear, "survivalTarget", 49.0, TargetMessage)]
        [InlineData(OneMoreYear, "workYears", null, YearsMessage)]
        [InlineData(OneMoreYear, "workYears", -1.0, YearsMessage)]
        [InlineData(OneMoreYear, "workYears", 13.0, YearsMessage)]
        public async Task AnInvalidQuestion_IsA400OnItsField(string path, string field, double? value, string message)
        {
            var request = path == Solve ? Body(("monthlySpend", 9_000)) : Body(("workYears", 3));
            request.Remove(field);
            if (value is { } number) request[field] = field == "workYears" ? (int)number : number;

            var (status, body) = await PostAsync(factory, path, request);

            Assert.Equal(HttpStatusCode.BadRequest, status);
            AssertError(body, field, message);
        }

        [Fact]
        public async Task TheRunnersOwnChecksApply()
        {
            var (status, body) = await PostAsync(factory, Solve,
                Body(("monthlySpend", 9_000), ("initialTaxableBalance", -1), ("employment", Job(10_000, start: "2039-01-01"))));

            Assert.Equal(HttpStatusCode.BadRequest, status);
            AssertError(body, "employment.startDate", "The job must start before the plan ends.");
            AssertError(body, "initialTaxableBalance", "Initial taxable balance must be non-negative.");
        }

        [Theory]
        [InlineData(Solve, "monthlySpend")]
        [InlineData(OneMoreYear, "workYears")]
        public async Task AFreeVisitor_IsRefused_WithEveryLockedInput(string path, string field)
        {
            using var free = factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddSingleton<IEntitlements>(new FixedEntitlements(Tier.Free))));
            var request = Body((field, 3),
                ("stockReturn", 0.09),
                ("annualStandardDeduction", 20_000),
                ("moneyArrivals", new JsonArray(new JsonObject { ["amount"] = 1_000, ["years"] = 2 })),
                ("spendingEvents", new JsonArray(new JsonObject { ["kind"] = "mortgage", ["date"] = "2030-01-01", ["monthlyChange"] = -500 })),
                ("annuities", new JsonArray(new JsonObject
                {
                    ["monthlyAmount"] = 1_000, ["investment"] = 200_000, ["type"] = "spia", ["cola"] = true, ["paidWith"] = "afterTax", ["purchaseDate"] = "2028-01-01"
                })));

            var (status, body) = await PostAsync(free, path, request);

            Assert.Equal(HttpStatusCode.Forbidden, status);
            AssertError(body, field, "The stop-work date solver is a Plus feature.");
            var errors = JsonDocument.Parse(body).RootElement.GetProperty("errors");
            foreach (string key in new[] { "enableRothConversions", "stockReturn", "annualStandardDeduction", "moneyArrivals[0].amount", "spendingEvents[0]", "annuities", "annuities[0].cola" })
                Assert.True(errors.TryGetProperty(key, out _), key);
        }
    }
}
