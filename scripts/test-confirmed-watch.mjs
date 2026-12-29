import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { runProactiveDelivery, classifySourceText, confirmedOpeningStop, buildReadinessItem } from '../workers/applyfirst-watch-worker.js';
import { allowsProgramEmail, confirmationKey, timingConfirmationKey, needsLiveForm, intakeAcceptsAlerts } from '../src/confirmed-watch.js';
import { opportunities } from '../src/opportunities.js';
import { canOfferWatchEmail, programNotice } from '../src/notification-status.js';

const db = new DatabaseSync(':memory:');
for (const file of readdirSync('cloudflare/d1').filter(f => f.endsWith('.sql')).sort()) {
  db.exec(readFileSync('cloudflare/d1/' + file, 'utf8'));
}
const seed = execFileSync(process.execPath, ['scripts/export-d1-watch-seed.mjs'], {
  encoding: 'utf8', maxBuffer: 8_000_000,
});
db.exec(seed);
for (const id of [...opportunities.filter(p => p.id.startsWith('sig-')).map(p => p.id),
  'recurse-center', 'clickhouse-goodwork-hackathon-2027', 'bain-capital-investors-of-tomorrow']) {
  const schedule = db.prepare('select * from source_schedule_profiles where program_id=?').get(id);
  assert.equal(schedule.curated_deadline, null, id);
  assert.doesNotMatch(schedule.discovery_queries_json + schedule.schedule_note, /August 3, 2027|September 9, 2027/);
  assert.ok(!db.prepare('select deadline from program_delivery_catalog where program_id=?').get(id)?.deadline, id);
}
assert.equal(db.prepare('select curated_deadline from source_schedule_profiles where program_id=?')
  .get('bank-of-america-student-leaders').curated_deadline, 'February 15, 2027 at 11:59 PM ET');
