import { execFileSync } from 'node:child_process';
import { getMonitoringReadiness, opportunities, monitoringOnlySources } from '../src/opportunities.js';

// Read only program-level state. Never export contact or workspace identifiers.
const query = `
with programs as (
  select program_id,max(enabled) enabled from official_sources group by program_id
), watches as (
  select w.program_id,count(*) watches,sum(exists(
    select 1 from watch_requests r where r.workspace_id=w.workspace_id
    and r.status='active' and coalesce(r.unsubscribed_at,'')=''
    and trim(coalesce(r.email,''))!='' and coalesce(r.notification_consent_at,'')!=''
  )) configured from beta_program_watches w where w.is_watching=1 group by w.program_id
)
select p.program_id id,p.enabled,c.delivery_enabled,c.verified,c.monitoring_ready,
  a.status,coalesce(w.watches,0) watches,coalesce(w.configured,0) configured
from programs p left join program_delivery_catalog c using(program_id)
left join program_alert_states a using(program_id) left join watches w using(program_id)
union all select program_id,0,null,null,null,null,watches,configured from watches
where program_id not in (select program_id from programs)`;

const remote = process.argv.includes('--remote');
const live = new Map();
if (remote) {
  function read(sql) {
    const output = execFileSync(process.execPath, [
      'node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'applyfirst-watch',
      '--config', 'wrangler.watch.toml', '--remote', '--command', sql, '--json',
    ], { encoding: 'utf8' });
    const [response] = JSON.parse(output);
    if (!response.success || !response.results.length) throw new Error('No D1 audit data');
    return response.results;
  }
  for (const row of read(query)) live.set(row.id, row);
  const [schema] = read("select count(*) installed from sqlite_master where name='program_delivery_readiness'");
  if (schema.installed) {
    for (const row of read('select program_id,decision from program_delivery_readiness')) {
      const record = live.get(row.program_id);
      if (record) record.decision = row.decision;
    }
  }
}

const catalog = new Map([...opportunities, ...monitoringOnlySources].map(p => [p.id, p]));
const publicIds = new Set(opportunities.map(p => p.id));
const rows = Array.from(new Set([...catalog.keys(), ...live.keys()]), id => {
  const p = catalog.get(id);
  const d = live.get(id);
  const local = [];
  if (p) {
    if (p.monitoringEnabled === false) local.push('Monitoring off');
    if (p.deliveryEnabled === false) local.push('Delivery off');
    if (!p.statusReviewedAt) local.push('No status review date');
    if (p.confidence !== 'high') local.push('Confidence below high');
    if (p.status === 'verifyManually') local.push('Manual review');
    local.push(...getMonitoringReadiness(p).blockers);
  } else local.push('Missing from seed');
  const gates = [];
  if (!d?.enabled) gates.push('No enabled source');
  if (d?.delivery_enabled == null) gates.push('No delivery row');
  else {
    if (!d.delivery_enabled) gates.push('Delivery off');
    if (!d.verified) gates.push('Unverified');
    if (!d.monitoring_ready) gates.push('Monitoring not ready');
  }
  const watchOnly = d?.decision === 'watch_only';
  return { id, public: publicIds.has(id), local, ...(remote && {
    gates, watchOnly, decision: d?.decision, status: d?.status,
    heldSignal: !watchOnly && gates.length > 0 && ['open', 'deadline', 'open_review'].includes(d?.status),
    watches: d?.watches || 0, configured: d?.configured || 0,
  }) };
});
const summary = {};
for (const [scope, group] of Object.entries({
  public: rows.filter(r => r.public), other: rows.filter(r => !r.public),
})) {
  const count = fn => group.filter(fn).length;
  const sum = fn => group.reduce((n, r) => n + fn(r), 0);
  summary[scope] = {
    total: group.length, seedReady: count(r => !r.local.length),
    flagOnly: count(r => r.local.length === 1 && r.local[0] === 'Delivery off'),
    ...(remote && {
      liveReady: count(r => !r.gates.length),
      liveTimingWatchOnly: count(r => r.watchOnly),
      heldSignals: count(r => r.heldSignal),
      readinessMismatch: count(r => Boolean(r.local.length) !== Boolean(r.gates.length)),
      watches: sum(r => r.watches), configured: sum(r => r.configured),
      configuredAndReady: sum(r => r.gates.length ? 0 : r.configured),
    }),
  };
}
console.log(JSON.stringify({ summary, rows }, null, 2));
