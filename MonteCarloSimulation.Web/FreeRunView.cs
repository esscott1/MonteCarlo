using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using MonteCarloSimulation.Core;

namespace MonteCarloSimulation.Web
{
    // The Scenario runner's results for a visitor without the tax-detail feature: the same response with the tax detail
    // removed from every year after each run's first few (FreeDefaults:TaxDetailTeaserYears, kept as a preview of Plus) -
    // brackets and the room to the next, harvested and 0% gains, Medicare IRMAA and MAGI, Roth conversions and who paid
    // the ordinary tax (the wages' part included). Each year's tax totals, payroll tax and effective rate, the spending,
    // which account paid and the balances stay.
    // "taxDetail": false and "taxDetailYears" tell the page.
    //
    // And for a visitor without the game feature: the same response without each year's stock, bond and cash returns
    // (ClassReturnFields), in every year. The two features are independent, so either can be left out alone.
    //
    // The detail is left out as the response is written, in one pass: a type-info modifier skips those properties. (It
    // used to be serialized into a JsonNode tree, trimmed and serialized again, which cost several times the response.)
    public static class FreeRunView
    {
        public static IReadOnlyList<string> TaxDetailFields { get; } = new[]
        {
            nameof(RunYearDetail.OrdinaryBracketRate),
            nameof(RunYearDetail.AmountUntilNextBracket),
            nameof(RunYearDetail.NextBracketRate),
            nameof(RunYearDetail.CapitalGainsBracketRate),
            nameof(RunYearDetail.AmountUntilNextCapitalGainsBracket),
            nameof(RunYearDetail.NextCapitalGainsBracketRate),
            nameof(RunYearDetail.HarvestedGains),
            nameof(RunYearDetail.ZeroRateGains),
            nameof(RunYearDetail.IrmaaSurcharge),
            nameof(RunYearDetail.Magi),
            nameof(RunYearDetail.RothConversionAmount),
            nameof(RunYearDetail.RothConversionTax),
            nameof(RunYearDetail.TaxDeferredWithdrawalTax),
            nameof(RunYearDetail.RothConversionOrdinaryTaxFromBrokerage),
            nameof(RunYearDetail.RothConversionOrdinaryTaxFromConversion),
            nameof(RunYearDetail.AnnuityPurchaseTax),
            nameof(RunYearDetail.WageTax),
        }.Select(JsonNamingPolicy.CamelCase.ConvertName).ToArray();

        // Each year's return per asset class: left out of every year without the game feature
        public static IReadOnlyList<string> ClassReturnFields { get; } = new[]
        {
            nameof(RunYearDetail.StockReturn),
            nameof(RunYearDetail.BondReturn),
            nameof(RunYearDetail.CashReturn),
        }.Select(JsonNamingPolicy.CamelCase.ConvertName).ToArray();

        private static readonly string LifetimeIrmaa = JsonNamingPolicy.CamelCase.ConvertName(nameof(RunSummary.LifetimeIrmaaSurcharges));

        // The response for a visitor missing either feature. teaserYears: how many of each run's first years keep the tax
        // detail, or null for a visitor with the tax-detail feature (all of it stays, and the response has no flags).
        public static IResult Result(
            SimulationParameters parameters, SimulationRunOutput output, JsonSerializerOptions appOptions, int? teaserYears, bool classReturns)
        {
            var options = OptionsFor(appOptions, teaserYears, classReturns);
            return teaserYears is int years
                ? Results.Json(new FreeRunResponse(parameters, output, TaxDetail: false, years), options)
                : Results.Json(new TrimmedRunResponse(parameters, output), options);
        }

        // The options such a response is written with: the app's plus the modifier. Built once per (app options, teaser
        // years, class returns): options are costly to build, and the teaser setting can change while the app runs.
        private static readonly ConcurrentDictionary<(JsonSerializerOptions AppOptions, int? TeaserYears, bool ClassReturns), JsonSerializerOptions> Options = new();

        // A Free visitor's: the tax detail after the teaser years and the class returns both left out
        public static JsonSerializerOptions OptionsFor(JsonSerializerOptions appOptions, int teaserYears) =>
            OptionsFor(appOptions, teaserYears, classReturns: false);

        public static JsonSerializerOptions OptionsFor(JsonSerializerOptions appOptions, int? teaserYears, bool classReturns) =>
            Options.GetOrAdd((appOptions, teaserYears, classReturns), key => new JsonSerializerOptions(key.AppOptions)
            {
                TypeInfoResolver = (key.AppOptions.TypeInfoResolver ?? new DefaultJsonTypeInfoResolver())
                    .WithAddedModifier(info => LeaveOutDetail(info, key.TeaserYears, key.ClassReturns))
            });

        // Without the tax detail, a year from the teaser on (model year 0 is the retirement year) loses it, and a run its
        // lifetime IRMAA; without the class returns, every year loses them
        private static void LeaveOutDetail(JsonTypeInfo info, int? teaserYears, bool classReturns)
        {
            if (info.Type == typeof(RunYearDetail))
            {
                foreach (var property in info.Properties)
                {
                    if (teaserYears is int years && TaxDetailFields.Contains(property.Name)) // the JSON (camelCase) name
                        property.ShouldSerialize = (year, _) => ((RunYearDetail)year).Year < years;
                    else if (!classReturns && ClassReturnFields.Contains(property.Name))
                        property.ShouldSerialize = (_, _) => false;
                }
            }
            else if (info.Type == typeof(RunSummary) && teaserYears is not null)
            {
                foreach (var property in info.Properties)
                    if (property.Name == LifetimeIrmaa)
                        property.ShouldSerialize = (_, _) => false;
            }
        }
    }

    // What /api/run sends a visitor with the tax-detail feature but not the game feature: the plain response, written
    // through FreeRunView's options so the class returns are left out
    public sealed record TrimmedRunResponse(SimulationParameters Parameters, SimulationRunOutput Output);

    // What /api/run sends a visitor without the tax-detail feature: the run's parameters and output (written through
    // FreeRunView's options) and the two flags the page reads
    public sealed record FreeRunResponse(SimulationParameters Parameters, SimulationRunOutput Output, bool TaxDetail, int TaxDetailYears);
}
