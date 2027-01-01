using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // The Optimal page's Graduated Withdrawals tab (#156), as a Plus visitor: each row is a signed change to the spending
    // from its year, building on the ones before, and the spend found is the starting amount. TierAccessTests covers the
    // Free refusal.
    public class OptimalGraduatedTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Optimal page's defaults (40 years from January 1, 2027: whole years, so the last model year is 39), at 167 markets
        private static OptimalRequest Request(params WithdrawalChangeRequest[] rows) => new()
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
            ConsiderAnnuities = false,
            Paths = 167,
            StockAllocation = 0.6,
            BondAllocation = 0.3,
            CashAllocation = 0.1,
            StockReturn = 0.08,
            StockStdDev = 0.19,
            BondReturn = 0.045,
            BondStdDev = 0.04,
            CashReturn = 0.035,
            CashStdDev = 0.01,
            StockBondCorrelation = 0.1,
            WithdrawalChanges = [.. rows]
        };

        private static WithdrawalChangeRequest Row(int year, double monthly) => new() { Year = year, Amount = monthly * 12 };

        private JsonSerializerOptions AppJsonOptions => factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;

        private async Task<HttpResponseMessage> PostAsync(OptimalRequest request) =>
            await factory.CreateClient().PostAsync("/api/optimal",
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        private async Task<string> StreamAsync(OptimalRequest request)
        {
            using var response = await PostAsync(request);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return await response.Content.ReadAsStringAsync();
        }

        // The stream without changes, sent once for both tests that read it (tests in a class run one at a time)
        private static string? withoutChanges;

        private async Task<string> WithoutChangesAsync() => withoutChanges ??= await StreamAsync(Request());

        private static List<JsonElement> Events(string stream) =>
            stream.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => JsonDocument.Parse(line).RootElement.Clone()).ToList();

        private static double MidpointSpend(List<JsonElement> events) =>
            events.Single(e => e.GetProperty("type").GetString() == "result")
                .GetProperty("optimum").GetProperty("recommended").GetProperty("spendAtMidpoint").GetDouble();

        [Fact]
        public void Validate_AcceptsChangesPlusOrMinus()
        {
            Assert.Empty(Request(Row(8, -1_000), Row(18, -1_000), Row(23, 1_500)).Validate());
        }

        [Fact]
        public void Validate_ChecksTheCountAndTheYears_LikeTheRunners()
        {
            var six = Request(Row(1, -1), Row(2, -1), Row(3, -1), Row(4, -1), Row(5, -1), Row(6, -1)).Validate();
            Assert.Equal("At most 5 life phases.", six["withdrawalChanges"]);

            var errors = Request(Row(0, -1_000), Row(40, -1_000), Row(10, -500), Row(10, 200)).Validate();
            Assert.Equal("Must be between 1 and 39 years after the plan starts.", errors["withdrawalChanges[0].year"]);
            Assert.Equal("Must be between 1 and 39 years after the plan starts.", errors["withdrawalChanges[1].year"]);
            Assert.Equal("Each year can start only one life phase.", errors["withdrawalChanges[2].year"]);
            Assert.Equal("Each year can start only one life phase.", errors["withdrawalChanges[3].year"]);
            Assert.DoesNotContain(errors.Keys, key => key.EndsWith(".amount"));
        }

        [Fact]
        public void TheRunnersRows_StillMayNotBeNegative()
        {
            var request = new RunRequest
            {
                Years = 30, Iterations = 1, Withdrawal = 90_000,
                Birthdate = new DateOnly(1969, 7, 7), RetirementDate = new DateOnly(2027, 1, 1),
                SocialSecurityStartDate = new DateOnly(2036, 7, 7),
                StockAllocation = 0.6, BondAllocation = 0.3, CashAllocation = 0.1,
                WithdrawalChanges = [Row(10, -100)]
            };
            Assert.Equal("Must be non-negative.", request.Validate()["withdrawalChanges[0].amount"]);
        }

        [Fact]
        public void ToInputs_PutsTheChangesOnTheTemplate_AsRunningOffsets()
        {
            var template = Request(Row(18, -1_000), Row(8, -1_000)).ToInputs().Template;
            Assert.Equal([new Core.WithdrawalChange(8, -12_000), new Core.WithdrawalChange(18, -24_000)], template.WithdrawalChanges);

            Assert.Empty(Request().ToInputs().Template.WithdrawalChanges);
        }

        [Fact]
        public async Task SavingsLater_StreamAResult_ThatStartsNoLower()
        {
            var with = Events(await StreamAsync(Request(Row(8, -1_000), Row(18, -1_000))));
            var without = Events(await WithoutChangesAsync());

            Assert.Equal(new[] { "start", "progress" }, with.Take(2).Select(e => e.GetProperty("type").GetString()));
            Assert.Equal("done", with[^1].GetProperty("type").GetString());
            Assert.True(MidpointSpend(with) >= MidpointSpend(without) - 100,
                $"with {MidpointSpend(with)}, without {MidpointSpend(without)}");
        }

        [Fact]
        public async Task NoChanges_StreamTheSameBytes_AsARequestWithoutTheField()
        {
            var request = Request();
            using var omitted = new StringContent(
                JsonSerializer.Serialize(request, AppJsonOptions).Replace(",\"withdrawalChanges\":[]", ""), Encoding.UTF8, "application/json");
            using var response = await factory.CreateClient().PostAsync("/api/optimal", omitted);

            Assert.Equal(await WithoutChangesAsync(), await response.Content.ReadAsStringAsync());
        }
    }
}