const archived = 'code2040-fellows-program';
assert.ok(!opportunities.some(o => o.id === archived));
assert.equal(db.prepare('select enabled from official_sources where program_id=?').get(archived).enabled, 0);
assert.equal(db.prepare('select discovery_queries_json from source_schedule_profiles where program_id=?').get(archived).discovery_queries_json, '[]');
for (const id of [archived, 'bloomberg-nextgen-leadership-summit']) {
  assert.ok(!db.prepare('select 1 from program_delivery_catalog where program_id=? and delivery_enabled=1').get(id));
}
const env = { DB: { batch: statements => statements.map(stmt => stmt.run()), prepare(sql) {
  const stmt = db.prepare(sql);
  let args = [];
  return {
    bind(...values) { args = values; return this; },
    all: () => ({ results: stmt.all(...args) }),
    first: () => stmt.get(...args),
    run: () => ({ meta: stmt.run(...args) }),
  };
} } };
const reviewed = opportunities.filter(p => p.requiresConfirmation);
for (const id of ['develop-for-good-student-projects',
  'perplexity-ai-expert-advisor-fellows', 'amazon-future-engineer-scholarship',
  'acm-w-research-conference-scholarships', 'codepath-applied-ai-engineering']) {
  const route = db.prepare('select decision from program_delivery_readiness where program_id=?').get(id);
  assert.ok(route && !['ready', 'watch_only'].includes(route.decision), id);
}
const ey = opportunities.filter(p => /expedition ey|exp\+/i.test(p.name));
assert.equal(ey.length, 1);
assert.equal(ey[0].discoveryScope, 'core');
assert.equal(ey[0].status, 'expectedSoon');
assert.ok(ey[0].tags.includes('EXP+'));
assert.ok(!ey[0].openDate && !ey[0].deadline && !ey[0].applicationUrl);
assert.equal(db.prepare("select enabled from official_sources where program_id='expedition-ey'").get().enabled, 0);
assert.equal(db.prepare("select count(*) n from program_delivery_catalog where program_id='expedition-ey' and delivery_enabled=1").get().n, 0);
assert.equal(reviewed.length, 25);
for (const p of reviewed) {
  if (p.closedEdition) {
    const row = db.prepare('select * from program_delivery_catalog where program_id=?').get(p.id);
    assert.equal(row.current_status, 'closed');
    assert.equal(row.delivery_enabled, 0);
    assert.equal(row.monitoring_ready, 0);
    continue;
  }
  assert.ok(db.prepare(`select 1 from program_delivery_catalog where program_id=?
    and delivery_enabled=1 and verified=1 and monitoring_ready=1`).get(p.id), p.id);
  const program = { ...p, programId: p.id, verified: true, status: 'open' };
  const recipient = { workspaceId: 'w', consentAt: '2026-12-01', contactMethod: 'email' };
  const watch = { isWatching: true, confirmationKey: confirmationKey(p.id) };
  const allowed = (r = {}, w = {}, date = '2026-12-19', verified = true) =>
    allowsProgramEmail(program, { ...recipient, ...r }, { ...watch, ...w }, { currentStatusVerified: verified }, date);
  if (p.id === 'microsoft-explore-watch') {
    assert.ok(!allowed({ classYear: 'Freshman' }), 'catalog alone cannot establish an Explore opening');
    assert.equal(p.status, 'watching');
    assert.ok(!p.openDate && !p.deadline);
    continue;
  }
  if (p.id === 'seo-tech-developer-core') {
    Object.assign(program, { statusEvidenceType:'source_check', statusEvidenceAt:'2027-01-13T12:00Z',
      latestResult:'Verified application form' });
    assert.ok(!allowed({}, {}, '2027-01-13T13:00Z'));
    continue;
  }
  if (needsLiveForm(p.id)) {
    assert.ok(!allowed(), 'catalog alone cannot confirm a form');
    Object.assign(program, { statusEvidenceType: 'source_check', statusEvidenceAt: '2026-12-18T23:00Z',
      latestResult: p.id === 'codepath-career-ready-courses' ? 'Verified Spring 2027 application link' : 'Verified application form' });
    assert.ok(!allowed({}, {}, '2026-12-19T23:00Z'));
  }
  assert.ok(allowed(), p.id);
  for (const r of [{ workspaceId: '' }, { consentAt: null }, { contactMethod: 'phone' }]) assert.ok(!allowed(r));
  for (const w of [{ isWatching: false }, { confirmationKey: null }, { confirmationKey: 'old' }]) assert.ok(!allowed({}, w));
  assert.ok(!allowed({}, {}, undefined, false));
  if (p.id !== 'openai-openworks') assert.ok(!allowed({}, {}, '2027-09-01'));
  if (p.classYears.includes('Freshman')) assert.ok(!allowed({ classYear: 'Senior' }));
}
for (const [id, stop] of [
  ['mlt-career-prep', '2027-02-16T04:59Z'],
  ['codepath-career-ready-courses', '2027-02-01T04:59Z'],
  ['seo-tech-developer-core', '2027-03-01'],
  ['headstart-fellowship-watch', '2026-12-28T04:59Z'],
  ['akuna-trading-sneak-peek-2027-may', '2027-05-24'],
  ['akuna-trading-sneak-peek-2027-august', '2027-08-16'],
]) {
  assert.ok(intakeAcceptsAlerts(id, Date.parse(stop) - 1));
  assert.ok(!intakeAcceptsAlerts(id, stop));
}
const accessCode = 'AF-TEST-LOCAL';
const hash = createHash('sha256').update('applyfirst-beta-workspace:' + accessCode).digest('hex');
db.prepare("insert into beta_invitations(access_code_hash,code_label,status) values(?,'test','active')").run(hash);
db.prepare("insert into beta_access_workspaces(id,access_code_hash) values('w',?)").run(hash);
db.exec(`insert into watch_requests(id,workspace_id,email,notification_consent_at,send_timing,created_at)
  values('r','w','test@example.invalid','2026-01-01','openOnly','2026-01-01')`);
