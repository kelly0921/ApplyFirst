import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewInbox, filterInbox, loadReviewPages, sourceDecisions } from '../src/review-inbox.js';

test('a concurrent page change cannot produce a misleading total', async () => {
  const first = { total: 2, candidates: [{id:'a'}] };
  for (const next of [first, {total:2,candidates:[]}, {total:3,candidates:[{id:'b'}]}]) {
    await assert.rejects(loadReviewPages(path => path.includes('offset') ? next : first, '/queue'), /Refresh/);
  }
});

test('keep independent recovery and evidence work while hiding URL-only source reminders', () => {
  const items = [{independentReview:false}, {independentReview:true,independentState:'Needs Review',state:'Source Candidate Review'},
    {state:'Fetch Error',independentReview:true}];
  assert.deepEqual(sourceDecisions({groups:[{key:'attention',items}]}).map(x=>x.state),['Needs Review','Fetch Error']);
});

const rows = buildReviewInbox({
  alerts: ['opening', 'deadline', 'source_change', 'opening'].map((candidateType, id) => ({
    candidateType, id, programId: 'program-' + id,
  })),
  sources: [{ programId: 'p', programName: 'Fellowship', action: 'Check deadline' }],
  urls: [{ id: 1, program_id: 'summer', candidate_url: 'https://example.org/apply' }],
  research: ['candidate', 'verified', 'added', 'monitored', 'rejected'].map((status, id) => ({
    id, status, organization: 'Example Foundation',
  })),
});

test('alerts first, server order within priority, stable keys across queues', () => {
  assert.deepEqual(rows.map(row => row.key), [
    'alert:1', 'alert:0', 'alert:3', 'alert:2', 'source:p', 'url:1',
    'research:0', 'research:1', 'research:2',
  ]);
  assert.deepEqual(rows.slice(-3).map(row => row.action), ['Verify program', 'Confirm addition', 'Confirm monitoring']);
});

test('search combines category, program, host and organization without changing priority', () => {
  assert.deepEqual(filterInbox(rows, 'all', '  '), rows);
  assert.deepEqual(filterInbox(rows, 'url', 'EXAMPLE summer'), [rows[5]]);
  assert.equal(filterInbox(rows, 'research', 'example').length, 3);
  assert.equal(filterInbox(rows, 'alert', 'fellowship').length, 0);
  assert.deepEqual(filterInbox(rows, 'all', 'opening'), [rows[1], rows[2]]);
  assert.deepEqual(filterInbox([], 'all', ''), []);
});
