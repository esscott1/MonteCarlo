using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // The Scenario runner's Graduated Withdrawals tab (#146), as a Plus visitor: rows replace the withdrawal from their
    // year, checked like the money-arriving rows. TierAccessTests covers the Free refusals.
    public class GraduatedWithdrawalsTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Scenario runner's defaults, starting July 1, 2026 (year 15 is 2041)
        private static RunRequest Request(params WithdrawalChangeRequest[] rows) => new()
        {
            Years = 35,
            Iterations = 5,
            Withdrawal = 7_500 * 12,
            WithdrawalChanges = [.. rows],
            Birthdate = new DateOnly(1964, 4, 20),
            RetirementDate = new DateOnly(2026, 7, 1),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 15_000,
            InitialRothUnrealizedGain = 5_000,
            InitialBrokerageBasis = 100_000,
            InitialBrokerageUnrealizedGain = 300_000,
            SocialSecurityStartDate = new DateOnly(2031, 4, 20),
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

        private static WithdrawalChangeRequest Row(int year, double monthly) => new() { Year = year, Amount = monthly * 12 };

        private JsonSerializerOptions AppJsonOptions => factory.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;

        private async Task<HttpResponseMessage> PostAsync<T>(string path, T request) =>
            await factory.CreateClient().PostAsync(path,
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        private static async Task<JsonElement> ErrorsAsync(HttpResponseMessage response)
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return body.RootElement.GetProperty("errors").Clone();
        }

        [Fact]
        public async Task ARow_ReplacesTheWithdrawalFromItsYear_AndIsEchoed()
        {
            using var response = await PostAsync("/api/run", Request(Row(15, 6_500)));

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var echoed = body.RootElement.GetProperty("parameters").GetProperty("withdrawalChanges");
            Assert.Equal(1, echoed.GetArrayLength());
            Assert.Equal(15, echoed[0].GetProperty("year").GetInt32());
            Assert.Equal(78_000, echoed[0].GetProperty("amount").GetDouble());

            // A whole year before and after the change: the planned amount over the year's inflation (years 14 and 15 are
            // 2040 and 2041, both whole years)
            foreach (var run in body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray())
            {
                var years = run.GetProperty("years").EnumerateArray().ToList();
                if (years.Count <= 15) continue;
                Assert.Equal(2041, years[15].GetProperty("calendarYear").GetInt32());
                double before = years[14].GetProperty("withdrawal").GetDouble(), after = years[15].GetProperty("withdrawal").GetDouble();
                Assert.Equal(6_500.0 / 7_500 * 1.025, after / before, 9);
            }
        }

        [Fact]
        public async Task RowsOutOfOrder_ApplyInTheirOwnYears()
        {
            using var response = await PostAsync("/api/run", Request(Row(20, 6_500), Row(5, 8_000)));

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var echoed = body.RootElement.GetProperty("parameters").GetProperty("withdrawalChanges");
            Assert.Equal(5, echoed[0].GetProperty("year").GetInt32());
            Assert.Equal(20, echoed[1].GetProperty("year").GetInt32());
        }

        [Fact]
        public async Task WithoutRows_TheParametersEchoNone()
        {
            using var response = await PostAsync("/api/run", Request());

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal(0, body.RootElement.GetProperty("parameters").GetProperty("withdrawalChanges").GetArrayLength());
        }

        [Fact]
        public async Task SixRows_AreA400()
        {
            var errors = await ErrorsAsync(await PostAsync("/api/run",
                Request(Row(1, 1), Row(2, 1), Row(3, 1), Row(4, 1), Row(5, 1), Row(6, 1))));
            Assert.Equal("At most 5 withdrawal changes.", errors.GetProperty("withdrawalChanges")[0].GetString());
        }

        [Fact]
        public async Task BadRows_AreA400_KeyedToTheRow()
        {
            // Year 0 is the Monthly Withdrawal's; the horizon's last model year is 35 (2061), so 36 is past it
            var errors = await ErrorsAsync(await PostAsync("/api/run", Request(Row(0, 5_000), Row(36, 5_000), Row(10, -1))));

            Assert.Equal("Must be between 1 and 35 years after the plan starts.", errors.GetProperty("withdrawalChanges[0].year")[0].GetString());
            Assert.Equal("Must be between 1 and 35 years after the plan starts.", errors.GetProperty("withdrawalChanges[1].year")[0].GetString());
            Assert.Equal("Must be non-negative.", errors.GetProperty("withdrawalChanges[2].amount")[0].GetString());
            Assert.False(errors.TryGetProperty("withdrawalChanges[2].year", out _));
        }

        [Fact]
        public async Task ARepeatedYear_IsA400_OnEachRow()
        {
            var errors = await ErrorsAsync(await PostAsync("/api/run", Request(Row(10, 6_000), Row(4, 8_000), Row(10, 5_000))));

            Assert.Equal("Each year can have only one withdrawal change.", errors.GetProperty("withdrawalChanges[0].year")[0].GetString());
            Assert.Equal("Each year can have only one withdrawal change.", errors.GetProperty("withdrawalChanges[2].year")[0].GetString());
            Assert.False(errors.TryGetProperty("withdrawalChanges[1].year", out _));
        }

        [Fact]
        public async Task Optimize_WithRows_Streams()
        {
            using var response = await PostAsync("/api/run/optimize", Request(Row(5, 8_000), Row(20, 6_500)));

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var types = (await response.Content.ReadAsStringAsync())
                .Split('\n', StringSplitOptions.RemoveEmptyEntries)
                .Select(line => JsonDocument.Parse(line).RootElement.GetProperty("type").GetString())
                .ToList();
            Assert.Equal("start", types[0]);
            Assert.Contains("progress", types);
            Assert.Contains("result", types);
            Assert.Equal("done", types[^1]);
        }

        [Fact]
        public async Task OptimizeSocialSecurity_WithRows_Answers()
        {
            var request = Request(Row(15, 6_500));
            var ss = JsonSerializer.Deserialize<SocialSecurityRequest>(JsonSerializer.Serialize(request, AppJsonOptions), AppJsonOptions)!;
            ss.SocialSecurityAt62 = 1_925;
            ss.SocialSecurityAt67 = 2_750;
            ss.SocialSecurityAt70 = 3_410;

            using var response = await PostAsync("/api/run/optimize-social-security", ss);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
    }
}
