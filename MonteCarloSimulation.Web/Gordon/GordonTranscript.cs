using System.Text.Json.Nodes;

namespace MonteCarloSimulation.Web
{
    // The conversation the page sends with each turn (it lives in the browser; the server keeps none): checked to be a
    // well-formed Messages API transcript ending the way the turn says, and trimmed from the oldest end so a call stays
    // within the question's token budget.
    public static class GordonTranscript
    {
        public const int MaxMessages = 400;
        // A tool result is a digest of a run (about 2 KB); anything far larger isn't one the page sent
        public const int MaxToolResultChars = 40_000;

        // An error message for the "messages" field, or null when it's fine. newQuestion: the last message must be the
        // visitor's text (within maxMessageChars); otherwise it must carry the results of the previous message's tool calls.
        public static string? Validate(JsonArray? messages, bool newQuestion, int maxMessageChars)
        {
            if (messages is null || messages.Count == 0) return "Send the conversation.";
            if (messages.Count > MaxMessages) return "The conversation is too long.";

            for (int i = 0; i < messages.Count; i++)
            {
                if (messages[i] is not JsonObject message) return "Each message must be an object.";
                string expected = i % 2 == 0 ? "user" : "assistant";
                if (Role(message) != expected) return "Messages must alternate, starting with the visitor's.";
                if (!ContentIsValid(message["content"])) return "A message's content isn't valid.";
            }

            var last = (JsonObject)messages[^1]!;
            if (Role(last) != "user") return "The conversation must end with the visitor's message.";

            if (newQuestion)
            {
                if (ToolResultIds(last).Count > 0) return "A new question can't carry tool results.";
                string text = VisitorText(last);
                if (string.IsNullOrWhiteSpace(text)) return "Type a message.";
                if (text.Length > maxMessageChars) return $"A message may be at most {maxMessageChars:N0} characters.";
                return null;
            }

            if (messages.Count < 2) return "Tool results must follow Gordon's tool calls.";
            var asked = ToolUseIds((JsonObject)messages[^2]!);
            var answered = ToolResultIds(last);
            if (asked.Count == 0 || !asked.SetEquals(answered) || answered.Count != CountBlocks(last, "tool_result"))
                return "Tool results must answer exactly the tool calls before them.";
            return null;
        }

        // A rough token count: about four characters a token
        public static int EstimateTokens(JsonNode? node) => ((node?.ToJsonString().Length ?? 0) + 3) / 4;

        // The messages to send: the most recent that fit budgetTokens, starting at a visitor's question (so the
        // conversation starts with the visitor and no tool call loses its result) and always including the current
        // question in full
        public static JsonArray Trim(JsonArray messages, int budgetTokens)
        {
            var starts = new List<int>();
            for (int i = 0; i < messages.Count; i++)
                if (messages[i] is JsonObject m && Role(m) == "user" && ToolResultIds(m).Count == 0) starts.Add(i);

            int from = starts.Count > 0 ? starts[^1] : 0;
            int total = 0;
            for (int i = messages.Count - 1; i >= from; i--) total += EstimateTokens(messages[i]);
            for (int s = starts.Count - 2; s >= 0; s--)
            {
                int extra = 0;
                for (int i = starts[s]; i < from; i++) extra += EstimateTokens(messages[i]);
                if (total + extra > budgetTokens) break;
                total += extra;
                from = starts[s];
            }

            var kept = new JsonArray();
            for (int i = from; i < messages.Count; i++) kept.Add(messages[i]!.DeepClone());
            return kept;
        }

        private static string? Role(JsonObject message) =>
            message["role"] is JsonValue value && value.TryGetValue(out string? role) ? role : null;

        private static bool ContentIsValid(JsonNode? content)
        {
            if (content is JsonValue value) return value.TryGetValue(out string? _);
            if (content is not JsonArray blocks || blocks.Count == 0) return false;
            foreach (var node in blocks)
            {
                if (node is not JsonObject block) return false;
                switch (block["type"]?.GetValue<string>())
                {
                    case "text":
                        if (block["text"] is not JsonValue text || !text.TryGetValue(out string? _)) return false;
                        break;
                    case "tool_use":
                        if (block["id"] is null || block["name"] is null || block["input"] is not JsonObject) return false;
                        break;
                    case "tool_result":
                        if (block["tool_use_id"] is null) return false;
                        if ((block["content"]?.ToJsonString().Length ?? 0) > MaxToolResultChars) return false;
                        break;
                    default:
                        return false;
                }
            }
            return true;
        }

        private static string VisitorText(JsonObject message)
        {
            if (message["content"] is JsonValue value) return value.GetValue<string>();
            return string.Concat(((JsonArray)message["content"]!)
                .OfType<JsonObject>()
                .Where(b => b["type"]?.GetValue<string>() == "text")
                .Select(b => b["text"]!.GetValue<string>()));
        }

        private static HashSet<string> ToolUseIds(JsonObject message) => BlockIds(message, "tool_use", "id");

        public static HashSet<string> ToolResultIds(JsonObject message) => BlockIds(message, "tool_result", "tool_use_id");

        private static HashSet<string> BlockIds(JsonObject message, string type, string idField) =>
            message["content"] is JsonArray blocks
                ? blocks.OfType<JsonObject>()
                    .Where(b => b["type"]?.GetValue<string>() == type && b[idField] is JsonValue)
                    .Select(b => b[idField]!.GetValue<string>())
                    .ToHashSet()
                : [];

        private static int CountBlocks(JsonObject message, string type) =>
            message["content"] is JsonArray blocks ? blocks.OfType<JsonObject>().Count(b => b["type"]?.GetValue<string>() == type) : 0;
    }
}
