using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // The Spending Optimizer's Life Phases events (#167), as a Plus visitor. SpendingEventsTests covers their checks, which
    // are the same code, and TierAccessTests the Free refusal.
    public class OptimalEventsTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Optimal page's defaults (40 years from January 1, 2027), at 167 markets
        private static OptimalRequest Request(params SpendingEventRequest[] events) => new()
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
            SpendingEvents = [.. events]
        };

        private static readonly SpendingEventRequest MortgageEnds =
            new() { Kind = "mortgage", Date = new DateOnly(2036, 5, 1), MonthlyChange = -500, FutureDollars = true };
        private static readonly SpendingEventRequest Medicare =
            new() { Kind = "medicare", Date = new DateOnly(2034, 7, 1), Premium = 1_400, Costs = 432 };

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

        // The stream without events, sent once for both tests that read it (tests in a class run one at a time)
        private static string? withoutEvents;

        private async Task<string> WithoutEventsAsync() => withoutEvents ??= await StreamAsync(Request());

        private static List<JsonElement> Events(string stream) =>
            stream.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(line => JsonDocument.Parse(line).RootElement.Clone()).ToList();

        private static double MidpointSpend(List<JsonElement> events) =>
            events.Single(e => e.GetProperty("type").GetString() == "result")
                .GetProperty("optimum").GetProperty("recommended").GetProperty("spendAtMidpoint").GetDouble();

        [Fact]
        public void ItsEvents_AreCheckedAndReadLikeTheRunners()
        {
            var request = Request(MortgageEnds, Medicare);
            Assert.Empty(request.Validate());
            Assert.Equal([new Core.SpendingEvent(new DateOnly(2036, 5, 1), -6_000, true), new Core.SpendingEvent(new DateOnly(2034, 7, 1), -968 * 12, false)],
                request.ToInputs().Template.SpendingEvents);
            Assert.Empty(Request().ToInputs().Template.SpendingEvents);

            var errors = Request(new SpendingEventRequest { Kind = "other", Date = new DateOnly(2067, 1, 1) }).Validate();
            Assert.Equal("Enter a name of up to 40 characters.", errors["spendingEvents[0].name"]);
            Assert.Equal("The event must fall inside the plan.", errors["spendingEvents[0].date"]);
        }

        [Fact]
        public async Task LowerBillsLater_StreamAResult_ThatStartsHigher()
        {
            var with = Events(await StreamAsync(Request(MortgageEnds, Medicare)));
            var without = Events(await WithoutEventsAsync());

            Assert.Equal(new[] { "start", "progress" }, with.Take(2).Select(e => e.GetProperty("type").GetString()));
            Assert.Equal("done", with[^1].GetProperty("type").GetString());
            Assert.True(MidpointSpend(with) > MidpointSpend(without),
                $"with {MidpointSpend(with)}, without {MidpointSpend(without)}");
        }

        [Fact]
        public async Task NoEvents_StreamTheSameBytes_AsARequestWithoutTheField()
        {
            var request = Request();
            using var omitted = new StringContent(
                JsonSerializer.Serialize(request, AppJsonOptions).Replace(",\"spendingEvents\":[]", ""), Encoding.UTF8, "application/json");
            using var response = await factory.CreateClient().PostAsync("/api/optimal", omitted);

            Assert.Equal(await WithoutEventsAsync(), await response.Content.ReadAsStringAsync());
        }
    }
}
