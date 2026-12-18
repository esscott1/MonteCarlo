// Checks the AI Gordon's browser engine (wwwroot/gordon-ai.js; run by ci.yml: node --test) through a fake page and a fake
// fetch that streams recorded NDJSON: a reply is shown as it streams, tool calls reach the page and their results go back
// with the question's id, the conversation is kept in sessionStorage, and refusals report what the panel says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const wwwroot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'MonteCarloSimulation.Web', 'wwwroot');
const context = { window: {}, TextDecoder, JSON };
vm.runInNewContext(readFileSync(join(wwwroot, 'gordon-ai.js'), 'utf8'), context);
const { create, format, changes, LEAVING, KEY } = context.window.GordonAi;
const plain = (value) => JSON.parse(JSON.stringify(value));

function fakeStorage() {
    const items = new Map();
    return {
        items,
        getItem: (key) => (items.has(key) ? items.get(key) : null),
        setItem: (key, value) => items.set(key, String(value)),
        removeItem: (key) => items.delete(key),
    };
}

const stream = (...events) => new Response(events.map((e) => JSON.stringify(e)).join('\n') + '\n', {
    status: 200, headers: { 'Content-Type': 'application/x-ndjson' },
});
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// A fetch that answers each call with the next scripted response, recording each request's body
function fakeFetch(...responses) {
    const requests = [];
    const send = async (url, init) => {
        requests.push({ url, body: JSON.parse(init.body) });
        const next = responses.shift();
        if (!next) throw new Error('No more scripted responses.');
        return typeof next === 'function' ? next() : next;
    };
    return { send, requests };
}

function engine({ responses, tools = {}, language = () => 'en', storage = fakeStorage() }) {
    const fetch = fakeFetch(...responses);
    const calls = [];
    const page = { tools: Object.fromEntries(Object.entries(tools).map(([name, run]) => [name, async (input) => { calls.push({ name, input: plain(input) }); return run(input); }])) };
    const gordon = create({ page, pageName: 'runner', language, fetch: fetch.send, storage });
    return { gordon, requests: fetch.requests, calls, storage };
}

// What the panel is told, in order
function listener() {
    const heard = [];
    return {
        heard,
        on: {
            question: (q) => heard.push(['question', q.remaining]),
            text: (delta) => heard.push(['text', delta]),
            tool: (name) => heard.push(['tool', name]),
            toolDone: (name, result) => heard.push(['toolDone', name, plain(result)]),
        },
    };
}

test('a question streams its reply and is kept in sessionStorage', async () => {
    const { gordon, requests, storage } = engine({
        responses: [stream(
            { type: 'question', id: 'q1', remaining: 49 },
            { type: 'text', delta: 'Hello, ' },
            { type: 'text', delta: 'I can help.' },
            { type: 'usage', inputTokens: 900, outputTokens: 12, cacheReadTokens: 0 },
            { type: 'done', stop: 'end' },
        )],
    });
    const { heard, on } = listener();

    const outcome = await gordon.ask('Hi', on);

    assert.deepEqual(plain(outcome), { ok: true });
    assert.deepEqual(heard, [['question', 49], ['text', 'Hello, '], ['text', 'I can help.']]);
    assert.deepEqual(requests[0], { url: '/api/gordon/turn', body: { page: 'runner', language: 'en', questionId: null, messages: [{ role: 'user', content: 'Hi' }] } });
    const kept = JSON.parse(storage.getItem(KEY));
    assert.equal(kept.version, 1);
    assert.equal(kept.mode, 'ai');
    assert.deepEqual(kept.messages, [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: [{ type: 'text', text: 'Hello, I can help.' }] },
    ]);
});

test('tool calls run on the page and their results go back with the question id', async () => {
    const { gordon, requests, calls } = engine({
        responses: [
            stream(
                { type: 'question', id: 'q7', remaining: 10 },
                { type: 'text', delta: 'Setting that up.' },
                { type: 'tool', id: 't1', name: 'set_inputs', input: { monthlySpending: 7000 } },
                { type: 'tool', id: 't2', name: 'run_scenario', input: {} },
                { type: 'done', stop: 'tool' },
            ),
            stream({ type: 'text', delta: '82 of 99 markets lasted.' }, { type: 'done', stop: 'end' }),
        ],
        tools: {
            set_inputs: () => ({ set: ['monthlySpending'], locked: [], invalid: {} }),
            run_scenario: () => ({ ok: true, digest: { survived: 82, total: 99 } }),
        },
    });
    const { heard, on } = listener();

    const outcome = await gordon.ask('What if I spend $7,000 a month?', on);

    assert.deepEqual(plain(outcome), { ok: true });
    assert.deepEqual(calls, [{ name: 'set_inputs', input: { monthlySpending: 7000 } }, { name: 'run_scenario', input: {} }]);
    assert.deepEqual(heard.map((h) => h.slice(0, 2)), [
        ['question', 10], ['text', 'Setting that up.'], ['tool', 'set_inputs'], ['toolDone', 'set_inputs'],
        ['tool', 'run_scenario'], ['toolDone', 'run_scenario'], ['text', '82 of 99 markets lasted.'],
    ]);
    const second = requests[1].body;
    assert.equal(second.questionId, 'q7');
    assert.deepEqual(second.messages.slice(1), [
        {
            role: 'assistant', content: [
                { type: 'text', text: 'Setting that up.' },
                { type: 'tool_use', id: 't1', name: 'set_inputs', input: { monthlySpending: 7000 } },
                { type: 'tool_use', id: 't2', name: 'run_scenario', input: {} },
            ],
        },
        {
            role: 'user', content: [
                { type: 'tool_result', tool_use_id: 't1', content: JSON.stringify({ set: ['monthlySpending'], locked: [], invalid: {} }) },
                { type: 'tool_result', tool_use_id: 't2', content: JSON.stringify({ ok: true, digest: { survived: 82, total: 99 } }) },
            ],
        },
    ]);
});

