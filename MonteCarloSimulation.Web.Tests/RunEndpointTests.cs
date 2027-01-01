using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/run's asset mix: the Scenario runner sends a stocks/bonds/cash allocation (fractions that must total 1),
    // each class's return and std. dev., and the stock-bond correlation. The server checks them and echoes the mix back.
    public class RunEndpointTests(PlusAppFactory factory) : IClassFixture<PlusAppFactory>
    {
        // The Scenario runner's default inputs (withdrawal annual, mix as fractions)
        private static RunRequest DefaultRequest() => new()
        {
            Years = 40,
            Iterations = 5,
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

        private async Task<HttpResponseMessage> PostAsync(RunRequest request) =>
            await factory.CreateClient().PostAsync("/api/run",
                new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json"));

        private async Task<HttpResponseMessage> PostAcceptingAsync(RunRequest request, string acceptEncoding)
        {
            using var message = new HttpRequestMessage(HttpMethod.Post, "/api/run")
            {
                Content = new StringContent(JsonSerializer.Serialize(request, AppJsonOptions), Encoding.UTF8, "application/json")
            };
            message.Headers.Add("Accept-Encoding", acceptEncoding);
            return await factory.CreateClient().SendAsync(message);
        }

        [Theory]
        [InlineData("gzip")]
        [InlineData("br")]
        public async Task TheResults_AreCompressed_WhenTheBrowserAcceptsIt(string encoding)
        {
            using var response = await PostAcceptingAsync(DefaultRequest(), encoding);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal([encoding], response.Content.Headers.ContentEncoding);
            await using var compressed = await response.Content.ReadAsStreamAsync();
            await using Stream body = encoding == "gzip"
                ? new System.IO.Compression.GZipStream(compressed, System.IO.Compression.CompressionMode.Decompress)
                : new System.IO.Compression.BrotliStream(compressed, System.IO.Compression.CompressionMode.Decompress);
            using var json = await JsonDocument.ParseAsync(body);
            Assert.Equal(5, json.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").GetArrayLength());
        }

        [Fact]
        public async Task TheResults_AreNotCompressed_WithoutAcceptEncoding()
        {
            using var response = await PostAsync(DefaultRequest());

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Empty(response.Content.Headers.ContentEncoding);
        }

        [Fact]
        public async Task OnlyTheRunResults_AreCompressed()
        {
            using var message = new HttpRequestMessage(HttpMethod.Get, "/api/me");
            message.Headers.Add("Accept-Encoding", "gzip, br");

            using var response = await factory.CreateClient().SendAsync(message);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Empty(response.Content.Headers.ContentEncoding);
        }

        private static async Task<JsonElement> ErrorsAsync(HttpResponseMessage response)
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return body.RootElement.GetProperty("errors").Clone();
        }

        [Fact]
        public async Task TheDefaults_Run_AndEchoTheMix()
        {
            using var response = await PostAsync(DefaultRequest());

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var parameters = body.RootElement.GetProperty("parameters");
            var mix = parameters.GetProperty("assetMix");
            Assert.Equal(0.6, mix.GetProperty("stockWeight").GetDouble());
            Assert.Equal(0.1, mix.GetProperty("stockBondCorrelation").GetDouble());
            Assert.Equal(0.065, parameters.GetProperty("mean").GetDouble(), 12);
            Assert.Equal(Math.Sqrt(0.0134146), parameters.GetProperty("stdDev").GetDouble(), 12);
            Assert.Equal("60% stocks / 30% bonds / 10% cash", parameters.GetProperty("scenarioDescription").GetString());
            Assert.Equal(5, body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").GetArrayLength());
        }

        // Omitted (an older page) means single; "married" files jointly. The engine's choice is echoed by name.
        [Theory]
        [InlineData(null, "Single")]
        [InlineData("single", "Single")]
        [InlineData("married", "MarriedJoint")]
        [InlineData("Married", "MarriedJoint")]
        public async Task TheFilingStatus_IsEchoed(string? filingStatus, string expected)
        {
            var request = DefaultRequest();
            request.FilingStatus = filingStatus;

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal(expected, body.RootElement.GetProperty("parameters").GetProperty("filingStatus").GetString());
        }

        [Fact]
        public async Task AnUnknownFilingStatus_IsA400FieldError()
        {
            var request = DefaultRequest();
            request.FilingStatus = "widowed";

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal(FilingStatusInput.Message, errors.GetProperty("filingStatus")[0].GetString());
        }

        [Fact]
        public async Task TheChartBands_StartAtTheStartingBalance_AndStayInOrder()
        {
            using var response = await PostAsync(DefaultRequest());

            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var bands = body.RootElement.GetProperty("output").GetProperty("balanceBands").EnumerateArray().ToList();
            // The retirement date, then the end of each of the 40 years (Jan 1 retirement: whole calendar years)
            Assert.Equal(41, bands.Count);
            Assert.Equal("2027-01-01", bands[0].GetProperty("date").GetString());
            Assert.Equal("2067-01-01", bands[^1].GetProperty("date").GetString());
            Assert.All(new[] { "lower", "middle", "upper" }, key => Assert.Equal(1_420_000, bands[0].GetProperty(key).GetDouble()));
            Assert.All(bands, b => Assert.True(
                b.GetProperty("lower").GetDouble() <= b.GetProperty("middle").GetDouble()
                && b.GetProperty("middle").GetDouble() <= b.GetProperty("upper").GetDouble()));
        }

        // Issue #187: a run that falls short carries on to the end of the plan. Its years still end with the first short
        // year; the rest are its laterYears, and shortYears says which fell short and what each spent.
        [Fact]
        public async Task ARunThatFallsShort_ListsItsLaterYears_AndWhichFellShort()
        {
            var request = DefaultRequest();
            request.Withdrawal = 400_000;
            request.Iterations = 8;
            using var response = await PostAsync(request);

            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var runs = body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray().ToList();
            Assert.All(runs, run =>
            {
                Assert.True(run.GetProperty("failed").GetBoolean());
                var years = run.GetProperty("years").EnumerateArray().ToList();
                var later = run.GetProperty("laterYears").EnumerateArray().ToList();
                var shortYears = run.GetProperty("shortYears").EnumerateArray().ToList();
                int failureYear = run.GetProperty("failureYear").GetInt32();

                Assert.Equal(40, years.Count + later.Count);
                Assert.Equal(failureYear, years[^1].GetProperty("year").GetInt32());
                Assert.Equal(failureYear, shortYears[0].GetProperty("year").GetInt32());
                Assert.Equal(2066, later[^1].GetProperty("calendarYear").GetInt32());
                // The later years are whole years like any other, class returns included
                Assert.All(later, year => Assert.Equal(JsonValueKind.Number, year.GetProperty("stockReturn").ValueKind));
                var all = years.Concat(later).ToList();
                Assert.All(shortYears, entry =>
                {
                    var year = all[entry.GetProperty("year").GetInt32()];
                    Assert.InRange(entry.GetProperty("spent").GetDouble(), 0, year.GetProperty("withdrawal").GetDouble());
                    Assert.Equal(0, year.GetProperty("rothConversionAmount").GetDouble());
                });
                // The run is summed up from its years to the first short one
                Assert.Equal(years[^1].GetProperty("balance").GetDouble(), run.GetProperty("endingBalance").GetDouble());
            });
            // The chart still counts such a run as $0 from its first short year
            var bands = body.RootElement.GetProperty("output").GetProperty("balanceBands").EnumerateArray().ToList();
            Assert.Equal(0, bands[^1].GetProperty("upper").GetDouble());
        }

        [Fact]
        public async Task ARunThatLasts_HasNoLaterYears()
        {
            var request = DefaultRequest();
            request.Withdrawal = 12_000;
            using var response = await PostAsync(request);

            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.All(body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray(), run =>
            {
                Assert.Equal(0, run.GetProperty("laterYears").GetArrayLength());
                Assert.Equal(0, run.GetProperty("shortYears").GetArrayLength());
            });
        }

        [Fact]
        public async Task EveryYear_ReportsItsRequiredMinimumDistribution()
        {
            // Born 1969: RMDs start in 2044, the year of the 75th birthday, at the Uniform Lifetime Table's 24.6
            using var response = await PostAsync(DefaultRequest());

            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var years = body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray()
                .SelectMany(run => run.GetProperty("years").EnumerateArray()).ToList();
            Assert.All(years, year =>
            {
                bool started = year.GetProperty("calendarYear").GetInt32() >= 2044;
                Assert.Equal(started, year.GetProperty("rmdDivisor").ValueKind == JsonValueKind.Number);
                if (!started) Assert.Equal(0, year.GetProperty("requiredMinimumDistribution").GetDouble());
                Assert.True(year.TryGetProperty("rmdSurplusToBrokerage", out _));
            });
            Assert.Contains(years, year => year.GetProperty("calendarYear").GetInt32() == 2044
                && year.GetProperty("rmdDivisor").GetDouble() == 24.6);
        }

        [Fact]
        public async Task AnAllocationThatDoesNotTotal100Percent_IsA400()
        {
            var request = DefaultRequest();
            request.CashAllocation = 0.2;

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("Allocations must total 100%.", errors.GetProperty("stockAllocation")[0].GetString());
        }

        [Fact]
        public async Task OutOfRangeMixValues_AreEach400FieldErrors()
        {
            var request = DefaultRequest();
            request.BondAllocation = -0.1;
            request.CashAllocation = 0.5; // in range, so only bondAllocation is named, not the total
            request.StockReturn = 1.5;
            request.CashStdDev = -0.01;
            request.StockBondCorrelation = 1.2;

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("Allocation must be between 0% and 100%.", errors.GetProperty("bondAllocation")[0].GetString());
            Assert.False(errors.TryGetProperty("stockAllocation", out _));
            Assert.True(errors.TryGetProperty("stockReturn", out _));
            Assert.True(errors.TryGetProperty("cashStdDev", out _));
            Assert.True(errors.TryGetProperty("stockBondCorrelation", out _));
        }

        // Money arriving: at most 3 rows, each checked on its own key
        [Fact]
        public async Task FourMoneyArrivals_AreA400()
        {
            var request = DefaultRequest();
            request.MoneyArrivals = [.. Enumerable.Range(1, 4).Select(i => new MoneyArrivalRequest { Amount = 10_000, Years = i })];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("At most 3 can be entered.", errors.GetProperty("moneyArrivals")[0].GetString());
        }

        [Fact]
        public async Task ABadMoneyArrivalRow_IsA400OnItsOwnKeys()
        {
            var request = DefaultRequest();
            request.MoneyArrivals =
            [
                new MoneyArrivalRequest { Amount = -1, Years = 2 },
                // 40 years from Jan 1, 2027: the last model year is 39
                new MoneyArrivalRequest { Amount = 50_000, Years = 40 },
                new MoneyArrivalRequest { Amount = 50_000, Years = 5, Kind = "roth" }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("Must be non-negative.", errors.GetProperty("moneyArrivals[0].amount")[0].GetString());
            Assert.Equal("Must be between 0 and 39 years after the plan starts.", errors.GetProperty("moneyArrivals[1].years")[0].GetString());
            Assert.Equal("Must be After-tax or Tax Deferred.", errors.GetProperty("moneyArrivals[2].kind")[0].GetString());
            Assert.False(errors.TryGetProperty("moneyArrivals[0].years", out _));
        }

        // A row of $0 is no money, so its year isn't held to the horizon (a Free visitor's locked row)
        [Fact]
        public async Task AZeroRowPastTheHorizon_Runs()
        {
            var request = DefaultRequest();
            request.Years = 5;
            request.MoneyArrivals = [new MoneyArrivalRequest { Amount = 0, Years = 10 }];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        [Fact]
        public async Task MoneyArrivals_AreEchoed_AndLandInTheirYears()
        {
            var request = DefaultRequest();
            request.MoneyArrivals =
            [
                new MoneyArrivalRequest { Amount = 200_000, Years = 3, Kind = "afterTax" },
                new MoneyArrivalRequest { Amount = 300_000, Years = 3, Kind = "taxDeferred" },
                new MoneyArrivalRequest { Amount = 50_000, Years = 6 }
            ];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var echoed = body.RootElement.GetProperty("parameters").GetProperty("moneyArrivals").EnumerateArray().ToList();
            Assert.Equal(3, echoed.Count);
            Assert.Equal(300_000, echoed[1].GetProperty("amount").GetDouble());
            Assert.Equal(3, echoed[1].GetProperty("year").GetInt32());
            Assert.Equal("TaxDeferred", echoed[1].GetProperty("kind").GetString());
            Assert.Equal("AfterTax", echoed[2].GetProperty("kind").GetString());
            // Every run that reaches 2030 (model year 3) records both deposits there
            var runs = body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs").EnumerateArray().ToList();
            foreach (var run in runs)
            {
                foreach (var year in run.GetProperty("years").EnumerateArray())
                {
                    int calendarYear = year.GetProperty("calendarYear").GetInt32();
                    Assert.Equal(calendarYear == 2030 ? 200_000 : calendarYear == 2033 ? 50_000 : 0,
                        year.GetProperty("moneyArrivedAfterTax").GetDouble());
                    Assert.Equal(calendarYear == 2030 ? 300_000 : 0, year.GetProperty("moneyArrivedTaxDeferred").GetDouble());
                    Assert.Equal(JsonValueKind.Array, year.GetProperty("annuityIncomeEach").ValueKind);
                }
            }
        }

        // Annuities: at most 3, each checked on its own key, each paid in the year table
        [Fact]
        public async Task FourAnnuities_AreA400()
        {
            var request = DefaultRequest();
            request.Annuities = [.. Enumerable.Range(0, 4).Select(_ => new AnnuityRequest
            {
                MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1)
            })];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("At most 3 can be entered.", errors.GetProperty("annuities")[0].GetString());
        }

        // Each row is checked on its own: the second's missing purchase date is its own error
        [Fact]
        public async Task ASecondAnnuitysMissingPurchaseDate_IsA400OnThatRow()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2027, 1, 1) },
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "afterTax" }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("The purchase date must be on or after the day your plan starts and before the plan ends.",
                errors.GetProperty("annuities[1].purchaseDate")[0].GetString());
            Assert.False(errors.TryGetProperty("annuities[0].purchaseDate", out _));
        }

        [Fact]
        public async Task TwoAnnuities_ArePaidEachOnItsOwnTerms()
        {
            // A Tax Deferred SPIA and an after-tax DIA, both bought on the plan start date; the DIA pays from 2029
            var diaStart = new DateOnly(2029, 1, 1);
            var bought = new DateOnly(2027, 1, 1);
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = bought },
                new AnnuityRequest { MonthlyAmount = 2_000, Investment = 300_000, Type = "dia", StartDate = diaStart, PaidWith = "afterTax", PurchaseDate = bought }
            ];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var echoed = body.RootElement.GetProperty("parameters").GetProperty("annuities").EnumerateArray().ToList();
            Assert.Equal(2, echoed.Count);
            Assert.Equal(0, echoed[0].GetProperty("basis").GetDouble());
            Assert.Equal(300_000, echoed[1].GetProperty("basis").GetDouble());
            var firstRun = body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs")[0].GetProperty("years")
                .EnumerateArray().ToList();
            // Both bought in full in 2027 (each account holds far more): only the SPIA pays (12 payments); the DIA's first
            // year: both, each level at its entered amount
            Assert.Equal([1, 1], firstRun[0].GetProperty("annuityPurchaseShareEach").EnumerateArray().Select(x => x.GetDouble()));
            var diaYear = firstRun.Single(year => year.GetProperty("calendarYear").GetInt32() == diaStart.Year);
            Assert.Equal([12_000, 0], firstRun[0].GetProperty("annuityIncomeEach").EnumerateArray().Select(x => x.GetDouble()));
            Assert.Equal([12_000, 24_000], diaYear.GetProperty("annuityIncomeEach").EnumerateArray().Select(x => x.GetDouble()));
            Assert.Equal(36_000, diaYear.GetProperty("annuityIncome").GetDouble());
        }

        // Every annuity is a purchase, bought with Tax Deferred or after-tax money on its purchase date (#159)
        private static JsonElement Echoed(JsonDocument body, int index) =>
            body.RootElement.GetProperty("parameters").GetProperty("annuities")[index];

        private static List<JsonElement> FirstRunYears(JsonDocument body) =>
            body.RootElement.GetProperty("output").GetProperty("result").GetProperty("runs")[0].GetProperty("years").EnumerateArray().ToList();

        // Only Tax Deferred and after-tax money buy an annuity: a missing paidWith, the retired "owned", "brokerage" and
        // "roth", and "arrival1"-"arrival3" (money arriving no longer pays) are refused
        [Theory]
        [InlineData(null)]
        [InlineData("owned")]
        [InlineData("brokerage")]
        [InlineData("roth")]
        [InlineData("savings")]
        [InlineData("arrival1")]
        [InlineData("arrival3")]
        public async Task AnythingButTaxDeferredOrAfterTax_IsA400(string? paidWith)
        {
            var request = DefaultRequest();
            request.MoneyArrivals = [new MoneyArrivalRequest { Amount = 1_000_000, Years = 10 }];
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = paidWith, PurchaseDate = new DateOnly(2038, 1, 1) }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("Must be Tax Deferred or After-tax.", errors.GetProperty("annuities[0].paidWith")[0].GetString());
        }

        [Theory]
        [InlineData("taxDeferred", "TaxDeferred", 0)]
        [InlineData("afterTax", "AfterTax", 200_000)]
        [InlineData("AFTERTAX", "AfterTax", 200_000)]
        public async Task APurchase_IsEchoedAndReportedInTheYearTable(string paidWith, string source, double basis)
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = paidWith, PurchaseDate = new DateOnly(2034, 7, 1) }
            ];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var annuity = Echoed(body, 0);
            Assert.Equal("2034-07-01", annuity.GetProperty("firstPayment").GetString());
            Assert.Equal(basis, annuity.GetProperty("basis").GetDouble());
            var purchase = annuity.GetProperty("purchase");
            Assert.Equal("2034-07-01", purchase.GetProperty("date").GetString());
            Assert.Equal(source, purchase.GetProperty("source").GetString());
            Assert.Equal(200_000, purchase.GetProperty("price").GetDouble());
            var years = FirstRunYears(body);
            Assert.All(years, year =>
            {
                Assert.Single(year.GetProperty("annuityPurchasedEach").EnumerateArray());
                Assert.Single(year.GetProperty("annuityPurchaseShareEach").EnumerateArray());
                Assert.Equal(JsonValueKind.Number, year.GetProperty("annuityPurchaseTax").ValueKind);
                Assert.Equal(JsonValueKind.Number, year.GetProperty("annuityPurchaseFromRoth").ValueKind);
            });
            // Nothing is paid before the purchase
            Assert.All(years.Where(year => year.GetProperty("calendarYear").GetInt32() < 2034),
                year => Assert.Equal(0, year.GetProperty("annuityIncome").GetDouble()));
        }

        [Theory]
        [InlineData(2026, 6, 1)]
        [InlineData(2067, 1, 1)]
        public async Task APurchaseDateOutsideThePlan_IsA400(int year, int month, int day)
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", PaidWith = "afterTax", PurchaseDate = new DateOnly(year, month, day) }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("The purchase date must be on or after the day your plan starts and before the plan ends.",
                errors.GetProperty("annuities[0].purchaseDate")[0].GetString());
        }

        [Fact]
        public async Task APlannedPurchaseOfNothing_IsA400()
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 1_000, Investment = 0, Type = "spia", PaidWith = "afterTax", PurchaseDate = new DateOnly(2030, 1, 1) }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("A planned purchase's investment amount must be positive.", errors.GetProperty("annuities[0].investment")[0].GetString());
        }

        // A DIA starts after its purchase, no more than 2 years after it
        [Theory]
        [InlineData(2034, 7, 1, false)]
        [InlineData(2036, 7, 2, false)]
        [InlineData(2036, 7, 1, true)]
        [InlineData(2035, 1, 1, true)]
        public async Task APlannedDiasStart_IsWithinTwoYearsOfItsPurchase(int year, int month, int day, bool valid)
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 1_000, Investment = 200_000, Type = "dia", PaidWith = "taxDeferred",
                    PurchaseDate = new DateOnly(2034, 7, 1), StartDate = new DateOnly(year, month, day)
                }
            ];

            using var response = await PostAsync(request);

            if (valid)
            {
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                Assert.Equal(new DateOnly(year, month, day).ToString("yyyy-MM-dd"), Echoed(body, 0).GetProperty("firstPayment").GetString());
                Assert.Equal("2034-07-01", Echoed(body, 0).GetProperty("purchase").GetProperty("date").GetString());
            }
            else
            {
                var errors = await ErrorsAsync(response);
                Assert.Equal("A planned DIA's payments must start after its purchase date, no more than 2 years after it, and before the plan ends.",
                    errors.GetProperty("annuities[0].startDate")[0].GetString());
            }
        }

        // Money arriving lands in Brokerage in full; an annuity bought with after-tax money the next January 1 takes its
        // price there
        [Fact]
        public async Task AnAfterTaxPurchaseAfterMoneyArrives_TakesItFromBrokerage_TheNextYear()
        {
            var request = DefaultRequest();
            // Spending low enough that every run reaches 2038
            request.Withdrawal = 40_000;
            request.MoneyArrivals = [new MoneyArrivalRequest { Amount = 1_000_000, Years = 10, Kind = "afterTax" }];
            request.Annuities =
            [
                new AnnuityRequest { MonthlyAmount = 2_000, Investment = 400_000, Type = "spia", PaidWith = "afterTax", PurchaseDate = new DateOnly(2038, 1, 1) }
            ];

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var annuity = Echoed(body, 0);
            Assert.Equal("2038-01-01", annuity.GetProperty("firstPayment").GetString());
            Assert.Equal(400_000, annuity.GetProperty("basis").GetDouble());
            var purchase = annuity.GetProperty("purchase");
            Assert.Equal("AfterTax", purchase.GetProperty("source").GetString());
            Assert.False(purchase.TryGetProperty("arrivalIndex", out _));
            // Retiring in 2027, model year 10 is 2037: the money arrives in full then, and the purchase is the next year's
            var years = FirstRunYears(body).ToList();
            var arrivalYear = years.Single(year => year.GetProperty("calendarYear").GetInt32() == 2037);
            Assert.Equal(1_000_000, arrivalYear.GetProperty("moneyArrivedAfterTax").GetDouble());
            Assert.Equal(0, arrivalYear.GetProperty("annuityPurchasedEach")[0].GetDouble());
            var purchaseYear = years.Single(year => year.GetProperty("calendarYear").GetInt32() == 2038);
            Assert.True(purchaseYear.GetProperty("annuityPurchasedEach")[0].GetDouble() > 0);
        }

        // --- No COLA on an annuity bought with Tax Deferred money that starts paying before 59½ (section 72(t)): born
        // 1969-07-07, 59½ on 2029-01-07. A SPIA starts paying on its purchase date, a DIA on its start date. ---

        private const string ColaBefore59 =
            "A COLA annuity bought with Tax Deferred money can't start paying before 59½: payments before 59½ must stay equal. "
            + "Untick the COLA, pay with after-tax money, or have it start paying on or after 2029-01-07.";

        [Theory]
        [InlineData("taxDeferred", "2029-01-06", true, false)]
        [InlineData("taxDeferred", "2027-01-01", true, false)]
        [InlineData("taxDeferred", "2029-01-07", true, true)]  // the 59½ date itself
        [InlineData("taxDeferred", "2027-01-01", false, true)] // level
        [InlineData("afterTax", "2027-01-01", true, true)]     // after-tax money
        public async Task AColaBoughtWithTaxDeferredMoney_BeforeFiftyNineAndAHalf_IsA400(string paidWith, string purchaseDate, bool cola, bool allowed)
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", Cola = cola, PaidWith = paidWith,
                    PurchaseDate = DateOnly.Parse(purchaseDate)
                }
            ];

            using var response = await PostAsync(request);

            if (allowed)
            {
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                return;
            }
            var errors = await ErrorsAsync(response);
            Assert.Equal(ColaBefore59, errors.GetProperty("annuities[0].cola")[0].GetString());
        }

        // A DIA bought before 59½ is judged by its first payment: allowed when it starts paying on or after 59½
        [Theory]
        [InlineData("2029-01-07", true)]
        [InlineData("2029-07-01", true)]
        [InlineData("2029-01-06", false)]
        [InlineData("2028-06-01", false)]
        public async Task ADiaBoughtWithTaxDeferredMoney_WithTheCola_IsJudgedByItsFirstPayment(string startDate, bool allowed)
        {
            var request = DefaultRequest();
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 1_000, Investment = 200_000, Type = "dia", Cola = true, PaidWith = "taxDeferred",
                    PurchaseDate = new DateOnly(2028, 1, 1), StartDate = DateOnly.Parse(startDate)
                }
            ];

            using var response = await PostAsync(request);

            if (allowed)
            {
                Assert.Equal(HttpStatusCode.OK, response.StatusCode);
                return;
            }
            var errors = await ErrorsAsync(response);
            Assert.Equal(ColaBefore59, errors.GetProperty("annuities[0].cola")[0].GetString());
        }

        [Fact]
        public async Task AnInvalidBirthdate_IsItsOwn400_NotAServerError_WithATaxDeferredColaRow()
        {
            var request = DefaultRequest();
            request.Birthdate = new DateOnly(9990, 1, 1);
            request.Annuities =
            [
                new AnnuityRequest
                {
                    MonthlyAmount = 1_000, Investment = 200_000, Type = "spia", Cola = true, PaidWith = "taxDeferred",
                    PurchaseDate = new DateOnly(2027, 1, 1)
                }
            ];

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.True(errors.TryGetProperty("birthdate", out _));
            Assert.False(errors.TryGetProperty("annuities[0].cola", out _));
        }

        // The Balances as of date's range, named as the page names it (#165)
        [Fact]
        public async Task APlanStartBeforeTheFirstTaxYear_IsA400_NamingTheField()
        {
            var request = DefaultRequest();
            request.RetirementDate = new DateOnly(2025, 6, 1);

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal("The Balances as of date must be after your birthdate, no earlier than 2026, and before age 100.",
                errors.GetProperty("retirementDate")[0].GetString());
        }

        // --- Employment (every tier): one W-2 job ---

        public static TheoryData<double, string?, string?, string, string> BadJobs() => new()
        {
            { -1, "2027-01-01", "2030-12-31", "employment.monthlyGross", "Gross monthly pay must be 0 or more." },
            { 8_000, null, "2030-12-31", "employment.startDate", "Enter the job's start date." },
            { 8_000, "2027-01-01", null, "employment.endDate", "Enter your last day of work." },
            { 8_000, "2030-12-31", "2030-12-31", "employment.endDate", "Your last day of work must be after the job's start date." },
            { 8_000, "2020-01-01", "2027-01-01", "employment.endDate", "Your last day of work must be after the Balances as of date." },
            { 8_000, "2067-01-01", "2070-01-01", "employment.startDate", "The job must start before the plan ends." },
        };

        [Theory]
        [MemberData(nameof(BadJobs))]
        public async Task ABadJob_IsA400OnItsKey(double pay, string? start, string? end, string key, string message)
        {
            var request = DefaultRequest();
            request.Employment = new EmploymentRequest
            {
                MonthlyGross = pay,
                StartDate = start is null ? null : DateOnly.Parse(start),
                EndDate = end is null ? null : DateOnly.Parse(end)
            };

            var errors = await ErrorsAsync(await PostAsync(request));

            Assert.Equal(message, errors.GetProperty(key)[0].GetString());
        }

        [Fact]
        public async Task NoPay_IsNoJob_WhateverTheDates()
        {
            var request = DefaultRequest();
            request.Employment = new EmploymentRequest { MonthlyGross = 0, StartDate = new DateOnly(2040, 1, 1), EndDate = new DateOnly(2020, 1, 1) };

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            Assert.Equal(JsonValueKind.Null, body.RootElement.GetProperty("parameters").GetProperty("employment").ValueKind);
            Assert.All(FirstRunYears(body), year => Assert.Equal(0, year.GetProperty("wageIncome").GetDouble()));
        }

        [Fact]
        public async Task AJob_IsEchoed_AndPaidInItsYears()
        {
            var request = DefaultRequest();
            // Paid more than the spending, so the pay's surplus makes the Roth contribution
            request.Withdrawal = 60_000;
            request.Employment = new EmploymentRequest
            {
                MonthlyGross = 10_000, StartDate = new DateOnly(2027, 1, 1), EndDate = new DateOnly(2030, 12, 31)
            };

            using var response = await PostAsync(request);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var job = body.RootElement.GetProperty("parameters").GetProperty("employment");
            Assert.Equal(10_000, job.GetProperty("monthlyGross").GetDouble());
            Assert.Equal("2027-01-01", job.GetProperty("start").GetString());
            Assert.Equal("2030-12-31", job.GetProperty("end").GetString());
            var years = FirstRunYears(body);
            Assert.Equal(12, years[0].GetProperty("wageMonths").GetInt32());
            Assert.Equal(10_000 * 1.025 * 12, years[0].GetProperty("wageIncome").GetDouble(), 6);
            Assert.True(years[0].GetProperty("wageTax").GetDouble() > 0);
            Assert.True(years[0].GetProperty("payrollTax").GetDouble() > 0);
            Assert.Equal(0, years[4].GetProperty("wageIncome").GetDouble());
            // A working year puts money in Roth; the years after don't
            Assert.True(years[0].GetProperty("rothContribution").GetDouble() > 0);
            Assert.Equal(0, years[0].GetProperty("rothContributionFromBrokerage").GetDouble());
            Assert.Equal(0, years[4].GetProperty("rothContribution").GetDouble());
        }
    }
}
