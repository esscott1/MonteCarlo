using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // The Life Phases tab's events on the Scenario Runner's endpoints (#167), as a Plus visitor. OptimalEventsTests covers
    // the Spending Optimizer's, which checks them with the same code, and TierAccessTests the Free refusals.
    public class SpendingEventsTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // Born July 7, 1969, the plan from March 15, 2027 for 38 years: 65 in July 2034
        private static RunRequest Request(params SpendingEventRequest[] events) => new()
        {
            Years = 38,
            Iterations = 5,
            Withdrawal = 7_500 * 12,
            SpendingEvents = [.. events],
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 3, 15),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = 1_000_000,
            InitialBrokerageUnrealizedGain = 300_000,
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

        private static SpendingEventRequest Mortgage(DateOnly? date = null, double change = -500) =>
            new() { Kind = "mortgage", Date = date ?? new DateOnly(2030, 1, 1), MonthlyChange = change, FutureDollars = true };
        private static SpendingEventRequest Medicare(DateOnly? date = null, double premium = 1_400, double costs = 432) =>
            new() { Kind = "medicare", Date = date ?? new DateOnly(2034, 7, 1), Premium = premium, Costs = costs };
        private static SpendingEventRequest Other(string? name = "Travel", double change = 300) =>
            new() { Kind = "other", Name = name, Date = new DateOnly(2030, 1, 1), MonthlyChange = change };
        // Later-life care (#189), as the page adds it: from the 85th birthday, in the dollars of that day
        private static SpendingEventRequest Care(DateOnly? date = null, double change = 1_000) =>
            new() { Kind = "care", Date = date ?? new DateOnly(2054, 7, 7), MonthlyChange = change, FutureDollars = true };

        private JsonSerializerOptions AppJsonOptions => factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;

        private async Task<HttpResponseMessage> PostAsync<T>(string path, T request) =>
            await factory.CreateClient().PostAsync(path,
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        private async Task<JsonElement> RunAsync(RunRequest request)
        {
            using var response = await PostAsync("/api/run", request);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();
        }

        [Fact]
        public void ToEvents_GivesEachItsAnnualChange_MedicaresBeingCostsLessPremium()
        {
            Assert.Equal(
                [
                    new Core.SpendingEvent(new DateOnly(2030, 1, 1), -6_000, true),
                    new Core.SpendingEvent(new DateOnly(2034, 7, 1), -968 * 12, false),
                    new Core.SpendingEvent(new DateOnly(2030, 1, 1), 3_600, false)
                ],
                Request(Mortgage(), Medicare(), Other()).ToParameters().SpendingEvents);
            Assert.Empty(Request().ToParameters().SpendingEvents);
        }

        [Fact]
        public async Task AMortgagePaidOff_TakesExactlyItsDollarsOff_EveryYearAfter()
        {
            static Dictionary<int, double> Spending(JsonElement body) =>
                body.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray()
                    .Select(run => run.GetProperty("years").EnumerateArray().ToList()).MaxBy(years => years.Count)!
                    .ToDictionary(y => y.GetProperty("calendarYear").GetInt32(), y => y.GetProperty("withdrawal").GetDouble());

            var with = Spending(await RunAsync(Request(Mortgage())));
            var without = Spending(await RunAsync(Request()));

            Assert.Equal(without[2029], with[2029], 6);
            foreach (int year in with.Keys.Intersect(without.Keys).Where(y => y is >= 2030 and < 2065))
                Assert.Equal(-6_000, with[year] - without[year], 6);
        }

        [Fact]
        public async Task TheFirstYearBelowZero_IsInTheAnswer_OnlyWhenThereIsOne()
        {
            var below = await RunAsync(Request(Other(change: -20_000)));
            Assert.Equal(2030, below.GetProperty("output").GetProperty("spendingBelowZeroYear").GetInt32());

            var fine = await RunAsync(Request(Mortgage()));
            Assert.False(fine.GetProperty("output").TryGetProperty("spendingBelowZeroYear", out _));
        }

        [Fact]
        public async Task ABadEvent_IsA400_KeyedToItsRow()
        {
            using var response = await PostAsync("/api/run", Request(Mortgage(new DateOnly(2027, 3, 14)), Other("")));

            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var errors = body.RootElement.GetProperty("errors");
            Assert.Equal("The event must fall inside the plan.", errors.GetProperty("spendingEvents[0].date")[0].GetString());
            Assert.Equal("Enter a name of up to 40 characters.", errors.GetProperty("spendingEvents[1].name")[0].GetString());
        }

        [Fact]
        public void Validate_LimitsTheList()
        {
            Assert.Empty(Request([Medicare(), .. Enumerable.Repeat(Mortgage(), 6)]).Validate());
            Assert.Equal("At most 7 events.", Request([.. Enumerable.Repeat(Mortgage(), 8)]).Validate()["spendingEvents"]);
            Assert.Equal("Medicare can start only once.", Request(Medicare(), Medicare()).Validate()["spendingEvents"]);
        }

        [Fact]
        public void LaterLifeCare_IsAnOrdinaryEventToTheEngine_AndAddedOnlyOnce()
        {
            var care = Request(Care()).ToParameters().SpendingEvents;
            Assert.Equal([new Core.SpendingEvent(new DateOnly(2054, 7, 7), 12_000, true)], care);
            // Exactly what an event the visitor names gives the engine for the same date, amount and dollars
            var named = new SpendingEventRequest { Kind = "other", Name = "Care", Date = new DateOnly(2054, 7, 7), MonthlyChange = 1_000, FutureDollars = true };
            Assert.Equal(Request(named).ToParameters().SpendingEvents, care);

            Assert.Empty(Request(Care(), Mortgage(), Medicare()).Validate());
            Assert.Equal("Later-life care can be added only once.", Request(Care(), Care()).Validate()["spendingEvents"]);
            // Its date is checked like a mortgage's: the plan ends on March 15, 2065
            Assert.Empty(Request(Care(new DateOnly(2065, 3, 14))).Validate());
            Assert.Equal("The event must fall inside the plan.", Request(Care(new DateOnly(2065, 3, 15))).Validate()["spendingEvents[0].date"]);
            Assert.Equal("Enter the event's date.", Request(new SpendingEventRequest { Kind = "care", MonthlyChange = 1_000 }).Validate()["spendingEvents[0].date"]);
        }

        [Fact]
        public async Task LaterLifeCare_Runs_AndTwoAreA400()
        {
            await RunAsync(Request(Care(), Mortgage()));

            using var response = await PostAsync("/api/run", Request(Care(), Care()));
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal("Later-life care can be added only once.", body.RootElement.GetProperty("errors").GetProperty("spendingEvents")[0].GetString());
        }

        [Fact]
        public void Validate_ChecksEachField()
        {
            void Refused(SpendingEventRequest? row, string field, string message) =>
                Assert.Equal(message, Request(row!).Validate()[$"spendingEvents[0].{field}"]);

            Refused(null, "kind", "Must be mortgage, medicare, other or care.");
            Refused(new() { Kind = "college", Date = new DateOnly(2030, 1, 1) }, "kind", "Must be mortgage, medicare, other or care.");
            Refused(new() { Kind = "mortgage", MonthlyChange = -500 }, "date", "Enter the event's date.");
            Refused(Mortgage(change: double.NaN), "monthlyChange", "Must be a number.");
            Refused(Medicare(premium: -1), "premium", "Must be non-negative.");
            Refused(Medicare(costs: -1), "costs", "Must be non-negative.");
            foreach (var name in new[] { null, "", "   ", new string('x', 41) }) Refused(Other(name), "name", "Enter a name of up to 40 characters.");
            Assert.Empty(Request(Other(new string('x', 40))).Validate());
            // A change of nothing, and a name on a mortgage, are harmless
            Assert.Empty(Request(Mortgage(change: 0)).Validate());
        }

        [Fact]
        public void Validate_KeepsEventsInsideThePlan()
        {
            Assert.Empty(Request(Mortgage(new DateOnly(2027, 3, 15))).Validate());
            Assert.Empty(Request(Mortgage(new DateOnly(2065, 3, 14))).Validate());
            Assert.Equal("The event must fall inside the plan.", Request(Mortgage(new DateOnly(2065, 3, 15))).Validate()["spendingEvents[0].date"]);

            // Once the plan's own dates are wrong, only they are reported
            var request = Request(Mortgage(new DateOnly(2020, 1, 1)));
            request.Years = 0;
            Assert.DoesNotContain("spendingEvents[0].date", request.Validate().Keys);
        }

        [Fact]
        public void Validate_MedicareStartsInTheMonthSomeoneTurns65_DuringThePlan()
        {
            string? DateError(DateOnly birthdate, DateOnly date, int years = 38)
            {
                var request = Request(Medicare(date));
                request.Birthdate = birthdate;
                request.Years = years;
                return request.Validate().GetValueOrDefault("spendingEvents[0].date");
            }
            var born = new DateOnly(1969, 7, 7);
            Assert.Null(DateError(born, new DateOnly(2034, 7, 1)));
            Assert.Equal("Medicare starts on the first day of the month you turn 65.", DateError(born, new DateOnly(2034, 7, 7)));
            // 65 on March 15, 2027, the plan's first day; a day younger, Medicare's first of the month is before the plan
            Assert.Equal("Medicare has already started on the Balances as of date.", DateError(new DateOnly(1962, 3, 15), new DateOnly(2027, 3, 1)));
            Assert.Null(DateError(new DateOnly(1962, 3, 16), new DateOnly(2027, 3, 1)));
            // A plan over before Medicare starts
            Assert.Equal("The event must fall inside the plan.", DateError(born, new DateOnly(2034, 7, 1), years: 7));
        }

        [Fact]
        public async Task TheOtherRunnerEndpoints_TakeEventsToo()
        {
            using var optimize = await PostAsync("/api/run/optimize", Request(Mortgage(), Medicare()));
            Assert.Equal(HttpStatusCode.OK, optimize.StatusCode);
            var types = (await optimize.Content.ReadAsStringAsync()).Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonDocument.Parse(line).RootElement.GetProperty("type").GetString()).ToList();
            Assert.Contains("result", types);
            Assert.Equal("done", types[^1]);

            var ss = JsonSerializer.Deserialize<SocialSecurityRequest>(JsonSerializer.Serialize(Request(Mortgage()), AppJsonOptions), AppJsonOptions)!;
            (ss.SocialSecurityAt62, ss.SocialSecurityAt67, ss.SocialSecurityAt70) = (1_925, 2_750, 3_410);
            using var answer = await PostAsync("/api/run/optimize-social-security", ss);
            Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        }
    }
}
