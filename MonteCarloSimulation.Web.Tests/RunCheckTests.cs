using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/run/check (#190, specs/036-play-the-game/contracts/run-check.md): what POST /api/run would say about a
    // plan, without running it. Each body here goes to both, and the status and the errors must be the same; a plan
    // /api/run accepts is a 204 with nothing in it.
    public class RunCheckTests
    {
        private static WebApplicationFactory<Program> App(Tier tier, int? perHour = null) =>
            new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("SiteFlags:Path", TempSiteFlags.NewPath());
                if (perHour is int limit) builder.UseSetting("RunCheck:PerHour", limit.ToString());
                TestSpiaRates.Use(builder);
                builder.ConfigureTestServices(services => services.AddSingleton<IEntitlements>(new FixedEntitlements(tier)));
            });

        // The Scenario runner's defaults with a Free visitor's values for the locked inputs (as TierAccessTests')
        private static RunRequest Plan() => new()
        {
            Years = 30,
            Iterations = 3,
            Withdrawal = 60_000,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 1_000_000,
            InitialRothBasis = 20_000,
            InitialRothUnrealizedGain = 0,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 200_000,
            MoneyArrivals = [new MoneyArrivalRequest { Amount = 0, Years = 10 }],
            SocialSecurityStartDate = new DateOnly(2031, 7, 7),
            SocialSecurityMonthlyAmount = 2_750,
            AnnualStandardDeduction = 16_000,
            EnableRothConversions = false,
            StockAllocation = 0.5,
            BondAllocation = 0.4,
            CashAllocation = 0.1,
            StockReturn = 0.08,
            StockStdDev = 0.19,
            BondReturn = 0.045,
            BondStdDev = 0.04,
            CashReturn = 0.035,
            CashStdDev = 0.01,
            StockBondCorrelation = 0.1
        };

        private static RunRequest With(Action<RunRequest> change)
        {
            var plan = Plan();
            change(plan);
            return plan;
        }

        private static AnnuityRequest Annuity(bool cola = false, string paidWith = "afterTax") => new()
        {
            MonthlyAmount = 1_200, Investment = 200_000, Type = "spia", Cola = cola, PaidWith = paidWith, PurchaseDate = new DateOnly(2027, 6, 1)
        };

        private static SpendingEventRequest Event() => new()
        {
            Kind = "other", Name = "Travel", Date = new DateOnly(2030, 1, 1), MonthlyChange = 500, FutureDollars = false
        };

        // Bodies /api/run refuses with a 400: one wrong field each, and two at once
        public static TheoryData<string> Invalid => new()
        {
            "years", "iterations", "allocation", "socialSecurityEarly", "birthdateAfterStart", "arrivalPastThePlan", "annuityPurchaseBeforeStart",
            "eventBeforeStart", "jobWithoutAnEnd", "two",
        };

        private static RunRequest InvalidPlan(string name) => name switch
        {
            "years" => With(p => p.Years = 0),
            "iterations" => With(p => p.Iterations = 0),
            "allocation" => With(p => p.StockAllocation = 0.4),
            "socialSecurityEarly" => With(p => p.SocialSecurityStartDate = new DateOnly(2030, 1, 1)),
            "birthdateAfterStart" => With(p => p.Birthdate = new DateOnly(2028, 1, 1)),
            "arrivalPastThePlan" => With(p => p.MoneyArrivals = [new MoneyArrivalRequest { Amount = 50_000, Years = 45 }]),
            "annuityPurchaseBeforeStart" => With(p => { var a = Annuity(); a.PurchaseDate = new DateOnly(2026, 6, 1); p.Annuities = [a]; }),
            "eventBeforeStart" => With(p => { var e = Event(); e.Date = new DateOnly(2026, 1, 1); p.SpendingEvents = [e]; }),
            "jobWithoutAnEnd" => With(p => p.Employment = new EmploymentRequest { MonthlyGross = 9_000, StartDate = new DateOnly(2027, 1, 1) }),
            "two" => With(p => { p.Years = 0; p.StockAllocation = 0.4; }),
            _ => throw new ArgumentOutOfRangeException(nameof(name)),
        };

        // Bodies that are valid but hold inputs a Free visitor's tier can't change: a 403 for Free
        public static TheoryData<string> Locked => new()
        {
            "conversions", "moneyArriving", "standardDeduction", "returns", "annuity", "event", "several",
        };

        private static RunRequest LockedPlan(string name) => name switch
        {
            "conversions" => With(p => p.EnableRothConversions = true),
            "moneyArriving" => With(p => p.MoneyArrivals = [new MoneyArrivalRequest { Amount = 250_000, Years = 5 }]),
            "standardDeduction" => With(p => p.AnnualStandardDeduction = 20_000),
            "returns" => With(p => p.StockReturn = 0.1),
            "annuity" => With(p => p.Annuities = [Annuity()]),
            "event" => With(p => p.SpendingEvents = [Event()]),
            "several" => With(p => { p.EnableRothConversions = true; p.Annuities = [Annuity(cola: true)]; p.SpendingEvents = [Event()]; }),
            _ => throw new ArgumentOutOfRangeException(nameof(name)),
        };

        private static async Task<(HttpStatusCode Status, string Errors, string Body)> PostAsync(WebApplicationFactory<Program> app, string path, RunRequest request)
        {
            var options = app.Services.GetRequiredService<IOptions<JsonOptions>>().Value.SerializerOptions;
            using var response = await app.CreateClient().PostAsync(
                path, new StringContent(JsonSerializer.Serialize(request, options), Encoding.UTF8, "application/json"));
            string body = await response.Content.ReadAsStringAsync();
            string errors = "";
            if ((int)response.StatusCode is 400 or 403)
            {
                using var json = JsonDocument.Parse(body);
                errors = json.RootElement.GetProperty("errors").GetRawText();
            }
            return (response.StatusCode, errors, body);
        }

        [Theory]
        [MemberData(nameof(Invalid))]
        public async Task AnInvalidPlan_GetsRunsOwn400(string name)
        {
            foreach (var tier in new[] { Tier.Free, Tier.Plus })
            {
                using var app = App(tier);
                var run = await PostAsync(app, "/api/run", InvalidPlan(name));
                var check = await PostAsync(app, "/api/run/check", InvalidPlan(name));

                Assert.Equal(HttpStatusCode.BadRequest, run.Status);
                Assert.Equal(run.Status, check.Status);
                Assert.Equal(run.Errors, check.Errors);
            }
        }

        [Theory]
        [MemberData(nameof(Locked))]
        public async Task ALockedInput_GetsRunsOwn403_ForFree_AndNothingForPlus(string name)
        {
            using var free = App(Tier.Free);
            var run = await PostAsync(free, "/api/run", LockedPlan(name));
            var check = await PostAsync(free, "/api/run/check", LockedPlan(name));

            Assert.Equal(HttpStatusCode.Forbidden, run.Status);
            Assert.Equal(run.Status, check.Status);
            Assert.Equal(run.Errors, check.Errors);

            using var plus = App(Tier.Plus);
            Assert.Equal(HttpStatusCode.OK, (await PostAsync(plus, "/api/run", LockedPlan(name))).Status);
            Assert.Equal(HttpStatusCode.NoContent, (await PostAsync(plus, "/api/run/check", LockedPlan(name))).Status);
        }

        // A rule that reads two inputs: a rising payment bought with Tax Deferred money before 59 1/2 is a 400
        // for every tier, found after the birthdate is known to be valid
        [Fact]
        public async Task ARuleThatNeedsTwoInputs_IsTheSameToo()
        {
            using var app = App(Tier.Plus);
            var plan = With(p => p.Annuities = [Annuity(cola: true, paidWith: "taxDeferred")]);

            var run = await PostAsync(app, "/api/run", plan);
            var check = await PostAsync(app, "/api/run/check", plan);

            Assert.Equal(HttpStatusCode.BadRequest, run.Status);
            Assert.Equal(run.Status, check.Status);
            Assert.Equal(run.Errors, check.Errors);
            Assert.Contains("annuities[0].cola", check.Errors);
        }

        // A plan /api/run accepts: nothing to say, and nothing run - the most runs and years the Scenario runner allows
        // would take far longer than a check does
        [Fact]
        public async Task AValidPlan_Is204_WithNoBody()
        {
            using var app = App(Tier.Free);

            var check = await PostAsync(app, "/api/run/check", Plan());

            Assert.Equal(HttpStatusCode.NoContent, check.Status);
            Assert.Equal("", check.Body);
            Assert.Equal(HttpStatusCode.OK, (await PostAsync(app, "/api/run", Plan())).Status);
        }

        // Once per answer is a few dozen an interview; an address gets RunCheck:PerHour (120) an hour, and /api/run, the
        // drive itself, isn't counted with them
        [Fact]
        public async Task OneAddress_ChecksSoManyAnHour_NotMore()
        {
            Assert.Equal(120, RunCheckEndpoint.DefaultPerHour);
            using var app = App(Tier.Free, perHour: 3);

            for (int i = 0; i < 3; i++)
                Assert.Equal(HttpStatusCode.NoContent, (await PostAsync(app, "/api/run/check", Plan())).Status);
            var refused = await PostAsync(app, "/api/run/check", Plan());

            Assert.Equal(HttpStatusCode.TooManyRequests, refused.Status);
            Assert.Equal(HttpStatusCode.OK, (await PostAsync(app, "/api/run", Plan())).Status);
        }
    }
}
