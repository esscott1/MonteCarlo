using System.Text.Json.Nodes;

namespace MonteCarloSimulation.Web
{
    // The tools Gordon may ask a page to run. The page runs them with its own controls (gordon.js, gordon-optimizer.js), so
    // a run Gordon starts is the visitor's own button press. Each page gets only its tools, and only what the visitor's
    // features allow: a field or tool they lack isn't offered at all.
    public static class GordonTools
    {
        public const string Runner = "runner";
        public const string Optimizer = "optimizer";

        public const string GetPageState = "get_page_state";
        public const string SetInputs = "set_inputs";
        public const string RunScenario = "run_scenario";
        public const string Optimize = "optimize";
        public const string OptimizeSocialSecurity = "optimize_social_security";
        public const string FindOptimal = "find_optimal";
        public const string OpenInScenarioRunner = "open_in_scenario_runner";

        public static bool IsPage(string? page) => page is Runner or Optimizer;

        // The tools that run the engine, which the question's run limit counts
        public static bool IsRun(string name) =>
            name is RunScenario or Optimize or OptimizeSocialSecurity or FindOptimal or OpenInScenarioRunner;

        public static JsonArray For(string page, Access access)
        {
            var tools = new JsonArray
            {
                Tool(GetPageState,
                    "Read the page's current inputs, which features this visitor has, and a digest of the last result. Use it before changing inputs you haven't set in this conversation.",
                    Object()),
                Tool(SetInputs,
                    "Fill inputs on the page, as typing would. Only the fields given change. Returns which were set, which are locked for this visitor, and any validation messages.",
                    Object(InputFields(page, access))),
            };

            if (page == Runner)
            {
                tools.Add(Tool(RunScenario,
                    "Run the Scenario runner on the inputs as they are now. Returns a digest of the result (survival, balances, a typical market and the weakest 10%), the previous digest and the changes between them, or the validation errors.",
                    Object()));
                tools.Add(Tool(Optimize,
                    "Press Optimize: finds the monthly spend that survives about 82.5% of markets, the best Social Security start and any annuity worth buying, puts them into the inputs, then runs. Use it for \"how much can I safely spend?\".",
                    Object()));
                if (access.Can(Features.OptimizerFull))
                    tools.Add(Tool(OptimizeSocialSecurity,
                        "Find the Social Security start (each birthday 62-70) that survives the most markets with everything else held, and use it if it beats the entered one, then run. Optional estimates of the monthly benefit at 62, 67 and 70; by default the page's own estimates from the entered claim.",
                        Object(new JsonObject
                        {
                            ["at62"] = Money("Monthly benefit at 62, in today's dollars."),
                            ["at67"] = Money("Monthly benefit at 67, in today's dollars."),
                            ["at70"] = Money("Monthly benefit at 70, in today's dollars."),
                        })));
            }
            else
            {
                tools.Add(Tool(FindOptimal,
                    "Press Find optimal: finds the monthly spend that survives 80-85% of markets at each Social Security start age 62-70 and recommends the best. Returns a digest of the recommendation, or the validation errors.",
                    Object()));
                tools.Add(Tool(OpenInScenarioRunner,
                    "Open the recommendation in the Scenario runner (its Run in Scenario runner button), which runs it there. The conversation continues on that page; the result is that run's digest.",
                    Object()));
            }
            return tools;
        }

