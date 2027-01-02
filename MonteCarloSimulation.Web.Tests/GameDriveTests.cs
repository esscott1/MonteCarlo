using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace MonteCarloSimulation.Web.Tests
{
    // POST /api/game/drive (#190, specs/036-play-the-game/contracts/game-drive.md): one market of a plan, run again with
    // the decisions made on the road. The guarantees the contract lists, each decision's effect on the run and on the
    // plan as driven, what each year offers, and every refusal with its key. Everything is compared as the JSON the page
    // gets, so "the same run" means every field of every year as sent.
    public class GameDriveTests : IClassFixture<PlusAppFactory>
    {
        private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
        private readonly PlusAppFactory _app;

        public GameDriveTests(PlusAppFactory app) => _app = app;

        // Born July 7, 1969; the plan starts January 1, 2027 (age 57) and runs 38 years, to the end of 2064
        private static RunRequest Plan(double withdrawal = 72_000) => new()
        {
            Years = 38,
            Iterations = 12,
            Withdrawal = withdrawal,
            Birthdate = new DateOnly(1969, 7, 7),
            RetirementDate = new DateOnly(2027, 1, 1),
            InitialTaxableBalance = 900_000,
            InitialRothBasis = 60_000,
            InitialRothUnrealizedGain = 40_000,
            InitialBrokerageBasis = 200_000,
            InitialBrokerageUnrealizedGain = 150_000,
            MoneyArrivals = [new MoneyArrivalRequest { Amount = 150_000, Years = 8 }],
            SocialSecurityStartDate = new DateOnly(2036, 7, 7),
            SocialSecurityMonthlyAmount = 2_900,
            AnnualStandardDeduction = 16_100,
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

        private static RunRequest WithJob(RunRequest plan, DateOnly lastDay)
        {
            plan.Employment = new EmploymentRequest { MonthlyGross = 8_000, StartDate = new DateOnly(2027, 1, 1), EndDate = lastDay };
            return plan;
        }

        private static RunRequest WithAnnuity(RunRequest plan)
        {
            plan.Annuities = [new AnnuityRequest { MonthlyAmount = 1_150, Investment = 200_000, Type = "spia", PaidWith = "taxDeferred", PurchaseDate = new DateOnly(2031, 3, 1) }];
            return plan;
        }

        public static TheoryData<string> Plans => new() { "plain", "job", "annuity", "short", "events" };

        private static RunRequest PlanNamed(string name) => name switch
        {
            "plain" => Plan(),
            "job" => WithJob(Plan(), new DateOnly(2031, 6, 30)),
            "annuity" => WithAnnuity(Plan()),
            // Spends far more than the plan can carry: its runs fall short and carry on
            "short" => Plan(withdrawal: 150_000),
            "events" => With(Plan(), p => p.SpendingEvents = [new SpendingEventRequest { Kind = "mortgage", Date = new DateOnly(2035, 5, 1), MonthlyChange = -1_500, FutureDollars = true }]),
            _ => throw new ArgumentOutOfRangeException(nameof(name))
        };

        private static RunRequest With(RunRequest plan, Action<RunRequest> change)
        {
            change(plan);
            return plan;
        }

        // --- Talking to the app ---

        private static StringContent Body(object value) => new(JsonSerializer.Serialize(value, Web), Encoding.UTF8, "application/json");

        private async Task<JsonNode> RunAsync(RunRequest plan)
        {
            using var response = await _app.CreateClient().PostAsync("/api/run", Body(plan));
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return JsonNode.Parse(await response.Content.ReadAsStringAsync())!;
        }

        // The market of one run of /api/run's answer, as the page sends it
        private static JsonObject MarketOf(JsonNode answer, JsonNode run)
        {
            var years = new JsonArray();
            foreach (var year in AllYears(run))
                years.Add(new JsonObject
                {
                    ["rate"] = year["rateOfReturn"]!.DeepClone(), ["stock"] = year["stockReturn"]?.DeepClone(),
                    ["bond"] = year["bondReturn"]?.DeepClone(), ["cash"] = year["cashReturn"]?.DeepClone()
                });
            return new JsonObject
            {
                ["withdrawalStrategy"] = answer["output"]!["withdrawalStrategy"]!.DeepClone(),
                ["rothConversionTarget"] = answer["output"]!["rothConversionTarget"]!.DeepClone(),
                ["years"] = years
            };
        }

        private static List<JsonNode> AllYears(JsonNode run) =>
            run["years"]!.AsArray().Concat(run["laterYears"]?.AsArray() ?? []).Select(year => year!).ToList();

        private static JsonObject Request(object plan, JsonNode market, params object[] decisions) => new()
        {
            ["plan"] = JsonSerializer.SerializeToNode(plan, Web),
            ["market"] = market.DeepClone(),
            ["decisions"] = JsonSerializer.SerializeToNode(decisions, Web)
        };

        private async Task<(HttpStatusCode Status, string Body)> PostAsync(JsonNode request, HttpClient? client = null)
        {
            using var response = await (client ?? _app.CreateClient()).PostAsync("/api/game/drive", new StringContent(request.ToJsonString(), Encoding.UTF8, "application/json"));
            return (response.StatusCode, await response.Content.ReadAsStringAsync());
        }

        private async Task<JsonNode> DriveAsync(object plan, JsonNode market, params object[] decisions)
        {
            var (status, body) = await PostAsync(Request(plan, market, decisions));
            Assert.True(status == HttpStatusCode.OK, body);
            return JsonNode.Parse(body)!;
        }

        private async Task<string[]> RefusedAsync(HttpStatusCode expected, JsonNode request)
        {
            var (status, body) = await PostAsync(request);
            Assert.True(status == expected, $"{status}: {body}");
            return JsonNode.Parse(body)!["errors"]!.AsObject().Select(error => error.Key).ToArray();
        }

        private static object Spend(int year, double change) => new { year, kind = "spend", monthlyChange = change };
        private static object Decide(int year, string kind) => new { year, kind };
        private static object Buy(int year, double amount, string paidWith = "taxDeferred", bool cola = false) =>
            new { year, kind = "annuity", amount, paidWith, cola };

        private static double Number(JsonNode? node) => node!.GetValue<double>();
        private static JsonNode YearOf(JsonNode run, int calendarYear) => AllYears(run).Single(year => (int)year["calendarYear"]! == calendarYear);

        // --- The contract's guarantees ---

        [Theory]
        [MemberData(nameof(Plans))]
        public async Task WithNoDecisions_TheRunIsTheOneTheMarketCameFrom(string name)
        {
            var plan = PlanNamed(name);
            var answer = await RunAsync(plan);
            var runs = answer["output"]!["result"]!["runs"]!.AsArray();
            Assert.Equal(12, runs.Count);
            if (name == "short") Assert.Contains(runs, run => run!["laterYears"]!.AsArray().Count > 0);

            foreach (var run in runs)
            {
                var drive = await DriveAsync(plan, MarketOf(answer, run!));
                Assert.Equal(run!.ToJsonString(), drive["run"]!.ToJsonString());
                Assert.Empty(drive["leftOut"]!.AsArray());
                // The same market with no decisions is this very run
                var last = AllYears(run).Last();
                Assert.Equal(Math.Max(0, Number(last["balance"])), Number(drive["asSetUp"]!["endingBalance"]));
                Assert.Equal(run["shortYears"]!.AsArray().Count, (int)drive["asSetUp"]!["shortYears"]!);
            }
        }

        public static TheoryData<string, string> Decisions => new()
        {
            { "plain", "spendLess" }, { "short", "spendLess" }, { "events", "spendMore" }, { "job", "stopWork" }, { "job", "keepWorking" },
            { "job", "returnToWork" }, { "plain", "claim" }, { "job", "claim" }, { "plain", "annuity" }, { "annuity", "annuityAfterTax" },
            { "short", "annuity" }, { "job", "all" },
        };

        private static object[] DecisionsNamed(string name) => name switch
        {
            "spendLess" => [Spend(2029, -500)],
            "spendMore" => [Spend(2030, 300)],
            "stopWork" => [Decide(2028, "stopWork")],
            "keepWorking" => [Decide(2031, "keepWorking")],
            "returnToWork" => [Decide(2034, "returnToWork")],
            "claim" => [Decide(2032, "claim")],
            "annuity" => [Buy(2030, 250_000)],
            "annuityAfterTax" => [Buy(2033, 100_000, "afterTax", cola: true)],
            "all" => [Spend(2028, -200), Decide(2029, "stopWork"), Decide(2031, "claim"), Decide(2032, "returnToWork"), Buy(2033, 150_000), Spend(2033, 100), Decide(2035, "stopWork")],
            _ => throw new ArgumentOutOfRangeException(nameof(name))
        };

        // A year as the plan before the decisions reports it: an annuity bought later adds a 0 to the per-annuity lists
        private static string Comparable(JsonNode year, int annuities)
        {
            var copy = year.DeepClone().AsObject();
            foreach (string list in new[] { "annuityIncomeEach", "annuityPaymentsEach", "annuityPurchasedEach", "annuityPurchaseShareEach" })
            {
                var items = copy[list]!.AsArray();
                while (items.Count > annuities)
                {
                    Assert.Equal(0, Number(items[^1]));
                    items.RemoveAt(items.Count - 1);
                }
            }
            return copy.ToJsonString();
        }

        [Theory]
        [MemberData(nameof(Decisions))]
        public async Task WithDecisions_EveryYearUpToTheFirstIsAsItWas_AndThePlanAsDrivenReplaysToTheSameRun(string planName, string decisionsName)
        {
            var plan = PlanNamed(planName);
            var decisions = DecisionsNamed(decisionsName);
            int first = (int)JsonSerializer.SerializeToNode(decisions[0], Web)!["year"]!;
            var answer = await RunAsync(plan);
            bool changed = false;

            foreach (var run in answer["output"]!["result"]!["runs"]!.AsArray().Take(6))
            {
                var market = MarketOf(answer, run!);
                var drive = await DriveAsync(plan, market, decisions);
                var before = AllYears(run!);
                var after = AllYears(drive["run"]!);
                Assert.Equal(before.Count, after.Count);
                for (int y = 0; y < before.Count; y++)
                {
                    if ((int)before[y]["calendarYear"]! <= first) Assert.Equal(before[y].ToJsonString(), Comparable(after[y], plan.Annuities.Count));
                    else changed |= before[y].ToJsonString() != after[y].ToJsonString();
                }

                // The plan as driven is a plan /api/run takes, and driving it with no decisions is the same run
                var driven = drive["planAsDriven"]!;
                using var check = await _app.CreateClient().PostAsync("/api/run/check", new StringContent(driven.ToJsonString(), Encoding.UTF8, "application/json"));
                Assert.Equal(HttpStatusCode.NoContent, check.StatusCode);
                if (drive["leftOut"]!.AsArray().Count == 0)
                {
                    var again = await DriveAsync(driven, market);
                    Assert.Equal(drive["run"]!.ToJsonString(), again["run"]!.ToJsonString());
                }
                else Assert.Contains(decisionsName, new[] { "returnToWork", "all", "keepWorking" });
            }
            Assert.True(changed, "the decisions changed no later year");
        }

        [Fact]
        public async Task TwoIdenticalRequests_GiveIdenticalBytes()
        {
            var plan = PlanNamed("job");
            var answer = await RunAsync(plan);
            var request = Request(plan, MarketOf(answer, answer["output"]!["result"]!["runs"]![3]!), DecisionsNamed("all"));
            var first = await PostAsync(request);
            var second = await PostAsync(request);
            Assert.Equal(HttpStatusCode.OK, first.Status);
            Assert.Equal(first.Body, second.Body);
        }

        [Theory]
        [InlineData(Tier.Free)]
        public async Task WithoutTheGame_ItIsRefused_WhateverIsSent(Tier tier)
        {
            using var app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            {
                builder.UseSetting("SiteFlags:Path", TempSiteFlags.NewPath());
                TestSpiaRates.Use(builder);
                builder.ConfigureTestServices(services => services.AddSingleton<IEntitlements>(new FixedEntitlements(tier)));
            });
            var plan = PlanNamed("plain");
            var answer = await RunAsync(plan);
            var market = MarketOf(answer, answer["output"]!["result"]!["runs"]![0]!);

            foreach (var request in new[] { Request(plan, market), Request(plan, market, Spend(2029, -100)), new JsonObject(), Request(With(Plan(), p => p.Years = 0), market) })
            {
                var (status, body) = await PostAsync(request, app.CreateClient());
                Assert.Equal(HttpStatusCode.Forbidden, status);
                Assert.Equal(["game"], JsonNode.Parse(body)!["errors"]!.AsObject().Select(error => error.Key));
                Assert.DoesNotContain("\"run\"", body);
            }
        }

        // --- Refusals ---

        [Fact]
        public async Task APlanThatRunWouldRefuse_IsRefusedWithItsKeysUnderPlan()
        {
            var good = PlanNamed("plain");
            var answer = await RunAsync(good);
            var market = MarketOf(answer, answer["output"]!["result"]!["runs"]![0]!);

            Assert.Equal(["plan.years"], await RefusedAsync(HttpStatusCode.BadRequest, Request(With(Plan(), p => p.Years = 0), market)));
            Assert.Equal(["plan.socialSecurityStartDate", "plan.stockAllocation"],
                (await RefusedAsync(HttpStatusCode.BadRequest, Request(With(Plan(), p => { p.StockAllocation = 0.4; p.SocialSecurityStartDate = new DateOnly(2030, 1, 1); }), market))).Order());
            Assert.Equal(["plan"], await RefusedAsync(HttpStatusCode.BadRequest, new JsonObject { ["market"] = market.DeepClone() }));
        }

        public static TheoryData<string, string> BadMarkets => new()
        {
            { "missing", "market" }, { "short", "market.years" }, { "long", "market.years" }, { "belowMinusOne", "market.years" },
            { "twoClasses", "market.years" }, { "automaticOrder", "market.withdrawalStrategy" }, { "numberOrder", "market.withdrawalStrategy" },
            { "automaticTarget", "market.rothConversionTarget" }, { "unknownTarget", "market.rothConversionTarget" },
        };

        [Theory]
        [MemberData(nameof(BadMarkets))]
        public async Task AMarketThatIsntOneOfThePlans_IsRefused(string name, string key)
        {
            var plan = PlanNamed("plain");
            var answer = await RunAsync(plan);
            var market = MarketOf(answer, answer["output"]!["result"]!["runs"]![0]!);
            var years = market["years"]!.AsArray();
            switch (name)
            {
                case "short": years.RemoveAt(0); break;
                case "long": years.Add(years[0]!.DeepClone()); break;
                case "belowMinusOne": years[4]!["rate"] = -1.5; break;
                case "twoClasses": years[4]!.AsObject().Remove("cash"); break;
                case "automaticOrder": market["withdrawalStrategy"] = "Automatic"; break;
                case "numberOrder": market["withdrawalStrategy"] = "1"; break;
                case "automaticTarget": market["rothConversionTarget"] = "Automatic"; break;
                case "unknownTarget": market["rothConversionTarget"] = "Bracket32"; break;
            }
            var request = Request(plan, market);
            if (name == "missing") request.Remove("market");
            Assert.Equal([key], await RefusedAsync(HttpStatusCode.BadRequest, request));
        }

        public static TheoryData<string, string, string> BadDecisions => new()
        {
            { "plain", "beforeThePlan", "decisions[0].year" }, { "plain", "lastYear", "decisions[0].year" }, { "plain", "outOfOrder", "decisions[1].year" },
            { "plain", "unknownKind", "decisions[0].kind" }, { "plain", "spendNotAHundred", "decisions[0].monthlyChange" },
            { "plain", "spendZero", "decisions[0].monthlyChange" }, { "plain", "spendBelowZero", "decisions[1].monthlyChange" },
            { "plain", "spendTwiceAYear", "decisions[1].kind" }, { "plain", "spendLongName", "decisions[0].name" },
            { "plain", "stopWithoutAJob", "decisions[0].kind" }, { "job", "stopAfterTheLastDay", "decisions[0].kind" },
            { "job", "keepWorkingEarly", "decisions[0].kind" }, { "job", "returnWhileWorking", "decisions[0].kind" },
            { "job", "returnAtSeventy", "decisions[0].kind" }, { "job", "twoWorkDecisionsAYear", "decisions[1].kind" },
            { "plain", "claimBeforeSixtyTwo", "decisions[0].kind" }, { "plain", "claimAfterThePlans", "decisions[0].kind" },
            { "plain", "claimTwice", "decisions[1].kind" }, { "plain", "annuitySmall", "decisions[0].amount" },
            { "plain", "annuityPaidWith", "decisions[0].paidWith" }, { "plain", "annuityColaBeforeFiftyNineAndAHalf", "decisions[0].cola" },
            { "plain", "annuityTooOld", "decisions[0].kind" }, { "annuity", "annuityFourth", "decisions[2].kind" },
            { "plain", "nullDecision", "decisions[0]" },
        };

        private static object?[] BadDecisionsNamed(string name) => name switch
        {
            "beforeThePlan" => [Spend(2026, -100)],
            "lastYear" => [Spend(2064, -100)],
            "outOfOrder" => [Spend(2031, -100), Spend(2030, -100)],
            "unknownKind" => [Decide(2030, "sellTheHouse")],
            "spendNotAHundred" => [Spend(2030, -150)],
            "spendZero" => [Spend(2030, 0)],
            "spendBelowZero" => [Spend(2030, -4_000), Spend(2031, -2_100)],
            "spendTwiceAYear" => [Spend(2030, -100), Spend(2030, -100)],
            "spendLongName" => [new { year = 2030, kind = "spend", monthlyChange = -100, name = new string('x', 41) }],
            "stopWithoutAJob" => [Decide(2030, "stopWork")],
            "stopAfterTheLastDay" => [Decide(2031, "stopWork")],
            "keepWorkingEarly" => [Decide(2030, "keepWorking")],
            "returnWhileWorking" => [Decide(2029, "returnToWork")],
            "returnAtSeventy" => [Decide(2039, "returnToWork")],
            "twoWorkDecisionsAYear" => [Decide(2029, "stopWork"), Decide(2029, "keepWorking")],
            "claimBeforeSixtyTwo" => [Decide(2030, "claim")],
            "claimAfterThePlans" => [Decide(2036, "claim")],
            "claimTwice" => [Decide(2032, "claim"), Decide(2033, "claim")],
            "annuitySmall" => [Buy(2030, 9_999)],
            "annuityPaidWith" => [Buy(2030, 100_000, "roth")],
            "annuityColaBeforeFiftyNineAndAHalf" => [Buy(2027, 100_000, "taxDeferred", cola: true)],
            "annuityTooOld" => [Buy(2050, 100_000)],
            "annuityFourth" => [Buy(2030, 50_000), Buy(2030, 50_000), Buy(2032, 50_000)],
            "nullDecision" => [null],
            _ => throw new ArgumentOutOfRangeException(nameof(name))
        };

        [Theory]
        [MemberData(nameof(BadDecisions))]
        public async Task ADecisionThatCantBeMade_IsRefusedWithItsKey(string planName, string name, string key)
        {
            var plan = PlanNamed(planName);
            var answer = await RunAsync(plan);
            var request = Request(plan, MarketOf(answer, answer["output"]!["result"]!["runs"]![0]!));
            request["decisions"] = JsonSerializer.SerializeToNode(BadDecisionsNamed(name), Web);
            Assert.Equal([key], await RefusedAsync(HttpStatusCode.BadRequest, request));
        }

        // --- What each decision does ---

        private async Task<(JsonNode Before, JsonNode Drive)> DrivenAsync(RunRequest plan, params object[] decisions)
        {
            var answer = await RunAsync(plan);
            var run = answer["output"]!["result"]!["runs"]![2]!;
            return (run, await DriveAsync(plan, MarketOf(answer, run), decisions));
        }

        [Fact]
        public async Task ASpendChange_TakesHoldTheNextJanuary_InTodaysDollars_AndIsAnEventOfThePlan()
        {
            var (before, drive) = await DrivenAsync(PlanNamed("plain"), Spend(2029, -500), Spend(2033, 200));
            var run = drive["run"]!;

            Assert.Equal(Number(YearOf(before, 2029)["withdrawal"]), Number(YearOf(run, 2029)["withdrawal"]));
            // 2030's spending is $500 a month lower in today's dollars: the same share of the year's inflated spending
            double ratio = Number(YearOf(run, 2030)["withdrawal"]) / Number(YearOf(before, 2030)["withdrawal"]);
            Assert.Equal((6_000 - 500) / 6_000.0, ratio, 9);
            Assert.Equal((6_000 - 300) / 6_000.0, Number(YearOf(run, 2034)["withdrawal"]) / Number(YearOf(before, 2034)["withdrawal"]), 9);
            Assert.Equal(5_700, Number(drive["desiredMonthly"]));

            var events = drive["planAsDriven"]!["spendingEvents"]!.AsArray();
            Assert.Equal(2, events.Count);
            Assert.Equal("other", (string)events[0]!["kind"]!);
            Assert.Equal("2030-01-01", (string)events[0]!["date"]!);
            Assert.Equal(-500, Number(events[0]!["monthlyChange"]));
            Assert.False((bool)events[0]!["futureDollars"]!);
            Assert.Equal(GameDecisions.DefaultSpendName, (string)events[0]!["name"]!);
            // The Monthly Withdrawal itself stays as set up: the changes are the events
            Assert.Equal(72_000, Number(drive["planAsDriven"]!["withdrawal"]));
        }

        [Fact]
        public async Task SpendChangesBeyondThePlansEvents_AreDrivenButLeftOutOfThePlan()
        {
            var decisions = Enumerable.Range(2028, 9).Select(year => Spend(year, -100)).ToArray();
            var (before, drive) = await DrivenAsync(PlanNamed("events"), decisions);

            Assert.Equal(["spendChanges"], drive["leftOut"]!.AsArray().Select(item => (string)item!));
            Assert.Equal(7, drive["planAsDriven"]!["spendingEvents"]!.AsArray().Count);
            Assert.Equal(5_100, Number(drive["desiredMonthly"]));
            // All nine are in the run: 2040 spends $900 a month less in today's dollars than the plan as set up
            double inflation = (Number(YearOf(before, 2040)["withdrawal"]) - Number(YearOf(drive["run"]!, 2040)["withdrawal"])) / (900 * 12);
            Assert.InRange(inflation, 1.2, 1.6);
        }

        [Fact]
        public async Task TheOffRamp_EndsTheJobThatDecember_AndTheOnRampBringsThePayBack()
        {
            var plan = PlanNamed("job");   // the last day of work is June 30, 2031
            var (before, stopped) = await DrivenAsync(plan, Decide(2028, "stopWork"));
            Assert.Equal(12, (int)YearOf(stopped["run"]!, 2028)["wageMonths"]!);
            Assert.Equal(0, (int)YearOf(stopped["run"]!, 2029)["wageMonths"]!);
            Assert.Equal(12, (int)YearOf(before, 2029)["wageMonths"]!);
            Assert.Equal("2028-12-31", (string)stopped["planAsDriven"]!["employment"]!["endDate"]!);
            Assert.Empty(stopped["leftOut"]!.AsArray());

            var (_, back) = await DrivenAsync(plan, Decide(2028, "stopWork"), Decide(2032, "returnToWork"), Decide(2035, "stopWork"));
            Assert.Equal([12, 0, 0, 0, 0, 12, 12, 12, 0], Enumerable.Range(2028, 9).Select(year => (int)YearOf(back["run"]!, year)["wageMonths"]!));
            // The planner's one job can't stop and start: the plan keeps the first stretch and says what it left out
            Assert.Equal(["returnToWork"], back["leftOut"]!.AsArray().Select(item => (string)item!));
            Assert.Equal("2028-12-31", (string)back["planAsDriven"]!["employment"]!["endDate"]!);
        }

        [Fact]
        public async Task KeepingOnWorking_PaysFromTheNextJanuary_ToThePlansEndOrTheNextOffRamp()
        {
            // A last day that is the year's own last day: the same job, a day on, so the plan can hold it
            var (_, whole) = await DrivenAsync(WithJob(Plan(), new DateOnly(2031, 12, 31)), Decide(2031, "keepWorking"), Decide(2033, "stopWork"));
            Assert.Equal([12, 12, 12, 0], Enumerable.Range(2031, 4).Select(year => (int)YearOf(whole["run"]!, year)["wageMonths"]!));
            Assert.Equal("2033-12-31", (string)whole["planAsDriven"]!["employment"]!["endDate"]!);
            Assert.Empty(whole["leftOut"]!.AsArray());

            // A last day inside the year: the year stays as driven (six paychecks), and work goes on from January
            var (before, part) = await DrivenAsync(PlanNamed("job"), Decide(2031, "keepWorking"));
            Assert.Equal(YearOf(before, 2031).ToJsonString(), YearOf(part["run"]!, 2031).ToJsonString());
            Assert.Equal(6, (int)YearOf(part["run"]!, 2031)["wageMonths"]!);
            Assert.Equal(12, (int)YearOf(part["run"]!, 2032)["wageMonths"]!);
            Assert.Equal(12, (int)YearOf(part["run"]!, 2064)["wageMonths"]!);
            Assert.Equal(["returnToWork"], part["leftOut"]!.AsArray().Select(item => (string)item!));
        }

        [Fact]
        public async Task TheTurn_StartsSocialSecurityTheNextJanuary_AtTheAmountItsOfferGave()
        {
            var plan = PlanNamed("plain");   // the plan claims on the 67th birthday, July 7, 2036, at $2,900
            var (before, none) = await DrivenAsync(plan);
            var offer = none["offers"]!.AsArray().Single(each => (int)each!["year"]! == 2032)!["claim"]!;
            Assert.Equal("2033-01-01", (string)offer["start"]!);
            Assert.Equal(63, (int)offer["age"]!);
            Assert.Equal("2034-01-01", (string)offer["waitStart"]!);
            Assert.Equal("2036-07-07", (string)offer["plannedStart"]!);
            Assert.False((bool)offer["working"]!);
            Assert.True(Number(offer["monthly"]) < Number(offer["waitMonthly"]) && Number(offer["waitMonthly"]) < 2_900);

            var (_, drive) = await DrivenAsync(plan, Decide(2032, "claim"));
            Assert.Equal(0, (int)YearOf(before, 2033)["socialSecurityMonths"]!);
            Assert.Equal(12, (int)YearOf(drive["run"]!, 2033)["socialSecurityMonths"]!);
            Assert.Equal(0, (int)YearOf(drive["run"]!, 2032)["socialSecurityMonths"]!);
            Assert.Equal("2033-01-01", (string)drive["planAsDriven"]!["socialSecurityStartDate"]!);
            Assert.Equal(Number(offer["monthly"]), Number(drive["planAsDriven"]!["socialSecurityMonthlyAmount"]));
            // Once taken it isn't offered again
            Assert.All(drive["offers"]!.AsArray(), each => Assert.Null(each!["claim"]));

            // The whole ages, 62 to 70, from the plan's own claim: 67 is the plan's amount
            var ages = none["claimOffers"]!.AsArray();
            Assert.Equal(Enumerable.Range(62, 9), ages.Select(each => (int)each!["age"]!));
            Assert.Equal(2_900, Number(ages[5]!["monthly"]));
            Assert.Equal(Math.Round(2_900 * 0.7), Number(ages[0]!["monthly"]));
            Assert.Equal(Math.Round(2_900 * 1.24), Number(ages[8]!["monthly"]));
        }

        [Fact]
        public async Task TheOffers_FollowThePlanAsItStands()
        {
            var (_, drive) = await DrivenAsync(PlanNamed("job"));
            var offers = drive["offers"]!.AsArray().ToDictionary(each => (int)each!["year"]!, each => each!);

            // Every year but the last, each with the spend
            Assert.Equal(Enumerable.Range(2027, 37), offers.Keys.Order());
            Assert.All(offers.Values, each => Assert.True((bool)each["spend"]!));
            // The off-ramp while the job pays on, "keep working" in the year of its last day, the on-ramp until 70
            Assert.Equal("stopWork", (string)offers[2027]["work"]!["kind"]!);
            Assert.Equal("2031-06-30", (string)offers[2030]["work"]!["lastDay"]!);
            Assert.Equal("keepWorking", (string)offers[2031]["work"]!["kind"]!);
            Assert.Equal("returnToWork", (string)offers[2032]["work"]!["kind"]!);
            Assert.Equal("returnToWork", (string)offers[2038]["work"]!["kind"]!);
            Assert.Null(offers[2039]["work"]);
            // The turn from the year of the 62nd birthday (2031) until the plan's own claim in 2036
            Assert.Null(offers[2030]["claim"]);
            Assert.Equal(62, (int)offers[2031]["claim"]!["age"]!);
            Assert.NotNull(offers[2034]["claim"]);
            // Waiting a year from 2035 is the plan's own claim
            Assert.Equal("2036-07-07", (string)offers[2035]["claim"]!["waitStart"]!);
            Assert.Equal(2_900, Number(offers[2035]["claim"]!["waitMonthly"]));
            Assert.Null(offers[2036]["claim"]);
            // The station while the age next January, to the nearest birthday, is 55 to 80
            Assert.NotNull(offers[2027]["annuity"]);
            Assert.NotNull(offers[2049]["annuity"]);
            Assert.Null(offers[2050]["annuity"]);

            // Still working next year and under 67: the turn's warning
            var (_, working) = await DrivenAsync(WithJob(Plan(), new DateOnly(2034, 12, 31)));
            var turns = working["offers"]!.AsArray().Where(each => each!["claim"] is not null).ToDictionary(each => (int)each!["year"]!, each => (bool)each!["claim"]!["working"]!);
            Assert.True(turns[2031] && turns[2033]);
            Assert.False(turns[2034]);

            // After a decision the offers start at its year; no job, no ramps
            var (_, later) = await DrivenAsync(PlanNamed("plain"), Spend(2040, -100));
            Assert.Equal(2040, (int)later["offers"]![0]!["year"]!);
            Assert.All(later["offers"]!.AsArray(), each => Assert.Null(each!["work"]));
        }

        [Fact]
        public async Task TheStation_BuysOnTheNextJanuary_AtTodaysRateForTheAgeThen()
        {
            var plan = PlanNamed("plain");
            var (before, drive) = await DrivenAsync(plan, Buy(2038, 200_000), Buy(2040, 100_000, "afterTax", cola: true));
            var bought = drive["planAsDriven"]!["annuities"]!.AsArray();
            Assert.Equal(2, bought.Count);
            Assert.Equal("spia", (string)bought[0]!["type"]!);
            Assert.Equal("taxDeferred", (string)bought[0]!["paidWith"]!);
            Assert.Equal("2039-01-01", (string)bought[0]!["purchaseDate"]!);
            Assert.Equal(200_000, Number(bought[0]!["investment"]));

            // The payment is the rate the page would show for that age (GET /api/spia-rate), times the amount
            double age = (new DateOnly(2039, 1, 1).DayNumber - plan.Birthdate.DayNumber) / 365.25;
            using var rateResponse = await _app.CreateClient().GetAsync($"/api/spia-rate?age={age.ToString(System.Globalization.CultureInfo.InvariantCulture)}&sex=male&wait=0");
            double rate = Number(JsonNode.Parse(await rateResponse.Content.ReadAsStringAsync())!["monthlyPer100k"]);
            Assert.Equal(Math.Round(rate * 2, MidpointRounding.AwayFromZero), Number(bought[0]!["monthlyAmount"]));
            Assert.True((bool)bought[1]!["cola"]!);

            Assert.Equal(0, Number(YearOf(drive["run"]!, 2038)["annuityIncome"]));
            var year = YearOf(drive["run"]!, 2039);
            double share = Number(year["annuityPurchaseShareEach"]![0]);
            Assert.InRange(share, 0.0001, 1);
            Assert.Equal(Number(bought[0]!["monthlyAmount"]) * 12 * share, Number(year["annuityIncome"]), 6);
            Assert.Equal(0, Number(YearOf(before, 2039)["annuityIncome"]));
            // With two bought and none planned, one more may be; a third closes the station
            Assert.NotNull(drive["offers"]![0]!["annuity"]);
            var (_, three) = await DrivenAsync(plan, Buy(2038, 50_000), Buy(2040, 50_000), Buy(2040, 50_000));
            Assert.All(three["offers"]!.AsArray(), each => Assert.Null(each!["annuity"]));
        }
    }
}