const id = 'openai-openworks';
const readStatus = async () => {
  const response = await worker.fetch(new Request('https://example.invalid/analytics/program-watches?code=' + accessCode), env);
  const body = await response.json();
  assert.ok(body.ok, JSON.stringify(body));
  assert.ok(!JSON.stringify(body).includes('test@example.invalid'));
  return body.emailStatus;
};
const subscription = await readStatus();
assert.equal(subscription.active, true);
assert.ok(subscription.readyIds.includes(id));
assert.ok(!subscription.focusIds.includes(id));
const program = reviewed.find(p => p.id === id);
assert.equal(programNotice(program, subscription, false).label, 'Eligibility required');
assert.equal(programNotice(program, subscription, true, false).action, 'confirm');
assert.equal(programNotice(program, subscription, true, true).label, 'Alerts on');
assert.equal(programNotice(program, { ...subscription, opportunityEmailPaused: true }, true, true).label, 'Delivery paused');
assert.equal(programNotice(program, null, true, true).label, 'Email unverified');
assert.equal(programNotice(program, { ...subscription, readyIds: [] }, true, true).label, 'Monitoring only');
assert.equal(programNotice(program, subscription, true, true, { relevance: 'not_eligible', relevanceSource: 'explicit' }).label, 'Opening alerts paused');
const regular = opportunities.find(p => p.id === 'linkedin-first-play');
const inactive = { active: false, readyIds: [regular.id] };
const prefs = { classYear: 'Sophomore' };
assert.equal(canOfferWatchEmail(regular, inactive, true, prefs), true);
assert.equal(canOfferWatchEmail(regular, null, true, prefs), false);
assert.equal(canOfferWatchEmail(regular, inactive, true, { classYear: 'Senior' }), false);
assert.equal(canOfferWatchEmail(regular, inactive, true, prefs, { relevance: 'not_eligible', relevanceSource: 'explicit' }), false);
assert.equal(canOfferWatchEmail(program, { ...subscription, active: false }, false, prefs), false);
for (const override of [{ active: true }, { readyIds: [] }, { waitingForForm: [regular.id] }]) {
  assert.equal(canOfferWatchEmail(regular, { ...inactive, ...override }, true, prefs), false);
}
assert.equal(programNotice(regular, { ...subscription, focusIds: [regular.id] }, false).label, 'Preference match');
const matched = { ...subscription, focusIds: [regular.id] };
assert.equal(programNotice(regular, matched, false).covered, true);
assert.equal(programNotice(regular, { ...matched, opportunityEmailPaused: true }, false).covered, true);
for (const override of [{ active: false }, { readyIds: [] }, { classConflicts: [regular.id] }, { focusIds: [] }]) {
  assert.ok(!programNotice(regular, { ...matched, ...override }, false).covered);
}
assert.ok(!programNotice(program, subscription, true, false).covered);
assert.equal(programNotice(program, subscription, true, true).covered, true);
assert.equal(programNotice(program, subscription, true, true).alertsOn, true);
assert.ok(!programNotice(regular, matched, false).alertsOn, 'Automatic matches are independent of explicit follows');
assert.ok(!programNotice(program, subscription, true, false).alertsOn);
for (const override of [{ active:false }, { opportunityEmailPaused:true }, { readyIds:[] }, { classConflicts:[program.id] }]) {
  assert.ok(!programNotice(program, { ...subscription, ...override }, true, true).alertsOn);
}
assert.ok(!programNotice(program, subscription, true, true, { relevance: 'not_eligible', relevanceSource: 'explicit' }).covered);
const key = confirmationKey(id);
const watch = (watching, eligibilityKey) => worker.fetch(new Request('https://example.invalid/analytics/program-watches', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ accessCode, programId: id, watching, eligibilityKey }),
}), env);
assert.equal((await watch(true)).status, 400);
assert.equal((await watch(true, key)).status, 200);
db.exec(`update program_delivery_catalog set delivery_enabled=0 where program_id!='openai-openworks';
  update beta_program_watches set started_at='2026-01-01'`);
