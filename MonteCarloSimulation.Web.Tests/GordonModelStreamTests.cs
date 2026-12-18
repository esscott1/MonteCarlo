using System.Text;

namespace MonteCarloSimulation.Web.Tests
{
    // The Messages API's server-sent events, as Foundry streams them, read into Gordon's model events
    public sealed class GordonModelStreamTests
    {
        private static async Task<List<GordonModelEvent>> ReadAsync(string sse)
        {
            using var stream = new MemoryStream(Encoding.UTF8.GetBytes(sse));
            var events = new List<GordonModelEvent>();
            await foreach (var e in GordonModel.ReadEventsAsync(stream, CancellationToken.None)) events.Add(e);
            return events;
        }

        private const string ToolReply = """
            event: message_start
            data: {"type":"message_start","message":{"id":"msg_1","usage":{"input_tokens":120,"cache_creation_input_tokens":30,"cache_read_input_tokens":2400,"output_tokens":1}}}

            event: ping
            data: {"type":"ping"}

            event: content_block_start
            data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Let me "}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"run that."}}

            event: content_block_stop
            data: {"type":"content_block_stop","index":0}

            event: content_block_start
            data: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"toolu_1","name":"set_inputs","input":{}}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\"monthly"}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"Spending\": 8500}"}}

            event: content_block_stop
            data: {"type":"content_block_stop","index":1}

            event: content_block_start
            data: {"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_2","name":"run_scenario","input":{}}}

            event: content_block_stop
            data: {"type":"content_block_stop","index":2}

            event: message_delta
            data: {"type":"message_delta","delta":{"stop_reason":"tool_use","stop_sequence":null},"usage":{"output_tokens":42}}

            event: message_stop
            data: {"type":"message_stop"}

            """;

        [Fact]
        public async Task Text_Tools_Usage_AndStop_AreReadInOrder()
        {
            var events = await ReadAsync(ToolReply);

            Assert.Collection(events,
                e => Assert.Equal("Let me ", Assert.IsType<GordonTextDelta>(e).Text),
                e => Assert.Equal("run that.", Assert.IsType<GordonTextDelta>(e).Text),
                e =>
                {
                    var tool = Assert.IsType<GordonToolUse>(e);
                    Assert.Equal(("toolu_1", "set_inputs"), (tool.Id, tool.Name));
                    Assert.Equal(8500, (int)tool.Input["monthlySpending"]!);
                },
                e =>
                {
                    var tool = Assert.IsType<GordonToolUse>(e);
                    Assert.Equal(("toolu_2", "run_scenario"), (tool.Id, tool.Name));
                    Assert.Empty(tool.Input.AsObject());
                },
                // Input counts the cache write; the cache read is reported apart; output is the final count
                e => Assert.Equal(new GordonModelUsage(150, 42, 2400), e),
                e => Assert.Equal(new GordonModelStop("tool_use"), e));
        }

        [Fact]
        public async Task A_PlainReply_EndsTheTurn()
        {
            var events = await ReadAsync("""
                data: {"type":"message_start","message":{"usage":{"input_tokens":10,"output_tokens":1}}}
                data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello."}}
                data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":3}}

                """);

            Assert.Equal<GordonModelEvent>(
                [new GordonTextDelta("Hello."), new GordonModelUsage(10, 3, 0), new GordonModelStop("end_turn")], events);
        }

        [Fact]
        public async Task An_ErrorMidReply_Throws()
        {
            await Assert.ThrowsAsync<GordonModelException>(() => ReadAsync("""
                data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}
                event: error
                data: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}

                """));
        }
    }
}