test('a run past the question limit is answered by the server and never asked of the page', async () => {
    const limitResult = { ok: false, error: 'Run limit reached for this question.' };
    const { gordon, requests, calls } = engine({
        responses: [
            stream(
                { type: 'question', id: 'q1', remaining: 3 },
                { type: 'tool', id: 't4', name: 'run_scenario', input: {}, result: limitResult },
                { type: 'done', stop: 'tool' },
            ),
            stream({ type: 'text', delta: 'That needs a new question.' }, { type: 'done', stop: 'end' }),
        ],
        tools: { run_scenario: () => assert.fail('the page must not run it') },
    });

    await gordon.ask('Try five more spending levels', {});

    assert.deepEqual(calls, []);
    assert.deepEqual(requests[1].body.messages.at(-1).content, [{ type: 'tool_result', tool_use_id: 't4', content: JSON.stringify(limitResult) }]);
});

test('a tool the page lacks or that throws answers with an error, and the question carries on', async () => {
    const { gordon, requests } = engine({
        responses: [
            stream(
                { type: 'question', id: 'q1', remaining: 3 },
                { type: 'tool', id: 'a', name: 'find_optimal', input: {} },
                { type: 'tool', id: 'b', name: 'get_page_state', input: {} },
                { type: 'done', stop: 'tool' },
            ),
            stream({ type: 'text', delta: 'Done.' }, { type: 'done', stop: 'end' }),
        ],
        tools: { get_page_state: () => { throw new Error('form missing'); } },
    });

    assert.deepEqual(plain(await gordon.ask('Hi', {})), { ok: true });
    const results = requests[1].body.messages.at(-1).content.map((r) => JSON.parse(r.content));
    assert.deepEqual(results, [{ ok: false, error: 'This page has no find_optimal.' }, { ok: false, error: 'form missing' }]);
});

test('the language is read at each send', async () => {
    let language = 'en';
    const { gordon, requests } = engine({
        responses: [
            stream({ type: 'question', id: 'q1', remaining: 2 }, { type: 'text', delta: 'Hi.' }, { type: 'done', stop: 'end' }),
            stream({ type: 'question', id: 'q2', remaining: 1 }, { type: 'text', delta: 'Hola.' }, { type: 'done', stop: 'end' }),
        ],
        language: () => language,
    });

    await gordon.ask('Hello', {});
    language = 'es';
    await gordon.ask('Hola', {});

    assert.deepEqual(requests.map((r) => r.body.language), ['en', 'es']);
    assert.equal(requests[1].body.messages.length, 3);
});

test('the AI switched off or failing reports the script fallback, and the question is left unasked', async () => {
    for (const response of [
        json(503, { message: "Gordon's conversation is unavailable right now.", fallback: 'script' }),
        stream({ type: 'question', id: 'q1', remaining: 49 }, { type: 'error', message: "Gordon couldn't answer just now.", fallback: 'script' }),
        stream({ type: 'question', id: 'q1', remaining: 49 }, { type: 'text', delta: 'Half a rep' }),
        () => { throw new TypeError('Failed to fetch'); },
    ]) {
        const { gordon, storage } = engine({ responses: [response] });
        assert.deepEqual(plain(await gordon.ask('Hi', {})), { fallback: 'script' });
        assert.deepEqual(JSON.parse(storage.getItem(KEY)).messages, []);
    }
});

test('refusals say why: the hourly limit, access ended, a message too long', async () => {
    const cases = [
        [json(429, { message: 'Too many.', retryAt: '2026-12-18T17:52:00Z', limit: 50 }), { limited: true, retryAt: '2026-12-18T17:52:00Z' }],
        [json(403, { message: 'Plus.' }), { expired: true }],
        [json(400, { errors: { messages: ['A message may be at most 2,000 characters.'] } }), { tooLong: true, limit: 2000 }],
        [json(400, { errors: { page: ['Unknown page.'] } }), { invalid: true, message: 'Unknown page.' }],
    ];
    for (const [response, expected] of cases) {
        const { gordon, storage } = engine({ responses: [response] });
        assert.deepEqual(plain(await gordon.ask('Hi', {})), expected);
        assert.deepEqual(JSON.parse(storage.getItem(KEY)).messages, []);
    }
});

