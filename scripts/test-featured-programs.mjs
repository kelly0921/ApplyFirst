import { test } from 'node:test';
import assert from 'node:assert/strict';
import { featuredPrograms } from '../src/featured-programs.js';

const ids = ['seo-tech-developer-core', 'akuna-trading-sneak-peek-2027-may',
  'claude-corps-2027', 'apple-swift-student-challenge-2027'];
const now = Date.parse('2026-12-29T12:30:00Z');
const records = ids.map(id => ({ id, url: 'https://example.org', status: 'open', confidence: 'high' }));
const fresh = { lastCheckedAt: '2026-12-29T12:00:00Z', confidence: 'high', status: 'open' };

test('recent high-confidence program status takes priority over static cards', () => {
  const picks = featuredPrograms(records, { [ids[3]]: fresh }, now);
  assert.equal(picks.length, 3);
  assert.equal(picks[0].id, ids[3]);
  assert.deepEqual(picks.map(item => item.displayStatus), ['open', null, null]);
});

test('closed and expired programs rotate out of featured examples', () => {
  const items = [{ ...records[0], deadline: 'December 25, 2026' }, records[1],
    { ...records[2], status: 'closed' }, records[3]];
  const result = featuredPrograms(items, { [ids[1]]: { status: 'closed' } }, now);
  assert.deepEqual(result.map(item => item.id), [ids[3]]);
});

test('no opening claims on stale, missing, inconsistent or uncertain evidence', () => {
  for (const signal of [undefined, { ...fresh, confidence: 'medium' }, { ...fresh, status: 'watching' },
    { ...fresh, lastCheckedAt: '2026-12-26T12:00:00Z' }, { ...fresh, lastCheckedAt: '2027-01-01' },
    { ...fresh, lastCheckedAt: '' }]) {
    assert.equal(featuredPrograms(records, { [ids[0]]: signal }, now)[0].displayStatus, null);
  }
  for (const edit of [{ hasLocalVerificationEdit: true }, { statusReviewedAt: '2026-12-29T12:20:00Z' }]) {
    assert.equal(featuredPrograms([{ ...records[0], ...edit }], { [ids[0]]: fresh }, now)[0].displayStatus, null);
  }
});
