import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./preview-research-intake.mjs', import.meta.url));
const fixturePath = fileURLToPath(new URL('../data/fixtures/research-intake-preview.json', import.meta.url));
const run = (...args) => execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('--summary agrees with the full preview and stays offline', () => {
  const full = JSON.parse(run());
  for (const args of [['--summary'], ['--summary', fixturePath], [fixturePath, '--summary']]) {
    const summary = JSON.parse(run(...args));
    assert.deepEqual(Object.keys(summary), ['mode', 'totalCandidates', 'newProposals', 'replayNewProposals',
      'liveWrites', 'studentEvents', 'sourceVerificationPerformed']);
    assert.equal(summary.mode, full.mode);
    assert.equal(summary.totalCandidates, full.firstPass.results.length);
    assert.equal(summary.newProposals, full.firstPass.newProposals);
    assert.equal(summary.replayNewProposals, full.replay.newProposals);
    assert.equal(summary.liveWrites, 0);
    assert.equal(summary.studentEvents, 0);
    assert.equal(summary.sourceVerificationPerformed, false);
  }
});

test('default output and --help still work', () => {
  const full = JSON.parse(run(fixturePath));
  assert.ok(full.firstPass && full.replay);
  assert.match(run('--help'), /--summary/);
});
