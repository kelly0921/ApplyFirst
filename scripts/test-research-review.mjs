import test from 'node:test';
import assert from 'node:assert/strict';
import { pageChange, researchRecords, stages, webPage } from '../src/research.js';

test('review links only open absolute HTTP pages without embedded credentials', () => {
  for (const value of ['', undefined, '/apply', 'javascript:void(0)', 'https://user:pass@example.org']) {
    assert.equal(webPage(value), null);
  }
  assert.equal(webPage('https://example.org/apply').host, 'example.org');
});

test('URL review distinguishes host changes, identical links and missing data', () => {
  const compare = candidate_url => pageChange({ currentOfficialUrl: 'https://example.org', candidate_url });
  assert.equal(compare('https://EXAMPLE.org/'), 'Same URL');
  assert.equal(compare('https://example.org/apply'), 'Same host');
  assert.equal(compare('https://careers.example.org'), 'Different host');
  assert.equal(compare('file:///tmp'), 'Invalid URL');
  assert.equal(pageChange({ candidate_url: 'https://example.org' }), 'No current page');
});

test('active research excludes closed records but every stage is independently reachable', () => {
  const records = Object.keys(stages).map(status => ({ id: status, status }));
  assert.deepEqual(researchRecords(records).map(row => row.item.status), ['candidate', 'verified', 'added']);
  for (const record of records) {
    const rows = researchRecords(records, record.status);
    assert.deepEqual(rows.map(row => row.item), [record]);
    assert.equal(rows[0].key, 'research:' + record.id);
  }
});