const now = new Date().toISOString();
db.prepare("update program_delivery_catalog set verified_at=? where program_id=?").run(now, id);
db.prepare("update source_schedule_profiles set curated_status_reviewed_at=? where official_source_id=?").run(now, id + '-official');
const plan = () => runProactiveDelivery(env, { force: true, dryRun: true });
const active = await plan();
assert.equal(active.results[0].entrySource, 'watched_program_alert', JSON.stringify(active));
db.exec("update watch_requests set unsubscribed_at='2026-01-02'");
const unsubscribed = await readStatus();
assert.equal(unsubscribed.active, false);
assert.equal(programNotice(program, unsubscribed, true, true).action, 'activate');
assert.equal((await plan()).eligibleRecipients, 0);
db.exec("update watch_requests set unsubscribed_at=null, notification_consent_at=null");
assert.equal((await readStatus()).active, false);
assert.equal((await plan()).eligibleRecipients, 0);
db.exec("update watch_requests set notification_consent_at='2026-01-01'");
db.exec("update beta_program_watches set eligibility_key=null");
assert.equal((await plan()).eligibleRecipients, 0);
assert.equal((await runProactiveDelivery(env, { dryRun: true, force: true, onboardingOnly: true })).eligibleRecipients, 0);
assert.equal((await watch(true, key)).status, 200);
env.CAPTURE_SERVICE = { fetch: async () => Response.json({ ok: true }) };
const updateFocus = async watchedProgramIds => {
  const versions = db.prepare("select revision as workspaceRevision,alert_revision as alertRevision from beta_access_workspaces where id='w'").get();
  const response = await worker.fetch(new Request('https://example.invalid/watch', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...versions, accessCode, email: 'test@example.invalid', classYear: 'all', roleTrack: 'all',
      sendTiming: 'openOnly', watchedProgramIds, matchingProgramIds: [id], savedProgramIds: [id],
    }),
  }), env);
  const result = await response.json();
  assert.equal(response.status, 201, JSON.stringify(result));
  return result.programCount;
};
assert.equal(await updateFocus([]), 1, 'Focus edits must preserve explicit watches');
assert.equal(db.prepare("select eligibility_key from beta_program_watches where workspace_id='w'").get().eligibility_key, key);
assert.equal((await watch(false)).status, 200);
assert.equal(await updateFocus([id]), 0, 'Stale form data must not resurrect a stopped watch');
assert.equal(db.prepare("select eligibility_key from beta_program_watches where workspace_id='w'").get().eligibility_key, null);
assert.equal((await plan()).eligibleRecipients, 0);
assert.equal((await watch(true, key)).status, 200);
assert.ok(db.prepare("select started_at from beta_program_watches where workspace_id='w'").get().started_at >= now);
// Exercise the deployed SQL against an actual seeded, timing-only program.
db.exec(seed);
const pid = 'standard-chartered-spring-insight-2027-us';
const source = db.prepare('select * from official_sources where program_id=?').get(pid);
const due = new Date(Date.now() + 8 * 86400000).toLocaleDateString('en-US',
  { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const text = source.program_name + ' applications are now open. Students are eligible. Apply now. Application deadline: ' + due;
const analysis = classifySourceText(text, source);
const until = confirmedOpeningStop(source, text, analysis, now);
assert.ok(until);
for (const bad of ['Applications are now open', text + ' Applications closed.', text + ' ' + text,
  text.replace(due, 'December 1, 2000'), text.replace('Apply now', 'Sign up')]) {
  assert.equal(confirmedOpeningStop(source, bad, analysis, now), null);
}
env.WATCH_ADMIN_TOKEN = 'fixture';
env.AUTO_SEND_WATCHED_OPEN_ALERTS = 'true';
env.PROACTIVE_DELIVERY_ENABLED = 'true';
const headers = { authorization: 'Bearer fixture', 'content-type': 'application/json' };
const monitored = async page => {
  const savedFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(page, { headers: { 'content-type': 'text/html' } });
    const run = await worker.fetch(new Request('https://example.invalid/watch/run', {
      method: 'POST', headers, body: JSON.stringify({ force: true, programIds: [pid] }),
    }), env);
    const body = await run.json();
    assert.equal(run.status, 200, JSON.stringify(body));
    return body;
  } finally {
    globalThis.fetch = savedFetch;
  }
};
const decision = () => db.prepare('select decision from program_delivery_readiness where program_id=?').get(pid).decision;
db.prepare('update source_schedule_profiles set curated_status_reviewed_at=? where program_id=?').run(now, pid);
const conflict = await monitored(text);
assert.equal(conflict.checks[0].status, 'needs_review');
assert.notEqual(decision(), 'watch_only');
const oldReview = new Date(Date.now() - 50 * 86400000).toISOString();
db.prepare('update source_schedule_profiles set curated_status_reviewed_at=? where program_id=?').run(oldReview, pid);
const check = await monitored(text);
// Ensure the Worker timestamp is in the past on SQLite's clock too.
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(decision(), 'watch_only', JSON.stringify(check));
db.exec(seed);
assert.equal(decision(), 'watch_only', 'reseed preserves current independent opening evidence');
db.prepare('update program_delivery_catalog set delivery_enabled=0 where program_id!=?').run(pid);
assert.equal((await plan()).eligibleRecipients, 0, 'no automatic Focus promotion');
db.prepare(`insert into beta_program_watches(id,workspace_id,program_id,is_watching,started_at)
  values('live','w',?,1,'2026-01-01')`).run(pid);
assert.equal((await plan()).eligibleRecipients, 0, 'legacy Watch lacks eligibility confirmation');
db.prepare("update beta_program_watches set eligibility_key=? where id='live'").run(timingConfirmationKey(pid));
assert.equal((await readStatus()).watchOnlyIds.includes(pid), true);
const livePlan = await plan();
assert.equal(livePlan.results[0].entrySource, 'watched_program_alert', JSON.stringify(livePlan));
assert.equal(livePlan.results[0].items[0].deadline, '');
for (const statement of [
  "update alert_candidates set status='pending_review'",
  "update program_alert_states set status='closed'",
  "update program_alert_states set last_checked_at='2000-01-01'",
  "update official_sources set last_error_message='failed'",
  "update program_delivery_catalog set verified=0",
  "update program_delivery_catalog set delivery_enabled=0",
  "update source_checks set confirmed_open_until='2000-01-01'",
]) {
  db.exec('savepoint blocked; ' + statement);
  assert.notEqual(decision(), 'watch_only', statement);
  assert.equal((await plan()).eligibleRecipients, 0);
  const item = buildReadinessItem({ alertStatus: 'open', deliveryRoute: decision() });
  assert.ok(item.needsAttention);
  assert.match(item.action, /Email held/);
  db.exec('rollback to blocked; release blocked');
}
const queueResponse = await worker.fetch(new Request('https://example.invalid/watch/readiness', { headers }), env);
const queue = await queueResponse.json();
assert.ok(queue.ok, JSON.stringify(queue));
assert.equal(queue.total, db.prepare('select count(*) n from official_sources where enabled=1').get().n);
const item = queue.groups.flatMap(group => group.items).find(row => row.programId === pid);
assert.match(item.action, /explicit Watches only/);
await monitored('Applications are now closed.');
assert.notEqual(decision(), 'watch_only');
assert.equal((await plan()).eligibleRecipients, 0);
db.close();
console.log('Confirmed Watch migration, seed, eligibility and dry-run checks passed.');
