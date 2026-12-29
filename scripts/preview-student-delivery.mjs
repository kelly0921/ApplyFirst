// Local-only planner. Never invoke a Worker endpoint, send mail or persist recipient data.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { runProactiveDelivery } from '../workers/applyfirst-watch-worker.js';
import { STUDENT_WORKSPACE_IDS_SQL } from '../workers/beta-metrics.js';

if (process.argv[2] !== '--remote') throw Error('Pass --remote for a read-only D1 snapshot.');
const config = Object.fromEntries([...readFileSync('wrangler.watch.toml','utf8')
  .matchAll(/^(PROACTIVE_\w+) = "([^"]+)"/gm)].map(([,k,v])=>[k,v]));
const queries = new Map();
let snapshot, frozen = false;
function read() {
  frozen = true;
  if (![...queries.keys()][0].includes(STUDENT_WORKSPACE_IDS_SQL)) throw Error('Missing student scope');
  const sql = [...queries.keys()].join(';\n');
  const result = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js',
    'd1','execute','applyfirst-watch','--config','wrangler.watch.toml','--remote','--json','--command',sql],
    { encoding:'utf8', maxBuffer: 16000000, stdio:['ignore','pipe','ignore'] });
  const rows = JSON.parse(result);
  if (rows.length !== queries.size || rows.some(r=>!r.success)) throw Error('Incomplete snapshot');
  return rows;
}
const DB = { prepare(statement) {
  if (!/^\s*select\b/i.test(statement) || statement.includes(';')) throw Error('Expected a single SELECT');
  const sql = statement.replace('request.unsubscribe_token as unsubscribeToken', "'' as unsubscribeToken")
    .replace('from watch_requests request\n     where request.status', 'from watch_requests request\n     where request.workspace_id in (' + STUDENT_WORKSPACE_IDS_SQL + ') and request.status');
  return { all() {
    if (!queries.has(sql)) {
      if (frozen) throw Error('Planner changed its inputs');
      queries.set(sql,queries.size);
    }
    snapshot ??= Promise.resolve().then(read);
    return snapshot.then(rows=>rows[queries.get(sql)]);
  }};
}};
globalThis.fetch = async () => { throw Error('External requests disabled'); };
for (const scheduled of [true,false]) {
  const out = await runProactiveDelivery({...config,DB},{dryRun:true,scheduled});
  const rows = (await snapshot)[0].results;
  const ids = new Map(rows.map((r,i)=>[r.id,i+1]));
  console.log(scheduled?'Current scheduled window':'All windows (hypothetical)',ids.size,'subscriptions',out.generatedAt);
  for (const row of out.results) console.log(ids.get(row.watchRequestId),row.status,row.entrySource||'',
    row.items.map(i=>i.programId).join(', '));
}