        private static JsonObject InputFields(string page, Access access)
        {
            var fields = new JsonObject
            {
                ["birthdate"] = Date("Birthdate."),
                ["planStartDate"] = Date("The plan start date: when withdrawals begin. Balances are as of this date."),
                ["filingStatus"] = Enum("Tax filing status.", "single", "married"),
                ["horizonYears"] = Integer("How many years the money must last, from the plan start.", 1, page == Runner ? 999 : 100),
                ["taxDeferred"] = Money("Tax Deferred balance (401(k), traditional IRA)."),
                ["roth"] = Money("Roth balance."),
                ["brokerage"] = Money("Brokerage (taxable investment account) balance."),
                ["job"] = new JsonObject
                {
                    ["type"] = new JsonArray("object", "null"),
                    ["description"] = "A W-2 job still paying: gross monthly pay in today's dollars and the last day worked; null for none.",
                    ["properties"] = new JsonObject
                    {
                        ["monthlyGross"] = Money("Gross monthly pay, in today's dollars."),
                        ["endDate"] = Date("The last day worked."),
                    },
                    ["required"] = new JsonArray("monthlyGross", "endDate"),
                },
                ["mix"] = new JsonObject
                {
                    ["type"] = "object",
                    ["description"] = "Asset allocation in percent; must total 100.",
                    ["properties"] = new JsonObject
                    {
                        ["stocks"] = Number("Stocks %.", 0, 100),
                        ["bonds"] = Number("Bonds %.", 0, 100),
                        ["cash"] = Number("Cash %.", 0, 100),
                    },
                    ["required"] = new JsonArray("stocks", "bonds", "cash"),
                },
            };

            if (page == Runner)
            {
                fields["iterations"] = Integer("How many random runs to simulate.", 1, 99);
                fields["monthlySpending"] = Money("Planned spending per month, after tax, in today's dollars.");
                fields["socialSecurity"] = new JsonObject
                {
                    ["type"] = "object",
                    ["description"] = "Social Security: either the monthly amount and first payment date, or the benefit at full retirement age (67) and the age to start (62-70), which the page moves along SSA's shape.",
                    ["properties"] = new JsonObject
                    {
                        ["monthly"] = Money("Monthly benefit at the start date, in today's dollars."),
                        ["startDate"] = Date("Date of the first payment (ages 62-70)."),
                        ["at67"] = Money("Monthly benefit at 67, in today's dollars."),
                        ["startAge"] = Number("Age to start, 62-70.", 62, 70),
                    },
                };
            }
            else
            {
                fields["socialSecurityEstimates"] = new JsonObject
                {
                    ["type"] = "object",
                    ["description"] = "Monthly Social Security estimates in today's dollars at 62, 67 and 70 (as on an SSA statement).",
                    ["properties"] = new JsonObject
                    {
                        ["at62"] = Money("At 62."),
                        ["at67"] = Money("At 67."),
                        ["at70"] = Money("At 70."),
                    },
                };
                fields["simulatedMarkets"] = new JsonObject
                {
                    ["type"] = "integer",
                    ["description"] = "How many simulated markets to search: 500 (all, slowest), 333 or 167.",
                    ["enum"] = new JsonArray(500, 333, 167),
                };
            }

            if (access.Can(Features.Inheritance))
                fields["moneyArriving"] = new JsonObject
                {
                    ["type"] = "array",
                    ["description"] = "Up to 3 sums arriving later (an inheritance, a home sale, a rollover), replacing the rows on the page.",
                    ["maxItems"] = 3,
                    ["items"] = new JsonObject
                    {
                        ["type"] = "object",
                        ["properties"] = new JsonObject
                        {
                            ["amount"] = Money("Amount, in dollars of the year it arrives."),
                            ["yearsAfterStart"] = Integer("Years after the plan start that it arrives (0 = the first year).", 0, 999),
                            ["kind"] = Enum("afterTax (cash, a home sale, an inheritance) or taxDeferred (a rollover).", "afterTax", "taxDeferred"),
                        },
                        ["required"] = new JsonArray("amount", "yearsAfterStart", "kind"),
                    },
                };
            if (access.Can(Features.RothConversions))
                fields["rothConversions"] = new JsonObject { ["type"] = "boolean", ["description"] = "Allow Roth conversions." };

            return fields;
        }

        private static JsonObject Tool(string name, string description, JsonObject schema) =>
            new() { ["name"] = name, ["description"] = description, ["input_schema"] = schema };

        private static JsonObject Object(JsonObject? properties = null) =>
            new() { ["type"] = "object", ["properties"] = properties ?? new JsonObject() };

        private static JsonObject Money(string description) =>
            new() { ["type"] = "number", ["minimum"] = 0, ["description"] = description };

        private static JsonObject Number(string description, double min, double max) =>
            new() { ["type"] = "number", ["minimum"] = min, ["maximum"] = max, ["description"] = description };

        private static JsonObject Integer(string description, int min, int max) =>
            new() { ["type"] = "integer", ["minimum"] = min, ["maximum"] = max, ["description"] = description };

        private static JsonObject Date(string description) =>
            new() { ["type"] = "string", ["format"] = "date", ["description"] = description + " As YYYY-MM-DD." };

        private static JsonObject Enum(string description, params string[] values)
        {
            var options = new JsonArray();
            foreach (var value in values) options.Add(value);
            return new() { ["type"] = "string", ["enum"] = options, ["description"] = description };
        }
    }
}
