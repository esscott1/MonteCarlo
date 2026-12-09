using System.Text.Json;
using System.Text.Json.Nodes;

namespace MonteCarloSimulation.StrategyLab
{
    // How the lab's Summary is written as JSON, and where --publish puts it for the web app's Model Info page
    // (relative to the repository root, where the lab is normally run from).
    internal static class SummaryJson
    {
        public static readonly string PublishedPath =
            Path.Combine("MonteCarloSimulation.Web", "wwwroot", "model-info", "strategy-lab.json");

        public static readonly JsonSerializerOptions Options = new()
        {
            WriteIndented = true,
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        };

        // The published summary with one top-level section replaced (or removed, for null), everything else as it was:
        // how a set published on its own (contributions) joins the main set's summary, and how the main set's publish
        // keeps it.
        public static string WithSection(string summaryJson, string section, JsonNode? value)
        {
            var root = JsonNode.Parse(summaryJson)!.AsObject();
            root[section] = value?.DeepClone();
            return root.ToJsonString(Options);
        }

        // A top-level section of a published summary, or null when it has none.
        public static JsonNode? Section(string summaryJson, string section) =>
            JsonNode.Parse(summaryJson)?.AsObject()[section]?.DeepClone();
    }
}
