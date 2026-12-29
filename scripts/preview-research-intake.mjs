import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { previewResearchIntake } from '../tools/research-intake-preview.mjs';

if (process.argv.includes('--help')) {
  console.log('Usage: npm run research:intake:preview -- [--summary] [approved-fixture.json]\n--summary prints compact counts only.\nOffline JSON input only; no Notion reads, files written, queue updates or notifications.');
  process.exit(0);
}
const summary = process.argv.includes('--summary');
const path = process.argv.slice(2).find(arg => arg !== '--summary') ?? fileURLToPath(new URL('../data/fixtures/research-intake-preview.json', import.meta.url));
if (statSync(path).size > 1024 * 1024) throw new Error('Preview input exceeds 1 MiB');
const input = JSON.parse(readFileSync(path, 'utf8'));
const first = previewResearchIntake(input.payload, { sourceId: input.sourceId, existing: input.existing, state: input.state });
const replay = previewResearchIntake(input.payload, { sourceId: input.sourceId, existing: input.existing, state: first.state });
if (summary) {
  console.log(JSON.stringify({ mode: first.mode, totalCandidates: first.results.length, newProposals: first.newProposals,
    replayNewProposals: replay.newProposals, liveWrites: 0, studentEvents: 0, sourceVerificationPerformed: false }, null, 2));
  process.exit(0);
}
console.log(JSON.stringify({ mode: first.mode, firstPass: { newProposals: first.newProposals, results: first.results },
  replay: { newProposals: replay.newProposals, results: replay.results }, liveWrites: 0, studentEvents: 0,
  sourceVerificationPerformed: false }, null, 2));
