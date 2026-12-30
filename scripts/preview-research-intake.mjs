import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { previewResearchIntake } from '../tools/research-intake-preview.mjs';

if (process.argv.includes('--help')) {
  console.log('Usage: npm run research:intake:preview -- [--summary] [approved-fixture.json]\n--summary prints compact counts only.\nOffline JSON input only; no Notion reads, files written, queue updates or notifications.\nInput errors print "Preview failed: <reason>" to stderr and exit with status 1.');
  process.exit(0);
}

const fail = message => {
  console.error(`Preview failed: ${String(message).replace(/\s+/g, ' ').slice(0, 300)}`);
  process.exit(1);
};

let summary = false;
const paths = [];
for (const arg of process.argv.slice(2)) {
  if (arg === '--summary') summary = true;
  else if (arg.startsWith('-')) fail(`Unsupported option ${arg.slice(0, 60)}; supported: --summary, --help`);
  else paths.push(arg);
}
if (paths.length > 1) fail('Expected at most one input file path');
const path = paths[0] ?? fileURLToPath(new URL('../data/fixtures/research-intake-preview.json', import.meta.url));

let output;
try {
  let text;
  try {
    const stats = statSync(path);
    if (!stats.isFile()) throw new Error('Preview input is not a regular file');
    if (stats.size > 1024 * 1024) throw new Error('Preview input exceeds 1 MiB');
    text = readFileSync(path, 'utf8');
  } catch (error) {
    if (error.message === 'Preview input exceeds 1 MiB' || error.message === 'Preview input is not a regular file') throw error;
    throw new Error(`Cannot read input file (${error.code ?? 'unreadable'})`);
  }
  let input;
  try { input = JSON.parse(text); } catch { throw new Error('Input is not valid JSON'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Input must be a JSON object');
  const first = previewResearchIntake(input.payload, { sourceId: input.sourceId, existing: input.existing, state: input.state });
  const replay = previewResearchIntake(input.payload, { sourceId: input.sourceId, existing: input.existing, state: first.state });
  output = summary
    ? { mode: first.mode, totalCandidates: first.results.length, newProposals: first.newProposals,
      replayNewProposals: replay.newProposals, liveWrites: 0, studentEvents: 0, sourceVerificationPerformed: false }
    : { mode: first.mode, firstPass: { newProposals: first.newProposals, results: first.results },
      replay: { newProposals: replay.newProposals, results: replay.results }, liveWrites: 0, studentEvents: 0,
      sourceVerificationPerformed: false };
} catch (error) {
  fail(error instanceof TypeError ? 'Invalid intake input structure' : error?.message ?? error);
}
console.log(JSON.stringify(output, null, 2));