test('a question that runs out of calls closes the transcript with Gordon, so the next question can follow', async () => {
    const { gordon, storage } = engine({
        responses: [
            stream({ type: 'question', id: 'q1', remaining: 5 }, { type: 'tool', id: 't1', name: 'get_page_state', input: {} }, { type: 'done', stop: 'tool' }),
            stream({ type: 'done', stop: 'limit' }),
        ],
        tools: { get_page_state: () => ({ page: 'runner' }) },
    });

    assert.deepEqual(plain(await gordon.ask('Keep going', {})), { questionLimit: true });
    const messages = JSON.parse(storage.getItem(KEY)).messages;
    assert.deepEqual(messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
});

test('the conversation carries over to a new engine on the same storage, and reset ends it', async () => {
    const storage = fakeStorage();
    const first = engine({ storage, responses: [stream({ type: 'question', id: 'q1', remaining: 1 }, { type: 'text', delta: 'Hi.' }, { type: 'done', stop: 'end' })] });
    await first.gordon.ask('Hello', {});
    first.gordon.saveEntries([{ who: 'visitor', text: 'Hello' }, { who: 'gordon', text: 'Hi.' }]);

    const second = engine({ storage, responses: [] });
    assert.deepEqual(plain(second.gordon.entries), [{ who: 'visitor', text: 'Hello' }, { who: 'gordon', text: 'Hi.' }]);
    second.gordon.mode = 'script';
    assert.equal(JSON.parse(storage.getItem(KEY)).mode, 'script');

    second.gordon.reset();
    assert.equal(storage.getItem(KEY), null);
    assert.equal(second.gordon.mode, 'ai');
    assert.deepEqual(plain(second.gordon.entries), []);
});

test('format escapes markup and keeps only bold, paragraphs and lists', () => {
    assert.equal(format('<img src=x onerror=alert(1)> **82%** lasted'), '<p>&lt;img src=x onerror=alert(1)&gt; <strong>82%</strong> lasted</p>');
    assert.equal(format('Two things:\n- spend less\n- work longer\n\nThen:\n1. run it'),
        '<p>Two things:</p><ul><li>spend less</li><li>work longer</li></ul><p>Then:</p><ol><li>run it</li></ol>');
    assert.equal(format('Line one\nline two'), '<p>Line one<br>line two</p>');
});

test('changes compares two runs figure by figure, so Gordon never subtracts', () => {
    const before = { ok: true, rate: 0.7, survived: 70, median: 900000, lower: 0, medianShort: null, lowerShort: 12000, monthly: 8000 };
    const after = { ok: true, rate: 0.84, survived: 84, median: 1200000, lower: 150000, medianShort: null, lowerShort: null, monthly: 7500 };

    const result = plain(changes(before, after));

    assert.deepEqual(result.survived, { before: 70, after: 84, difference: 14 });
    assert.deepEqual(result.monthly, { before: 8000, after: 7500, difference: -500 });
    assert.deepEqual(result.lowerShort, { before: 12000, after: null, difference: null });
    assert.equal(result.medianShort, undefined);
    assert.equal(changes(null, after), null);
    assert.equal(changes(before, { ok: false, message: 'Birthdate is required.' }), null);
});

test('a tool that changes the page waits across it, and the next page resumes the question with its result', async () => {
    const storage = fakeStorage();
    const optimizer = engine({
        storage,
        responses: [stream(
            { type: 'question', id: 'q3', remaining: 20 },
            { type: 'text', delta: 'Opening it in the Scenario runner.' },
            { type: 'tool', id: 'h1', name: 'open_in_scenario_runner', input: {} },
            { type: 'done', stop: 'tool' },
        )],
        tools: { open_in_scenario_runner: () => LEAVING },
    });

    assert.deepEqual(plain(await optimizer.gordon.ask('Show me that year by year', {})), { leaving: true });
    assert.deepEqual(plain(JSON.parse(storage.getItem(KEY)).pending), { questionId: 'q3', toolUseId: 'h1', name: 'open_in_scenario_runner', before: 0, results: [] });

    // The Scenario runner, after the hand-off's run
    const runner = engine({ storage, responses: [stream({ type: 'text', delta: '83 of 99 lasted.' }, { type: 'done', stop: 'end' })] });
    assert.equal(runner.gordon.pending.name, 'open_in_scenario_runner');
    const outcome = await runner.gordon.resume({ ok: true, digest: { survived: 83, total: 99 } }, {});

    assert.deepEqual(plain(outcome), { ok: true });
    assert.equal(runner.requests[0].body.questionId, 'q3');
    assert.deepEqual(runner.requests[0].body.messages.at(-1), {
        role: 'user', content: [{ type: 'tool_result', tool_use_id: 'h1', content: JSON.stringify({ ok: true, digest: { survived: 83, total: 99 } }) }],
    });
    const kept = JSON.parse(storage.getItem(KEY));
    assert.equal(kept.pending, null);
    assert.deepEqual(kept.messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant']);
});
