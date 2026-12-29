import assert from 'node:assert/strict';
import { directoryLinks, planQueries } from '../workers/discovery-planning.js';
import { quotaState } from '../workers/discovery-limits.js';

const src = { source_volatility:'moving_cycle_page', program_name:'Sample Science Fellowship',
  url:'https://example.org/programs', discoveryQueries:[{query:'one'},{query:'two'},{query:'one'}],
  discoveryCheckIntervalHours:24 };
const tag = href => '<a href="'+href+'">Apply for the Sample Science Fellowship</a>';
const result = directoryLinks(src,[tag('/programs'),tag('/science'),tag('/science'),tag('//invalid.com'),
  tag('/login?key=abc'),tag('/#abc'),'<a href="/jobs">Apply for jobs</a>'].join(''));
assert.deepEqual(result.map(r=>r.candidateUrl),['https://example.org/science']);
assert.equal(planQueries(src,false,'2027-01-01').length,2);
assert.notEqual(planQueries(src,true,'2027-01-01')[0],planQueries(src,true,'2027-01-02')[0]);
const migrated = {day_key:'2026-12-25',month_count:1800,paused_until:'2027-01-01T00:00:00Z',reason:'provider_quota'};
assert.equal(quotaState(migrated,'brave',new Date('2026-12-31T23:59:59Z')).reason,'provider_quota');
assert.equal(quotaState(migrated,'brave',new Date(migrated.paused_until)).reason,null);
