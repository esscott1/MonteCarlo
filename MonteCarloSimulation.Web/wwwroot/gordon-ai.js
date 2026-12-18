// Gordon's AI conversation (Plus, while Observe's AI switch is on): the engine behind gordon.js's panel. No DOM of its
// own. A visitor's message goes to POST /api/gordon/turn, which relays one model turn as newline-delimited JSON; when
// Gordon asks for tools, the page runs them with its own controls (page.tools, in gordon.js) and their results go back
// with the question's id, until Gordon's reply is complete. The conversation lives in this tab's sessionStorage
// (gordonConversation), so it carries across the Scenario runner and the Optimizer and ends with the session; the server
// keeps none of it.
window.GordonAi = (() => {
    const KEY = 'gordonConversation';
    const VERSION = 1;

    // { version, messages: the Messages API transcript, entries: what the panel shows, pending: a tool call waiting
    // across a page change, mode: 'ai' | 'script' }
    const empty = () => ({ version: VERSION, messages: [], entries: [], pending: null, mode: 'ai' });

    function load(storage) {
        try {
            const saved = JSON.parse(storage.getItem(KEY));
            if (saved?.version === VERSION && Array.isArray(saved.messages) && Array.isArray(saved.entries)) return { ...empty(), ...saved };
        } catch { /* none kept, or not readable: a new conversation */ }
        return empty();
    }

    function save(storage, conversation) {
        try { storage.setItem(KEY, JSON.stringify(conversation)); } catch { /* kept for this page only */ }
    }

    function clear(storage) {
        try { storage.removeItem(KEY); } catch { /* nothing kept */ }
    }

    // The stream's events, one JSON object per line (as Inputs.readEvents reads the Optimizer's)
    async function readEvents(response, onEvent) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffered = '';
        for (;;) {
            const { value, done } = await reader.read();
            buffered += decoder.decode(value, { stream: !done });
            let newline;
            while ((newline = buffered.indexOf('\n')) >= 0) {
                const line = buffered.slice(0, newline).trim();
                buffered = buffered.slice(newline + 1);
                if (line) onEvent(JSON.parse(line));
            }
            if (done) break;
        }
        if (buffered.trim()) onEvent(JSON.parse(buffered));
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    // Gordon's text as HTML: escaped, with **bold**, paragraphs at blank lines and "- " or "1. " lines as lists - the
    // little markdown Claude writes - and nothing else, so a reply can never add markup of its own
    function format(text) {
        const inline = (line) => escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        const blocks = [];
        let list = null;
        let paragraph = [];
        const flushParagraph = () => {
            if (paragraph.length) blocks.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
            paragraph = [];
        };
        const flushList = () => {
            if (list) blocks.push(`<${list.tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join('')}</${list.tag}>`);
            list = null;
        };
        for (const raw of String(text).split('\n')) {
            const line = raw.trim();
            const bullet = /^[-*•]\s+(.*)$/.exec(line);
            const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
            if (bullet || numbered) {
                flushParagraph();
                const tag = bullet ? 'ul' : 'ol';
                if (list?.tag !== tag) flushList();
                list ??= { tag, items: [] };
                list.items.push((bullet ?? numbered)[1]);
            } else if (!line) {
                flushParagraph();
                flushList();
            } else {
                flushList();
                paragraph.push(line);
            }
        }
        flushParagraph();
        flushList();
        return blocks.join('');
    }

    // Each figure two run digests share (RunStory.facts), before and after, with the difference, so Gordon compares a
    // what-if without calculating; null when either run didn't finish
    const COMPARED = ['rate', 'survived', 'median', 'lower', 'medianShort', 'lowerShort', 'monthly'];
    function changes(before, after) {
        if (!before?.ok || !after?.ok) return null;
        const result = {};
        for (const name of COMPARED) {
            const [a, b] = [before[name], after[name]];
            if (typeof a !== 'number' && typeof b !== 'number') continue;
            result[name] = { before: a ?? null, after: b ?? null, difference: typeof a === 'number' && typeof b === 'number' ? b - a : null };
        }
        return result;
    }

    // What a tool returns when it changes the page (the Optimizer's Run in Scenario runner): its result is sent from the
    // next page with resume
    const LEAVING = Object.freeze({ leaving: true });

    // page: { tools: { name: async (input) => result } }; pageName: 'runner' | 'optimizer'; language: () => 'en' | 'es',
    // read at each send, so a language switch applies from the next reply on
    function create({ page, pageName, language, fetch: send = (...args) => fetch(...args), storage }) {
        let conversation = load(storage);
        const persist = () => save(storage, conversation);

        async function post(questionId) {
            return send('/api/gordon/turn', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ page: pageName, language: language(), questionId, messages: conversation.messages }),
            });
        }

        // A refused turn, as the panel tells it
        async function refusal(response, newQuestion) {
            const body = await response.json().catch(() => ({}));
            if (response.status === 429) return { limited: true, retryAt: body.retryAt ?? null };
            if (response.status === 403) return { expired: true };
            if (response.status === 400) {
                const errors = body.errors ?? {};
                const message = Object.values(errors).flat()[0] ?? null;
                const limit = /([\d,]+) characters/.exec(message ?? '');
                if (newQuestion && limit) return { tooLong: true, limit: Number(limit[1].replace(/,/g, '')) };
                return { invalid: true, message };
            }
            // 503 (the AI switched off or not set up) and anything else: the scripted guide instead
            return { fallback: 'script' };
        }

        async function runTool(tool) {
            // A run past the question's limit, which the server answered itself: sent back as it is
            if (tool.result !== undefined && tool.result !== null) return tool.result;
            const run = page.tools?.[tool.name];
            if (!run) return { ok: false, error: `This page has no ${tool.name}.` };
            try {
                return (await run(tool.input ?? {})) ?? { ok: true };
            } catch (err) {
                return { ok: false, error: err?.message ?? String(err) };
            }
        }

        // A question through to Gordon's complete reply, from wherever it stands: questionId null for a new one (the
        // visitor's text already last in the transcript). before: the transcript's length before the question, which a
        // question that gets no answer goes back to, so it can be asked again.
        async function carryOn(questionId, before, on) {
            const fail = (outcome) => {
                conversation.messages.length = before;
                conversation.pending = null;
                persist();
                return outcome;
            };

            for (;;) {
                let response;
                try {
                    response = await post(questionId);
                } catch {
                    return fail({ fallback: 'script' });
                }
                if (!response.ok) return fail(await refusal(response, questionId === null));

                let reply = '';
                const tools = [];
                let stop = null;
                let failed = false;
                try {
                    await readEvents(response, (event) => {
                        switch (event.type) {
                            case 'question':
                                questionId = event.id;
                                on.question?.({ remaining: event.remaining });
                                break;
                            case 'text':
                                reply += event.delta;
                                on.text?.(event.delta);
                                break;
                            case 'tool':
                                tools.push({ id: event.id, name: event.name, input: event.input, result: event.result });
                                break;
                            case 'done':
                                stop = event.stop;
                                break;
                            case 'error':
                                failed = true;
                                break;
                            default:
                                break;
                        }
                    });
                } catch {
                    failed = true;
                }
                if (failed || !stop) return fail({ fallback: 'script' });

                if (stop === 'limit') {
                    // The question's model calls or tokens ran out: the transcript gets a closing reply, so the next
                    // question follows Gordon's turn
                    const last = conversation.messages[conversation.messages.length - 1];
                    if (last.role === 'user') {
                        conversation.messages.push({ role: 'assistant', content: [{ type: 'text', text: reply || 'I stopped here: this question reached its limit.' }] });
                    }
                    persist();
                    return { questionLimit: true };
                }

                const content = [];
                if (reply) content.push({ type: 'text', text: reply });
                tools.forEach((tool) => content.push({ type: 'tool_use', id: tool.id, name: tool.name, input: tool.input ?? {} }));
                if (content.length === 0) content.push({ type: 'text', text: '…' });
                conversation.messages.push({ role: 'assistant', content });

                if (stop !== 'tool' || tools.length === 0) {
                    persist();
                    return { ok: true };
                }

                const results = [];
                for (const tool of tools) {
                    if (conversation.pending) {
                        // The page is changing: a later tool in the same turn isn't run
                        results.push(toolResult(tool.id, { ok: false, error: 'Not run: the page changed.' }));
                        continue;
                    }
                    on.tool?.(tool.name, tool.input ?? {});
                    const result = await runTool(tool);
                    if (result === LEAVING) {
                        // Its result comes from the next page (resume): kept with the question, across the page change
                        conversation.pending = { questionId, toolUseId: tool.id, name: tool.name, before, results: null };
                        continue;
                    }
                    on.toolDone?.(tool.name, result);
                    results.push(toolResult(tool.id, result));
                }
                if (conversation.pending) {
                    conversation.pending.results = results;
                    persist();
                    return { leaving: true };
                }
                conversation.messages.push({ role: 'user', content: results });
                persist();
            }
        }

        const toolResult = (id, result) => ({ type: 'tool_result', tool_use_id: id, content: JSON.stringify(result) });

        // One visitor message through to Gordon's complete reply. on: { question({ remaining }), text(delta),
        // tool(name, input), toolDone(name, result) }. Resolves to { ok }, { questionLimit }, { leaving } (a tool is
        // changing the page; the next page resumes) or why it didn't get an answer ({ fallback: 'script' },
        // { limited, retryAt }, { expired }, { tooLong, limit }, { invalid, message }); a question that got no answer
        // leaves the transcript as it was, so it can be asked again.
        async function ask(text, on = {}) {
            const before = conversation.messages.length;
            conversation.messages.push({ role: 'user', content: text });
            return carryOn(null, before, on);
        }

        // The tool that changed the page, answered on the new one: the question carries on from there
        async function resume(result, on = {}) {
            const pending = conversation.pending;
            if (!pending) return { ok: false };
            conversation.pending = null;
            on.toolDone?.(pending.name, result);
            const results = [...pending.results];
            // In the order Gordon asked for them
            const asked = conversation.messages[conversation.messages.length - 1].content.filter((c) => c.type === 'tool_use').map((c) => c.id);
            const at = asked.indexOf(pending.toolUseId);
            results.splice(at < 0 ? results.length : at, 0, toolResult(pending.toolUseId, result));
            conversation.messages.push({ role: 'user', content: results });
            persist();
            return carryOn(pending.questionId, pending.before, on);
        }

        return {
            ask,
            resume,
            get pending() { return conversation.pending; },
            get entries() { return conversation.entries; },
            get mode() { return conversation.mode; },
            set mode(value) {
                conversation.mode = value;
                persist();
            },
            // The panel's record of what was said, kept with the transcript
            saveEntries(entries) {
                conversation.entries = entries;
                persist();
            },
            reset() {
                conversation = empty();
                clear(storage);
            },
        };
    }

    return { create, format, changes, load, clear, readEvents, LEAVING, KEY };
})();
