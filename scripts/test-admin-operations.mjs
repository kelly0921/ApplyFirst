import test from 'node:test';
import assert from 'node:assert/strict';
import { activityMatches, eventTime, parseProgramIds, searchLimits } from '../src/admin-operations.js';

const events = Array.from({length: 24}, (_, index) => ({
  category: ['source', 'alert', 'url', 'search'][index % 4],
  needsAttention: index % 3 === 0,
  meta: ['Example.org'], title: 'Program ' + index,
}));

test('all loaded events remain searchable by category, attention and metadata', () => {
  assert.equal(activityMatches(events, 'all', '').length, 24);
  assert.equal(activityMatches(events, 'attention', '').length, 8);
  for (const key of ['source', 'alert', 'url', 'search']) {
    assert.equal(activityMatches(events, key, ' EXAMPLE.ORG ').length, 6);
  }
  assert.deepEqual(activityMatches(events, 'search', 'program 23'), [events[23]]);
});

test('activity sorts SQLite timestamps as UTC alongside ISO timestamps', () => {
  assert.equal(eventTime('2026-11-27 02:00:00'), eventTime('2026-11-26T20:00:00-06:00'));
  assert.equal(eventTime('invalid'), 0);
});

const draft = { programIds: '', limit: '5', maxQueriesPerProgram: '3', maxResultsPerQuery: '5' };
test('targeted searches count distinct IDs and ignore the queue limit', () => {
  const programIds = 'one, two\r\none, ';
  assert.deepEqual(parseProgramIds(programIds), ['one','two']);
  assert.equal(searchLimits(draft).budget, 15);
  assert.equal(searchLimits({...draft, programIds, limit:''}).budget, 6);
});

test('bounds match the discovery worker and reject fractional and oversized runs', () => {
  for (const [key, max] of [['limit',20], ['maxQueriesPerProgram',8], ['maxResultsPerQuery',10]]) {
    assert.equal(searchLimits({...draft, [key]:max}).valid, true);
    for (const bad of ['', 'abc', -1, 0, 1.5, max+1]) assert.equal(searchLimits({...draft, [key]:bad}).valid, false);
  }
  assert.equal(searchLimits({...draft, programIds:Array.from({length:21},(_,i)=>i).join(',')}).valid, false);
});
