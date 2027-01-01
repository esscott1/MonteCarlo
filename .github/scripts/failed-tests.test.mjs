import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTrx, summarize } from './failed-tests.mjs';

const result = (name, outcome) =>
  `<UnitTestResult executionId="1" testId="2" testName="${name}" computerName="x" duration="00:00:01.5" outcome="${outcome}" />`;

const trx = (results, outcome) =>
  `<?xml version="1.0" encoding="utf-8"?><TestRun id="1" name="x"><Results>${results.join('\n')}</Results>` +
  `<ResultSummary outcome="${outcome}"><Counters total="${results.length}" /></ResultSummary></TestRun>`;

const passing = trx([result('A.One', 'Passed'), result('A.Two', 'Passed')], 'Completed');
const failing = trx([result('B.One', 'Passed'), result('B.Two(name: &quot;x&quot;)', 'Failed'), result('B.Three', 'NotExecuted')], 'Failed');

test('reads each result, a failed one by its full name', () => {
  assert.deepEqual(readTrx(passing), { total: 2, failed: [], finished: true });
  assert.deepEqual(readTrx(failing), { total: 3, failed: ['B.Two(name: "x")'], finished: true });
});

test('says all passed, with the count', () => {
  const text = summarize([{ project: 'Core.Tests', xml: passing }, { project: 'Web.Tests', xml: passing }]);
  assert.match(text, /^## All 4 tests passed\n/);
  assert.match(text, /- Core\.Tests: 2\n- Web\.Tests: 2\n$/);
});

test('names the failing tests under their project, and no passing project', () => {
  const text = summarize([{ project: 'Core.Tests', xml: passing }, { project: 'Web.Tests', xml: failing }]);
  assert.match(text, /^## 1 of 5 tests failed\n/);
  assert.match(text, /### Web\.Tests\n\n- B\.Two\(name: "x"\)\n/);
  assert.doesNotMatch(text, /Core\.Tests/);
});

test('a run that stopped early is never reported as passed', () => {
  const text = summarize([{ project: 'Web.Tests', xml: trx([result('A.One', 'Passed')], 'Failed') }]);
  assert.match(text, /^## The tests did not finish\n/);
  assert.match(text, /### Web\.Tests\n\n- The run stopped before it finished/);
  assert.doesNotMatch(text, /passed/);
});

test('without result files it says so', () => {
  assert.match(summarize([]), /^## No test results\n/);
});

test('a test name cannot add Markdown or HTML to the summary', () => {
  const name = 'T(s: &quot;&lt;img src=x&gt; [a](b) `c` **d** |&#xA;# e&quot;)';
  const line = summarize([{ project: 'P', xml: trx([result(name, 'Failed')], 'Failed') }]).split('\n').find(l => l.startsWith('- '));
  assert.doesNotMatch(line.slice(2), /[<>[\]`*|]/);
  assert.match(line, /img src=x/);
  assert.match(line, /&#35; e/);
});

test('run on files, it takes the project from the folder and ignores a pattern that matched nothing', () => {
  const script = fileURLToPath(new URL('./failed-tests.mjs', import.meta.url));
  const folder = mkdtempSync(join(tmpdir(), 'failed-tests-'));
  try {
    const results = join(folder, 'Web.Tests', 'TestResults');
    mkdirSync(results, { recursive: true });
    writeFileSync(join(results, 'run.trx'), failing);
    const run = (...files) => execFileSync(process.execPath, [script, ...files], { encoding: 'utf8' });
    assert.match(run(join(results, 'run.trx')), /### Web\.Tests\n\n- B\.Two/);
    assert.match(run(join(folder, '*', 'TestResults', '*.trx')), /^## No test results/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
