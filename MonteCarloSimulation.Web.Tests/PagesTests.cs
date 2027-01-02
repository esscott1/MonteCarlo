using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace MonteCarloSimulation.Web.Tests
{
    // The site's page layout: "/" lands on the splash page, titled Financial Freedom Planner, with three tiles to the
    // Scenario runner (index.html), the Optimizer (optimal.html) and the game (play.html), and a hamburger menu to Model Info, Translations and
    // Observe. Every tool page has a back arrow home; the Scenario runner keeps the change-request pencil.
    public class PagesTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
    {
        private Task<string> GetAsync(string path) => factory.CreateClient().GetStringAsync(path);

        private static string Title(string html) => Regex.Match(html, "<title[^>]*>(.*?)</title>").Groups[1].Value;
        private static string Heading(string html) => Regex.Match(html, "<h1[^>]*>(.*?)</h1>").Groups[1].Value;
        private static bool HasId(string html, string id) => html.Contains($"id=\"{id}\"");

        [Fact]
        public async Task Root_IsTheSplashPage_WithTilesAndMenu()
        {
            string html = await GetAsync("/");

            Assert.Equal("Financial Freedom Planner", Title(html));
            Assert.Equal("Financial Freedom Planner", Heading(html));

            // Three tiles, in order: the two tools, then the game (#190)
            var tiles = Regex.Matches(html, @"<a class=""splash-tile""[^>]*href=""([^""]+)""").Select(m => m.Groups[1].Value);
            Assert.Equal(new[] { "index.html", "optimal.html", "play.html" }, tiles);
            // The game's Plus badge sits beside its link, never inside it (a badge is a button of its own), and
            // paywall.js, which fills it, loads last
            Assert.Matches(@"<div class=""splash-tile-wrap"">\s*<a class=""splash-tile"" id=""tile-play"" href=""play.html"">.*?</a>\s*<span class=""paid-badge splash-tile-badge"" data-feature=""game"" hidden></span>\s*</div>", Regex.Replace(html, @"\r?\n", " "));
            Assert.True(html.IndexOf("<script src=\"paywall.js\"></script>") > html.IndexOf("<script src=\"menu.js\"></script>"));

            // The menu, in order: Model Info, Translations, Observe (the two tools are the tiles, not menu items)
            Assert.True(HasId(html, "hamburger-toggle"));
            Assert.True(HasId(html, "observe-flyout"));
            var menu = Regex.Match(html, @"<div id=""hamburger-menu""[^>]*>(.*?)</div>", RegexOptions.Singleline).Groups[1].Value;
            var items = Regex.Matches(menu, @"role=""menuitem""[^>]*>([^<]+)<").Select(m => m.Groups[1].Value);
            Assert.Equal(new[] { "Model Info", "Translations", "Observe" }, items);

            // This page is home, so no back arrow and no change-request pencil
            Assert.False(HasId(html, "edit-toggle"));
            Assert.DoesNotContain(@"aria-label=""Back to home""", html);

            // i18n.js loads before menu.js
            int i18nScript = html.IndexOf("<script src=\"i18n.js\"></script>");
            int menuScript = html.IndexOf("<script src=\"menu.js\"></script>");
            Assert.True(i18nScript >= 0 && menuScript > i18nScript);
        }

        [Fact]
        public async Task Root_AndSplashHtml_ServeTheSamePage()
        {
            Assert.Equal(await GetAsync("/splash.html"), await GetAsync("/"));
        }

        [Theory]
        [InlineData("/")]
        [InlineData("/index.html")]
        [InlineData("/inputs.js")]
        [InlineData("/app.js")]
        [InlineData("/styles.css")]
        [InlineData("/i18n/es.json")]
        [InlineData("/play.html")]
        [InlineData("/play.js")]
        [InlineData("/drive.js")]
        [InlineData("/drive-decisions.js")]
        [InlineData("/thomas.js")]
        [InlineData("/thomas-script.js")]
        public async Task PageFiles_MustBeRevalidated_SoADeployNeverMixesOldAndNewScripts(string path)
        {
            var client = factory.CreateClient();
            using var response = await client.GetAsync(path);

            Assert.True(response.Headers.CacheControl?.NoCache, $"{path} has no Cache-Control: no-cache");

            // Checking again costs a 304 when nothing changed
            using var again = new HttpRequestMessage(HttpMethod.Get, path);
            again.Headers.IfNoneMatch.Add(response.Headers.ETag!);
            using var revalidated = await client.SendAsync(again);
            Assert.Equal(System.Net.HttpStatusCode.NotModified, revalidated.StatusCode);
        }

        [Fact]
        public async Task OptimalHtml_IsTheOptimizer_WithABackArrow_AndNoMenu()
        {
            string html = await GetAsync("/optimal.html");

            Assert.Equal("Spending Optimizer", Heading(html));
            Assert.True(HasId(html, "optimal-form"));
            Assert.Matches(@"<a href=""/"" class=""icon-button"" aria-label=""Back to home""[^>]*>", html);

            // The menu moved to the splash
            Assert.False(HasId(html, "hamburger-toggle"));
            Assert.False(HasId(html, "observe-flyout"));
        }

        // The Optimal page's Asset Classes tab offers "Let the Optimizer choose the mix" (Plus: optimizer-full), unticked, with
        // its badge (a spot that stays visible once enabled), its hint and the note the chosen mix shows; the Scenario
        // runner has no such box
        [Fact]
        public async Task OptimalPage_LetsTheOptimizerChooseTheMix_OnTheAssetClassesTab()
        {
            string html = await GetAsync("/optimal.html");
            var assets = Regex.Match(html, @"<div class=""tab-panel[^""]*"" role=""tabpanel"" id=""panel-assets"".*?<div class=""tab-panel", RegexOptions.Singleline).Value;

            Assert.Matches(@"<label class=""checkbox-label"">\s*<input type=""checkbox"" name=""optimizeMix"" data-requires=""optimizer-full"">\s*"
                + @"<span data-i18n=""optimal.optimizeMix"">Let the Optimizer choose the mix</span> <span class=""paid-badge"" data-feature=""optimizer-full"" hidden></span>\s*</label>", assets);
            Assert.Contains(@"data-i18n=""optimal.optimizeMixHint""", assets);
            Assert.Contains(@"id=""mix-note"" hidden", assets);
            Assert.DoesNotContain("optimizeMix", await GetAsync("/index.html"));

            // The request sends the box (only with the full Optimizer) and, while a chosen mix shows, the user's own mix
            string script = await GetAsync("/optimal.js");
            Assert.Contains("optimizeMix: Paywall.can('optimizer-full') && optimalForm.elements['optimizeMix'].checked,", script);
            Assert.Contains("...(mixShown ? mixShown.user : {}),", script);
            // Unticking puts the user's own mix back, and an edit makes the fields the user's own
            Assert.Contains("if (!e.target.checked) restoreUserMix();", script);
        }

        // Run in Scenario runner hands over the mix the result was found at, and the visitor's own as userMix only when the
        // Optimizer chose another; the runner's note names both from userMix, which older hand-offs lack
        [Fact]
        public async Task TheHandOff_CarriesTheChosenMix_AndTheUsersOwnWhenItDiffers()
        {
            string optimal = await GetAsync("/optimal.js");
            Assert.Contains("const allocations = mix ? allocationsOfWeights(mix.chosen) : allocationsOf(q);", optimal);
            Assert.Contains("...(mix && !mix.kept ? { userMix: allocationsOf(q) } : {}),", optimal);
            Assert.Contains("JSON.stringify(simulatorHandoff(view.optimum, view.mix))", optimal);

            string app = await GetAsync("/app.js");
            Assert.Contains("if (!handoff.userMix || !handoff.assetMix) return '';", app);
            Assert.Contains("+ chosenMixText(handoff) +", app);
        }

        // The survival range sits above the inputs beside Simulated markets but outside its fieldset (which Free doesn't
        // see): two whole percents, 50-99 (the server's limits), defaulting to 80 and 85, locked for Free with the Plus
        // badge. The introduction and the markets hint name the range, so optimal.js words them (no data-i18n: a static
        // key takes no placeholders).
        [Fact]
        public async Task OptimalPage_OffersASurvivalRange_BesideSimulatedMarkets()
        {
            string html = await GetAsync("/optimal.html");

            var submitRow = Regex.Match(html, @"<div class=""submit-row"">.*?<details id=""inputs-section""", RegexOptions.Singleline).Value;
            var markets = Regex.Match(submitRow, @"<fieldset class=""markets-choice"".*?</fieldset>", RegexOptions.Singleline).Value;
            var range = Regex.Match(submitRow, @"<fieldset class=""survival-range"">.*?</fieldset>", RegexOptions.Singleline).Value;
            Assert.NotEmpty(markets);
            Assert.NotEmpty(range);
            Assert.DoesNotContain("survival", markets);
            Assert.Matches(@"<legend><span data-i18n=""optimal.survival"">[^<]*</span> <span class=""paid-badge"" data-feature=""optimizer-full"" hidden></span></legend>", range);
            var (lowest, highest) = (MonteCarloSimulation.Optimizer.SurvivalRange.Lowest, MonteCarloSimulation.Optimizer.SurvivalRange.Highest);
            Assert.Contains($@"<input type=""number"" name=""survivalMin"" min=""{lowest}"" max=""{highest}"" step=""1"" value=""80"" required data-requires=""optimizer-full"">", range);
            Assert.Contains($@"<input type=""number"" name=""survivalMax"" min=""{lowest}"" max=""{highest}"" step=""1"" value=""85"" required data-requires=""optimizer-full"">", range);

            Assert.Matches(@"<p class=""page-intro"" id=""optimal-intro"">[^<]", html);
            Assert.Matches(@"<p class=""subgroup-hint"" id=""paths-hint"">[^<]", markets);
            Assert.DoesNotContain(@"data-i18n=""optimal.intro""", html);
            Assert.DoesNotContain(@"data-i18n=""optimal.pathsHint""", html);
        }

        // The Life Phases tab (#167), the same on both pages: the phases are every visitor's, so the tab has no Plus pill; the
        // events are Plus, their badge on their own section, and each kind's fields are in its template
        [Theory]
        [InlineData("/index.html", "/app.js")]
        [InlineData("/optimal.html", "/optimal.js")]
        public async Task LifePhases_HasItsPhasesAndEvents_OnBothPages(string path, string script)
        {
            string html = await GetAsync(path);
            Assert.Matches(@"id=""tab-phases"" aria-controls=""panel-phases""[^>]*data-i18n=""phases.tab"">[^<]+</button>", html);

            string panel = Regex.Match(html, @"id=""panel-phases""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;
            string events = panel[panel.IndexOf(@"<section class=""events""", StringComparison.Ordinal)..];
            string phases = panel[..^events.Length];
            Assert.Equal(new[] { "working", "goGo", "slowGo", "laterLife" }, Regex.Matches(phases, @"data-phase=""(\w+)""").Select(m => m.Groups[1].Value));
            Assert.Contains(@"name=""slowGoAge"" value=""75""", phases);
            Assert.Contains(@"name=""laterLifeAge"" value=""85""", phases);
            Assert.DoesNotContain("data-requires", phases);
            Assert.DoesNotContain("paid-badge", phases);

            Assert.Contains(@"<span class=""paid-badge"" data-feature=""graduated-withdrawals"" hidden></span>", events);
            Assert.Matches(@"id=""event-add"" data-requires=""graduated-withdrawals""", events);
            Assert.Matches(@"id=""event-kind""[^>]*data-requires=""graduated-withdrawals""", events);
            Assert.Contains(@"<div class=""event-rows"" id=""event-rows""></div>", events);
            foreach (var (kind, fields, future) in new[]
            {
                ("mortgage", new[] { "eventDate", "eventAge", "eventChange", "eventFutureDollars" }, true),
                ("medicare", new[] { "eventPremium", "eventCosts", "eventFutureDollars" }, false),
                // Later-life care (#189): 1,000 more a month, in the dollars of its date
                ("care", new[] { "eventDate", "eventAge", "eventChange", "eventFutureDollars" }, true),
                ("other", new[] { "eventName", "eventDate", "eventAge", "eventChange", "eventFutureDollars" }, false)
            })
            {
                Assert.Contains($@"<option value=""{kind}""", events);
                string row = Regex.Match(events, $@"<template id=""event-{kind}-template"">(.*?)</template>", RegexOptions.Singleline).Groups[1].Value;
                Assert.Equal(fields, Regex.Matches(row, @"<input [^>]*name=""(\w+)""").Select(m => m.Groups[1].Value));
                Assert.All(Regex.Matches(row, "<input [^>]*>"), input => Assert.Contains(@"data-requires=""graduated-withdrawals""", input.Value));
                // A mortgage's dollars are the day's own; the others' are today's
                Assert.Equal(future, Regex.IsMatch(row, @"name=""eventFutureDollars"" checked"));
            }
            Assert.Contains($@"maxlength=""{SpendingEventRequest.MaxNameLength}""", events);
            Assert.Matches(@"<template id=""event-care-template"">.*?name=""eventChange""[^>]*value=""1,000""", Regex.Match(events, "<template id=\"event-care-template\">.*?</template>", RegexOptions.Singleline).Value.ReplaceLineEndings(" "));
            // The age beside a date is the page's own: no script reads it into a request, a saved file or a link
            Assert.DoesNotContain("eventAge", await GetAsync(script));
            Assert.DoesNotContain("eventAge", await GetAsync("/inputs-file.js"));
            Assert.DoesNotContain("eventAge", await GetAsync("/scenario-link.js"));

            int shared = html.IndexOf("<script src=\"spending-events.js\"></script>");
            Assert.True(shared > html.IndexOf("<script src=\"life-phases.js\"></script>") && shared < html.IndexOf($"<script src=\"{script[1..]}\"></script>"));
            Assert.Contains("spendingEvents: SpendingEvents.read()", await GetAsync(script));
            Assert.Contains($"const MAX_EVENTS = {Core.SpendingEvent.MaxEvents};", await GetAsync("/spending-events.js"));
            Assert.Contains($"const MAX_EVENTS = {Core.SpendingEvent.MaxEvents};", await GetAsync("/scenario-link.js"));
            // A signed money field keeps its minus while typing; others drop it
            Assert.Contains("input.dataset.signed !== undefined", await GetAsync("/inputs.js"));
        }

        // The Medicare estimate's amounts are the model's
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task LifePhases_MedicareEstimate_MatchesTheModel(string path)
        {
            static string Dollars(double amount) => amount.ToString("0.00##", CultureInfo.InvariantCulture).Replace(".00", "");
            Assert.Contains(
                $@"data-part-b=""{Dollars(Core.MedicareCosts.PartB)}"" data-part-d=""{Dollars(Core.MedicareCosts.PartD)}"" data-supplement=""{Dollars(Core.MedicareCosts.Supplement)}""",
                await GetAsync(path));
        }

        [Fact]
        public async Task OptimalPage_InputsAreTabbedLikeTheScenarioRunner_BesideTheRecommendation()
        {
            string html = await GetAsync("/optimal.html");

            // The runner's tabs, in order (Life Phases the same on both pages); the first is selected
            var tabs = Regex.Matches(html, @"role=""tab"" id=""(tab-\w+)"" aria-controls=""(panel-\w+)"" aria-selected=""(\w+)""");
            Assert.Equal(new[] { "tab-demographics", "tab-assets", "tab-money", "tab-income", "tab-employment", "tab-phases", "tab-annuity" }, tabs.Select(m => m.Groups[1].Value));
            Assert.Equal(new[] { "true", "false", "false", "false", "false", "false", "false" }, tabs.Select(m => m.Groups[3].Value));
            // The Annuity tab is Plus: a pill in its label, only to look at (the tab is already a button); its text in a
            // span, so switching language doesn't replace the pill
            Assert.Matches(@"id=""tab-annuity""[^>]*><span data-i18n=""runner.tab.annuity"">[^<]*</span> <span class=""paid-badge tab-badge"" data-feature=""annuity"" data-display-only hidden></span></button>", html);

            string Panel(string id) => Regex.Match(html, $@"id=""{id}""(.*?)(?=<div class=""tab-panel|<section class=""graph-tile)", RegexOptions.Singleline).Groups[1].Value;
            Assert.All(new[] { "retirementDate", "birthdate", "planThroughAge" }, name => Assert.Contains($@"name=""{name}""", Panel("panel-demographics")));
            Assert.All(new[] { "stockAllocation", "stockReturn", "stockStdDev", "bondAllocation", "bondReturn", "bondStdDev", "cashAllocation", "cashReturn", "cashStdDev", "stockBondCorrelation" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-assets")));
            Assert.All(new[] { "initialTaxableBalance", "enableRothConversions", "initialRothBasis", "initialRothUnrealizedGain", "initialBrokerageBasis", "initialBrokerageUnrealizedGain" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-money")));
            Assert.All(new[] { "socialSecurityAt62", "socialSecurityAt67", "socialSecurityAt70", "annualStandardDeduction", "arrivalAmount0", "arrivalYears0", "arrivalKind0" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-income")));

            // The Annuity tab only shows what the Optimizer decided: nothing to enter (every field read-only or disabled)
            // but whether to consider a purchase and the Pro gender choice, which sets the rate it buys at
            string annuity = Regex.Match(html, @"id=""panel-annuity""(.*?)(?=<section class=""graph-tile)", RegexOptions.Singleline).Groups[1].Value;
            Assert.Matches(@"name=""annuityInvestment""[^>]*readonly", annuity);
            Assert.Matches(@"name=""annuityMonthlyAmount""[^>]*readonly", annuity);
            // What paid for it (Tax Deferred or after-tax money) and when: a purchase on the plan start date (#159)
            Assert.Matches(@"<span data-i18n=""runner.annuity.paidWith"">Paid with</span>\s*<input type=""text"" class=""display-only"" name=""annuityPaidWith""[^>]*readonly>", annuity);
            Assert.Matches(@"<span data-i18n=""runner.annuity.purchaseDate"">Purchase date</span>\s*<input type=""text"" class=""display-only"" name=""annuityPurchaseDate""[^>]*readonly>", annuity);
            Assert.Matches(@"name=""annuityType"" value=""spia"" checked disabled", annuity);
            Assert.Matches(@"name=""annuityType"" value=""dia"" disabled", annuity);
            Assert.Matches(@"name=""annuityTaxDeferred"" checked disabled", annuity);
            Assert.DoesNotContain("includeAnnuity", annuity);
            Assert.DoesNotContain("annuityCola", annuity);
            // Whether what it bought has the app's COLA (it weighs each size with and without one): shown, never entered
            Assert.Matches(@"<input type=""checkbox"" name=""boughtCola"" disabled> <span data-i18n=""runner.annuity.cola"">[^<]*</span> <small class=""cola-rate"" data-i18n=""runner.annuity.colaRateNote"">2% a year</small> <span class=""paid-badge"" data-feature=""annuity-cola"" hidden></span>", annuity);
            Assert.Equal(new[] { "annuity", "annuity-gender", "annuity-gender" }, Regex.Matches(annuity, @"data-requires=""([\w-]+)""").Select(m => m.Groups[1].Value));
            // "Consider buying an annuity" (Plus): ticked, and held ticked for Free, whose teaser always weighs one
            Assert.Matches(@"<input type=""checkbox"" name=""considerAnnuities"" checked data-requires=""annuity"" data-free-value=""true"">", annuity);
            Assert.Contains(@"<span class=""paid-badge"" data-feature=""annuity"" hidden></span>", annuity);
            // The balances stay as entered: a purchase is paid from them in each market on its date, so no notes under them
            Assert.All(new[] { "td-purchase-note", "brokerage-purchase-note", "roth-purchase-note" },
                id => Assert.DoesNotContain($@"id=""{id}""", html));
            // What it bought after money arrives: a list on the Annuity tab, hidden until a result buys one
            Assert.Matches(@"<div id=""bought-arrivals"" class=""span-all"" hidden>\s*<p class=""annuity-status"" data-i18n=""optimal.annuity.arrivalsHeading"">[^<]+</p>\s*<ul class=""bought-arrivals-list""></ul>", annuity);
            // Remove (#134): a real button, right after the status line, hidden until a result buys an annuity; it takes the
            // purchase out of the inputs so Find optimal decides afresh
            Assert.Matches(@"id=""annuity-status"" hidden></p>\s*(<!--[^>]*-->\s*)?<button type=""button"" id=""annuity-remove""[^>]* data-i18n=""optimal.annuity.remove"" hidden>", annuity);

            // The Optimizer finds the spend, so there's no withdrawal to enter; and there are no preset scenarios to pick
            Assert.DoesNotContain(@"name=""withdrawal""", html);
            Assert.DoesNotContain(@"name=""scenarioId""", html);

            // The recommendation fills the tile beside the inputs; the market count sits beside Find optimal, outside the tabs
            Assert.Matches(@"<section class=""graph-tile recommendation-tile""[^>]*>[\s\S]*?id=""optimal-card""", html);
            var submitRow = Regex.Match(html, @"<div class=""submit-row"">(.*?)\r?\n        </div>", RegexOptions.Singleline).Groups[1].Value;
            Assert.Contains(@"id=""optimal-submit""", submitRow);
            Assert.Contains(@"name=""paths""", submitRow);
            Assert.DoesNotContain(@"name=""paths""", Panel("panel-demographics") + Panel("panel-income"));
            // ... above the foldable inputs, so it's in view on every tab and when they're folded
            Assert.True(html.IndexOf(@"<div class=""submit-row"">", StringComparison.Ordinal) < html.IndexOf(@"<details id=""inputs-section""", StringComparison.Ordinal));

            // The shared inputs code loads before the page's own
            int inputsScript = html.IndexOf("<script src=\"inputs.js\"></script>");
            Assert.True(inputsScript >= 0 && html.IndexOf("<script src=\"optimal.js\"></script>") > inputsScript);
        }

        [Fact]
        public async Task IndexHtml_IsTheScenarioRunner_WithThePencilAndABackArrow()
        {
            string html = await GetAsync("/index.html");

            // The pencil's change requests exist to rename this page (the agent-title-change handler edits its <h1> and
            // <title>), so the test checks they're there without pinning their text
            Assert.False(string.IsNullOrWhiteSpace(Title(html)));
            Assert.False(string.IsNullOrWhiteSpace(Heading(html)));
            Assert.True(HasId(html, "run-form"));
            Assert.True(HasId(html, "edit-toggle"));
            Assert.True(HasId(html, "edit-flyout"));
            Assert.Matches(@"<a href=""/"" class=""icon-button"" aria-label=""Back to home""[^>]*>", html);

            // The menu moved to the landing page
            Assert.False(HasId(html, "hamburger-toggle"));
            Assert.False(HasId(html, "observe-flyout"));
        }

        [Fact]
        public async Task ScenarioRunner_InputsAreTabbed_BesideTheChartTile()
        {
            string html = await GetAsync("/index.html");

            // Seven tabs, in order, each controlling its panel (Annuity last); the first is selected
            // (the chart tile's own two tabs, Graph and Game, come after the inputs tile: #185, below)
            string inputsTile = html[..html.IndexOf(@"<section class=""graph-tile""", StringComparison.Ordinal)];
            var tabs = Regex.Matches(inputsTile, @"role=""tab"" id=""(tab-\w+)"" aria-controls=""(panel-\w+)"" aria-selected=""(\w+)""");
            Assert.Equal(new[] { "tab-demographics", "tab-assets", "tab-money", "tab-income", "tab-employment", "tab-phases", "tab-annuity" }, tabs.Select(m => m.Groups[1].Value));
            Assert.Equal(new[] { "true", "false", "false", "false", "false", "false", "false" }, tabs.Select(m => m.Groups[3].Value));
            // The Annuity tab is Plus: a pill in its label, only to look at (the tab is already
            // a button); its text in a span, so switching language doesn't replace the pill
            Assert.Matches(@"id=""tab-annuity""[^>]*><span data-i18n=""runner.tab.annuity"">[^<]*</span> <span class=""paid-badge tab-badge"" data-feature=""annuity"" data-display-only hidden></span></button>", html);
            foreach (Match tab in tabs)
                Assert.True(HasId(html, tab.Groups[2].Value));

            // The Monthly Withdrawal and Run sit above the foldable inputs, on no tab, so they stay in view on every tab and
            // when the inputs are folded
            string aboveInputs = html[html.IndexOf(@"<form id=""run-form"">", StringComparison.Ordinal)..html.IndexOf(@"<details id=""inputs-section""", StringComparison.Ordinal)];
            Assert.Contains(@"name=""withdrawal""", aboveInputs);
            Assert.Single(Regex.Matches(html, @"name=""withdrawal"""));
            Assert.Contains(@"<button type=""submit"" data-i18n=""runner.submit"">", aboveInputs);
            // ... with the run's progress and then See results right of Run (app.js fills it)
            Assert.Matches(@"runner.submit"">Run</button>\s*<span id=""run-status"" class=""run-status"" aria-live=""polite""></span>", aboveInputs);
            Assert.Single(Regex.Matches(html, @"data-i18n=""runner.submit"""));

            // Each other input sits on its tab
            string Panel(string id) => Regex.Match(html, $@"id=""{id}""(.*?)(?=<div class=""tab-panel|<section class=""graph-tile)", RegexOptions.Singleline).Groups[1].Value;
            Assert.All(new[] { "retirementDate", "birthdate", "planThroughAge", "iterations" }, name => Assert.Contains($@"name=""{name}""", Panel("panel-demographics")));
            Assert.All(new[] { "initialTaxableBalance", "initialRothBasis", "initialRothUnrealizedGain", "initialBrokerageBasis", "initialBrokerageUnrealizedGain", "enableRothConversions" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-money")));
            Assert.All(new[] { "socialSecurityMonthlyAmount", "socialSecurityStartDate", "annualStandardDeduction", "arrivalAmount0", "arrivalYears0", "arrivalKind0" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-income")));
            // The annuity rows' fields are in their template (app.js numbers each row's names); Add annuity adds one
            Assert.All(new[] { "annuityMonthlyAmount", "annuityInvestment", "annuityPaidWith", "annuityPurchaseDate", "annuityType", "annuityStartDate", "annuityCola", "annuitySex" },
                name => Assert.Contains($@"name=""{name}""", Panel("panel-annuity")));
            Assert.Contains(@"id=""annuity-add""", Panel("panel-annuity"));

            // Asset Classes: each class's allocation (60/30/10), return and std. dev. (8/19, 4.5/4, 3.5/1),
            // and the stock-bond correlation (0.1)
            string assets = Panel("panel-assets");
            var defaults = new Dictionary<string, string>
            {
                ["stockAllocation"] = "60", ["stockReturn"] = "8", ["stockStdDev"] = "19",
                ["bondAllocation"] = "30", ["bondReturn"] = "4.5", ["bondStdDev"] = "4",
                ["cashAllocation"] = "10", ["cashReturn"] = "3.5", ["cashStdDev"] = "1",
                ["stockBondCorrelation"] = "0.1",
            };
            foreach (var (name, value) in defaults)
                Assert.Matches($@"name=""{name}""[^>]*value=""{Regex.Escape(value)}""", assets);

            // One table row per class: its allocation, return and std. dev. side by side
            var rows = Regex.Matches(assets, @"<tr>(.*?)</tr>", RegexOptions.Singleline).Select(m => m.Groups[1].Value).ToList();
            foreach (var asset in new[] { "stock", "bond", "cash" })
                Assert.Single(rows, row => new[] { "Allocation", "Return", "StdDev" }.All(field => row.Contains($@"name=""{asset}{field}""")));

            // The balance chart is the inputs' neighbour (chart.js draws it, loaded before app.js), and the preset radios are gone
            var graphTile = Regex.Match(html, @"<section class=""graph-tile""(.*?)</section>", RegexOptions.Singleline).Groups[1].Value;
            Assert.Contains(@"id=""balance-chart""", graphTile);
            int chartScript = html.IndexOf("<script src=\"chart.js\"></script>");
            Assert.True(chartScript >= 0 && html.IndexOf("<script src=\"app.js\"></script>") > chartScript);
            Assert.False(HasId(html, "scenario-options"));
        }

        // The Game tab (#185): the chart tile has two tabs of its own, Graph first and chosen on every load, Game beside it
        // with the game feature's pill; the Game panel starts hidden, with the five market buttons (the 50th percentile the
        // one a Free visitor keeps), the scene, both gauges and the controls; game-trip.js and game.js load after
        // run-story.js (whose ranking picks the run) and before app.js (which starts the game)
        [Fact]
        public async Task ScenarioRunner_ChartTile_HasGraphAndGameTabs()
        {
            string html = await GetAsync("/index.html");
            string tile = Regex.Match(html, @"<section class=""graph-tile"" id=""chart-tile""(.*?)</section>", RegexOptions.Singleline).Groups[1].Value;

            var tabs = Regex.Matches(tile, @"role=""tab"" id=""(tab-\w+)"" aria-controls=""(panel-\w+)"" aria-selected=""(\w+)""");
            Assert.Equal(new[] { "tab-graph", "tab-game" }, tabs.Select(m => m.Groups[1].Value));
            Assert.Equal(new[] { "panel-graph", "panel-game" }, tabs.Select(m => m.Groups[2].Value));
            Assert.Equal(new[] { "true", "false" }, tabs.Select(m => m.Groups[3].Value));
            Assert.Matches(@"id=""tab-game""[^>]*><span data-i18n=""game.tab.game"">[^<]*</span> <span class=""paid-badge tab-badge"" data-feature=""game"" data-display-only hidden></span></button>", tile);

            // The chart stays on the Graph panel; the Game panel is hidden until its tab is chosen
            string graph = Regex.Match(tile, @"id=""panel-graph""(.*?)id=""panel-game""", RegexOptions.Singleline).Groups[1].Value;
            Assert.Contains(@"id=""balance-chart""", graph);
            Assert.Matches(@"<div class=""tile-panel game-panel"" role=""tabpanel"" id=""panel-game"" aria-labelledby=""tab-game"" hidden>", tile);

            // Five markets in order; every one but the 50th percentile needs the game feature
            var markets = Regex.Matches(tile, @"<button[^>]*data-market=""(\w+)""[^>]*>");
            Assert.Equal(new[] { "worst", "p10", "p50", "p90", "best" }, markets.Select(m => m.Groups[1].Value));
            foreach (Match market in markets)
                Assert.Equal(market.Groups[1].Value != "p50", market.Value.Contains(@"data-requires=""game"""));

            Assert.All(new[] { "game-scene", "game-progress", "game-charge", "game-speedometer", "game-previous", "game-play", "game-next", "game-speed", "game-status" },
                id => Assert.True(HasId(tile, id), id));

            int story = html.IndexOf("<script src=\"run-story.js\"></script>"), trip = html.IndexOf("<script src=\"game-trip.js\"></script>"),
                game = html.IndexOf("<script src=\"game.js\"></script>"), app = html.IndexOf("<script src=\"app.js\"></script>");
            Assert.True(story >= 0 && story < trip && trip < game && game < app);
        }

        // The game page (#190, specs/036-play-the-game/contracts/play-page.md): three steps, the bank (shown), the
        // advisor's desk and the road (both hidden until reached), with the ids the browser tests and the later pull
        // request read. Its file input has no name, so a chosen file is never part of a request, and Thomas's answer
        // form holds no input until his script draws one. Its scripts load in the contract's order: the shared pieces,
        // then the trip, the plan's request, paywall.js and the page's own
        [Fact]
        public async Task PlayHtml_IsTheGame_WithTheBankThenTheRoad()
        {
            string html = await GetAsync("/play.html");

            // The back arrow home (its ending links to the Scenario runner, so it isn't in the sub-pages' theory)
            Assert.Matches(@"<a href=""/"" class=""icon-button"" aria-label=""Back to home""[^>]*>", html);
            Assert.Matches(@"<main id=""play""[^>]*data-step=""bank""", html);
            Assert.Matches(@"<section[^>]*id=""play-road""[^>]*hidden", html);
            Assert.Matches(@"<section[^>]*id=""play-advisor""[^>]*hidden", html);
            Assert.DoesNotMatch(@"<section[^>]*id=""play-bank""[^>]*hidden", html);
            Assert.Matches(@"<input type=""file"" id=""play-file""[^>]*hidden", html);
            Assert.DoesNotMatch(@"id=""play-file""[^>]*\sname=", html);
            Assert.All(new[]
            {
                "play-step", "play-note", "play-new-plan", "road-clear-plan", "bank-scene", "play-upload", "play-preview-note", "road-markets", "road-status", "road-scene",
                "road-mirror", "road-dash", "road-charge", "road-spend", "road-controls", "road-play", "road-speed", "road-progress",
                "road-previous", "road-next", "road-ending", "road-again", "road-save", "road-open-runner", "road-new-plan",
                "play-go-inside", "advisor-scene", "thomas-panel", "thomas-tabs", "thomas-says", "thomas-answer", "thomas-inputs",
                "thomas-error", "thomas-fills", "thomas-count", "thomas-back", "thomas-next", "thomas-upload", "thomas-drive", "thomas-save",
                // Decisions on the road (pull request C)
                "road-cockpit", "road-spend-change", "road-spend-less", "road-spend-more", "road-desired", "road-offers", "road-decision-note",
                "road-start-over", "road-ending-start-over", "road-decided", "road-decisions", "road-as-set-up", "road-left-out",
                "station", "station-amount", "station-paid-with", "station-cola", "station-cola-rule", "station-payment", "station-buy", "station-leave",
                // The dashboard's two speedometers and the balance's arrow (#197)
                "road-spend-today", "road-today-caption", "road-today-needle", "road-today-mark", "road-today-min", "road-today-max",
                "road-today-spent-text", "road-today-desired-text", "road-future-caption", "road-needle", "road-desired-mark",
                "road-future-min", "road-future-max", "road-spent-text", "road-desired-text", "road-charge-balance", "road-charge-arrow",
            }, id => Assert.True(HasId(html, id), id));
            // Today's dollars stands left of future dollars; the arrow shows only once a year has a direction
            Assert.True(html.IndexOf(@"id=""road-spend-today""", StringComparison.Ordinal) < html.IndexOf(@"id=""road-spend""", StringComparison.Ordinal));
            Assert.Matches(@"id=""road-charge-arrow""[^>]*hidden", html);

            // Nothing to clear until there's a plan or an interview (#200); the bank and the desk share this one
            Assert.Matches(@"id=""play-new-plan""[^>]*hidden", html);
            Assert.True(html.IndexOf(@"id=""play-new-plan""", StringComparison.Ordinal) < html.IndexOf(@"id=""play-bank""", StringComparison.Ordinal));

            // The decision controls wait for a trip that can take them; the station buys no less than the server allows
            foreach (string id in new[] { "road-spend-change", "road-offers", "road-start-over", "road-ending-start-over", "road-decided" })
                Assert.Matches($@"id=""{id}""[^>]*hidden", html);
            Assert.Matches($@"<input type=""number"" id=""station-amount"" min=""{GameDecisions.MinAnnuity:0}""", html);
            Assert.Matches(@"<dialog[^>]*id=""station""", html);

            // Thomas's strip names the Scenario runner's seven tabs, in its order and by its own keys
            string strip = Regex.Match(html, @"id=""thomas-tabs""(.*?)</ol>", RegexOptions.Singleline).Groups[1].Value;
            Assert.Equal(new[] { "demographics", "assetClasses", "yourMoney", "otherIncome", "employment", "lifePhases", "annuity" },
                Regex.Matches(strip, @"data-tab=""(\w+)""").Select(m => m.Groups[1].Value));
            // Drive and Save wait for the summary
            Assert.Matches(@"id=""thomas-drive""[^>]*hidden", html);
            Assert.Matches(@"id=""thomas-save""[^>]*hidden", html);

            // Five markets in order; every one but the 50th percentile needs the game feature, whose badge is beside them
            string marketsBlock = Regex.Match(html, @"id=""road-markets""(.*?)</div>", RegexOptions.Singleline).Groups[1].Value;
            var markets = Regex.Matches(marketsBlock, @"<button[^>]*data-market=""(\w+)""[^>]*>");
            Assert.Equal(new[] { "worst", "p10", "p50", "p90", "best" }, markets.Select(m => m.Groups[1].Value));
            foreach (Match market in markets)
                Assert.Equal(market.Groups[1].Value != "p50", market.Value.Contains(@"data-requires=""game"""));
            Assert.Contains(@"data-feature=""game""", html);

            var scripts = Regex.Matches(html, @"<script src=""([^""]+)""></script>").Select(m => m.Groups[1].Value).ToArray();
            Assert.Equal(new[]
            {
                "theme.js", "i18n.js", "date-fields.js", "life-phases.js", "inputs-file.js", "game-launch.js", "annuity-payment.js", "scenario-link.js",
                "run-story.js", "game-trip.js", "trip-player.js", "plan-request.js", "paywall.js", "play-scenes.js", "drive.js",
                "social-security-shape.js", "thomas-script.js", "thomas.js", "drive-decisions.js", "play.js",
            }, scripts);
        }

        // The game builds its request without the Scenario runner's form (plan-request.js), so the figures the form holds
        // are written there too: the Medicare estimate (Core's) and what a Free visitor's inputs are held at
        [Fact]
        public async Task PlanRequest_HoldsTheModelsMedicareCosts_AndTheFreeValues()
        {
            string script = await GetAsync("/plan-request.js");
            var free = factory.Services.GetRequiredService<IOptions<FreeDefaultsOptions>>().Value;
            static string Js(double value) => value.ToString("0.00", CultureInfo.InvariantCulture);
            static string Plain(double value) => value.ToString("0.######", CultureInfo.InvariantCulture);
            static string Percent(double fraction) => Plain(Math.Round(fraction * 100, 6));

            Assert.Contains($"const MEDICARE = {{ partB: {Js(Core.MedicareCosts.PartB)}, partD: {Js(Core.MedicareCosts.PartD)}, supplement: {Plain(Core.MedicareCosts.Supplement)} }};", script);
            Assert.Contains($"standardDeduction: {{ single: '{Plain(free.StandardDeduction)}', married: '{Plain(free.StandardDeductionMarried)}' }}", script);
            Assert.Contains(
                $"assets: {{ stockReturn: '{Percent(AssetMixDefaults.StockReturn)}', stockStdDev: '{Percent(AssetMixDefaults.StockStdDev)}', " +
                $"bondReturn: '{Percent(AssetMixDefaults.BondReturn)}', bondStdDev: '{Percent(AssetMixDefaults.BondStdDev)}', " +
                $"cashReturn: '{Percent(AssetMixDefaults.CashReturn)}', cashStdDev: '{Percent(AssetMixDefaults.CashStdDev)}', " +
                $"stockBondCorrelation: '{Plain(AssetMixDefaults.StockBondCorrelation)}' }}", script);
            Assert.Contains("arrival: { amount: '0', years: '10', kind: 'afterTax' }", script);
        }

        // Saved inputs (#174): both pages have the same row above the foldable inputs, inside the form, with the privacy line
        // describing both buttons. The file input has no name, so a chosen file is never part of a request.
        [Theory]
        [InlineData("/index.html", "run-form", "app.js")]
        [InlineData("/optimal.html", "optimal-form", "optimal.js")]
        public async Task BothPages_SaveAndUploadInputs_AboveTheInputs(string path, string formId, string pageScript)
        {
            string html = await GetAsync(path);

            var row = Regex.Match(html, @"<div class=""saved-inputs"">(.*?)</div>", RegexOptions.Singleline);
            Assert.True(row.Success);
            int form = html.IndexOf($@"<form id=""{formId}""", StringComparison.Ordinal);
            int inputs = html.IndexOf(@"<details id=""inputs-section""", StringComparison.Ordinal);
            Assert.True(form >= 0 && form < row.Index && row.Index < inputs);
            foreach (string button in new[] { "save", "upload" })
            {
                Assert.Contains($@"<button type=""button"" id=""inputs-{button}"" class=""secondary-button"" aria-describedby=""inputs-file-privacy"" data-i18n=""inputs.file.{button}"">", row.Value);
            }
            Assert.Contains(@"<p id=""inputs-file-privacy""", row.Value);
            Assert.Contains(@"id=""inputs-file-note"" role=""status""", row.Value);
            string fileInput = Regex.Match(row.Value, @"<input type=""file""[^>]*>").Value;
            Assert.NotEmpty(fileInput);
            Assert.DoesNotContain("name=", fileInput);

            // Play the game (#200): a button that never submits the form, its badge and the line saying why it couldn't
            // open, above the foldable inputs
            int playGame = html.IndexOf(@"<button type=""button"" id=""play-game""", StringComparison.Ordinal);
            Assert.InRange(playGame, 0, html.IndexOf(@"<details id=""inputs-section""", StringComparison.Ordinal));
            Assert.Matches(@"id=""play-game""[^>]*>[^<]+</button>\s*<span class=""paid-badge"" data-feature=""game"" hidden></span>\s*<span id=""play-game-note""[^>]* role=""status""></span>", html);

            var scripts = new[] { "inputs.js", "paywall.js", "inputs-file.js", "game-launch.js", "saved-inputs.js", pageScript }
                .Select(script => html.IndexOf($"<script src=\"{script}\"></script>", StringComparison.Ordinal)).ToList();
            Assert.True(scripts[0] >= 0);
            Assert.Equal(scripts.Order(), scripts);
        }

        // Hide chart (#136): one button above the two tiles hides the chart so the inputs take the whole width; the Optimal page has none
        [Fact]
        public async Task ScenarioRunner_ChartCanBeHidden_SoTheInputsTakeTheWidth()
        {
            string html = await GetAsync("/index.html");
            string optimal = await GetAsync("/optimal.html");
            string css = await GetAsync("/styles.css");
            string script = await GetAsync("/app.js");

            // The button sits between the Your inputs summary and the layout, outside the chart tile and the grid; its label
            // is two static spans, one hidden at a time, and aria-expanded says whether the chart is shown
            string aboveTiles = html[html.IndexOf(@"<summary data-i18n=""runner.yourInputs"">", StringComparison.Ordinal)..html.IndexOf(@"<div class=""inputs-layout"">", StringComparison.Ordinal)];
            Assert.Matches(@"<button type=""button"" id=""chart-toggle"" class=""secondary-button"" aria-controls=""chart-tile"" aria-expanded=""true""><span data-i18n=""runner.graph.hide"">[^<]+</span><span data-i18n=""runner.graph.show"" hidden>[^<]+</span></button>", aboveTiles);
            Assert.Single(Regex.Matches(html, @"id=""chart-toggle"""));
            // The tile keeps class="graph-tile" first and gains the id the button controls
            Assert.Matches(@"<section class=""graph-tile"" id=""chart-tile""", html);
            Assert.DoesNotContain("chart-toggle", optimal);
            Assert.DoesNotContain("chart-hidden", optimal);

            // The tile's display: flex would override [hidden], and the hidden chart's layout gives the inputs the one column
            Assert.Matches(@"\.graph-tile\[hidden\]\s*\{[^}]*display:\s*none", css);
            Assert.Matches(@"\.inputs-layout\.chart-hidden\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)", css);

            Assert.Contains("getElementById('chart-toggle')", script);
            Assert.Contains("'chart-hidden'", script);
            Assert.Contains("initChartToggle();", script);
        }

        [Theory]
        [InlineData("/optimal.html")]
        [InlineData("/model-info.html")]
        [InlineData("/observe.html")]
        [InlineData("/translations.html")]
        [InlineData("/access.html")]
        public async Task SubPages_GoBackToTheLandingPage(string path)
        {
            string html = await GetAsync(path);

            Assert.Matches(@"<a href=""/"" class=""icon-button"" aria-label=""Back to home""[^>]*>", html);
            Assert.DoesNotContain("href=\"index.html\"", html);
        }

        // English/Spanish: each translated page has the language button and loads i18n.js before its own script.
        // The Observe page stays English.
        [Theory]
        [InlineData("/", "menu.js")]
        [InlineData("/optimal.html", "optimal.js")]
        [InlineData("/index.html", "app.js")]
        [InlineData("/model-info.html", "model-info.js")]
        [InlineData("/access.html", "access.js")]
        [InlineData("/play.html", "play.js")]
        public async Task TranslatedPages_HaveTheLanguageButton_AndLoadI18nFirst(string path, string pageScript)
        {
            string html = await GetAsync(path);

            Assert.Contains(@"<button type=""button"" class=""lang-toggle""", html);
            int i18nScript = html.IndexOf("<script src=\"i18n.js\"></script>");
            int ownScript = html.IndexOf($"<script src=\"{pageScript}\"></script>");
            Assert.True(i18nScript >= 0 && ownScript > i18nScript);
        }

        [Theory]
        [InlineData("/observe.html")]
        [InlineData("/translations.html")]
        public async Task ObserveAndTranslationsPages_StayInEnglish(string path)
        {
            string html = await GetAsync(path);

            Assert.DoesNotContain("lang-toggle", html);
            Assert.DoesNotContain("i18n.js", html);
        }

        // Observe's sections each collapse (a <details> whose summary is the heading). Features comes first: the site-wide
        // Plus and Pro switches, read and saved with the token; then Visits, the visits per day, read with the token.
        [Fact]
        public async Task ObservePage_HasTheFeaturesSectionFirst_WithItsSwitchesBehindTheToken()
        {
            string html = await GetAsync("/observe.html");
            string script = await GetAsync("/observe.js");

            var sections = Regex.Matches(html, @"<details class=""observe-section""[^>]*>\s*<summary><h2[^>]*>([^<]+)</h2></summary>").Select(m => m.Groups[1].Value);
            Assert.Equal(new[] { "Features", "Visits", "Logs", "Errors", "Open Jira Items" }, sections);
            Assert.DoesNotContain("<section", html);
            Assert.Contains("'/api/visits'", script);
            Assert.Contains("'/api/features'", script);
            Assert.Contains("`/api/features/${input.dataset.tier}`", script);
            Assert.Contains("'X-Observe-Token': token", script);
            Assert.Contains(@"role=""switch""", script);
        }

        // Visits are counted from the public pages only, so Observe and Translations (the owner's own pages) don't add any
        [Theory]
        [InlineData("/splash.html", true)]
        [InlineData("/index.html", true)]
        [InlineData("/optimal.html", true)]
        [InlineData("/model-info.html", true)]
        [InlineData("/access.html", true)]
        [InlineData("/play.html", true)]
        [InlineData("/observe.html", false)]
        [InlineData("/translations.html", false)]
        public async Task PublicPages_CountAVisit_TheOwnersPagesDont(string path, bool counts)
        {
            string html = await GetAsync(path);

            Assert.Equal(counts, html.Contains(@"<script src=""visit.js"" defer></script>"));
        }

        [Fact]
        public async Task DeniedObserveVisit_ReturnsToTheLandingPage_WhereTheMenuReopensThePassphrase()
        {
            Assert.Contains("window.location.replace('/?observe=denied');", await GetAsync("/observe.js"));
            Assert.Contains("get('observe') === 'denied'", await GetAsync("/menu.js"));
            Assert.DoesNotContain("observe", await GetAsync("/app.js"));
        }

        // Paid tiers: every input a Free visitor can't change has a badge for its feature beside it, the features are the
        // server's, and paywall.js loads after i18n.js and the shared inputs code, before the page's own script
        [Theory]
        [InlineData("/index.html", "app.js")]
        [InlineData("/optimal.html", "optimal.js")]
        public async Task PaidFeatures_EachLockedInputHasABadge_AndPaywallLoadsBeforeThePage(string path, string pageScript)
        {
            string html = await GetAsync(path);

            var locked = Regex.Matches(html, @"data-requires=""([\w-]+)""").Select(m => m.Groups[1].Value).Distinct().ToList();
            var badges = Regex.Matches(html, @"<span class=""paid-badge"" data-feature=""([\w-]+)"" hidden></span>").Select(m => m.Groups[1].Value).ToHashSet();
            Assert.NotEmpty(locked);
            Assert.All(locked, feature => Assert.Contains(feature, badges));
            Assert.All(badges, feature => Assert.Contains(feature, Features.All));

            int i18n = html.IndexOf("<script src=\"i18n.js\"></script>");
            int inputs = html.IndexOf("<script src=\"inputs.js\"></script>");
            int paywall = html.IndexOf("<script src=\"paywall.js\"></script>");
            int page = html.IndexOf($"<script src=\"{pageScript}\"></script>");
            Assert.True(i18n >= 0 && inputs > i18n && paywall > inputs && page > paywall);
        }

        // The server holds a Free visitor's locked inputs to these values, and the pages lock them at their defaults
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task FreeValues_AreWhatThePagesLockTheInputsAt(string path)
        {
            string html = await GetAsync(path);
            var free = factory.Services.GetRequiredService<IOptions<FreeDefaultsOptions>>().Value;
            static string Percent(double fraction) => Math.Round(fraction * 100, 6).ToString("0.######", CultureInfo.InvariantCulture);

            Assert.Matches($@"name=""annualStandardDeduction""[^>]*value=""{free.StandardDeduction.ToString("N0", CultureInfo.InvariantCulture)}""[^>]*data-requires=""standard-deduction""", html);
            foreach (var (name, value) in new[]
            {
                ("stockReturn", Percent(AssetMixDefaults.StockReturn)), ("stockStdDev", Percent(AssetMixDefaults.StockStdDev)),
                ("bondReturn", Percent(AssetMixDefaults.BondReturn)), ("bondStdDev", Percent(AssetMixDefaults.BondStdDev)),
                ("cashReturn", Percent(AssetMixDefaults.CashReturn)), ("cashStdDev", Percent(AssetMixDefaults.CashStdDev)),
                ("stockBondCorrelation", AssetMixDefaults.StockBondCorrelation.ToString(CultureInfo.InvariantCulture)),
            })
                Assert.Matches($@"name=""{name}""[^>]*value=""{Regex.Escape(value)}""[^>]*data-requires=""custom-returns""", html);
            Assert.Matches(@"name=""enableRothConversions""[^>]*data-requires=""roth-conversions"" data-free-value=""false""", html);
            // The first money-arriving row: $1,000,000 after-tax in year 10, a Free visitor's held at $0 after-tax; Add hides
            Assert.Matches(@"name=""arrivalAmount0""[^>]*value=""1,000,000""[^>]*data-requires=""inheritance"" data-free-value=""0""", html);
            Assert.Matches(@"name=""arrivalYears0""[^>]*value=""10""[^>]*data-requires=""inheritance""", html);
            Assert.Matches(@"name=""arrivalKind0""[^>]*data-requires=""inheritance"" data-free-value=""afterTax""", html);
            Assert.Matches(@"class=""secondary-button arrival-add"" data-requires=""inheritance"" data-locked=""hide""", html);
            if (path == "/index.html")
            {
                // A Free visitor can't add an annuity: Add annuity is locked (paywall.js disables a locked button)
                Assert.Matches(@"id=""annuity-add"" data-requires=""annuity""", html);
                Assert.Matches(@"name=""annuityCola""[^>]*data-requires=""annuity-cola"" data-free-value=""false""", html);
            }
            // Both pages: the annuitant's gender (Pro) locks at Male
            Assert.Matches(@"name=""annuitySex"" value=""male"" checked data-requires=""annuity-gender""", html);
            // A married household's default (inputs.js moves the field to it when Married is chosen)
            Assert.Matches($@"name=""annualStandardDeduction""[^>]*data-married-value=""{free.StandardDeductionMarried.ToString("N0", CultureInfo.InvariantCulture)}""", html);
        }

        // Light/dark: every page applies a saved choice from <head> (theme.js, right after the stylesheet, before it draws),
        // and the pages with a language button have the toggle right after it
        [Theory]
        [InlineData("/splash.html", true)]
        [InlineData("/index.html", true)]
        [InlineData("/optimal.html", true)]
        [InlineData("/model-info.html", true)]
        [InlineData("/access.html", true)]
        [InlineData("/play.html", true)]
        [InlineData("/observe.html", false)]
        [InlineData("/translations.html", false)]
        public async Task EveryPage_FollowsTheChosenTheme(string path, bool hasToggle)
        {
            string html = await GetAsync(path);
            string head = Regex.Match(html, @"<head>(.*?)</head>", RegexOptions.Singleline).Groups[1].Value;

            Assert.Matches(@"<link rel=""stylesheet"" href=""styles.css"" />\s*<script src=""theme.js""></script>", head);
            if (hasToggle)
                Assert.Matches(@"<button type=""button"" class=""lang-toggle""[^>]*>[^<]*</button>\s*<button type=""button"" class=""theme-toggle""", html);
            else
                Assert.DoesNotContain("theme-toggle", html);
        }

        // The dark colours apply twice - under the computer's dark setting unless the toggle chose light, and when it
        // chose dark - so each pair must declare exactly the same colours
        [Fact]
        public async Task DarkColours_AreTheSameForTheSettingAndTheToggle()
        {
            string css = await GetAsync("/styles.css");
            static string[] Declarations(string body) => body.Split(';').Select(d => Regex.Replace(d, @"\s+", " ").Trim()).Where(d => d.Length > 0).ToArray();

            var setting = Regex.Matches(css, @"@media \(prefers-color-scheme: dark\) \{\s*:root(\S*) \{([^}]*)\}\s*\}");
            var toggle = Regex.Matches(css, @"\n:root\[data-theme=""dark""\] \{([^}]*)\}");

            Assert.Equal(4, setting.Count); // the page, the tier pills, the Game tab's scene (#185) and the game page's (#190)
            Assert.Equal(setting.Count, toggle.Count);
            for (int i = 0; i < setting.Count; i++)
            {
                Assert.Equal(@":not([data-theme=""light""])", setting[i].Groups[1].Value);
                Assert.Equal(Declarations(setting[i].Groups[2].Value), Declarations(toggle[i].Groups[1].Value));
            }
        }

        // Inputs.sizeInputs fits each field to its default, so no input on the tabs carries its own width; the boxes that
        // hold a table, the filing status choice and the grand total span every column of a tab's two-column layout (in
        // the wide layout with the chart hidden the filing status takes one cell: #139)
        [Theory]
        [InlineData("/index.html", "/app.js", "form")]
        [InlineData("/optimal.html", "/optimal.js", "optimalForm")]
        public async Task InputTabs_FitTheirFields_InTwoColumns(string path, string script, string form)
        {
            string html = await GetAsync(path);
            string tabs = Regex.Match(html, @"<div class=""tabs-tile"">(.*?)(?=<section class=""graph-tile)", RegexOptions.Singleline).Groups[1].Value;

            Assert.NotEmpty(tabs);
            Assert.DoesNotMatch(@"<input[^>]*style=""width", tabs);
            Assert.Contains($"Inputs.sizeInputs({form});", await GetAsync(script));
            Assert.Matches(@"id=""panel-assets""[^>]*>\s*<fieldset class=""subgroup span-all"">", tabs);
            Assert.Contains(@"<fieldset class=""subgroup filing-status span-all"">", tabs);
            Assert.Contains(@"<p class=""total-line span-all"" id=""grand-total"">", tabs);
        }

        // Single / Married filing jointly sits on the Demographics tab of both pages, for every tier (nothing locks it)
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task FilingStatus_IsOnTheDemographicsTab_ForEveryTier(string path)
        {
            string html = await GetAsync(path);
            string demographics = Regex.Match(html, @"id=""panel-demographics""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;
            string fieldset = Regex.Match(demographics, @"<fieldset class=""subgroup filing-status[^""]*"">(.*?)</fieldset>", RegexOptions.Singleline).Groups[1].Value;

            Assert.Contains(@"<input type=""radio"" name=""filingStatus"" value=""single"" checked>", fieldset);
            Assert.Contains(@"<input type=""radio"" name=""filingStatus"" value=""married"">", fieldset);
            Assert.Contains("data-filing-hint", fieldset);
            Assert.DoesNotContain("data-requires", fieldset);
            Assert.DoesNotContain("paid-badge", fieldset);
        }

        // Your Money, in two columns: Roth spans the second column's two rows, so Brokerage sits right under Tax Deferred
        // in the first (in the wide layout with the chart hidden the three sit in one row: #139)
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task YourMoney_StacksBrokerageUnderTaxDeferred(string path)
        {
            string html = await GetAsync(path);
            string panel = Regex.Match(html, @"id=""panel-money""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;
            var boxes = Regex.Matches(panel, @"<fieldset class=""([^""]+)"">\s*<legend[^>]*>(?:<span data-i18n=""([\w.]+)"">)?", RegexOptions.Singleline);

            Assert.Equal(new[] { "subgroup", "subgroup span-two-rows", "subgroup" }, boxes.Select(m => m.Groups[1].Value));
            Assert.Equal(new[] { "", "form.roth", "form.brokerage" }, boxes.Select(m => m.Groups[2].Value));
            Assert.Contains(@"data-i18n=""form.taxDeferred""", panel[..panel.IndexOf(@"data-i18n=""form.roth""", StringComparison.Ordinal)]);
        }

        // More tab columns (#139): the inputs tile is a size container (set in CSS: the markup is captured literally), and once
        // its content box is wider than the tile can be with the chart shown, the hidden chart's layout gives Demographics and
        // Your Money three columns, the filing status one cell and Roth one row; no other tab changes
        [Fact]
        public async Task ScenarioRunner_WideInputsTile_GivesDemographicsAndYourMoneyThreeColumns()
        {
            string css = await GetAsync("/styles.css");
            string runner = await GetAsync("/index.html");
            string optimal = await GetAsync("/optimal.html");

            Assert.Matches(@"(?m)^\.tabs-tile\s*\{[^}]*container-name:\s*inputs-tile;[^}]*container-type:\s*inline-size;", css);
            Assert.Contains(@"<div class=""tabs-tile"">", runner);
            Assert.Contains(@"<div class=""tabs-tile"">", optimal);

            var wide = Assert.Single(Regex.Matches(css, @"@container inputs-tile \(min-width: (\d+)px\) \{(.*?)\r?\n\}", RegexOptions.Singleline));
            // the spec's FR-001 threshold: 900px of content, clear of the 842px the tile can have with the chart shown
            Assert.Equal("900", wide.Groups[1].Value);

            string rules = wide.Groups[2].Value;
            Assert.Matches(@"\.inputs-layout\.chart-hidden :is\(#panel-demographics, #panel-money\)\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)", rules);
            Assert.Matches(@"\.inputs-layout\.chart-hidden #panel-demographics > \.filing-status\s*\{[^}]*grid-column:\s*auto", rules);
            Assert.Matches(@"\.inputs-layout\.chart-hidden #panel-money > \.span-two-rows\s*\{[^}]*grid-row:\s*auto", rules);

            string[] selectors = Regex.Matches(rules, @"([^{}]+)\{").Select(m => m.Groups[1].Value.Trim()).ToArray();
            Assert.Equal(3, selectors.Length);
            Assert.All(selectors, s =>
            {
                Assert.StartsWith(".inputs-layout.chart-hidden ", s);
                Assert.Matches("#panel-(demographics|money)", s);
                Assert.DoesNotMatch("panel-(assets|income|employment|annuity)|annuity|one-column", s);
            });
        }

        // Other Income: one column, Social Security, then Money arriving (one row to start, each amount sized for
        // 1,000,000 so a row added at 0 isn't narrower), then the Taxes box holding only the standard deduction
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task OtherIncome_StacksSocialSecurityThenMoneyArrivingThenTaxes(string path)
        {
            string html = await GetAsync(path);
            Assert.Contains(@"<div class=""tab-panel field-grid one-column"" role=""tabpanel"" id=""panel-income""", html);
            string panel = Regex.Match(html, @"id=""panel-income""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;
            var boxes = Regex.Matches(panel, @"<fieldset class=""([^""]+)"">(.*?)</fieldset>", RegexOptions.Singleline);

            Assert.Equal(new[] { "subgroup", "subgroup money-arriving", "subgroup" }, boxes.Select(m => m.Groups[1].Value));
            Assert.Contains(@"name=""socialSecurity", boxes[0].Groups[2].Value);
            Assert.Matches(@"name=""arrivalAmount0""[^>]*data-size-as=""1,000,000""", boxes[1].Groups[2].Value);
            Assert.Equal(new[] { "arrivalAmount0", "arrivalYears0", "arrivalKind0" },
                Regex.Matches(boxes[1].Groups[2].Value, @"name=""(\w+)""").Select(m => m.Groups[1].Value));
            Assert.Single(Regex.Matches(boxes[1].Groups[2].Value, @"class=""arrival-row"""));
            Assert.Contains(@"<legend data-i18n=""form.taxesLegend"">Taxes</legend>", boxes[2].Groups[2].Value);
            Assert.Equal(new[] { "annualStandardDeduction" }, Regex.Matches(boxes[2].Groups[2].Value, @"name=""(\w+)""").Select(m => m.Groups[1].Value));
        }

        // The Employment tab (every tier) sits between Other Income and Annuity: the job's gross pay a month (sized for
        // five digits, 0 for none), its start and end dates, and the hint that pay is taxed and the rest saved; nothing
        // in it is a paid feature. The plan's first input is the Balances as of date, the day the plan starts.
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task Employment_HasTheJobsPayAndDates_ForEveryTier(string path)
        {
            string html = await GetAsync(path);
            Assert.Contains(@"<div class=""tab-panel field-grid one-column"" role=""tabpanel"" id=""panel-employment""", html);
            string panel = Regex.Match(html, @"id=""panel-employment""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;

            Assert.Equal(new[] { "employmentMonthlyGross", "employmentStartDate", "employmentEndDate" },
                Regex.Matches(panel, @"name=""(\w+)""").Select(m => m.Groups[1].Value));
            Assert.Matches(@"name=""employmentMonthlyGross""[^>]*value=""0""[^>]*data-size-as=""10,000""", panel);
            Assert.Contains(@"data-i18n=""form.employment.hint""", panel);
            Assert.DoesNotContain("data-requires", panel);
            Assert.DoesNotContain("paid-badge", panel);
            Assert.Contains(@"<span data-i18n=""form.employment.startDate"">Start date</span>", panel);
            Assert.Contains(@"<span data-i18n=""form.employment.endDate"">Last day of work</span>", panel);
            Assert.Contains(@"<span data-i18n=""form.retireOn"">Balances as of</span>", html);
            Assert.Contains(@"<span data-i18n=""form.arrivalYears"">Years after the plan starts</span>", html);
            Assert.DoesNotContain("Retire On", html);
        }

        // A Free visitor enters one total per account; it starts at the sum of the basis and gain fields' defaults
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task FreeAccountTotals_StartAtTheSumOfTheSplitFields(string path)
        {
            string html = await GetAsync(path);
            string panel = Regex.Match(html, @"id=""panel-money""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;
            double Value(string name) => double.Parse(
                Regex.Match(panel, $@"name=""{name}""[^>]*value=""([\d,]+)""").Groups[1].Value.Replace(",", ""), CultureInfo.InvariantCulture);

            Assert.Equal(Value("initialRothBasis") + Value("initialRothUnrealizedGain"), Value("rothTotal"));
            Assert.Equal(Value("initialBrokerageBasis") + Value("initialBrokerageUnrealizedGain"), Value("brokerageTotal"));
            Assert.Equal(2, Regex.Matches(panel, @"<label data-free-only=""account-basis-split"" hidden>").Count);
            Assert.Equal(4, Regex.Matches(panel, @"<label data-requires=""account-basis-split"" data-locked=""hide"">").Count);
        }

        // A paid feature's badge must stay visible once the visitor's tier has it ("✓ Plus"), so it can't sit only inside
        // Free-only text: the returns and std. devs carry one over their two columns and the correlation one beside its
        // label (the returns note just says which), and the Optimizer's Recommendation and Simulated markets headings
        // carry the full Optimizer's
        [Fact]
        public async Task EnabledBadges_HaveSpotsThatStayVisible()
        {
            string runner = await GetAsync("/index.html");
            string optimal = await GetAsync("/optimal.html");

            foreach (var html in new[] { runner, optimal })
            {
                var note = Regex.Match(html, @"<p class=""subgroup-hint""><span data-free-only=""custom-returns""(.*?)</p>").Groups[0].Value;
                Assert.Contains(@"data-requires=""custom-returns"" data-locked=""hide""", note);
                Assert.DoesNotContain("paid-badge", note);
                Assert.Matches(@"<tr class=""badge-row"">\s*<td colspan=""3""></td>\s*<td colspan=""2"" class=""ret-badge""><span class=""paid-badge"" data-feature=""custom-returns"" hidden></span></td>", html);
                Assert.Matches(@"<span data-i18n=""runner.correlation"">[^<]*</span> <span class=""paid-badge"" data-feature=""custom-returns"" hidden></span>", html);
            }
            Assert.Matches(@"<h2 id=""recommendation-title""[^>]*>.*?<span class=""paid-badge"" data-feature=""optimizer-full"" hidden></span></h2>", optimal);
            Assert.Matches(@"<legend><span data-i18n=""optimal.markets"">[^<]*</span> <span class=""paid-badge"" data-feature=""optimizer-full"" hidden></span></legend>", optimal);
            Assert.Contains("data-feature=\"tax-detail\"", await GetAsync("/app.js"));
            // The annuity's badge beside "Annuities you plan to buy", the COLA's beside its checkbox and its one rate in small print
            Assert.Matches(@"<p class=""annuity-owned span-all""><span data-i18n=""runner.annuity.planned"">[^<]*</span><sup class=""footnote"">.*?</sup> <span class=""paid-badge"" data-feature=""annuity"" hidden></span></p>", runner);
            Assert.Matches(@"name=""annuityCola""[^>]*>\s*<span data-i18n=""runner.annuity.cola"">[^<]*</span>\s*<small class=""cola-rate"" data-i18n=""runner.annuity.colaRateNote"">2% a year</small>\s*<span class=""paid-badge"" data-feature=""annuity-cola"" hidden></span>", runner);
            Assert.Matches(@"<legend><span data-i18n=""runner.annuity.gender"">[^<]*</span> <span class=""paid-badge"" data-feature=""annuity-gender"" hidden></span></legend>", runner);
        }

        // The Annuity tab: no annuity to start with, and Add annuity (up to three, app.js). Each row comes from a template:
        // the payment ($2,600) and investment ($400,000), SPIA or DIA (SPIA chosen; the DIA's date hidden until chosen, its
        // minimum set by app.js), tax-deferred, and the COLA (its one rate, 2%), headed "Annuity 1" with a Remove link.
        // The * and 1-3 are footnotes like the year tables': a superscript link whose tooltip holds the note.
        [Fact]
        public async Task ScenarioRunner_AnnuityTab_HasItsDefaultsAndNotes()
        {
            string html = await GetAsync("/index.html");
            string panel = Regex.Match(html, @"id=""panel-annuity""(.*?)(?=<section class=""graph-tile)", RegexOptions.Singleline).Groups[1].Value;
            string row = Regex.Match(panel, @"<template id=""annuity-row-template"">(.*?)</template>", RegexOptions.Singleline).Groups[1].Value;

            Assert.Contains(@"<div class=""annuity-rows span-all"" id=""annuity-rows""></div>", panel);
            Assert.Contains(@"<button type=""button"" class=""secondary-button annuity-add"" id=""annuity-add"" data-requires=""annuity"" data-i18n=""runner.annuity.add"">Add annuity</button>", panel);
            Assert.DoesNotContain("includeAnnuity", panel);
            Assert.Contains(@"<fieldset class=""annuity-row field-grid span-all"">", row);
            Assert.Contains(@"<span class=""annuity-row-title""></span> <button type=""button"" class=""link-button annuity-remove""", row);
            Assert.Matches(@"name=""annuityMonthlyAmount""[^>]*value=""2,600""", row);
            Assert.Matches(@"name=""annuityInvestment""[^>]*value=""400,000""", row);
            Assert.Contains(@"name=""annuityType"" value=""spia"" checked", row);
            Assert.Matches(@"name=""annuityType"" value=""dia""(?![^>]*checked)", row);
            Assert.Contains(@"<label class=""annuity-start"" hidden>", row);
            Assert.Matches(@"<input type=""date"" name=""annuityStartDate""[^>]*disabled", row);
            Assert.Matches(@"name=""annuityCola""[^>]*data-requires=""annuity-cola"" data-free-value=""false""", row);
            // No rate to choose: the app has one COLA
            Assert.DoesNotContain("annuityColaRate", panel);
            Assert.Single(Regex.Matches(panel, "<select"));

            // Paid with (#159): every annuity is bought, with Tax Deferred money (the default) or after-tax money (Brokerage
            // first, then Roth), on its purchase date, always shown and required. Its tax treatment follows from what paid,
            // shown disabled; there's no box to tick. All of it is Plus.
            Assert.Matches(@"<select name=""annuityPaidWith"" data-requires=""annuity""", row);
            Assert.Equal(new[] { "taxDeferred", "afterTax" },
                Regex.Matches(row, @"<option value=""(\w+)""").Select(m => m.Groups[1].Value));
            Assert.Contains(@"<option value=""taxDeferred"" selected", row);
            Assert.DoesNotContain("owned", Regex.Match(row, @"<select name=""annuityPaidWith"".*?</select>", RegexOptions.Singleline).Value);
            Assert.Contains(@"<label class=""annuity-purchase"">", row);
            Assert.Matches(@"<input type=""date"" name=""annuityPurchaseDate""[^>]*required data-requires=""annuity""", row);
            Assert.DoesNotContain("annuity-arrival-date", row);
            Assert.DoesNotContain("annuity-tax-owned", row);
            Assert.DoesNotContain(@"name=""annuityTaxDeferred""", row);
            Assert.Contains(@"<label class=""checkbox-label annuity-tax-planned"">", row);
            Assert.Contains(@"<input type=""checkbox"" class=""annuity-tax-source"" checked disabled>", row);
            foreach (var marker in new[] { "*", "1", "2", "3" })
                Assert.Matches($@"<sup class=""footnote""><a href=""#"" class=""footnote-ref"" aria-label=""[^""]+"" data-i18n-aria-label=""runner.annuity.note\w+Aria"">{Regex.Escape(marker)}</a><span class=""footnote-tip"" role=""tooltip"" data-i18n=""runner.annuity.note\w+"">", panel);
            Assert.DoesNotContain("form-notes", panel);

            // The gender (Pro) only sets the suggested SPIA rate, whose block app.js fills: hidden until there is one. The
            // Gender box itself is hidden to keep the tab short, so the rate is a man's
            Assert.Contains(@"<fieldset class=""subgroup"" id=""annuity-gender"" hidden>", panel);
            Assert.Contains(@"name=""annuitySex"" value=""male"" checked", panel);
            Assert.Matches(@"name=""annuitySex"" value=""female""(?![^>]*checked)", panel);
            // Each row has its own suggested-rate block
            Assert.Contains(@"<div class=""annuity-rate span-all"" aria-live=""polite"" hidden>", row);
            // The payment follows the rate unless the visitor has their own quote (#161): no button to press
            Assert.Matches(@"<input type=""checkbox"" name=""annuityOwnQuote"" data-requires=""annuity"">", row);
            Assert.DoesNotContain("annuity-rate-use", row);
            Assert.True(html.IndexOf("<script src=\"annuity-payment.js\"></script>") is > 0 and var payment && payment < html.IndexOf("<script src=\"app.js\"></script>"));
        }

        [Fact]
        public async Task PaidBadges_OpenTheAccessCodePageInANewTab()
        {
            string script = await GetAsync("/paywall.js");

            // Both offer links (a badge's flyout, Upgrade to Pro) are subscribeHref, carrying this page as return=
            Assert.Contains("`/billing/subscribe?tier=${encodeURIComponent(tier.toLowerCase())}&return=${returnParam()}`", script);
            Assert.Equal(2, Regex.Matches(script, Regex.Escape("<a href=\"${subscribeHref(")).Count);
            Assert.DoesNotContain("href=\"/billing/subscribe", script);
            Assert.Contains("target=\"_blank\" rel=\"noopener\"", script);
            // The header's tier marker goes to the access page the same way
            Assert.Contains("marker.href = `/access.html?return=${returnParam()}`;", script);
        }

        [Fact]
        public async Task OptimalResults_OfferRunInScenarioRunner_WhichOpensIndexHtml()
        {
            string script = await GetAsync("/optimal.js");

            // The button's text comes from the translations: t('optimal.runInScenarioRunner')
            Assert.Contains(">${t('optimal.runInScenarioRunner')}</button>", script);
            Assert.Contains(@"""optimal.runInScenarioRunner"": ""Run in Scenario runner""", await GetAsync("/i18n/en.json"));
            Assert.Contains("window.location.href = 'index.html';", script);
            Assert.DoesNotContain("Run in Simulator", script);
        }

        // The results summary's second line (average ending balance and return, each with its std. dev.), shown folded or
        // not, and a failed run's year table ending with what its last year still paid - or that the money is gone
        [Fact]
        public async Task ScenarioRunner_Results_SummarizeTheOutcome_AndSayWhatAFailedRunStillPays()
        {
            string script = await GetAsync("/app.js");
            string en = await GetAsync("/i18n/en.json");

            // The two lines stay above the run in plain words (run-story.js, as Gordon tells it); the rest folds under More detail
            Assert.Contains(@"<p class=""summary-headline"">${headline}</p>", script);
            Assert.Contains(@"<p class=""summary-outcome"">${outcome}</p>", script);
            // The tip compares with 80-85%, or with the range an Optimal-page hand-off carried (view.survivalRange)
            Assert.Contains("return [...RunStory.markets(facts), ...(view.fromOptimize ? [] : [RunStory.tip(facts, view.survivalRange)])];", script);
            Assert.Contains("t('runner.moreDetail')", script);
            Assert.Contains("t('runner.outcome', {", script);
            Assert.Contains("renderRunDetailTable(run.years, view.parameters.enableRothConversions, view.taxDetail, run.failed, run)", script);
            Assert.Contains(@"""runner.stillReceive.none"": ""You will be {short} ({percent}%) short of your planned spending: no income or balances remain.""", en);
            Assert.DoesNotContain("runner.realized", script);
        }

        // The app's one COLA: the page's numbers are Core's (2% each January, a first year 10% below a level payment)
        [Fact]
        public async Task ScenarioRunner_PricesTheCola_AsCoreDoes()
        {
            string script = await GetAsync("/app.js");

            Assert.Contains($"const COLA_RATE = {MonteCarloSimulation.Core.Annuity.ColaIncrease.ToString(CultureInfo.InvariantCulture)};", script);
            Assert.Contains($"const COLA_FACTOR = {MonteCarloSimulation.Core.Annuity.ColaFirstYearFactor.ToString(CultureInfo.InvariantCulture)};", await GetAsync("/annuity-payment.js"));
        }

        // Optimize beside the Monthly Withdrawal, before Run: a plain button (not a submit) that streams the Optimizer's
        // answer for these inputs from /api/run/optimize, read like the Optimal page's stream
        [Fact]
        public async Task ScenarioRunner_OffersOptimize_BesideTheWithdrawal()
        {
            string html = await GetAsync("/index.html");
            string script = await GetAsync("/app.js");

            Assert.Matches(@"</span>\s*<!--[^>]*-->\s*<button type=""button"" id=""optimize-run"" class=""secondary-button"" data-i18n=""runner.optimize""[^>]*>Optimize</button>\s*<button type=""submit"" data-i18n=""runner.submit"">Run</button>", html);
            Assert.Contains("fetch('/api/run/optimize'", script);
            Assert.Contains("await Inputs.readEvents(response", script);
            Assert.Contains("await Inputs.readEvents(response", await GetAsync("/optimal.js"));
            Assert.DoesNotContain("async function readEvents", await GetAsync("/optimal.js"));
        }

        // Optimize Social Security (Other Income, Plus): a button with the Plus badge under the Social Security fields,
        // opening a flyout - its own form, outside the scenario's - with the Optimal page's 62/67/70 estimates
        [Fact]
        public async Task ScenarioRunner_OffersOptimizeSocialSecurity_InOtherIncome()
        {
            string html = await GetAsync("/index.html");
            string script = await GetAsync("/app.js");
            string income = Regex.Match(html, @"id=""panel-income""(.*?)(?=<div class=""tab-panel)", RegexOptions.Singleline).Groups[1].Value;

            Assert.Matches(@"<button type=""button"" id=""optimize-ss""[^>]*data-i18n=""runner.optimizeSs"">Optimize Social Security</button>\s*<span class=""paid-badge"" data-feature=""optimizer-full"" hidden></span>", income);
            string runForm = Regex.Match(html, @"<form id=""run-form"">(.*?)</form>", RegexOptions.Singleline).Groups[1].Value;
            Assert.DoesNotContain("ss-flyout", runForm.Replace(@"aria-controls=""ss-flyout""", ""));
            string flyout = Regex.Match(html, @"<form id=""ss-flyout""(.*?)</form>", RegexOptions.Singleline).Groups[1].Value;
            Assert.All(new[] { "ssAt62", "ssAt67", "ssAt70" }, name => Assert.Contains($@"name=""{name}""", flyout));
            Assert.Contains(@"data-i18n=""optimal.ssLegend""", flyout);
            Assert.Contains("fetch('/api/run/optimize-social-security'", script);
        }

        [Fact]
        public async Task ScenarioRunner_SharesAScenarioAsALink()
        {
            string html = await GetAsync("/index.html");
            string script = await GetAsync("/app.js");

            // Share scenario beside Run (hidden until there are results) and in the results summary, both copying the link
            Assert.Matches(@"<span id=""run-status""[^>]*></span>\s*<button type=""button"" id=""share-scenario"" class=""secondary-button share-scenario""[^>]*hidden>", html);
            Assert.Contains(@"<button type=""button"" class=""secondary-button share-scenario"">${t('runner.share.button')}</button>", script);
            Assert.Contains("navigator.clipboard.writeText(url)", script);
            // The link's format lives in scenario-link.js, loaded before the page script
            int link = html.IndexOf(@"<script src=""scenario-link.js"">");
            Assert.InRange(link, 1, html.IndexOf(@"<script src=""app.js"">"));
            Assert.Contains("ScenarioLink.encode(view.request, view.phaseAges)", script);
            // Opened once the locks are on, so a Free visitor's locked inputs keep their Free values
            Assert.Contains("Paywall.ready.then(applySharedScenario);", script);
            Assert.Contains("&shared=1&return=", script);
        }

        // The survival headline's face: a frown below 60%, a straight face from 60% to under 75%, a smile from 75%, and
        // a smile when every run survived
        [Fact]
        public async Task ScenarioRunner_Results_ShowAFaceForTheSurvivalRate()
        {
            string app = await GetAsync("/app.js");

            Assert.Matches(@"function survivalFace\(survival\) \{\s*if \(survival < 0\.6\) return '🙁';\s*if \(survival < 0\.75\) return '😐';\s*return '🙂';", app);
            Assert.Contains("${survivalFace(survival)} ${t('runner.failedCount'", app);
            Assert.Contains("${survivalFace(1)} ${t('runner.allSurvived')}", app);
        }

        // Gordon, the guided setup: its scripted conversation and then its panel load after the page script, it shows only
        // while /api/me says the Observe switch is on, and it hears about each finished run from app.js
        [Fact]
        public async Task ScenarioRunner_LoadsGordon_AfterThePageScript_BehindItsSwitch()
        {
            string html = await GetAsync("/index.html");
            string app = await GetAsync("/app.js");
            string gordon = await GetAsync("/gordon.js");
            string observe = await GetAsync("/observe.js");

            int page = html.IndexOf(@"<script src=""app.js""></script>");
            int conversation = html.IndexOf(@"<script src=""gordon-script.js""></script>");
            int panel = html.IndexOf(@"<script src=""gordon.js""></script>");
            Assert.True(page > 0 && conversation > page && panel > conversation);
            Assert.Contains("Paywall.me.gordon", gordon);
            Assert.Contains("new CustomEvent('runner:result', { detail: view })", app);
            Assert.Contains("'runner:result'", gordon);
            // Gordon can press Optimize: app.js reports its progress and what it put into the form, and a stopped
            // Optimize, or a run stopped for want of an annuity's rate (#161), still sends runner:result, so Gordon never waits on a run that won't come
            Assert.Contains("document.getElementById('optimize-run').click()", gordon);
            Assert.Contains("new CustomEvent('runner:optimizing'", app);
            Assert.Contains("new CustomEvent('runner:optimized', { detail: { ...handoff } })", app);
            Assert.Equal(3, Regex.Matches(app, @"new CustomEvent\('runner:result', \{ detail: view \}\)").Count);
            Assert.Contains("'runner:optimized'", gordon);
            // The panel can fold to its header bar and be dragged out of the way, and folds itself once results are in -
            // unless they end with a question (the Plus offer), which it stays open to have answered
            Assert.Contains(@"class=""flyout-close gordon-minimize""", gordon);
            Assert.Contains("header.setPointerCapture(e.pointerId)", gordon);
            Assert.Contains("minimizeAfterReading(mine, { fold: !reply.keepOpen })", gordon);
            // Its Unlock Plus link is the Plus badges' own (paywall.js)
            Assert.Contains("plusHref: () => Paywall.subscribeHref('Plus')", gordon);
            // Gordon moves a benefit at 67 to the start age by the page's own SSA shape, the one Optimize reads a claim by
            Assert.Contains("socialSecurityShare: (birthdate, startDate) => SocialSecurityShape.shareOnDate(birthdate, startDate)", gordon);
            Assert.Contains("const at67 = amount / SocialSecurityShape.shareOnDate(birth, start);", app);
            // Gordon's run sentences are the results summary's, and their shortfall is the year table's own (yearShortfall)
            string story = await GetAsync("/run-story.js");
            Assert.Contains("const digest = (view) => RunStory.facts(view);", gordon);
            Assert.Contains("const s = yearShortfall(year);", story);
            Assert.Contains("const { yearShortfall } = RunStory;", app);
            Assert.Contains("const s = yearShortfall(yd);", app);
            int storyScript = html.IndexOf("<script src=\"run-story.js\"></script>");
            Assert.True(storyScript > 0 && storyScript < html.IndexOf("<script src=\"app.js\"></script>"));
            Assert.Contains(@"data-tier=""gordon""", observe);
            Assert.Contains("Enable Gordon", observe);
        }

        // Optimize's hand-back of the annuity rows (#151): handoff-annuities.js says which entered rows stay and what the note
        // names for each replaced one, with no DOM or text of its own (tools/handoff-annuities tests it); app.js uses it.
        [Fact]
        public async Task ScenarioRunner_OptimizesHandBack_ComesFromHandoffAnnuities()
        {
            string html = await GetAsync("/index.html");
            string app = await GetAsync("/app.js");
            string helper = await GetAsync("/handoff-annuities.js");

            int helperScript = html.IndexOf("<script src=\"handoff-annuities.js\"></script>");
            Assert.True(helperScript > 0 && helperScript < html.IndexOf("<script src=\"app.js\"></script>"));

            Assert.Contains("window.HandoffAnnuities", helper);
            Assert.DoesNotContain("document", helper);
            Assert.DoesNotContain("I18n", helper);
            Assert.DoesNotMatch(@"\bt\(", helper);

            Assert.Contains("HandoffAnnuities.kept(", app);
            Assert.Contains("runner.handoff.replaced", app);
            Assert.Contains("runner.handoff.removed", app);
            // A row replaced because it was rarely bought (QE) gives that reason
            Assert.Contains("runner.handoff.removedUnbought", app);
            Assert.Contains("runner.handoff.unboughtWhy", app);
            // ... and says "in none of" its markets, not "in only 0.0%", when no market bought it in full
            Assert.Contains("runner.handoff.removedUnboughtNone", app);
            Assert.Contains("runner.handoff.unboughtWhyNone", app);
        }

        // The Scenario runner's per-run table sorts by a column heading (#132): run-sort.js orders the runs by the figure each
        // cell shows, with no DOM or text of its own, and app.js draws the headings as buttons and moves the runs' rows.
        [Fact]
        public async Task ScenarioRunner_ResultsTable_SortsByTheFigureEachCellShows()
        {
            string html = await GetAsync("/index.html");
            string app = await GetAsync("/app.js");
            string sort = await GetAsync("/run-sort.js");

            // Loaded after run-story.js and before app.js, which uses it
            int storyScript = html.IndexOf("<script src=\"run-story.js\"></script>");
            int sortScript = html.IndexOf("<script src=\"run-sort.js\"></script>");
            int appScript = html.IndexOf("<script src=\"app.js\"></script>");
            Assert.True(storyScript > 0 && storyScript < sortScript && sortScript < appScript);

            // No page and no text: it orders, app.js draws (a plain "t(" would also match next( and Set()
            Assert.Contains("window.RunSort", sort);
            Assert.DoesNotContain("document", sort);
            Assert.DoesNotContain("I18n", sort);
            Assert.DoesNotMatch(@"\bt\(", sort);

            // The page orders and toggles through it, and marks the sorted heading for sight and for screen readers
            Assert.Contains("RunSort.order(", app);
            Assert.Contains("RunSort.next(", app);
            // A re-sort moves only the run groups out of place, keeping open runs where it can
            Assert.Contains("RunSort.moves(", app);
            Assert.Contains("aria-sort", app);
            Assert.Contains("sort-arrow", app);
            Assert.Contains(@"class=""sort-button""", app);

            // The keys are the cells' own figures: the same currency format and percent expression in both files...
            const string currency = "{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }";
            const string percent = "(Number(value) * 100).toFixed(2)";
            Assert.Contains(currency, app);
            Assert.Contains(currency, sort);
            Assert.Contains(percent, app);
            Assert.Contains(percent, sort);
            // ...of the fields the keys read
            foreach (string cell in new[]
            {
                "formatCurrency(run.endingBalance)", "formatCurrency(run.lowestBalanceValue)",
                "formatPercent(run.averageAnnualReturn)", "formatPercent(run.averageTaxRate)",
                "formatPercent(run.highestReturnValue)", "formatPercent(run.lowestReturnValue)",
            })
            {
                Assert.Contains(cell, app);
            }
            foreach (string field in new[]
            {
                "run.endingBalance", "run.lowestBalanceValue", "run.averageAnnualReturn", "run.averageTaxRate",
                "run.highestReturnValue", "run.lowestReturnValue", "run.failureYear",
            })
            {
                Assert.Contains(field, sort);
            }
        }

        [Fact]
        public async Task AccessPage_FromASharedLink_OffersToContinueWithoutACode_AndGoesBackInThisTab()
        {
            string html = await GetAsync("/access.html");
            string script = await GetAsync("/access.js");

            Assert.Contains(@"<div id=""access-shared"" class=""handoff-note access-shared"" hidden>", html);
            Assert.True(HasId(html, "access-shared-continue"));
            Assert.Contains("get('shared') === '1'", script);
            // This tab holds the visitor's scenario, so going back navigates it rather than closing it
            Assert.Matches(@"if \(shared\) \{\s*location\.replace\(returnTo\);\s*return;\s*\}\s*window\.close\(\);", script);
        }

        // #149: every date field on both pages uses the shared date behaviour (date-fields.js, Inputs.initDateFields): its name
        // is a kind DateFields.range knows, so a new date field must join it, and both pages load the rules before inputs.js
        [Fact]
        public async Task DateFields_AllUseTheSharedBehaviour()
        {
            string rules = await GetAsync("/date-fields.js");
            var kinds = Regex.Matches(Regex.Match(rules, @"const KINDS = \[(.*?)\];", RegexOptions.Singleline).Groups[1].Value, "'([a-zA-Z]+)'")
                .Select(m => m.Groups[1].Value).ToHashSet();
            Assert.Equal(8, kinds.Count);

            foreach (var (page, script) in new[] { ("/index.html", "/app.js"), ("/optimal.html", "/optimal.js") })
            {
                string html = await GetAsync(page);
                var names = Regex.Matches(html, @"<input type=""date"" name=""([a-zA-Z]+)""").Select(m => m.Groups[1].Value).ToList();
                Assert.NotEmpty(names);
                Assert.All(names, name => Assert.Contains(name, kinds));
                Assert.Matches(@"<script src=""date-fields.js""></script>\s*<script src=""life-phases.js""></script>\s*<script src=""inputs.js""></script>", html);
                Assert.Contains("Inputs.initDateFields(", await GetAsync(script));
            }
            Assert.Equal(10, Regex.Matches(await GetAsync("/index.html"), @"<input type=""date""").Count);
            // Plan start, Birthdate, Job start and end, and the three event templates with a date (#167, #189)
            Assert.Equal(7, Regex.Matches(await GetAsync("/optimal.html"), @"<input type=""date""").Count);
        }

        // The first year the plan may start: the page's ranges and the server's rule agree
        [Fact]
        public async Task DateFields_FirstTaxYear_MatchesTheModel()
        {
            Assert.Contains($"const FIRST_TAX_YEAR = {MonteCarloSimulation.Core.FederalTaxBrackets.Year};", await GetAsync("/date-fields.js"));
        }

        // The Balances as of date (#165): its hint says what the date means and describes the field, Your Money has a line
        // for the day, and the date in the page, the job's start with it, is the earliest the script fills in
        [Theory]
        [InlineData("/index.html")]
        [InlineData("/optimal.html")]
        public async Task BalancesAsOf_HasItsHint_ItsLine_AndTheEarliestDefault(string path)
        {
            string html = await GetAsync(path);
            string first = Regex.Match(await GetAsync("/date-fields.js"), @"const FIRST_PLAN_START = '([\d-]+)';").Groups[1].Value;

            Assert.Equal("2027-01-01", first);
            Assert.Matches($@"name=""retirementDate"" value=""{first}"" aria-describedby=""plan-start-hint""", html);
            Assert.Contains($@"name=""employmentStartDate"" value=""{first}""", html);
            Assert.Contains(@"id=""plan-start-hint"" data-i18n=""form.retireOnHint"">Your plan starts on this date. Enter your account balances as they are on it.</p>", html);
            Assert.Matches(@"id=""panel-money""[^>]*>\s*<p class=""subgroup-hint span-all"" data-balances-as-of hidden></p>", html);
        }

        // Plan through age (#166) in place of the horizon in years: the field, its tooltip and the line that says when the
        // plan ends, which describes it. The Optimizer's plan is at most 100 years, the longest its endpoint takes.
        [Theory]
        [InlineData("/index.html", "")]
        [InlineData("/optimal.html", @" data-max-years=""100""")]
        public async Task PlanThroughAge_HasItsDefault_ItsTooltip_AndItsLine(string path, string maxYears)
        {
            string html = await GetAsync(path);

            Assert.Contains($@"<input type=""number"" name=""planThroughAge"" min=""1"" max=""110"" step=""1"" value=""95""{maxYears} aria-describedby=""plan-end"" data-i18n-title=""form.planThroughTitle""", html);
            Assert.Contains(@"title=""The age your money must last to. The plan ends on the anniversary of its start date that falls while you're this age."" required>", html);
            Assert.Contains(@"<span data-i18n=""form.planThrough"">Plan through age</span>", html);
            Assert.Contains(@"<p class=""subgroup-hint"" id=""plan-end"" hidden></p>", html);
            Assert.DoesNotContain(@"name=""years""", html);
            Assert.DoesNotContain("horizon", html, StringComparison.OrdinalIgnoreCase);
        }

        // The years come from Inputs.planYears alone: no script still reads the field that held them
        [Fact]
        public async Task PlanYears_AreNotReadFromTheOldField()
        {
            foreach (string script in new[] { "/app.js", "/optimal.js", "/inputs.js", "/gordon.js", "/paywall.js" })
                Assert.DoesNotMatch(@"(elements|el)(\['years'\]|\.years\b)|get\('years'\)|(set|setValue)\('years'", await GetAsync(script));
        }

        // The field's old name is gone from both pages and from the messages, and no text asks for expected balances. Gordon
        // still says it until #122 rewords him.
        [Fact]
        public async Task PlanStartDate_IsNoLongerNamed_OutsideGordon()
        {
            var messages = JsonDocument.Parse(await GetAsync("/i18n/en.json")).RootElement.EnumerateObject()
                .Where(p => !p.Name.StartsWith("gordon.")).Select(p => p.Value.GetString()!);
            string[] texts = [await GetAsync("/index.html"), await GetAsync("/optimal.html"), .. messages];

            Assert.All(texts, text =>
            {
                Assert.DoesNotContain("plan start date", text, StringComparison.OrdinalIgnoreCase);
                Assert.DoesNotContain("as you expect", text, StringComparison.OrdinalIgnoreCase);
            });
        }

        // A click on a date field selects the part of the date it lands on for typing: no page script opens the calendar
        // itself, and every date field is the same width
        [Fact]
        public async Task DateFields_CalendarOnlyFromItsIcon_AndOneWidth()
        {
            foreach (string script in new[] { "/app.js", "/optimal.js", "/inputs.js", "/date-fields.js", "/gordon.js", "/paywall.js" })
                Assert.DoesNotContain("showPicker", await GetAsync(script));
            Assert.Matches(@"\.tabs-tile input\[type=""date""\] \{[^}]*\bwidth:", await GetAsync("/styles.css"));
        }

        // #149's bug: the row's update ran on the purchase date's own change, and a date being typed is empty for a moment,
        // so it put the plan start date back mid-typing. Its default now comes only from a Paid with change or leaving it empty.
        [Fact]
        public async Task AnnuityPurchaseDate_IsNotRefilledWhileTyped()
        {
            string script = await GetAsync("/app.js");
            string update = Regex.Match(script, @"function updateAnnuityRow\(row\) \{.*?\n\}", RegexOptions.Singleline).Value;

            Assert.NotEmpty(update);
            Assert.DoesNotContain("purchase.value", update);
            Assert.DoesNotContain("'PurchaseDate').value =", update);
            Assert.Contains("fillPurchaseDefault(row)", script);
            Assert.Matches(@"rows\.addEventListener\('focusout'", script);
        }
    }
}
