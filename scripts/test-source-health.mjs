import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchDays, sourceRows, visibleSources } from '../src/source-health.js';

const generatedAt = '2026-01-02T00:30:00.000Z';
const at = hours => new Date(Date.parse(generatedAt) + hours * 3600000).toISOString();
const items = Array.from({ length: 12 }, (_, i) => ({
  sourceId: 'page' + i, programId: 'p' + i, programName: 'Fellowship ' + i,
  lastHttpStatus: 200, sourceCheckedAt: at(-2), nextCheckAt: at(i), activeWatchCount: i,
}));
Object.assign(items[2], { needsAttention: true, state: 'Alert Review' });
Object.assign(items[3], { lastErrorMessage: 'Blocked' });
Object.assign(items[4], { sourceCheckedAt: '', lastHttpStatus: null });
Object.assign(items[5], { nextCheckAt: at(24) });
Object.assign(items[6], { nextCheckAt: at(25) });
Object.assign(items[7], { nextCheckAt: '', isDue: true });
const rows = sourceRows({ generatedAt, groups: [{ items }] });
test('automatic retries remain visible as failures without filling the manual review inbox', () => {
  const list = sourceRows({ generatedAt, groups: [{items:[{...items[0],state:'Retry scheduled',lastErrorMessage:'Timed out',needsAttention:false}]}] });
  assert.equal(visibleSources(list,'retrying','','priority').length,1);
  assert.equal(visibleSources(list,'failed','','priority').length,1);
  assert.equal(visibleSources(list,'attention','','priority').length,0);
});
test('full directory retains every source and separates fetch failures from review flags', () => {
  assert.equal(rows.length, 12);
  assert.deepEqual(visibleSources(rows, 'attention', '', 'priority').map(x => x.health), ['unreadable', 'review']);
  assert.equal(rows[4].health, 'unknown');
  assert.equal(visibleSources(rows, 'healthy', 'FELLOWSHIP 1', 'watchers')[0].id, 'page11');
  assert.equal(visibleSources(rows, 'watched', '', 'name').length, 11);
});

test('cycle evidence stays separate from failed fetches, verification expiry and pending decisions', () => {
  const cases = [
    [{result:'Registration closed'}, 'closed'],
    [{result:'Deadline passed', needsAttention:true, state:'Alert Review'}, 'closed'],
    [{result:'Listing expired'}, 'stale'],
    [{result:'Old-cycle signal'}, 'historical'],
    [{result:'Audited opening window passed'}, 'healthy'],
    [{sourceCheckedAt:'', lastCheckedAt:at(-1), result:'Registration closed'}, 'unknown'],
    [{lastHttpStatus:410, result:'Registration closed'}, 'gone'],
    [{lastHttpStatus:404}, 'missing'],
    [{lastHttpStatus:401, manual:{active:true}}, 'blocked'],
    [{lastErrorMessage:'Access challenge', manual:{expired:true}}, 'blocked'],
    [{lastHttpStatus:429}, 'limited'],
    [{lastHttpStatus:null, lastErrorMessage:'Network timeout'}, 'temporary'],
  ];
  const directory = sourceRows({generatedAt, groups:[{items:cases.map(([props]) => ({...items[0], ...props}))}]});
  assert.deepEqual(directory.map(row=>row.health), cases.map(([,kind])=>kind));
  const find = (key,q='') => visibleSources(directory,key,q,'priority');
  assert.equal(find('failed').length,6);
  assert.equal(find('expired').length,1);
  assert.equal(find('verified').length,1);
  assert.equal(find('attention','blocked').length,1);
  assert.equal(find('attention','closed cycle').length,1);
  assert.equal(find('gone','410').length,1);
});
test('schedule boundaries are relative to the Worker snapshot', () => {
  assert.deepEqual(rows.slice(0, 3).map(row => row.schedule), ['due', 'soon', 'today']);
  assert.deepEqual(rows.slice(5, 8).map(row => row.schedule), ['today', 'later', 'due']);
});
test('UTC fetch history includes today, preserves gaps and distinguishes missing history', () => {
  assert.deepEqual(fetchDays({ generatedAt }), []);
  const days = fetchDays({ generatedAt, fetchHistory: [{ day: '2025-12-27', checks: 6, successful: 4 }] });
  assert.equal(days.length, 7);
  assert.equal(days[0].failed, 2);
  assert.equal(days[6].day, '2026-01-02');
  assert.equal(days[6].checks, 0);
});
