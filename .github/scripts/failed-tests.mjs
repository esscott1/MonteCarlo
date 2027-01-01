// Writes a Markdown summary of .NET test results (TRX files, `dotnet test --logger trx`): each project's failing tests, or
// that everything passed. nightly.yml adds it to the run's summary.
//   node .github/scripts/failed-tests.mjs */TestResults/*.trx
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = text => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : ENTITIES[name] ?? whole);

const attribute = (tag, name) => {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match ? decode(match[1]) : '';
};

// A test's name can hold its arguments, so any text: everything Markdown or HTML could read becomes a character reference
const escape = text => text.replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} .,:()"'=-]/gu, c => `&#${c.codePointAt(0)};`);

// One file's results: how many tests ran, the names of those that failed, and whether the run itself reached its end
export function readTrx(xml) {
  const results = [...xml.matchAll(/<UnitTestResult\s[^>]*>/g)].map(match => match[0]);
  const failed = results.filter(tag => !['Passed', 'NotExecuted'].includes(attribute(tag, 'outcome'))).map(tag => attribute(tag, 'testName'));
  const outcome = attribute(xml.match(/<ResultSummary\s[^>]*>/)?.[0] ?? '', 'outcome');
  return { total: results.length, failed, finished: failed.length > 0 || outcome === 'Completed' };
}

// files: [{ project, xml }]
export function summarize(files) {
  if (files.length === 0) return '## No test results\n\nNo result files were written: the build, or the run itself, failed. See the log.\n';
  const projects = files.map(({ project, xml }) => ({ project, ...readTrx(xml) }));
  const total = projects.reduce((sum, p) => sum + p.total, 0);
  const failed = projects.reduce((sum, p) => sum + p.failed.length, 0);
  const broken = projects.filter(p => p.failed.length > 0 || !p.finished);
  if (broken.length === 0)
    return `## All ${total} tests passed\n\n${projects.map(p => `- ${escape(p.project)}: ${p.total}`).join('\n')}\n`;
  const sections = broken.map(p => [
    `### ${escape(p.project)}`, '',
    ...p.failed.map(name => `- ${escape(name)}`),
    ...(p.finished ? [] : ['- The run stopped before it finished. See the log.']), ''
  ].join('\n'));
  return [failed > 0 ? `## ${failed} of ${total} tests failed` : '## The tests did not finish', '', ...sections].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // <project>/TestResults/<file>.trx; a pattern that matched nothing arrives as itself
  const files = process.argv.slice(2).filter(path => existsSync(path))
    .map(path => ({ project: path.split(/[\\/]/).at(-3) ?? path, xml: readFileSync(path, 'utf8') }));
  process.stdout.write(summarize(files));
}
