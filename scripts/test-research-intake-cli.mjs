import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const failing = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const withTemp = (contents, fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'intake-cli-'));
  try {
    const file = join(dir, 'input.json');
    if (contents !== undefined) writeFileSync(file, contents);
    return fn(file);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const assertConcise = (result, pattern) => {
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /^Preview failed: /);
  assert.match(result.stderr, pattern);
  assert.doesNotMatch(result.stderr, /\n\s+at |node:internal/);
  assert.equal(result.stderr.trim().split('\n').length, 1);
};

test('missing fixture fails concisely', () => {
  withTemp(undefined, file => assertConcise(failing(file), /Cannot read input file/));
});

test('malformed JSON fails concisely in either argument order', () => {
  withTemp('{ nope', file => {
    assertConcise(failing(file), /not valid JSON/);
    assertConcise(failing('--summary', file), /not valid JSON/);
    assertConcise(failing(file, '--summary'), /not valid JSON/);
  });
});

test('invalid intake payloads fail concisely', () => {
  withTemp('null', file => assertConcise(failing(file), /JSON object/));
  withTemp('{"sourceId":"x","payload":{"schema":"bad","candidates":[]}}', file =>
    assertConcise(failing(file), /applyfirst\.research\.v1/));
  withTemp('{"sourceId":"x","payload":{"schema":"applyfirst.research.v1","candidates":[{}]}}', file =>
    assertConcise(failing('--summary', file), /Missing or invalid recordKey/));
});

test('unsupported options fail concisely before or after a path', () => {
  assertConcise(failing('--summry'), /Unsupported option --summry/);
  assertConcise(failing('--summry', fixturePath), /Unsupported option --summry/);
  assertConcise(failing(fixturePath, '--summry'), /Unsupported option --summry/);
  assertConcise(failing('--summary', '-x'), /Unsupported option -x/);
});

test('multiple input paths fail concisely', () => {
  assertConcise(failing(fixturePath, fixturePath), /at most one input file/);
  assertConcise(failing('--summary', fixturePath, fixturePath), /at most one input file/);
});

test('directory input fails concisely before reading', () => {
  const dir = mkdtempSync(join(tmpdir(), 'intake-cli-dir-'));
  try {
    assertConcise(failing(dir), /not a regular file/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('named pipe without a writer fails promptly instead of hanging', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'intake-cli-fifo-'));
  try {
    const fifo = join(dir, 'input.fifo');
    const made = spawnSync('mkfifo', [fifo], { encoding: 'utf8' });
    if (made.error || made.status !== 0) return; // mkfifo unavailable on this platform
    const result = spawnSync(process.execPath, [script, fifo], { encoding: 'utf8', timeout: 2000, killSignal: 'SIGKILL' });
    assert.equal(result.error, undefined, 'preview must not hang on a named pipe');
    assert.equal(result.status, 1);
    assertConcise(result, /not a regular file/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('input over 1 MiB fails concisely', () => {
  withTemp(' '.repeat(1024 * 1024 + 1), file => assertConcise(failing(file), /exceeds 1 MiB/));
});
