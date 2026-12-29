import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewResearchIntake } from '../tools/research-intake-preview.mjs';

const fixture = JSON.parse(readFileSync(new URL('../data/fixtures/research-intake-preview.json', import.meta.url), 'utf8'));
const run = (payload = fixture.payload, state = {}, existing = fixture.existing, sourceId = fixture.sourceId) =>
  previewResearchIntake(payload, { sourceId, existing, state });
const one = changes => ({ schema: 'applyfirst.research.v1', candidates: [{ ...fixture.payload.candidates[0], ...changes }] });

test('five fixture outcomes preserve decisions without live effects', () => {
  const before = JSON.stringify(fixture);
  const result = run();
  assert.deepEqual(result.results.map(x => x.action), ['unchanged', 'propose_update', 'propose_new_edition', 'needs_review', 'needs_review']);
  assert.equal(result.results[1].preservedDecision, 'rejected');
  assert.equal(result.newProposals, 4);
  assert.equal(result.liveWrites, 0);
  assert.equal(result.studentEvents, 0);
  assert.equal(result.sourceVerificationPerformed, false);
  assert.ok(result.state.proposals.every(p => p.independentVerificationRequired));
  assert.equal(JSON.stringify(fixture), before);
});

test('replay and duplicate observations create no extra proposals; unresolved work remains retryable', () => {
  const first = run();
  const state = JSON.stringify(first.state);
  const replay = run(fixture.payload, first.state);
  assert.equal(replay.newProposals, 0);
  assert.equal(replay.state.proposals.length, 4);
  assert.equal(replay.results.filter(x => x.action === 'needs_review').length, 2);
  assert.equal(JSON.stringify(first.state), state);
  const otherSource = run(fixture.payload, first.state, fixture.existing, 'fixture:second-source');
  assert.equal(otherSource.newProposals, 0);
});

test('older evidence cannot propose a status regression', () => {
  const result = run(one({ observedAt: '2026-12-01', applicationStatus: 'closed' }));
  assert.equal(result.results[0].action, 'ignored_stale');
  assert.equal(result.newProposals, 0);
});

test('same record key cannot silently become a different edition or region', () => {
  for (const changes of [{ edition: '2028' }, { region: 'Canada' }]) {
    const result = run(one(changes));
    assert.equal(result.results[0].reason, 'record_key_collision');
  }
});

test('a distinct region is proposed separately and meaningful application query values survive', () => {
  const result = run(one({ recordKey: 'new-region', region: 'Canada', applicationUrl: 'https://example.invalid/apply?jobId=123&cohort=2027' }));
  assert.equal(result.results[0].action, 'propose_region_variant');
  assert.equal(result.state.proposals[0].candidate.applicationUrl, 'https://example.invalid/apply?jobId=123&cohort=2027');
});

test('malformed records and mixed prose fail before any proposed state changes', () => {
  for (const changes of [{ observedAt: '2026-02-30' }, { officialUrl: 'javascript:alert(1)' },
    { officialUrl: 'https://name:secret@example.invalid/' }, { region: '' }, { personalNotes: 'private' }]) {
    assert.throws(() => run(one(changes)));
  }
  assert.throws(() => run({ ...fixture.payload, prose: 'Mixed research log' }));
  assert.throws(() => run({ ...fixture.payload, candidates: Array(101).fill(fixture.payload.candidates[0]) }));
  const state = run().state, copy = JSON.stringify(state);
  assert.throws(() => run({ ...fixture.payload, candidates: [...fixture.payload.candidates, { invalid: true }] }, state));
  assert.equal(JSON.stringify(state), copy);
});

test('an inaccessible observation can be retried when its evidence changes', () => {
  const payload = one({ verified: false, sourceAccess: 'inaccessible' });
  const blocked = run(payload);
  assert.equal(blocked.state.receipts.length, 0);
  const recovered = run(one({ verified: true, sourceAccess: 'accessible' }), blocked.state);
  assert.equal(recovered.results[0].action, 'unchanged');
});

test('pending and same-batch evidence prevent older proposals in either order', () => {
  const fresh = { ...fixture.payload.candidates[0], recordKey: 'future', edition: '2030' };
  const stale = { ...fresh, observedAt: '2026-11-01', applicationStatus: 'closed' };
  const payload = candidates => ({ schema: 'applyfirst.research.v1', candidates });
  const first = run(payload([fresh]), {}, []);
  const later = run(payload([stale]), first.state, []);
  assert.equal(later.results[0].action, 'ignored_stale');
  assert.equal(later.newProposals, 0);
  for (const candidates of [[fresh, stale], [stale, fresh]]) {
    const result = run(payload(candidates), {}, []);
    assert.equal(result.newProposals, 1);
    assert.equal(result.results.filter(x => x.action === 'ignored_stale').length, 1);
  }
});

test('record-key collisions include the whole batch and pending proposals', () => {
  const base = fixture.payload.candidates[0];
  const records = [base, { ...base, edition: '2028' }, { ...base, region: 'Canada' }];
  for (const candidates of [records, [...records].reverse()]) {
    const result = run({ schema: 'applyfirst.research.v1', candidates }, {}, []);
    assert.ok(result.results.every(x => x.action === 'needs_review' && x.reason === 'record_key_collision'));
    assert.equal(result.state.receipts.length, 0);
  }
  const first = run(one({}), {}, []);
  const conflict = run(one({ edition: '2028' }), first.state, []);
  assert.equal(conflict.results[0].reason, 'record_key_collision');
  const replayWithCollision = run({ schema: 'applyfirst.research.v1', candidates: records }, first.state, []);
  assert.ok(replayWithCollision.results.every(x => x.reason === 'record_key_collision'));
});

test('unverified observations retain an unambiguous existing decision', () => {
  const candidate = { ...fixture.payload.candidates[1], verified: false, sourceAccess: 'inaccessible', observedAt: '2026-11-01' };
  const result = run({ schema: 'applyfirst.research.v1', candidates: [candidate] });
  assert.equal(result.results[0].action, 'needs_review');
  assert.equal(result.results[0].existingId, fixture.existing[1].id);
  assert.equal(result.results[0].preservedDecision, 'rejected');
});

test('newer repeated facts still advance the preview evidence watermark', () => {
  const first = run(one({ observedAt: '2026-12-30' }));
  assert.equal(first.newProposals, 0);
  const stale = run(one({ observedAt: '2026-12-29', applicationStatus: 'closed' }), first.state);
  assert.equal(stale.results[0].action, 'ignored_stale');
  assert.equal(stale.newProposals, 0);
  const pending = run(one({ recordKey: 'future', edition: '2030' }), {}, []);
  const observedAgain = run(one({ recordKey: 'future', edition: '2030', observedAt: '2026-12-30' }), pending.state, []);
  assert.equal(observedAgain.newProposals, 0);
  const olderChange = run(one({ recordKey: 'future', edition: '2030', observedAt: '2026-12-29', applicationStatus: 'closed' }), observedAgain.state, []);
  assert.equal(olderChange.results[0].action, 'ignored_stale');
});
