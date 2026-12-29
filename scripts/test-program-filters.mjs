import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultFilters, matchesAdvanced, matchesYear } from '../src/program-filters.js';
import { opportunities, getVerificationState, getMonitorSignal } from '../src/opportunities.js';

test('class year includes programs available to every year while the all-years filter stays specific', () => {
  const open = { classYears: ['All class years'] };
  const restricted = { classYears: ['Freshman', 'Sophomore'] };
  for (const year of ['Freshman', 'Sophomore', 'Junior', 'All class years', 'all']) {
    assert.equal(matchesYear(open, year), true);
  }
  assert.equal(matchesYear(restricted, 'Junior'), false);
  assert.equal(matchesYear(restricted, 'All class years'), false);
  assert.equal(matchesYear(restricted, 'Freshman'), true);
  assert.equal(matchesYear(restricted, 'all'), true);
});

test('advanced criteria combine and reset without mutating the catalog or the draft', () => {
  const draft = Object.freeze({ ...defaultFilters, roleTrack: 'Software Engineering', category: 'Fellowship' });
  const list = opportunities.filter(item => matchesAdvanced(item, draft));
  assert.ok(list.length > 0);
  assert.ok(list.every(item => item.category === 'Fellowship'));
  assert.ok(list.length < opportunities.filter(item => item.category === 'Fellowship').length);
  assert.ok(opportunities.every(item => matchesAdvanced(item, defaultFilters)));
  for (const item of list) {
    assert.equal(matchesAdvanced(item, { ...draft, timing: item.timing }), true);
    assert.equal(matchesAdvanced(item, { ...draft, timing: 'different' }), false);
    assert.equal(matchesAdvanced(item, { ...draft, priority: 'recommended' }),
      ['high', 'watch'].includes(getMonitorSignal(item).priority));
  }
});

test('mobile filter drafts combine year and status with the same criteria as desktop', () => {
  const filters = { ...defaultFilters, classYear: 'Sophomore', status: 'open', category: 'Fellowship' };
  const results = opportunities.filter(item => matchesAdvanced(item, filters));
  assert.deepEqual(results, opportunities.filter(item =>
    matchesYear(item, 'Sophomore') && item.status === 'open' && item.category === 'Fellowship'));
  assert.ok(opportunities.filter(item => matchesAdvanced(item, { ...filters, status: 'all' })).length > results.length);
});

test('confirmation is only applied in internal review', () => {
  const item = opportunities[0];
  const filters = { ...defaultFilters, verification: 'different' };
  assert.equal(matchesAdvanced(item, filters, false), true);
  assert.equal(matchesAdvanced(item, filters, true), false);
  assert.equal(matchesAdvanced(item, { ...filters, verification: getVerificationState(item) }, true), true);
});
