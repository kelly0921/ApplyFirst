import { programNotice } from '../src/notification-status.js';
import { opportunities } from '../src/opportunities.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { loadReviewPages, sourceDecisions, filterInbox, buildReviewInbox } from '../src/review-inbox.js';
import worker from '../workers/applyfirst-watch-worker.js';
import { engagementMetrics } from '../workers/beta-metrics.js';
import { buildAccessEmail } from '../workers/access-emails.js';
import capture from '../workers/applyfirst-capture-worker.js';
import { onRequestPost as deviceBridge } from '../functions/api/device.js';
import { mergeWorkspaceChanges } from '../src/workspace-api.js';
import { akunaForms, akunaSessions, confirmationKey, headstartId } from '../src/confirmed-watch.js';
import { exploreId, exploreKey, nextExploreCheck } from '../src/explore.js';
import { explorePosting } from '../workers/explore-postings.js';

// Real Worker handlers and migrations. The only external boundaries are
// simulated source pages, Turnstile and a private in-memory provider.
const seed = execFileSync(process.execPath, ['scripts/export-d1-watch-seed.mjs'], {
  encoding: 'utf8', maxBuffer: 8_000_000,
});
const base = 'https://worker.example.invalid';
const app = 'https://app.example.invalid';
const program = 'linkedin-first-play';
const second = 'citi-freshman-discovery';
const iso = (days = 0) => new Date(Date.now() + days * 86400000).toISOString();
const date = days => new Date(iso(days)).toLocaleDateString('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function lab(t, isCapture = false) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const dir = isCapture ? 'cloudflare/d1-capture' : 'cloudflare/d1';
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(dir + '/' + file, 'utf8'));
  }
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  if (!isCapture) {
    db.exec(seed);
    db.exec('update program_delivery_catalog set delivery_enabled=0; update official_sources set enabled=0');
    run('update source_schedule_profiles set next_check_at=?', iso(30));
  }
  const mail = [];
  let reject = false;
  const pages = new Map();
  const unexpected = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = String(input.url || input);
    if (pages.get(url) instanceof Response) return pages.get(url).clone();
    if (pages.has(url)) return new Response(pages.get(url), { headers: { 'content-type': 'text/html' } });
    if (isCapture && url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      const action = options.body.get('response') === 'recovery-check' ? 'recovery' : 'waitlist';
      return Response.json({ success: true, action, hostname: new URL(app).hostname });
    }
    unexpected.push(url);
    throw Error('Network disabled in notification simulation');
  });
  t.after(() => assert.deepEqual(unexpected, []));
  const env = {
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        let args = [];
        return {
          bind(...values) { args = values; return this; },
          first: () => stmt.get(...args) ?? null,
          all: () => ({ results: stmt.all(...args) }),
          run() {
            if (/^\s*select\b/i.test(sql)) return this.all();
            const { changes, lastInsertRowid } = stmt.run(...args);
            return { meta: { changes, last_row_id: lastInsertRowid } };
          },
        };
      },
      batch(statements) {
        db.exec('begin');
        try {
          const results = statements.map(s => s.run());
          db.exec('commit');
          return results;
        } catch (error) { db.exec('rollback'); throw error; }
      },
    },
    EMAIL: { async send(message) {
      assert.match(message.to, /@example\.invalid$/);
      if (!isCapture && message.subject !== 'Your ApplyFirst workspace link') {
        assert.match(message.html, /class="af-card"/);
        assert.match(message.html, /prefers-color-scheme: dark/);
        assert.match(message.html, /border-top:3px solid/);
      }
      if (reject) throw Error('Simulated provider rejection');
      mail.push(message);
      return { messageId: 'local-' + mail.length };
    } },
    WATCH_ADMIN_TOKEN: 'simulation', PUBLIC_APP_URL: app, WATCH_WORKER_PUBLIC_URL: base,
    CAPTURE_SERVICE: { fetch: async (_, options) => Response.json({
      ok: JSON.parse(options.body).turnstileToken === 'verified',
    }) },
    ALERT_FROM_EMAIL: 'alerts@example.invalid', SMS_ALERTS_ENABLED: 'false',
    PROACTIVE_DELIVERY_ENABLED: 'true', AUTO_SEND_WATCHED_OPEN_ALERTS: 'true',
    AUTO_ALERT_EXISTING_OPEN_ON_WATCH: 'false', AUTO_DISCOVERY_SEARCH_ENABLED: 'false',
    PROACTIVE_ONBOARDING_START_AT: '2099-01-01', // Existing subscribers in cron scenarios.
    ENABLE_WAITLIST_EMAIL_CONFIRMATION: 'true', ENABLE_OWNER_WAITLIST_NOTIFICATIONS: 'true',
    CAPTURE_FROM_EMAIL: 'invite@example.invalid', OWNER_NOTIFY_EMAIL: 'owner@example.invalid',
    TURNSTILE_SECRET: 'simulation', TURNSTILE_HOSTNAMES: new URL(app).hostname, CORS_ORIGIN: app,
  };
  async function request(path, body, admin = true) {
    const tasks = [];
    const result = await (isCapture ? capture : worker).fetch(new Request(new URL(path, base), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Origin: app,
        ...(admin ? { Authorization: 'Bearer simulation' } : {}) },
      body: JSON.stringify(body),
    }), env, { waitUntil: promise => tasks.push(promise) });
    await Promise.all(tasks);
    return result;
  }
  async function api(path, body) {
    const response = await request(path, body);
    const result = await response.json();
    assert.ok(response.ok, path + ' ' + JSON.stringify(result));
    return result;
  }
  function person(name) {
    const accessCode = 'AF-LOCAL-' + name.toUpperCase();
    const hash = createHash('sha256').update('applyfirst-beta-workspace:' + accessCode).digest('hex');
    run("insert into beta_invitations(access_code_hash,code_label,status) values(?,?,'active')", hash, name);
    run('insert into beta_access_workspaces(id,access_code_hash) values(?,?)', name, hash);
    const email = name + '@example.invalid';
    return {
      email, accessCode,
      activate: (prefs = {}) => api('/watch', { accessCode, email, notificationConsentAt: iso(),
        alertRevision: one('select alert_revision from beta_access_workspaces where id=?', name).alert_revision,
        workspaceRevision: one('select revision from beta_access_workspaces where id=?', name).revision,
        turnstileToken: 'verified',
        classYear: 'Freshman', roleTrack: 'Software Engineering', sendTiming: 'openOnly', ...prefs }),
      watch: (watching = true, programId = program) => api('/analytics/program-watches', {
        accessCode, programId, watching, eligibilityKey: confirmationKey(programId),
      }),
      status: () => api('/analytics/program-watches?code=' + accessCode),
    };
  }
  function publish(status = 'open', { id = program, deadline = '', openDate = '', age = 0 } = {}) {
    const url = 'https://official.example.invalid/' + id;
    const at = iso(-age);
    run(`update program_delivery_catalog set current_status=?, verified_at=?, confidence='high',
      delivery_enabled=1, verified=1, monitoring_ready=1, class_years_json='["Freshman"]',
      role_tracks_json='["Software Engineering"]', priority='high', official_url=?, open_date=?, deadline=?
      where program_id=?`, status, at, url, openDate, deadline, id);
    run('update official_sources set enabled=1,url=? where program_id=?', url, id);
    run(`update source_schedule_profiles set curated_status=?,curated_status_reviewed_at=?,
      curated_deadline=?,curated_open_date=? where program_id=?`, status, at, deadline, openDate, id);
    return url;
  }
  function ageProfiles() {
    run('update watch_requests set created_at=?', iso(-10));
    run('update beta_program_watches set started_at=? where is_watching=1', iso(-5));
  }
  async function cron(due = true) {
    const now = new Date();
    const hour = String((now.getUTCHours() + (due ? 0 : 2)) % 24);
    env.PROACTIVE_DIGEST_WEEKDAY_UTC = String(now.getUTCDay());
    env.PROACTIVE_DIGEST_HOUR_UTC = env.PROACTIVE_ACTION_ROUNDUP_HOUR_UTC = hour;
    const tasks = [];
    const before = one('select count(*) n from proactive_delivery_runs').n;
    await worker.scheduled({ cron: '*/30 * * * *', scheduledTime: now.getTime() }, env,
      { waitUntil: promise => tasks.push(promise) });
    await Promise.all(tasks);
    assert.equal(one('select count(*) n from proactive_delivery_runs').n, before + 1);
  }
  return { db, env, run, one, mail, pages, api, request, person, publish, ageProfiles, cron,
    reject: value => { reject = value; },
    deliver: () => api('/delivery/run', { dryRun: false, force: true }),
    batches: () => db.prepare("select * from proactive_delivery_batches where status='sent' order by rowid").all(),
  };
}

async function verifyMail(l, message, entry) {
  assert.ok(message.subject && message.html && message.text);
  assert.equal(message.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  const unsubscribe = message.headers['List-Unsubscribe'].slice(1, -1);
  assert.ok(message.text.includes(unsubscribe));
  const links = [...new Set(message.text.match(/https:\/\/[^\s]+\/delivery\/engagement\?[^\s]+/g))];
  assert.equal(links.length, 6, message.text);
  for (const link of links) {
    const action = new URL(link).searchParams.get('action');
    const response = await l.request(link);
    if (['source_clicked', 'program_opened'].includes(action)) {
      assert.equal(response.status, 302, link);
      const dest = new URL(response.headers.get('location'));
      if (action === 'source_clicked') assert.equal(dest.hostname, 'official.example.invalid');
      else {
        assert.equal(dest.searchParams.get('entrySource'), entry);
        assert.equal(dest.searchParams.get('program'), program);
      }
    } else assert.equal(response.status, 200);
  }
  const invalid = new URL(links[0]);
  invalid.searchParams.set('token', 'invalid');
  assert.equal((await l.request(invalid)).status, 403);
  return unsubscribe;
}

test('Review loads every page with tied timestamps, includes held alerts and excludes mirrored source tasks', async t => {
  const w = lab(t);
  w.publish('watching');
  const src = w.one('select id from official_sources where program_id=?',program).id;
  w.run("insert into source_checks(id,program_id,official_source_id,result,review_decision) values('check',?,?,'Closed','Monitor')",program,src);
  w.run("insert into program_alert_states(program_id,official_source_id,status) values(?,?,'closed')",program,src);
  for (let i=0;i<205;i++) {
    const id = String(i).padStart(3,'0');
    w.run("insert into discovery_candidates(id,program_id,official_source_id,candidate_url,created_at) values(?,?,?,?,'2026-01-01')",
      id,program,src,'https://official.example.invalid/'+id);
    w.run(`insert into new_program_candidates(id,dedupe_key,program_name,organization,official_url,evidence_note,fit_reason,first_seen_at,last_seen_at,updated_at)
      values(?1,?1,?1,'Demo','https://example.invalid','Note','Fit','2026','2026','2026')`,id);
    if (i<55) w.run("insert into alert_candidates(id,program_id,official_source_id,source_check_id,title,created_at) values(?,?,?,'check','Alert','2026')",id,program,src);
  }
  const urls=await loadReviewPages(w.api,'/watch/discovery/candidates?limit=100');
  const leads=await loadReviewPages(w.api,'/watch/program-candidates?status=all&limit=200');
  const alerts=await loadReviewPages(w.api,'/watch/candidates');
  const ready=await w.api('/watch/readiness');
  const sources=sourceDecisions(ready);
  assert.equal(ready.needsAttention,1);
  assert.equal(sources.length,0);
  assert.deepEqual([urls.total,leads.activeCount,alerts.totalPending],[205,205,55]);
  assert.ok(alerts.candidates.every(item=>item.holdReason));
  const rows=buildReviewInbox({sources,alerts:alerts.candidates,research:leads.candidates,urls:urls.candidates});
  assert.equal(rows.length,465);
  assert.equal(new Set(rows.map(row=>row.key)).size,465);
  assert.equal(filterInbox(rows,'url','invalid/204').length,1);
  assert.equal((await w.request('/watch/candidates?offset=-1')).status,400);
  const item=urls.candidates[0];
  const path='/watch/discovery/candidates/'+item.id+'/review';
  const input={status:'rejected',expectedVersion:item.updated_at,expectedSource:item.currentOfficialUrl};
  assert.equal((await w.request(path,{...input,expectedSource:'https://other.invalid'})).status,409);
  await w.api(path,input);
  assert.equal((await w.request(path,{...input,status:'accepted'})).status,409);
  assert.equal((await w.api('/watch/discovery/candidates')).total,204);
  assert.equal(w.mail.length,0);
});

function sourceRecoveryLab(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T12:00Z') });
  const w = lab(t);
  const url = w.publish('watching', { age: 60 });
  const requests = [];
  let respond = () => new Response('Temporary outage', {status:503});
  t.mock.method(globalThis,'fetch',async input => {
    requests.push(String(input));
    return respond();
  });
  const row = () => w.one('select o.*,p.next_check_at,p.next_discovery_at from official_sources o join source_schedule_profiles p on p.official_source_id=o.id where o.program_id=?', program);
  return {...w, row, requests, url, reply: fn => { respond = fn; },
    check: (options={}) => w.api('/watch/run',{programIds:[program],...options}),
    advance: hours => t.mock.timers.setTime(Date.now()+hours*3600000),
    health: async () => (await w.api('/watch/readiness')).groups.flatMap(group=>group.items).find(item=>item.programId===program)};
}

test('source recovery retries transient failures on cron, escalates and restores normal cadence', async t => {
  const w = sourceRecoveryLab(t);
  const initial = w.row();
  await w.check({dryRun:true});
  assert.deepEqual(w.row(),initial);
  await w.check();
  assert.equal(w.row().last_http_status,503);
  assert.equal(w.row().next_check_at,iso(2/24));
  assert.equal(w.row().next_discovery_at,initial.next_discovery_at);
  assert.equal((await w.health()).state,'Retry scheduled');
  await w.cron();
  assert.equal(w.requests.length,2);
  w.advance(2);
  await w.cron();
  assert.equal(w.row().next_check_at,iso(6/24));
  w.advance(6);
  await w.cron();
  assert.equal(w.row().failure_count,3);
  assert.equal((await w.health()).needsAttention,true);
  w.reply(()=>new Response('The program is closed. Applications are no longer accepted.'));
  w.advance(24);
  await w.cron();
  assert.equal(w.row().failure_count,0);
  assert.equal(w.row().last_error_message,'');
  assert.equal(w.row().last_http_status,200);
  assert.equal((await w.health()).recovery,null);
  assert.equal(w.row().retry_not_before,null);
  assert.equal(w.mail.length,0);
});

test('CME switches from an empty Workday shell to one same-requisition request and respects rate limits', async t => {
  const w = sourceRecoveryLab(t);
  const id = 'cme-software-engineering-fellowship-2027';
  const check = () => w.check({programIds:[id]});
  w.run('update official_sources set enabled=1 where program_id=?',id);
  w.reply(()=>new Response('<html><body></body></html>'));
  await check();
  assert.match(w.requests[0],/en-US\/cme_careers/);
  w.reply(()=>new Response('',{status:429,headers:{'retry-after':'172800'}}));
  await check();
  assert.match(w.requests[1],/wday\/cxs\/cmegroup\/cme_careers\/job\/.*_34824$/);
  assert.equal((await check()).checked,0);
  assert.equal(w.requests.length,2);
  w.advance(49);
  w.reply(()=>new Response('<html></html>'));
  await check();
  const jobPostingInfo = {jobReqId:'34824', location:'Chicago - 20 S. Wacker', title:'Software Engineering Fellowship - Summer 2027',
    jobDescription:'<p>Applications are closed.</p>',endDate:'2027-08-01'};
  w.reply(()=>Response.json({jobPostingInfo}));
  const result = await check();
  assert.equal(result.checks[0].result,'Registration closed');
  assert.equal(result.alertCandidates,0);
  assert.equal(w.requests.length,4);
  assert.equal(w.mail.length,0);
});

test('SIG transport outage defers sibling jobs without copying errors and resumes on exact evidence',async t=>{
  const w=sourceRecoveryLab(t);
  const ids=['sig-growth-equity-discovery-2027','sig-capital-markets-discovery-2027'];
  w.run('update official_sources set enabled=1,failure_count=2 where program_id in (?,?)',...ids);
  w.reply(()=>{throw Error('Official source fetch timed out.');});
  const result=await w.check({programIds:ids});
  assert.equal(result.checked,1);
  assert.equal(result.deferred.length,1);
  const sibling=result.deferred[0].programId;
  assert.equal(w.one('select failure_count from official_sources where program_id=?',sibling).failure_count,2);
  assert.equal((await w.check({programIds:ids})).checked,0);
  w.advance(2);
  const id=result.checks[0].programId;
  const growth=id===ids[0];
  const post={'@type':'JobPosting',title:'Discovery Program: '+(growth?'Growth Equity':'Capital Markets'),
    jobLocation:{address:{addressLocality:growth?'Bala Cynwyd':'New York'}},description:'Applications are closed.'};
  w.reply(()=>new Response('<script type="application/ld+json">'+JSON.stringify(post)+'</script>Apply now for other jobs'));
  const retry=await w.check({programIds:[id]});
  assert.equal(retry.checks[0].result,'Registration closed');
  assert.equal(w.requests.length,2);
  assert.notEqual(w.requests[0],w.requests[1]);
  assert.equal(w.one('select failure_count from official_sources where program_id=?',id).failure_count,0);
  assert.equal(w.mail.length,0);
});

test('source recovery shares host cooldowns and honors Retry-After even for forced checks',async t=>{
  const w=sourceRecoveryLab(t);
  w.publish('watching',{id:second});
  w.run('update source_schedule_profiles set next_check_at=null where program_id in (?,?)',program,second);
  w.reply(()=>new Response('',{status:429,headers:{'Retry-After':'86400'}}));
  const result=await w.check({programIds:[program,second]});
  assert.equal(result.checked,1);
  assert.equal(result.deferred.length,1);
  assert.equal(result.deferred[0].until,iso(1));
  assert.equal((await w.check({force:true,dryRun:true})).checked,0);
  assert.equal(w.requests.length,1);
  w.advance(24);
  w.reply(()=>new Response('Applications are closed.'));
  await w.cron();
  assert.equal(w.requests.length,3);
  assert.equal(w.row().failure_count,0);
  assert.equal(w.mail.length,0);
});

test('source recovery escalates blocked, missing and misleading responses without switching URLs',async t=>{
  const w=sourceRecoveryLab(t);
  for (const [status,body] of [[403,'Access denied'],[404,'Not found'],[200,'Just a moment...'],[200,'']]) {
    w.reply(()=>new Response(body,{status}));
    const result=await w.check();
    assert.equal(result.alertCandidates,0);
    assert.equal(result.changed,0);
    assert.equal(w.row().last_http_status,status);
    assert.equal(w.row().url,w.url);
    assert.equal((await w.health()).needsAttention,true);
  }
  assert.equal(w.row().failure_count,4);
  w.run("update official_sources set url='https://example.invalid/replacement' where program_id=?",program);
  assert.equal(w.row().failure_count,0);
  assert.equal(w.row().last_http_status,null);
  assert.equal(w.row().next_check_at,null);
  assert.equal(w.mail.length,0);
});

test('source recovery prioritizes watched timeouts without repeating a pre-outage opening',async t=>{
  const w=sourceRecoveryLab(t);
  const user=w.person('recovery');
  await user.watch();
  await user.activate();
  const page=()=>new Response('Applications are open. Apply now. Eligible students may apply by '+date(12)+'.');
  w.reply(page);
  assert.equal((await w.check()).alertCandidates,1);
  w.advance(1);
  w.reply(()=>{throw 'Official source fetch timed out.'});
  const outage=await w.check();
  assert.equal(outage.alertCandidates,0);
  assert.equal(outage.changed,0);
  assert.equal(w.row().next_check_at,iso(1/24));
  assert.equal(w.row().status_before_failure,'open');
  w.advance(1);
  w.reply(page);
  const restored=await w.check();
  assert.equal(restored.alertCandidates,0);
  assert.equal(restored.changed,0);
  assert.equal(w.one('select count(*) n from alert_candidates').n,1);
  assert.equal(w.mail.length,0);
});

function discoveryLab(t, time = '2026-12-24T13:00:00Z') {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(time) });
  const w = lab(t);
  Object.assign(w.env, { AUTO_DISCOVERY_SEARCH_ENABLED: 'true', BRAVE_SEARCH_API_KEY: 'simulation' });
  w.run('update official_sources set enabled=1 where program_id=?', exploreId);
  w.run('update source_schedule_profiles set next_discovery_at=null where program_id=?', exploreId);
  const requests = [];
  let respond = () => Response.json({ web: { results: [] } });
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    assert.equal(url.hostname, 'api.search.brave.com');
    requests.push(url.searchParams.get('q'));
    return respond();
  });
  return { ...w, requests, reply: fn => { respond = fn; },
    search: (body = {}) => w.api('/watch/discovery/search', { dryRun: true, force: true, ...body }) };
}

test('existing page checks can find official links while paid discovery is paused', async t => {
  const w=lab(t);
  w.env.AUTO_DISCOVERY_SEARCH_ENABLED='true';
  const url=w.publish('watching');
  w.run("update official_sources set program_name='Sample Science Fellowship' where program_id=?",program);
  w.run("update source_schedule_profiles set source_volatility='moving_cycle_page' where program_id=?",program);
  w.run("insert into discovery_limits(provider,day_key,day_count,month_count,paused_until,reason) values('brave',date('now'),20,600,?,'provider_quota')",iso(1));
  w.pages.set(url,'<a href="/new">Sample Science Fellowship application</a>');
  const run=dryRun=>w.api('/watch/run',{programIds:[program],force:true,dryRun});
  await run(true);
  assert.equal(w.one('select count(*) n from discovery_candidates').n,0);
  await run(false);
  const lead=w.one('select status,source from discovery_candidates');
  assert.equal(lead.status,'pending_review');
  assert.equal(lead.source,'Official page link');
  w.run("update discovery_candidates set status='dismissed'");
  await run(false);
  assert.equal(w.one("select count(*) n from discovery_candidates where status='dismissed'").n,1);
  assert.equal(w.one('select count(*) n from discovery_search_runs').n,0);
  assert.equal(w.mail.length,0);
});

test('discovery 402 stops the batch, blocks forced previews and noon research, then recovers', async t => {
  const w = discoveryLab(t);
  w.reply(() => new Response('sensitive provider payload', {status: 402}));
  await w.cron();
  assert.equal(w.requests.length, 1);
  const history = await w.api('/watch/history');
  assert.equal(history.discoveryQuota.reason, 'provider_quota');
  assert.equal(history.discoveryQuota.retryAt, '2027-01-01T00:00:00.000Z');
  assert.equal(history.searchRuns[0].errorCount, 1);
  assert.equal(history.searchRuns[0].searchedQueries, 1);
  assert.equal(w.one('select next_discovery_at from source_schedule_profiles where program_id=?', exploreId).next_discovery_at, null);
  assert.doesNotMatch(JSON.stringify(w.one('select * from discovery_search_runs')), /sensitive provider/);
  assert.equal((await w.search()).status, 'paused');
  assert.equal((await w.request('/watch/discovery/search', {provider:'tavily'})).status, 400);
  t.mock.timers.setTime(Date.parse('2026-12-25T12:00Z'));
  await w.cron();
  assert.equal(w.requests.length, 1);
  assert.equal(w.one('select count(*) n from discovery_search_runs').n, 1);
  t.mock.timers.setTime(Date.parse('2027-01-01T00:00Z'));
  w.reply(() => Response.json({web:{results:[]}}));
  await w.cron();
  assert.equal(w.requests.length, 3);
  const recovered = (await w.api('/watch/history')).discoveryQuota;
  assert.equal(recovered.reason, null);
  assert.equal(recovered.month, 2);
  assert.equal(w.mail.length, 0);
});

test('Brave monthly 429 blocks every search until reset and preserves the due program', async t => {
  const w = discoveryLab(t);
  w.reply(() => Response.json({error:{code:'QUOTA_LIMITED',detail:'private billing data'}},{status:429}));
  await w.cron();
  const quota = (await w.search()).quota;
  assert.equal(quota.reason,'provider_quota');
  assert.equal(quota.retryAt,'2027-01-01T00:00:00.000Z');
  t.mock.timers.setTime(Date.parse('2026-12-31T12:00Z'));
  await w.cron();
  assert.equal(w.requests.length,1);
  assert.doesNotMatch(JSON.stringify(w.one('select * from discovery_search_runs')),/private billing/);
  t.mock.timers.setTime(Date.parse(quota.retryAt));
  assert.equal((await w.api('/watch/history')).discoveryQuota.recoveryPending,true);
  w.reply(() => Response.json({web:{results:[]}}));
  await w.cron();
  const recovered = (await w.api('/watch/history')).discoveryQuota;
  assert.equal(recovered.recoveryPending,false);
  assert.equal(recovered.month,2);
  assert.equal(w.requests.length,3);
  assert.equal(w.mail.length,0);
});

test('Brave monthly spending cap respects a later provider reset even across the UTC boundary', async t => {
  const w = discoveryLab(t,'2026-12-31T23:30Z');
  w.reply(() => Response.json({error:{code:'USAGE_LIMIT_EXCEEDED',meta:{usage_limit_type:'monthly'}}},
    {status:402, headers:{'X-RateLimit-Reset':'1, 3600'}}));
  await w.cron();
  t.mock.timers.setTime(Date.parse('2027-01-01T00:00Z'));
  await w.cron();
  assert.equal((await w.search()).quota.retryAt,'2027-01-01T00:30:00.000Z');
  assert.equal(w.requests.length,1);
  t.mock.timers.setTime(Date.parse('2027-01-01T00:30Z'));
  w.reply(() => Response.json({web:{results:[]}}));
  await w.cron();
  assert.equal(w.requests.length,3);
  assert.equal(w.mail.length,0);
});

test('Brave last successful request is kept and stops the next request', async t => {
  const w = discoveryLab(t);
  w.reply(() => Response.json({web:{results:[]}}, {headers:{
    'X-RateLimit-Limit':'50, 1000, 100', 'X-RateLimit-Remaining':'49, 0, 99',
    'X-RateLimit-Reset':'1, 558000, 1',
  }}));
  await w.cron();
  const quota = (await w.search()).quota;
  assert.equal(quota.reason,'provider_quota');
  assert.equal(quota.lastSuccess,new Date().toISOString());
  assert.equal(w.requests.length,1);
  assert.equal(w.one('select searched_queries from discovery_search_runs').searched_queries,1);
  assert.equal(w.mail.length,0);
});

test('Brave unlimited monthly sentinel and empty burst window do not pause the month', async t => {
  const w = discoveryLab(t);
  w.reply(() => Response.json({web:{results:[]}}, {headers:{
    'X-RateLimit-Limit':'50, 0, 100', 'X-RateLimit-Remaining':'49, 0, 0',
  }}));
  await w.cron();
  assert.equal(w.requests.length,2);
  assert.equal((await w.api('/watch/history')).discoveryQuota.reason,null);
});

test('Brave prepaid credit exhaustion does not trigger a monthly paid retry', async t => {
  const w = discoveryLab(t);
  w.reply(() => Response.json({error:{code:'CREDIT_EXHAUSTED'}},{status:402}));
  await w.cron();
  t.mock.timers.setTime(Date.parse('2027-01-01T12:00Z'));
  await w.cron();
  const quota = (await w.search()).quota;
  assert.equal(quota.reason,'credits_exhausted');
  assert.equal(quota.retryAt,null);
  assert.equal(w.requests.length,1);
  assert.equal(w.mail.length,0);
});

test('migrated Brave counters roll over on schedule without a separate probe', async t => {
  const w = discoveryLab(t, '2026-12-31T23:30Z');
  w.run("insert into discovery_limits(provider,day_key,day_count,month_count,paused_until,reason) values('brave','2026-12-25',36,1800,'2027-01-01T00:00:00Z','provider_quota')");
  await w.cron();
  assert.equal(w.requests.length,0);
  t.mock.timers.setTime(Date.parse('2027-01-01T00:00Z'));
  await w.cron();
  assert.equal(w.requests.length,2);
  const quota = (await w.api('/watch/history')).discoveryQuota;
  assert.equal(quota.month,2);
  assert.equal(quota.today,2);
  assert.equal(quota.reason,null);
  assert.equal(w.mail.length,0);
});

test('discovery noon research shares the rate limit and honors Retry-After', async t => {
  const w = discoveryLab(t, '2026-12-24T12:00Z');
  w.reply(() => new Response('', {status:429, headers:{'Retry-After':'7200'}}));
  await w.cron();
  assert.equal(w.requests.length, 1);
  assert.equal(w.one('select trigger from discovery_search_runs').trigger, 'applied_ai');
  assert.equal((await w.search()).quota.retryAt, '2026-12-24T14:00:00.000Z');
  assert.equal(w.requests.length, 1);
});

test('discovery overlapping previews cannot spend the last available request twice', async t => {
  const w = discoveryLab(t);
  w.run("insert into discovery_limits(provider,day_key,day_count,month_count) values('brave','2026-12-24',19,599)");
  await Promise.all([w.search(), w.search()]);
  assert.equal(w.requests.length,1);
  const state = (await w.api('/watch/history')).discoveryQuota;
  assert.equal(state.month,600);
  assert.equal(state.reason,'monthly_limit');
  assert.equal((await w.search()).status,'paused');
  assert.equal(w.requests.length,1);
});

test('discovery reserves room for the afternoon and resets daily usage without resetting the month', async t => {
  const w = discoveryLab(t, '2026-12-24T09:00Z');
  w.run("insert into discovery_limits(provider,day_key,day_count,month_count) values('brave','2026-12-24',10,100)");
  assert.equal((await w.search()).quota.reason,'paced');
  t.mock.timers.setTime(Date.parse('2026-12-24T12:00Z'));
  await w.cron();
  assert.equal(w.requests.length,3);
  assert.equal(w.one("select count(*) n from discovery_search_runs where trigger='applied_ai'").n,1);
  w.run('update discovery_limits set day_count=20');
  assert.equal((await w.search()).quota.reason,'daily_limit');
  t.mock.timers.setTime(Date.parse('2026-12-25T09:00Z'));
  const quota = (await w.search()).quota;
  assert.equal(quota.today,2);
  assert.equal(quota.month,105);
});

test('discovery reuses equivalent searches across programs and preserves legacy damaged log rows', async t => {
  const w = discoveryLab(t);
  w.run('update official_sources set enabled=1 where program_id=?', program);
  w.run("update source_schedule_profiles set current_phase='active',source_volatility='moving_cycle_page', discovery_queries_json=?", JSON.stringify(['shared search','shared  search']));
  const result = await w.search();
  assert.equal(result.searchedPrograms,2);
  assert.equal(result.reusedQueries,1);
  assert.equal(w.requests.length,1);
  w.run("insert into discovery_search_runs(id,provider,status,raw_summary_json) values('old','brave','completed','{bad')");
  const history = await w.api('/watch/history');
  assert.equal(history.searchRuns.find(r => r.id==='old').detailsAvailable,false);
  assert.equal(history.searchRuns.find(r => r.id!=='old').reusedQueries,1);
  assert.equal(w.mail.length,0);
});

test('discovery logs remain valid beyond 5000 characters, with exact counts and no raw provider data', async t => {
  const w = discoveryLab(t);
  const queries = Array.from({length:8}, (_,i) => ({intent:'search-' + 'a'.repeat(60),query:'query ' + i}));
  w.run('update official_sources set enabled=1');
  w.run("update source_schedule_profiles set current_phase='active',source_volatility='moving_cycle_page',discovery_queries_json=?",JSON.stringify(queries));
  w.reply(() => Response.json({web:{results:[{title:'unrelated private result', url:'https://unrelated.invalid/job'}]}}));
  const result = await w.search({limit:20,maxQueriesPerProgram:8});
  assert.equal(result.searchedQueries,8);
  assert.equal(result.searchedPrograms,20);
  assert.equal(result.reusedQueries,152);
  const row = w.one('select raw_summary_json as data, json_valid(raw_summary_json) as valid from discovery_search_runs');
  assert.equal(row.valid,1);
  assert.ok(row.data.length>5000);
  assert.doesNotMatch(row.data,/unrelated private result/);
  const {searchRuns:[run]} = await w.api('/watch/history');
  assert.equal(run.ignoredResults,160);
  assert.equal(run.reusedQueries,152);
  assert.equal(run.detailsAvailable,true);
  assert.equal(run.dryRun,true);
});

test('discovery network errors are sanitized and recover after the cooldown', async t => {
  const w = discoveryLab(t);
  w.reply(() => { throw new Error('private details'); });
  const failed = await w.search();
  assert.equal(failed.quota.reason,'provider_error');
  assert.doesNotMatch(JSON.stringify(failed),/private details/);
  assert.equal((await w.search()).status,'paused');
  assert.equal(w.requests.length,1);
  t.mock.timers.setTime(Date.parse('2026-12-24T13:30Z'));
  w.reply(() => Response.json({web:{results:[]}}));
  assert.equal((await w.search()).status,'completed');
  assert.equal(w.requests.length,3);
});

test('discovery migration carries forward existing usage and an active 402', t => {
  const w = lab(t);
  w.run("insert into discovery_search_runs(id,provider,status,raw_summary_json,searched_queries) values('old','brave','failed','Brave Search returned HTTP 402',21)");
  const migration = readFileSync('cloudflare/d1/026_discovery_limits.sql','utf8');
  w.db.exec(migration);
  w.db.exec(migration);
  const old = w.one("select json_extract(raw_summary_json,'$.legacyFragment') fragment from discovery_search_runs where id='old'");
  assert.equal(old.fragment,'Brave Search returned HTTP 402');
  const row = w.one('select * from discovery_limits');
  assert.equal(row.reason,'provider_quota');
  assert.equal(row.month_count,21);
  assert.equal(row.day_count,21);
});

test('Explore discovery searches both years off season and switches to daily in August', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T10:00Z') });
  const w = lab(t);
  w.run('update official_sources set enabled=1 where program_id=?', exploreId);
  w.run("update source_schedule_profiles set current_phase='dormant',next_discovery_at=null where program_id=?", exploreId);
  const queue = await w.api('/watch/discovery?programId=' + exploreId);
  assert.deepEqual(queue.discoveryItems[0].discoveryQueries.map(q => q.intent), ['explore_first_year','explore_second_year']);
  assert.equal(nextExploreCheck('2026-12-01'), '2026-12-08T00:00:00.000Z');
  assert.equal(nextExploreCheck('2027-07-30'), '2027-08-01T00:00:00.000Z');
  assert.equal(nextExploreCheck('2027-09-01'), '2027-09-02T00:00:00.000Z');
  Object.assign(w.env, { AUTO_DISCOVERY_SEARCH_ENABLED:'true', AUTO_DISCOVERY_QUERIES_PER_PROGRAM:'2',
    DISCOVERY_SEARCH_PROVIDER:'brave', BRAVE_SEARCH_API_KEY:'simulation', AUTO_DISCOVERY_SEARCH_DRY_RUN:'false' });
  const queries = [];
  t.mock.method(globalThis,'fetch', async input => {
    const url = new URL(input);
    if (url.hostname === 'careers.microsoft.com') return new Response('Senior Software Engineer. Apply now.');
    assert.equal(url.hostname,'api.search.brave.com');
    queries.push(url.searchParams.get('q'));
    return Response.json({web:{results:[{title:'Explore Microsoft Internship',
      url:'https://apply.careers.microsoft.com/careers/job/'+queries.length}]}});
  });
  w.run('update source_schedule_profiles set next_check_at=null where program_id=?',exploreId);
  await w.cron();
  assert.equal(queries.length,2);
  assert.match(queries[0],/first year/);
  assert.match(queries[1],/second year/);
  const schedule = () => w.one('select * from source_schedule_profiles where program_id=?', exploreId);
  assert.equal(schedule().next_discovery_at,iso(7));
  assert.equal(schedule().next_check_at,iso(7));
  assert.equal(w.one("select count(*) n from discovery_candidates where status='pending_review'").n,2);
  await w.cron();
  assert.equal(queries.length,2);
  t.mock.timers.setTime(Date.parse('2027-08-04T10:00Z'));
  await w.cron();
  assert.equal(queries.length,4);
  assert.equal(schedule().next_discovery_at,iso(1));
  assert.equal(schedule().next_check_at,iso(1));
  assert.equal(w.mail.length,0);
});

test('Explore requires separate approved, live US postings and matching year consent', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-24T10:00Z') });
  const w = lab(t);
  w.run('update official_sources set enabled=1 where program_id=?', exploreId);
  w.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?', exploreId);
  const students = [];
  for (const [name,year,track] of [
    ['first','Freshman','Freshman'], ['second','Sophomore','Sophomore'],
    ['wrong','Sophomore','Freshman'], ['broad','All class years','Freshman'],
    ['focus','Freshman',null], ['silent',null,'Freshman'], ['legacy','Freshman','Freshman'],
    ['revoked','Freshman','Freshman'],
  ]) {
    const user = w.person(name);
    students.push(user);
    if (year) await user.activate({classYear:year});
    assert.equal((await user.status()).emailStatus.focusIds.includes(exploreId),false);
    if (track) await w.api('/analytics/program-watches',{accessCode:user.accessCode,programId:exploreId,
      watching:true,eligibilityKey:exploreKey(track)});
  }
  assert.equal((await w.request('/analytics/program-watches',{accessCode:students[4].accessCode,
    programId:exploreId,watching:true,eligibilityKey:confirmationKey(exploreId)})).status,400);
  assert.equal((await students[0].status()).watches[0].confirmedYear,'Freshman');
  w.run("update beta_program_watches set eligibility_key=null where workspace_id='legacy'");
  w.run("update watch_requests set status='unsubscribed', unsubscribed_at=? where workspace_id='revoked'",iso());
  assert.equal((await students[6].status()).watches[0].confirmed,false);
  assert.ok((await students[2].status()).emailStatus.classConflicts.includes(exploreId));
  w.ageProfiles();
  const fixture = (id,year) => {
    const url = 'https://apply.careers.microsoft.com/careers/job/'+id;
    const job = { '@type':'JobPosting', identifier:{value:id}, hiringOrganization:{name:'Microsoft'},
      jobLocation:{address:{addressCountry:'US'}}, title:'Explore Microsoft Internship '+year+' Year',
      description:'Summer 2027', datePosted:iso(-1), validThrough:iso(10) };
    const html = '<script type="application/ld+json">'+JSON.stringify(job)+'</script><button>Apply now</button>';
    w.pages.set(url,html);
    return {url,html};
  };
  const a = fixture('111','First'), b = fixture('222','Second');
  for (const html of [a.html.replace('US','IN'),a.html.replace('2027','2026'),
      a.html.replace('First Year','First Year or Second Year'),a.html.replace('Apply now','Closed'),
      a.html.replace('First Year','Senior Software Engineer'),a.html.replace(iso(10),iso(-1)),a.html+b.html]) {
    assert.equal(explorePosting(a.url,html,iso()),null);
  }
  assert.equal(explorePosting(a.url.replace('.com/','.com.example.org/'),a.html,iso()),null);
  const approve = async url => {
    const {candidate} = await w.api('/watch/discovery/candidates',{programId:exploreId,url});
    return w.api('/watch/discovery/candidates/'+candidate.id+'/review',{status:'accepted'});
  };
  const overview = w.one('select url from official_sources where program_id=?',exploreId).url;
  const unrelated = 'https://apply.careers.microsoft.com/careers/job/333';
  w.pages.set(unrelated,'Senior Software Engineer. Apply now.');
  const {candidate} = await w.api('/watch/discovery/candidates',{programId:exploreId,url:unrelated});
  assert.equal((await w.request('/watch/discovery/candidates/'+candidate.id+'/review',{status:'accepted'})).status,400);
  await w.deliver();
  assert.equal(w.mail.length,0);
  assert.equal((await approve(a.url)).officialSourceUpdated,false);
  assert.equal(w.one('select url from official_sources where program_id=?',exploreId).url,overview);
  w.run('update discovery_candidates set reviewed_at=? where candidate_url=?',iso(-15),a.url);
  await w.deliver();
  assert.equal(w.mail.length,0);
  await approve(a.url);
  w.pages.set(a.url,a.html.replace('First Year','Second Year'));
  await w.deliver();
  assert.equal(w.mail.length,0);
  w.pages.set(a.url,'Applications closed');
  await w.deliver();
  assert.equal(w.mail.length,0);
  w.pages.set(a.url,a.html);
  await w.cron();
  assert.deepEqual(w.mail.map(m=>m.to),['first@example.invalid']);
  await approve(b.url);
  await w.deliver();
  await w.deliver();
  assert.deepEqual(w.mail.map(m=>m.to),['first@example.invalid','second@example.invalid']);
  for (const [i,posting] of [a,b].entries()) {
    const link = w.mail[i].text.match(/https:\/\/[^\s]+\/delivery\/engagement\?[^\s]+/g)
      .find(value => new URL(value).searchParams.get('action') === 'source_clicked');
    const response = await w.request(link);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), posting.url);
  }
});

test('setup paths deduplicate students, separate skips and errors and require same-flow server activation', async t => {
  const w = lab(t);
  w.publish();
  const learner = w.person('learner');
  const sessionId = 'setup-session';
  const visit = (person, path) => {
    const setupFlow = { path, id: crypto.randomUUID() };
    return {
      log: eventName => w.api('/analytics/events', { accessCode: person.accessCode, sessionId, setupFlow, eventName }),
      activate: () => person.activate({ sessionId, setupFlow }),
    };
  };
  const first = visit(learner, 'onboarding');
  await first.log('setup_viewed');
  await first.log('setup_dismissed');
  const watch = visit(learner, 'watch');
  await watch.log('prompt_viewed');
  assert.equal((await watch.log('prompt_viewed')).duplicate, true);
  await watch.log('setup_reviewed');
  await watch.log('setup_back');
  await visit(learner, 'watch').log('prompt_viewed');
  const reminder = visit(learner, 'returning');
  await reminder.log('prompt_viewed');
  await reminder.log('setup_reviewed');
  await reminder.log('setup_attempted');
  await reminder.log('setup_failed');
  assert.equal((await reminder.log('alerts_enabled')).ignored, true);
  const failed = visit(w.person('retry'), 'returning');
  await failed.log('prompt_viewed');
  await failed.log('setup_conflict');
  const silent = w.person('silent');
  await visit(silent, 'watch').log('prompt_viewed');
  await silent.activate({ sessionId });
  await visit(w.person('staff'), 'watch').log('prompt_viewed');
  w.run("update beta_access_workspaces set tester_segment='other' where id='staff'");
  await visit(w.person('old'), 'watch').log('prompt_viewed');
  w.run("update beta_product_events set occurred_at=? where workspace_id='old'", iso(-31));
  assert.equal((await w.api('/analytics/summary')).setupPaths.returning.activated, 0);
  await reminder.activate();
  const { setupPaths: paths } = await w.api('/analytics/summary');
  assert.equal(paths.onboarding.dismissed, 1);
  assert.equal(paths.onboarding.activated, 0);
  assert.equal(paths.watch.viewed, 2);
  assert.equal(paths.watch.backed, 1);
  assert.equal(paths.watch.viewOnly, 1);
  assert.equal(paths.watch.activated, 0);
  assert.equal(paths.returning.failed, 1);
  assert.equal(paths.returning.activated, 1);
  assert.equal(paths.returning.attempted, 2);
  assert.equal(paths.returning.reviewed, 2);
});

test('returning reminder requires a day-old current Watch and no subscription history', async t => {
  const w = lab(t);
  const user = w.person('returning');
  const ids = async () => (await user.status()).emailStatus.reminderIds;
  await user.watch();
  assert.deepEqual(await ids(), []);
  w.run('update beta_program_watches set started_at=?', iso(-2));
  assert.deepEqual(await ids(), [program]);
  await user.watch(false);
  assert.deepEqual(await ids(), []);
  await user.watch();
  assert.deepEqual(await ids(), []);
  w.run('update beta_program_watches set started_at=?', iso(-2));
  w.run("insert into watch_requests(id,workspace_id,email) values('r','returning','returning@example.invalid')");
  assert.deepEqual(await ids(), []);
  w.run("update watch_requests set status='unsubscribed',unsubscribed_at=? where id='r'",iso());
  assert.deepEqual(await ids(), []);
  assert.equal(w.mail.length, 0);
});

test('only a new Watch without prior subscription history can offer setup, never send', async t => {
  const w = lab(t);
  const user = w.person('offer');
  assert.equal((await user.watch()).offerEmailSetup, true);
  assert.equal((await user.watch()).offerEmailSetup, false);
  assert.equal((await user.watch(false)).offerEmailSetup, false);
  assert.equal(w.one('select count(*) n from watch_requests').n, 0);
  w.run("insert into watch_requests(id,workspace_id,email) values('r','offer','offer@example.invalid')");
  assert.equal((await user.watch()).offerEmailSetup, false);
  w.run("update watch_requests set status='unsubscribed',unsubscribed_at=? where id='r'",iso());
  assert.equal((await user.watch(true, second)).offerEmailSetup, false);
  assert.equal(w.mail.length,0);
});

test('activation and Watch count transitions, including reactivation, without browser receipts', async t => {
  const w = lab(t);
  w.publish();
  const user = w.person('tracked');
  const count = name => w.one('select count(*) as n from beta_product_events where event_name=?', name).n;
  await user.activate();
  await user.activate({ roleTrack: 'Design' });
  assert.equal(count('alerts_enabled'), 1);
  assert.equal(count('focus_saved'), 2);
  for (const eventName of ['alerts_enabled', 'focus_saved', 'program_saved', 'watch_started', 'session_started']) {
    assert.equal((await w.api('/analytics/events', { accessCode: user.accessCode, eventName })).ignored, true);
  }
  const unsubscribe = await verifyMail(w, w.mail[0], 'focus_onboarding_digest');
  await w.request(unsubscribe, {});
  assert.equal((await user.status()).emailStatus.active, false);
  await user.activate();
  assert.equal(count('alerts_enabled'), 2);
  for (const status of ['first_observed', 'reactivated']) {
    assert.equal(w.one(`select count(*) n from beta_product_events where event_name='alerts_enabled'
      and json_extract(context_json,'$.status')=?`, status).n, 1);
  }
  for (const flag of [false, true, true, false, false]) await user.watch(flag);
  assert.equal(count('watch_started'), 1);
  assert.equal(count('watch_stopped'), 1);
});

test('workspace sessions, saves and check-ins follow committed revisions across devices', async t => {
  const w = lab(t);
  const { accessCode } = w.person('devices');
  w.run("delete from beta_access_workspaces where id='devices'");
  const auth = { accessCode, sessionId: 'browser-1' };
  const write = (revision, savedIds) => ({ ...auth, revision, state: {
    savedIds, betaOutcome: { outcome: 'found_relevant_program' },
    onboardingProgress: { browseWithoutAlerts: true, dismissed: true },
  } });
  await w.api('/workspace', write(0, [program, program, second]));
  await w.api('/workspace/load', auth);
  await w.api('/workspace/load', { ...auth, sessionId: 'browser-2' });
  await w.api('/workspace', write(1, [second, program]));
  assert.equal((await w.request('/workspace', write(1, []))).status, 409);
  await w.api('/workspace', write(2, [second]));
  const count = name => w.one('select count(*) as n from beta_product_events where event_name=?', name).n;
  assert.equal(count('session_started'), 2);
  assert.equal(count('program_saved'), 2);
  assert.equal(count('program_unsaved'), 1);
  assert.equal(count('outcome_reported'), 1);
  assert.equal(count('browse_without_alerts'), 1);
  assert.equal(count('alerts_enabled'), 0);
  for (const eventId of ['view-one', 'view-two']) {
    await w.api('/analytics/events', { ...auth, eventName: 'setup_viewed', eventId });
  }
  assert.equal(count('setup_viewed'), 1);
  const summary = await w.api('/analytics/summary');
  for (const name of ['setup_viewed', 'browse_without_alerts', 'session_started']) {
    assert.equal(summary.funnel.find(row => row.eventName === name).participants, 1);
  }
  const click = { ...auth, eventName: 'official_source_clicked', eventId: 'same-click', programId: program };
  await w.api('/analytics/events', click);
  await w.api('/analytics/events', click);
  await w.api('/analytics/events', { ...click, accessCode: w.person('another').accessCode });
  assert.equal(count('official_source_clicked'), 2);
});

test('application retries preserve deliberate additional attempts and count actual outcome changes', async t => {
  const w = lab(t);
  const { accessCode } = w.person('applicant');
  const path = '/analytics/application-attempts';
  const body = { accessCode, programId: program, cycleLabel: '2027' };
  const first = await w.api(path, body);
  assert.equal((await w.api(path, body)).attempt.id, first.attempt.id);
  const extra = { ...body, requestId: 'additional-1', allowDuplicate: true };
  const secondAttempt = await w.api(path, extra);
  assert.equal((await w.api(path, extra)).attempt.id, secondAttempt.attempt.id);
  for (const outcome of ['accepted', 'accepted']) {
    await w.api(path + '/' + first.attempt.id + '/outcome', { accessCode, outcome });
  }
  assert.equal(w.one("select count(*) n from beta_product_events where event_name='application_recorded'").n, 2);
  assert.equal(w.one("select count(*) n from beta_product_events where event_name='application_outcome_updated' and program_id=? and outcome='accepted'", program).n, 1);
});

test('a failed activation batch leaves neither partial events nor a live subscription', async t => {
  const w = lab(t);
  const user = w.person('rollback');
  w.run(`create trigger fail_event before insert on beta_product_events
    when new.event_name='alerts_enabled' begin select raise(abort,'simulated'); end`);
  await assert.rejects(user.activate());
  assert.equal(w.one('select count(*) n from beta_product_events').n, 0);
  assert.equal(w.one('select count(*) n from watch_requests').n, 0);
  assert.equal(w.mail.length, 0);
  w.run('drop trigger fail_event');
  await user.activate();
  assert.equal(w.one("select count(*) n from beta_product_events where event_name='alerts_enabled'").n, 1);
});

test('Focus onboarding, repeated setup, feedback, source links and one-click unsubscribe', async t => {
  const l = lab(t);
  l.publish();
  const student = l.person('focus');
  await student.activate();
  await student.activate();
  assert.equal(l.mail.length, 1);
  const entry = 'focus_onboarding_digest';
  assert.equal(l.batches()[0].entry_source, entry);
  const unsubscribe = await verifyMail(l, l.mail[0], entry);
  await l.request(unsubscribe, {});
  assert.equal((await student.status()).emailStatus.active, false);
  l.publish('open', { id: second });
  await l.cron();
  assert.equal(l.mail.length, 1);
});

for (const [entry, status, options, watching, timing] of [
  ['watched_program_alert', 'open', {}, true],
  ['focus_match_alert', 'open', { deadline: 'Rolling' }, false],
  ['action_roundup', 'open', {}, false],
  ['personalized_discovery_digest', 'watching', { openDate: 'Next intake in spring' }, false],
  ['prepare_alert', 'opening_soon', { openDate: date(10) }, false, 'prepOpenDeadline'],
  ['watched_program_alert', 'opening_soon', { openDate: date(10) }, true, 'prepOpenDeadline'],
  ['focus_match_alert', 'open', { deadline: date(2), age: 15 }, false, 'openAndDeadline'],
  ['watched_program_alert', 'open', { deadline: date(2), age: 15 }, true, 'openAndDeadline'],
]) {
  test(entry + ' / ' + status + ' / ' + (options.deadline || timing || 'opening'), async t => {
    const l = lab(t);
    const user = l.person('recipient');
    if (watching) await user.watch();
    await user.activate({ roleTrack: watching ? 'Design' : 'Software Engineering', sendTiming: timing || 'openOnly' });
    l.ageProfiles();
    l.publish(status, options);
    const routine = entry.includes('digest') || entry === 'action_roundup' || status === 'opening_soon' || entry === 'prepare_alert';
    await l.cron(false);
    assert.equal(l.mail.length, routine ? 0 : 1);
    await l.cron();
    assert.equal(l.mail.length, 1);
    assert.equal(l.batches()[0].entry_source, entry);
    assert.equal(l.mail[0].to, user.email);
    if (options.age) assert.match(l.mail[0].subject, /deadline/i);
    await verifyMail(l, l.mail[0], entry);
    await l.cron();
    await l.deliver();
    assert.equal(l.mail.length, 1);
  });
}

test('program rankings include activity and feedback outside the initial page', async t => {
  const w = lab(t);
  w.person('student');
  for (let i=0; i<14; i++) {
    const programId = 'ranking-' + i;
    w.run(`insert into beta_program_evidence(id,workspace_id,program_id,relevance,relevance_source)
      values(?,'student',?,'this_cycle','explicit')`, programId, programId);
    for (const action of ['program_viewed', 'program_viewed', 'official_source_clicked']) {
      w.run(`insert into beta_product_events(id,workspace_id,program_id,event_name)
        values(lower(hex(randomblob(16))),'student',?,?)`, programId, action);
    }
  }
  const { topPrograms, studentValue } = await w.api('/analytics/summary');
  assert.equal(topPrograms.length, 14);
  assert.ok(topPrograms.every(row => row.uniqueViewers === 1 && row.sourceClicks === 1));
  assert.equal(studentValue.programEvidence.length, 14);
  assert.ok(studentValue.programEvidence.every(row => row.relevantStudents === 1));
});

test('retention uses complete elapsed windows and keeps first-day coverage separate', async t => {
  const w = lab(t);
  const now = Date.parse('2026-11-01T05:30:00Z');
  const at = days => new Date(now + days * 86400000).toISOString();
  const read = () => engagementMetrics(w.env.DB, now);
  const empty = await read();
  assert.deepEqual(empty.retention.map(r => r.eligible), [0,0]);
  assert.ok(empty.notifications.every(r => r.recipients === 0 && r.clicked === 0));
  for (const [id, age, visits] of [
    ['baseline',31,[0,1,2,8]], ['missed',31,[8,30]], ['late',31,[31]],
    ['younger',8,[0,7]], ['recent',7.99,[1]], ['internal',40,[0,1,8]],
  ]) {
    w.person(id);
    w.run('update beta_access_workspaces set created_at=? where id=?',at(-age),id);
    for (const day of visits) {
      w.run("insert into beta_product_events(id,workspace_id,event_name,occurred_at) values(?,?,'session_started',?)",
        id+day,id,at(day-age));
    }
  }
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  assert.deepEqual((await read()).retention.map(row => ({ ...row })), [
    { firstDay: 1, eligible: 4, returned: 2, initial: 2, initialReturned: 2 },
    { firstDay: 8, eligible: 3, returned: 2, initial: 1, initialReturned: 1 },
  ]);
});

test('email effectiveness deduplicates clicks and recipients across formats and respects the send window', async t => {
  const w = lab(t);
  for (const id of ['reader','another','internal']) {
    w.person(id);
    w.run('insert into watch_requests(id,workspace_id,email) values(?,?,?)',id,id,id+'@example.invalid');
  }
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  for (const [id,user,format,status,age] of [
    ['a','reader','immediate','sent',2], ['b','reader','digest','sent',1],
    ['c','another','digest','sent',1], ['d','internal','digest','sent',1],
    ['e','another','digest','failed',1], ['f','another','digest','sent',31],
  ]) {
    w.run(`insert into proactive_delivery_batches(id,watch_request_id,workspace_id,delivery_class,
      delivery_format,entry_source,status,dedupe_key,engagement_token_hash,sent_at)
      values(?,?,?,'focus',?,'personalized_discovery_digest',?,?,?,?)`,id,user,user,format,status,id,id,iso(-age));
  }
  for (const [i, batch] of ['a','a','d','e','f'].entries()) {
    w.run("insert into proactive_delivery_engagement_events(id,batch_id,action,created_at) values(?,?,'source_clicked',?)",String(i),batch,iso(-0.5));
  }
  w.run("insert into proactive_delivery_engagement_events(id,batch_id,action,created_at) values('good','b','useful',?)",iso(-0.5));
  for (const [id,user,age] of [['valid','reader',0],['wrong','another',0],['early','another',3]]) {
    w.run(`insert into beta_product_events(id,workspace_id,event_name,occurred_at,context_json)
      values(?,?,'official_source_clicked',?,?)`,id,user,iso(-age),JSON.stringify({ deliveryBatchId: id==='early'?'c':'b' }));
  }
  const { engagement } = await w.api('/analytics/summary');
  const find = kind => engagement.notifications.find(row => row.kind === kind);
  assert.deepEqual(find('all'), { kind:'all', messages:3, recipients:2, clicked:1, useful:1 });
  assert.deepEqual(find('digest'), { kind:'digest', messages:2, recipients:2, clicked:1, useful:1 });
  assert.deepEqual(find('immediate'), { kind:'immediate', messages:1, recipients:1, clicked:1, useful:0 });
});

test('executive funnel keeps the invitation cohort and counts each workspace once per UTC day', async t => {
  const w = lab(t);
  const c = lab(t, true);
  w.env.CAPTURE_DB = c.env.DB;
  const { overview: empty } = await w.api('/analytics/summary');
  assert.equal(empty.invited, 0);
  assert.equal(empty.daily.length, 30);
  assert.ok(empty.daily.every(row => row.students === 0));
  const user = w.person('member');
  const secondUser = w.person('another');
  w.person('pending');
  w.run("delete from beta_access_workspaces where id='pending'");
  w.person('internal');
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  w.person('paused');
  w.run("update beta_invitations set status='paused' where code_label='paused'");
  await user.activate();
  await user.activate();
  await user.watch();
  await user.watch(true, second);
  await secondUser.watch();
  for (const programId of [program, second]) {
    await w.api('/analytics/application-attempts', { accessCode: user.accessCode, programId });
  }
  const yesterday = iso(-1).slice(0,10);
  for (const key of ['first','again','staff']) {
    w.run("insert into beta_product_events(id,workspace_id,event_name,occurred_at) values(?,?,'program_viewed',?)",
      key, key === 'staff' ? 'internal' : 'member', yesterday + 'T23:59:59Z');
  }
  c.run('insert into waitlist_requests(email,created_at) values(?,?)', user.email, yesterday + ' 23:59:59');
  const { overview, metricFreshness } = await w.api('/analytics/summary');
  const { daily, ...counts } = overview;
  assert.deepEqual(counts, { invited: 3, joined: 2, activated: 1, active: 1, applied: 1, watching: 2, withoutEmail: 1 });
  assert.deepEqual(daily.at(-2), { day: yesterday, students: 1 });
  assert.equal(daily.at(-1).students, 2);
  assert.equal(metricFreshness.latestWaitlistSignupAt, yesterday + 'T23:59:59.000Z');
  w.run("update watch_requests set status='unsubscribed',unsubscribed_at=? where workspace_id='member'", iso());
  const after = (await w.api('/analytics/summary')).overview;
  assert.equal(after.activated, 1);
  assert.equal(after.active, 0);
  assert.equal(after.withoutEmail, 2);
});

test('student status follows current consent even when setup events are missing or stale', async t => {
  const w = lab(t);
  const student = w.person('learner');
  w.person('internal');
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  const add = (id, workspace, consent = iso(), channel = 'email') => w.run(
    `insert into watch_requests(id, workspace_id, email, notification_consent_at, preferred_contact_method)
     values(?, ?, ?, ?, ?)`, id, workspace, id + '@example.invalid', consent, channel);
  add('staff', 'internal');
  add('unlinked', null);
  add('no-consent', 'learner', null);
  add('phone', 'learner', iso(), 'text');
  w.run("insert into beta_program_watches(id,workspace_id,program_id) values('a','internal','x'),('b','learner','y'),('c','learner','z')");
  const verify = async active => {
    const summary = await w.api('/analytics/summary');
    const participants = await w.api('/analytics/participants');
    const row = participants.participants.find(p => p.workspaceId === 'learner');
    assert.equal(row.alertsEnabled, active);
    assert.equal(row.currentWatches, 2);
    assert.equal((await student.status()).emailStatus.active, active);
    assert.equal(summary.workspaces.total, 1);
    assert.equal(summary.invitations.opened, 1);
    const ops = summary.operations;
    assert.equal(ops.internalEmailProfiles, 1);
    assert.equal(ops.unlinkedEmailRequests, 1);
    assert.equal(ops.activeAlertProfiles, Number(active));
    assert.equal(ops.explicitWatchers, 1);
    assert.equal(ops.explicitWatchPairs, 2);
    assert.equal(ops.watchersWithoutEmail, active ? 0 : 1);
    assert.equal(ops.watchesWithoutEmail, active ? 0 : 2);
    assert.equal(summary.programLifecycle.watches.programPairs, 2);
  };
  await verify(false);
  add('valid', 'learner', iso(), 'both');
  add('duplicate', 'learner');
  await verify(true);
  w.run("insert into beta_product_events(id,workspace_id,event_name) values('e','learner','alerts_enabled')");
  w.run("update watch_requests set unsubscribed_at=? where id in ('valid','duplicate')", iso());
  await verify(false);
  add('again', 'learner');
  await verify(true);
  assert.equal(w.mail.length, 0);
});

test('intake deduplicates confirmed and pending addresses and excludes internal profiles', async t => {
  const w = lab(t);
  const c = lab(t, true);
  w.env.CAPTURE_DB = c.env.DB;
  for (const name of ['learner','internal']) {
    const user = w.person(name);
    const hash = createHash('sha256').update('applyfirst-waitlist-email:' + user.email).digest('hex');
    w.run('update beta_invitations set recipient_email_hash=? where code_label=?', hash, name);
    c.run('insert into waitlist_requests(email,class_year) values(?,?)', user.email, name);
  }
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  c.run(`insert into waitlist_requests(email,email_confirmation_required) values
    (' LEARNER@example.invalid ',1),('pending@example.invalid',1),('pending@example.invalid',1)`);
  const { waitlist } = await w.api('/analytics/summary');
  assert.equal(waitlist.total, 1);
  assert.equal(waitlist.uniqueEmails, 1);
  assert.equal(waitlist.pendingConfirmation, 1);
  assert.equal(waitlist.pipeline.openedFromWaitlist, 1);
  assert.equal(waitlist.pipeline.stillWaiting, 0);
  assert.deepEqual(waitlist.segments.classYears, [{ label: 'learner', students: 1 }]);
});

test('multiple formats and requests count one student and exclude skipped sends', async t => {
  const w = lab(t);
  w.person('learner');
  w.person('internal');
  w.run("update beta_access_workspaces set tester_segment='other' where id='internal'");
  for (const [id, format, status, owner] of [
    ['a','immediate','sent','learner'], ['b','digest','sent','learner'],
    ['c','digest','skipped','learner'], ['d','digest','sent','internal'],
  ]) {
    w.run('insert into watch_requests(id,workspace_id) values(?,?)', id, owner);
    w.run(`insert into proactive_delivery_batches(id,workspace_id,watch_request_id,delivery_class,
      delivery_format,status,entry_source,dedupe_key,engagement_token_hash)
      values(?,?,?,'discover',?,?,'test',?,?)`, id, owner, id, format, status, id, id);
    if (status !== 'sent') continue;
    w.run("insert into proactive_delivery_engagement_events(id,batch_id,action) values(?,?,'useful')", id, id);
    const entrySource = format === 'digest' ? 'personalized_discovery_digest' : 'watched_program_alert';
    w.run("insert into beta_product_events(id,workspace_id,event_name,context_json) values(?,?,'program_saved',?)",
      id, owner, JSON.stringify({ entrySource }));
  }
  const data = await w.api('/analytics/summary');
  const { summary, engagement, downstream } = data.proactiveDelivery;
  assert.equal(summary.reachedRecipients, 1);
  assert.equal(summary.attemptedDeliveries, 2);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.digest, 1);
  assert.equal(engagement.find(row => row.deliveryFormat === 'all').recipients, 1);
  assert.equal(downstream.find(row => row.entrySource === 'email').students, 1);
  assert.equal(data.alertEngagement[0].participants, 1);
  assert.equal(data.alertEngagement[0].events, 2);
  assert.equal(data.reliability.deliveries.sent, 2);
});

test('personal reminders track later server activation separately from current consent and invitations', async t => {
  const w = lab(t);
  const user = w.person('reminded');
  w.run("update beta_invitations set recipient_email_hash='recipient'");
  const sent = iso(-1);
  const record = id => w.run("insert into beta_alert_setup_reminders values(?,'reminded','recipient','Alex',?)", id, sent);
  record('m1');
  assert.throws(() => record('m2'), /unique/i);
  w.run("insert into beta_product_events(id,workspace_id,event_name,occurred_at) values('old','reminded','alerts_enabled',?)", iso(-2));
  const rows = async () => (await w.api('/analytics/summary')).alertReminders;
  assert.deepEqual(await rows(), [{ firstName: 'Alex', sentAt: sent, activatedAt: null, active: 0 }]);
  assert.deepEqual((await w.api('/analytics/summary')).outreach, []);
  await user.activate();
  const [after] = await rows();
  assert.ok(Date.parse(after.activatedAt) > Date.parse(sent));
  assert.equal(after.active, 1);
  w.run("update watch_requests set status='unsubscribed',unsubscribed_at=?", iso());
  assert.deepEqual(await rows(), [{ ...after, active: 0 }]);
  await user.activate();
  assert.deepEqual(await rows(), [after]);
  w.run("update beta_invitations set recipient_email_hash='changed'");
  assert.deepEqual(await rows(), []);
});

test('outreach attributes joins once and reflects current alert consent and Watches', async t => {
  const w = lab(t);
  const student = w.person('outreach');
  w.run("update beta_invitations set recipient_email_hash='recipient'");
  const record = (id, campaign, days) => w.run(
    `insert into beta_invitation_sends select ?,?,'reminder',access_code_hash,
      recipient_email_hash,?,123 from beta_invitations`, id, campaign, iso(days));
  record('a', 'first', -5);
  record('b', 'second', -1);
  record('c', 'later', 1);
  assert.throws(() => record('d', 'second', -1), /unique/i);
  const joined = () => w.one('select * from beta_invitation_outcomes where joined_at is not null');
  assert.equal(w.one('select count(joined_at) n from beta_invitation_outcomes').n, 1);
  assert.equal(joined().gmail_message_id, 'b');
  assert.equal(joined().alerts_active, 0);
  await student.activate();
  await student.watch();
  assert.equal(joined().alerts_active, 1);
  assert.equal(joined().watch_count, 1);
  const summary = await w.api('/analytics/summary');
  assert.equal(summary.outreach.length, 3);
  const { lastSentAt, ...counts } = summary.outreach.find(row => row.campaign === 'second');
  assert.ok(lastSentAt);
  assert.deepEqual(counts, {
    campaign: 'second', kind: 'reminder', sent: 1, joined: 1, alerts: 1, saves: 0, watches: 1,
  });
  assert.equal(summary.outreach[0].campaign, 'later');
  assert.equal(summary.outreach[0].joined, 0);
  assert.ok([401, 403].includes((await w.request('/analytics/summary', undefined, false)).status));
  w.run("update watch_requests set status='unsubscribed'");
  assert.equal(joined().alerts_active, 0);
  w.run("update beta_invitations set recipient_email_hash='different'");
  assert.equal(joined(), undefined);
});

test('two devices merge independent saves, unsaves, edits during retry and overlapping Focus fields', async t => {
  const w = lab(t);
  const user = w.person('devices');
  const login = () => w.api('/devices/code', { accessCode: user.accessCode, remember: true });
  const laptop = await login();
  const phone = await login();
  const load = tab => w.api('/workspace/load', { accessCode: tab.session });
  const save = (tab, revision, state) => w.request('/workspace', { accessCode: tab.session, revision, state }, false);
  assert.equal((await save(phone, undefined, {})).status, 428);
  const prefs = { classYear: 'Freshman', roleTrack: 'Design', sendTiming: 'openOnly' };
  const savedIds = Array.from({ length: 101 }, (_, i) => 'program-' + i);
  assert.ok((await save(phone, (await load(phone)).revision, { savedIds, alertPrefs: prefs })).ok);
  const base = await load(laptop);
  assert.deepEqual(base.state.savedIds, savedIds);
  const first = { ...base.state, savedIds: [...savedIds.slice(1), 'laptop'],
    alertPrefs: { ...prefs, classYear: 'Junior', roleTrack: 'Product Management' } };
  const other = { ...base.state, savedIds: [...savedIds.slice(0, -1), 'phone'],
    alertPrefs: { ...prefs, classYear: 'Sophomore', sendTiming: 'openAndDeadline' } };
  const results = await Promise.all([save(laptop, base.revision, first), save(phone, base.revision, other)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const [loser, draft, winner] = results[0].ok ? [phone, other, first] : [laptop, first, other];
  const latest = await load(loser);
  assert.equal(latest.revision, base.revision + 1);
  draft.savedIds.push('during-request');
  const { state, conflicts } = mergeWorkspaceChanges(base.state, draft, latest.state);
  assert.deepEqual(conflicts, { classYear: draft.alertPrefs.classYear });
  assert.equal(state.alertPrefs.classYear, winner.alertPrefs.classYear);
  assert.equal(state.alertPrefs.roleTrack, 'Product Management');
  assert.equal(state.alertPrefs.sendTiming, 'openAndDeadline');
  assert.ok((await save(loser, latest.revision, state)).ok);
  const final = await load(phone);
  assert.deepEqual(new Set(final.state.savedIds), new Set([...savedIds.slice(1, -1), 'phone', 'laptop', 'during-request']));
  assert.deepEqual((await load(laptop)).state, final.state);
  assert.equal(w.mail.length, 0);
});

test('two first saves create only one workspace and the loser can rebase', async t => {
  const w = lab(t);
  const { accessCode } = w.person('first');
  w.run('delete from beta_access_workspaces');
  const create = id => w.request('/workspace', { accessCode, revision: 0, state: { savedIds: [id] } }, false);
  const responses = await Promise.all([create('a'), create('b')]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  assert.equal(w.one('select count(*) n from beta_access_workspaces').n, 1);
  const latest = await w.api('/workspace/load', { accessCode });
  assert.equal(latest.revision, 1);
  const { state } = mergeWorkspaceChanges({ savedIds: [] }, { savedIds: ['a', 'b'], alertPrefs: {}, onboardingProgress: {} }, latest.state);
  assert.deepEqual(new Set(state.savedIds), new Set(['a','b']));
});

test('Focus tolerates the same draft autosave but rejects a conflicting draft before Capture', async t => {
  const w = lab(t);
  const { accessCode, email } = w.person('draft');
  const load = () => w.api('/workspace/load', { accessCode });
  const initial = await load();
  const prefs = { classYear: 'Sophomore', roleTrack: 'Design', sendTiming: 'openOnly' };
  let checks = 0;
  w.env.CAPTURE_SERVICE = { fetch() { checks++; return Response.json({ ok: true }); } };
  const submit = changes => w.request('/watch', {
    accessCode, email, notificationConsentAt: iso(), ...prefs, ...changes,
    alertRevision: initial.alertRevision, workspaceRevision: initial.revision,
  }, false);
  await w.api('/workspace', { accessCode, revision: initial.revision,
    state: { savedIds: ['saved-on-phone'], alertPrefs: prefs } });
  assert.equal((await submit({ roleTrack: 'Software Engineering' })).status, 409);
  assert.equal(checks, 0);
  assert.equal((await submit({})).status, 201);
  assert.equal(checks, 1);
  const current = await load();
  assert.deepEqual(current.state.savedIds, ['saved-on-phone']);
  assert.equal(current.state.betaAlertSetup.roleTrack, 'Design');
  await w.api('/workspace', { accessCode, revision: current.revision,
    state: { ...current.state, betaAlertSetup: null, savedIds: ['saved-on-phone', 'new'] } });
  const next = await load();
  assert.deepEqual(next.state.betaAlertSetup, current.state.betaAlertSetup);
  assert.equal(next.alertRevision, current.alertRevision);
  assert.equal(w.mail.length, 0);
});

test('stale Focus submissions cannot undo a new subscription or an unsubscribe', async t => {
  const w = lab(t);
  const user = w.person('settings');
  const load = () => w.api('/workspace/load', { accessCode: user.accessCode });
  const before = await load();
  const submit = (alertRevision, sendTiming) => w.request('/watch', {
    accessCode: user.accessCode, email: user.email, turnstileToken: 'verified', workspaceRevision: before.revision,
    notificationConsentAt: iso(), roleTrack: 'Design', classYear: 'Freshman', alertRevision, sendTiming,
  }, false);
  const results = await Promise.all(['openOnly', 'openAndDeadline'].map(timing => submit(before.alertRevision, timing)));
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  const winner = await results.find(r => r.ok).json();
  const active = await load();
  const subscription = w.one("select * from watch_requests where status='active'");
  assert.equal(active.alertRevision, winner.alertRevision);
  assert.equal(active.state.betaAlertSetup.sendTiming, subscription.send_timing);
  assert.equal(active.state.alertPrefs.sendTiming, subscription.send_timing);
  assert.equal((await w.request('/workspace', { accessCode: user.accessCode, revision: before.revision, state: {} })).status, 409);
  assert.equal((await submit(before.alertRevision, 'openOnly')).status, 409);
  assert.equal((await submit(undefined, 'openOnly')).status, 428);
  await w.request('/watch/unsubscribe?token=' + subscription.unsubscribe_token);
  assert.equal((await submit(active.alertRevision, 'openOnly')).status, 409);
  assert.equal(w.one('select count(*) n from watch_requests').n, 1);
  assert.equal((await user.status()).emailStatus.active, false);
  assert.equal(w.mail.length, 0);
});

test('GET unsubscribe follows the original recipient only across workspace and email changes', async t => {
  const l = lab(t);
  const alice = l.person('alice');
  const bob = l.person('bob');
  await alice.activate();
  const token = l.one('select unsubscribe_token from watch_requests').unsubscribe_token;
  await alice.activate({ email: 'new@example.invalid' });
  await bob.activate({ email: alice.email });
  await l.request('/watch/unsubscribe?token=' + token);
  assert.ok((await alice.status()).emailStatus.active);
  assert.ok((await bob.status()).emailStatus.active);
  await bob.activate({ email: alice.email.toUpperCase() });
  const bobToken = l.one("select unsubscribe_token from watch_requests where workspace_id='bob' order by rowid limit 1").unsubscribe_token;
  await l.request('/watch/unsubscribe?token=' + bobToken);
  assert.equal((await bob.status()).emailStatus.active, false);
  assert.ok((await alice.status()).emailStatus.active);
});

test('eligibility, class year, explicit feedback, applications, unwatch, consent and disabled SMS', async t => {
  const l = lab(t);
  for (const name of ['match', 'outside', 'senior', 'unwatch', 'reject', 'applied', 'nosetup', 'noconsent', 'phone', 'unknown']) {
    const u = l.person(name);
    if (name !== 'match') await u.watch();
    if (name === 'nosetup') continue;
    await u.activate({
      roleTrack: name === 'match' ? 'Software Engineering' : 'Design',
      classYear: name === 'senior' ? 'Senior' : 'Freshman',
      ...(name === 'phone' ? { contactMethod: 'phone', phoneNumber: '+12025550101' } : {}),
    });
    if (name === 'unwatch') await u.watch(false);
    if (name === 'reject') await l.api('/analytics/program-evidence', {
      accessCode: u.accessCode, programId: program, relevance: 'not_eligible',
    });
    if (name === 'applied' || name === 'unknown') await l.api('/analytics/application-attempts', {
      accessCode: u.accessCode, programId: program, appliedAt: iso(-1), cycleUnspecified: name === 'unknown',
    });
  }
  l.run("update watch_requests set notification_consent_at=null where workspace_id='noconsent'");
  l.ageProfiles();
  l.publish('open', { openDate: date(0) });
  await l.cron();
  assert.deepEqual(l.mail.map(m => m.to).sort(), ['match@example.invalid', 'outside@example.invalid']);
});

test('Expedition EY remains silent for Watch and Focus while the interest form is unverified', async t => {
  const l = lab(t);
  l.db.exec(seed);
  l.run("update official_sources set enabled=0 where program_id!='expedition-ey'");
  const watcher = l.person('eywatch');
  await watcher.watch(true, 'expedition-ey');
  await watcher.activate();
  await l.person('eyfocus').activate();
  l.ageProfiles();
  const { emailStatus, watches } = await watcher.status();
  assert.ok(watches.some(w => w.programId === 'expedition-ey' && w.isWatching));
  assert.ok(!emailStatus.readyIds.includes('expedition-ey'));
  assert.ok(!emailStatus.focusIds.includes('expedition-ey'));
  await l.cron();
  assert.equal(l.mail.length, 0);
});

test('confirmed Watch requires per-intake confirmation and an active Watch', async t => {
  const l = lab(t);
  const id = 'openai-openworks';
  const a = l.person('confirmed');
  await a.watch(true, id);
  await a.activate();
  const b = l.person('unconfirmed');
  await b.activate();
  const missing = await l.request('/analytics/program-watches', { accessCode: b.accessCode, programId: id, watching: true });
  assert.equal(missing.status, 400);
  l.publish('open', { id });
  l.ageProfiles();
  await l.cron();
  assert.deepEqual(l.mail.map(m => m.to), [a.email]);
});

test('SEO schedules a January 12 check without treating Academy applications as Core openings', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-11T18:00:00Z') });
  const l = lab(t);
  const id = 'seo-tech-developer-core';
  const u = l.person('core');
  await u.watch(true,id);
  await u.activate({classYear:'Sophomore'});
  l.ageProfiles();
  l.run('update official_sources set enabled=1 where program_id=?', id);
  l.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?', id);
  l.pages.set('https://tech.seo-usa.org/', 'Submit your application from January 12, 2027 – March 1, 2027. Apply now. ' +
    'SEO Tech Developer First-Year Academy is a separate program. Apply today. Applications are open from December 14, 2026 - February 7, 2027.');
  const check = () => l.api('/watch/run', { force: true, programIds: [id], dryRun: false });
  await check();
  assert.equal(l.one('select next_check_at from source_schedule_profiles where program_id=?', id).next_check_at,
    '2027-01-12T17:00:00.000Z');
  t.mock.timers.setTime(Date.parse('2027-01-12T17:00:00Z'));
  await check();
  assert.equal(l.one('select status from program_alert_states where program_id=?', id).status, 'needs_review');
  assert.equal(l.one('select count(*) n from alert_candidates').n, 0);
  await l.cron();
  const status = (await u.status()).emailStatus;
  assert.ok(status.readyIds.includes(id) && status.waitingForForm.includes(id) && !status.focusIds.includes(id));
  assert.match(programNotice(opportunities.find(p=>p.id===id),status,true,true).text,/2027 Core/);
  assert.ok((await l.api('/watch/notification-history?view=decisions&q=core_2027_form_pending')).rows.length);
  assert.equal(l.mail.length,0);
});

test('ACM-W remains monitoring only even with an open source and a subscriber', async t => {
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2027-01-11T18:00Z')});
  const l = lab(t);
  const id = 'acm-w-research-conference-scholarships';
  const u = l.person('conference');
  await u.watch(true,id);
  await u.activate();
  l.ageProfiles();
  l.run('update official_sources set enabled=1 where program_id=?', id);
  l.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?',id);
  l.pages.set('https://women.acm.org/scholarships/', 'Applications are open. Eligible students apply by February 15, 2027.');
  await l.api('/watch/run',{force:true,programIds:[id]});
  await l.cron();
  const status = (await u.status()).emailStatus;
  assert.ok(!status.readyIds.includes(id) && !status.focusIds.includes(id));
  assert.equal(programNotice(opportunities.find(p=>p.id===id),status,true,false).label,'Monitoring only');
  assert.ok((await l.api('/watch/notification-history?view=decisions&q='+id)).rows
    .some(row=>row.items.some(item=>item.reason.includes('Review category'))));
  // A previously queued alert also remains held in manual review.
  l.run(`insert into alert_candidates(id,program_id,official_source_id,source_check_id,title,candidate_type)
    select 'old-funding',program_id,official_source_id,id,'Funding','opening'
    from source_checks where program_id=? limit 1`,id);
  l.run("update program_alert_states set last_alert_candidate_id='old-funding', status='open' where program_id=?",id);
  assert.match((await l.api('/watch/candidates/old-funding/send',{dryRun:false})).blockedReason,/Review category/);
  assert.equal(l.mail.length,0);
});

for (const id of ['codepath-career-ready-courses','mlt-career-prep']) {
  test(id + ' sends once after current intake verification only to confirmed Watch', async t => {
    t.mock.timers.enable({ apis:['Date'], now:Date.parse('2026-12-26T12:00Z') });
    const l = lab(t);
    const courses = id.startsWith('codepath');
    const a = l.person('confirmed');
    const b = l.person('focus');
    const c = l.person('legacy');
    const d = l.person('older');
    for (const user of [a,c,d]) await user.watch(true,id);
    l.run("update beta_program_watches set eligibility_key=null where workspace_id='legacy'");
    for (const user of [a,b,c,d]) await user.activate({ classYear: user===d ? 'Senior' : 'Sophomore' });
    if (courses) l.run("update watch_requests set unsubscribed_at=? where workspace_id='older'",iso());
    l.ageProfiles();
    l.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?',id);
    l.run('update official_sources set enabled=1 where program_id=?',id);
    const url = l.one('select url from official_sources where program_id=?',id).url;
    const check = () => l.api('/watch/run',{force:true,programIds:[id],dryRun:false});
    const page = courses ? 'Apply for Spring 2027. Apply by Jan 31. Placement assessments are due by 11:59pm ET on January 31, 2027. ' +
      '<a href="https://applications.codepath.org/">Apply</a>' :
      '2029 Career Prep Application. Deadline Feb 15 2027 11:59 PM (EST). Priority deadline November 1, 2026. ' +
      'Jan 15th, 2027 - General Feb 15th - Final. College sophomore graduating in Fall 2028. <a href="/prog/296016/apply/">Apply</a>';
    const endpoint = 'https://apply.codepath.org/organizations/codepathorg/application/oneapp-funnel/versions/general/requirements';
    if (courses) l.pages.set('https://applications.codepath.org/', Response.redirect('https://example.invalid/old',302));
    l.pages.set(url,courses ? page : page.replace('2029','2028'));
    await check();
    await l.deliver();
    assert.equal(l.mail.length,0);
    assert.ok((await a.status()).emailStatus.waitingForForm.includes(id));
    if (courses) {
      l.pages.set('https://applications.codepath.org/', Response.redirect(endpoint,302));
      l.pages.set(endpoint+'/', '<script src="/static/frontend/browser/main.js?v=123"></script>');
    }
    l.pages.set(url,page);
    await check();
    assert.equal(l.one('select status from program_alert_states where program_id=?',id).status,'open');
    const status = (await a.status()).emailStatus;
    assert.ok(!status.waitingForForm.includes(id) && !status.focusIds.includes(id));
    const record = opportunities.find(p=>p.id===id);
    assert.equal(programNotice(record,status,true,true).label,'Alerts on');
    assert.equal(programNotice(record,status,true,false).action,'confirm');
    assert.equal(programNotice(record,status,false,false).label,'Eligibility required');
    await l.cron();
    await l.cron();
    assert.deepEqual(l.mail.map(m=>m.to),[a.email]);
    assert.match(l.mail[0].text,courses ? /January 31/ : /February 15/);
    const trace = (await l.api('/watch/notification-history?view=decisions&q='+id)).rows.flatMap(r=>r.items);
    for (const reason of ['eligibility_confirmation_required','watch_only','fresh_application_check_required','sent'])
      assert.ok(trace.some(item=>item.reason===reason),reason);
    const candidate = l.one('select id from alert_candidates where program_id=?',id);
    assert.equal((await l.request('/watch/candidates/'+candidate.id+'/send',{dryRun:false})).status,409);
    l.pages.set(url,page+' Applications closed.');
    await check();
    assert.ok((await a.status()).emailStatus.waitingForForm.includes(id));
    assert.equal(l.mail.length,1);
  });
}

for (const id of [headstartId, ...akunaForms.keys()]) {
  test(id + ' requires a live form, explicit Watch and eligible session', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T12:00:00Z') });
    const l = lab(t);
    const form = akunaForms.get(id);
    // Recreate the historical December 20 intake. The present catalog is closed.
    if (id === headstartId) {
      l.run("update program_delivery_catalog set current_status='open', monitoring_ready=1, verified_at='2026-12-19T00:00:00Z' where program_id=?", id);
      l.run("update source_schedule_profiles set curated_status='open', curated_status_reviewed_at='2026-12-19T00:00:00Z' where program_id=?", id);
      l.run("update official_sources set seeded_sample=1 where program_id=?", id);
    }
    const a = l.person('chosen');
    const b = l.person('focus');
    const c = l.person('conflict');
    await a.watch(true, id);
    await c.watch(true, id);
    await a.activate();
    await b.activate();
    await c.activate({ classYear: form ? 'Freshman' : 'Senior' });
    if (form) {
      const other = akunaSessions.slice(1).find(s => s !== id);
      const response = await l.request('/analytics/program-watches', {
        accessCode: a.accessCode, programId: other, watching: true, eligibilityKey: confirmationKey(other),
      });
      assert.equal(response.status, 409);
      await l.api('/analytics/application-attempts', {
        accessCode: c.accessCode, programId: akunaSessions[0], appliedAt: iso(-1), cycleUnspecified: true,
      });
    }
    l.ageProfiles();
    l.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?', id);
    l.run('update official_sources set enabled=1 where program_id=?', id);
    const url = form ? 'https://boards-api.greenhouse.io/v1/boards/akunacapital/jobs/' + form.job + '?questions=true'
      : 'https://apply.headstartfellowship.com/';
    const run = () => l.api('/watch/run', { force: true, programIds: [id], dryRun: false });
    l.pages.set(url, form ? '{}' : 'Spring 2027 HeadStart Fellowship. Mentor applications are open.');
    await run();
    await l.deliver();
    assert.equal(l.mail.length, 0);
    assert.ok((await a.status()).emailStatus.waitingForForm.includes(id));
    l.pages.set(url, form ? JSON.stringify({ id: form.job, title: form.title,
      questions: [{ label: 'Duplicate applications will be rejected.' }],
      content: 'Graduating between December 2027 – July 2028. Chicago headquarters' })
      : 'Spring 2027 HeadStart Fellowship. Applications close on December 27th at 11:59 PM EST. Fellows: Fall 2028 and Fall 2030.');
    await run();
    assert.equal(l.one('select status from program_alert_states where program_id=?', id).status, 'open');
    assert.equal(l.one('select next_check_at from source_schedule_profiles where program_id=?', id).next_check_at,
      '2026-12-21T00:00:00.000Z');
    assert.ok(!(await a.status()).emailStatus.waitingForForm.includes(id));
    await l.deliver();
    await l.deliver();
    assert.deepEqual(l.mail.map(m => m.to), [a.email]);
    assert.match(l.mail[0].subject, /open/i);
    l.pages.set(url, form ? '{}' : 'Applications closed.');
    await run();
    assert.equal(l.one('select status from program_alert_states where program_id=?', id).status, 'watching');
  });
}

test('provider failure retries once with valid links and no duplicate after recovery', async t => {
  const l = lab(t);
  const u = l.person('retry');
  await u.watch();
  await u.activate();
  l.ageProfiles();
  l.publish();
  l.reject(true);
  await l.cron();
  assert.equal(l.mail.length, 0);
  assert.equal(l.one('select status from proactive_delivery_batches').status, 'failed');
  assert.equal((await l.api('/watch/notification-history?view=decisions&q=failed')).rows[0].items.find(x => x.program === program).reason,'failed');
  l.reject(false);
  await l.cron();
  await l.cron();
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'watched_program_alert');
});

test('manual dry run, scheduled monitoring and direct automatic fallback', async t => {
  const l = lab(t);
  const u = l.person('direct');
  await u.watch();
  await u.activate();
  l.ageProfiles();
  const url = l.publish('watching', { age: 60 });
  l.pages.set(url, 'Applications are open. Apply now. Eligible students may apply by ' + date(12) + '.');
  l.env.PROACTIVE_DELIVERY_ENABLED = 'false';
  const run = dryRun => l.api('/watch/run', { programIds: [program], force: true, dryRun });
  await run(true);
  assert.equal(l.mail.length, 0);
  const result = await run(false);
  assert.equal(l.mail.length, 1, JSON.stringify(result));
  assert.match(l.mail[0].subject, /is now open/i);
  assert.match(l.mail[0].text, /^Applications: Open$/m);
  assert.match(l.mail[0].html, /is now open<\/h1>/);
  const { id } = l.one('select id from alert_candidates');
  const path = '/watch/candidates/' + id + '/send';
  assert.equal((await l.request(path, {}, false)).ok, false);
  await l.api(path, { dryRun: true });
  await l.api(path, { dryRun: false });
  await run(false);
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'watched_program_alert');
});

test('access messages distinguish first use from return and keep credentials separate', () => {
  const invitation = app + '/#invite=' + 'a'.repeat(64);
  const recovery = app + '/#recover=' + 'b'.repeat(64);
  const code = 'AF-SAMPLE-1234';
  for (const kind of ['invitation', 'reminder', 'recovery']) {
    const returning = kind === 'recovery';
    const url = returning ? recovery : invitation;
    const message = buildAccessEmail({ kind, url, code, firstName: '<Kelly>' });
    assert.doesNotMatch(message.html, /<Kelly>/);
    for (const part of [message.html, message.text]) {
      assert.ok(part.includes(url));
      assert.ok(part.includes('Remember this device for 30 days'));
      assert.ok(part.includes('Sign in with email'));
      assert.ok(part.includes('#recover'));
      assert.ok(part.includes('Email me a sign-in link'));
      if (!returning) assert.ok(part.includes('choose Invite code'));
      assert.ok(part.includes('sign out'));
      assert.equal(part.includes(code), !returning);
      assert.equal(part.includes('Activate email alerts'), !returning);
      assert.equal(part.includes('7 days'), !returning);
      assert.equal(part.includes('15 minutes'), returning);
      assert.ok(part.includes(returning ? 'Open my workspace' : 'Continue to Alerts'));
    }
    assert.throws(() => buildAccessEmail({ kind, url: returning ? invitation : recovery, code }));
  }
});

function recoveryLab(t) {
  const w = lab(t);
  const user = w.person('returning');
  const hash = createHash('sha256').update('applyfirst-waitlist-email:' + user.email).digest('hex');
  w.run('update beta_invitations set recipient_email_hash=?', hash);
  const request = (email = user.email, turnstileToken = 'verified') =>
    w.request('/recovery/request', { email, turnstileToken }, false);
  const redeem = token => w.request('/recovery/redeem', { token }, false);
  const load = accessCode => w.request('/workspace/load', { accessCode }, false);
  const token = () => w.mail.at(-1).text.match(/#recover=([0-9a-f]{64})/)[1];
  return { w, user, hash, request, redeem, load, token };
}

test('Capture checks the recovery action without creating waitlist requests or sending invitations', async t => {
  const { w, user, request } = recoveryLab(t);
  const c = lab(t, true);
  w.env.CAPTURE_SERVICE = {
    fetch: (url, options) => capture.fetch(new Request(url, options), c.env),
  };
  assert.equal((await request(user.email, 'waitlist-check')).status, 403);
  assert.equal(w.mail.length, 0);
  assert.equal((await request(user.email, 'recovery-check')).status, 202);
  assert.equal(w.mail.length, 1);
  assert.equal(c.one('select count(*) n from waitlist_requests').n, 0);
  assert.equal(c.mail.length, 0);
});

test('recovery restores one existing workspace without consuming its invitation or changing consent', async t => {
  const { w, user, request, redeem, load, token } = recoveryLab(t);
  await user.activate();
  await user.watch();
  await w.api('/workspace', { accessCode: user.accessCode, revision: (await (await load(user.accessCode)).json()).revision, state: {
    savedIds: [program], alertPrefs: { classYear: 'Freshman', roleTrack: 'Design' },
  } });
  const original = await (await load(user.accessCode)).json();
  const subscription = w.one('select * from watch_requests');
  const invitation = await w.api('/invitations/issue', { email: user.email });
  assert.equal((await request(user.email.toUpperCase())).status, 202);
  const mail = w.mail.at(-1);
  assert.equal(mail.to, user.email);
  assert.match(mail.text, /15 minutes/);
  assert.ok(mail.html.includes(app + '/#recover=' + token()));
  assert.ok(!mail.text.includes(user.accessCode));
  const responses = await Promise.all([redeem(token()), redeem(token())]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 410]);
  const { session } = await responses.find(r => r.ok).json();
  const restored = await (await load(session)).json();
  assert.equal(restored.workspaceId, original.workspaceId);
  assert.deepEqual(restored.state, original.state);
  assert.equal(restored.prefill, undefined);
  assert.deepEqual(w.one('select * from watch_requests'), subscription);
  assert.equal(w.one('select count(*) n from beta_program_watches').n, 1);
  assert.equal(w.one('select count(*) n from beta_access_workspaces').n, 1);
  const stored = JSON.stringify(w.one('select * from workspace_recovery'));
  for (const secret of [token(), session, user.email]) assert.ok(!stored.includes(secret));
  await w.api('/invitations/logout', { accessCode: session });
  assert.equal((await load(session)).status, 403);
  assert.ok((await w.api('/invitations/redeem', { token: invitation.url.split('=')[1] })).session);
});

test('recovery requires verification and hides unknown, missing, paused, duplicate and throttled accounts', async t => {
  const { w, user, hash, request } = recoveryLab(t);
  assert.equal((await request(user.email, 'bad')).status, 403);
  const answer = async email => {
    const r = await request(email);
    assert.equal(r.status, 202);
    assert.deepEqual(await r.json(), { ok: true });
  };
  await answer('unknown@example.invalid');
  await answer('bad@example.invalid\r\nBcc: x@example.invalid');
  const again = async () => {
    w.run('delete from workspace_recovery_limits');
    await answer(user.email);
  };
  w.run("insert into beta_invitations(access_code_hash,recipient_email_hash,code_label,status) values('dup',?,'dup','sent')", hash);
  await again();
  w.run("delete from beta_invitations where access_code_hash='dup'");
  w.run("update beta_invitations set status='paused'");
  await again();
  assert.equal(w.mail.length, 0);
  w.run("update beta_invitations set status='sent'");
  await again();
  await answer(user.email);
  assert.equal(w.mail.length, 1);
  w.run('delete from beta_access_workspaces');
  await again();
  assert.equal(w.mail.length, 1);
  assert.equal(w.one('select count(*) n from beta_access_workspaces').n, 0);
});

test('recovery expiry, account reassignment, revocation and session lifetime', async t => {
  const { w, hash, request, redeem, token, load } = recoveryLab(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  await request();
  now += 15 * 60000;
  assert.equal((await redeem(token())).status, 410);
  await request();
  w.run("update beta_invitations set recipient_email_hash='other'");
  w.run('update beta_invitations set recipient_email_hash=?', hash);
  assert.equal((await redeem(token())).status, 410);
  now += 60000;
  await request();
  const { session } = await (await redeem(token())).json();
  now += 60000;
  await request();
  assert.equal(w.mail.length, 3);
  now += 12 * 3600000;
  assert.equal((await load(session)).status, 403);
  await request();
  const active = await (await redeem(token())).json();
  assert.equal((await load(active.session)).status, 200);
  w.run("update beta_invitations set status='paused'");
  w.run("update beta_invitations set status='active'");
  assert.equal((await load(active.session)).status, 403);
});

test('remembered invitation survives a browser restart, never extends 30 days, and only the original tab can prefill', async t => {
  const { w, user, load } = recoveryLab(t);
  const c = lab(t, true);
  w.env.CAPTURE_DB = c.env.DB;
  c.run(`insert into waitlist_requests(email,first_name,email_confirmation_required,email_confirmed_at)
    values(?,'Alex',1,datetime('now'))`, user.email);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { url } = await w.api('/invitations/issue', { email: user.email });
  const token = url.split('=')[1];
  const { device, session } = await w.api('/invitations/redeem', { token, remember: true });
  assert.match(device, /^[a-f0-9]{64}$/);
  assert.equal((await w.request('/invitations/redeem', { token })).status, 410);
  assert.equal((await (await load(session)).json()).prefill.confirmedLink, true);
  assert.equal((await w.request('/devices/code', { accessCode: session, remember: true })).status, 403);
  const stored = JSON.stringify([w.one('select * from workspace_devices'), w.one('select * from workspace_tabs')]);
  for (const value of [session, device, token, user.accessCode, user.email]) assert.ok(!stored.includes(value));
  now += 12 * 3600000;
  assert.equal((await load(session)).status, 403);
  now += (30 * 24 - 12) * 3600000 - 1;
  const restored = await w.api('/devices/restore', { device });
  const workspace = await (await load(restored.session)).json();
  assert.equal(workspace.workspaceId, 'returning');
  assert.equal(workspace.prefill, undefined);
  now++;
  assert.equal((await load(restored.session)).status, 403);
  assert.equal((await w.request('/devices/restore', { device })).status, 403);
});

test('Admin navigation requires the unique owner and email recovery, never a code or client flag', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { w, user, hash, request, token, load } = recoveryLab(t);
  const shortcut = async code => (await (await load(code)).json()).adminShortcut;
  w.env.ADMIN_NAV_RECIPIENT_HASH = hash;
  const forged = await w.api('/workspace/load', { accessCode: user.accessCode, signupEmail:user.email, adminShortcut:true });
  assert.equal(forged.adminShortcut, undefined);
  const manual = await w.api('/devices/code', { accessCode:user.accessCode, remember:true });
  assert.equal(await shortcut(manual.session), undefined);
  await request();
  const temp = await w.api('/recovery/redeem', { token:token() });
  assert.equal(await shortcut(temp.session), true);
  assert.equal((await w.request('/analytics/summary', undefined, false)).status, 401);
  t.mock.timers.tick(61000);
  await request();
  const owner = await w.api('/recovery/redeem', { token:token(), remember:true });
  const restored = await w.api('/devices/restore', { device:owner.device });
  assert.equal(await shortcut(restored.session), true);
  delete w.env.ADMIN_NAV_RECIPIENT_HASH;
  assert.equal(await shortcut(restored.session), undefined);
  w.env.ADMIN_NAV_RECIPIENT_HASH = createHash('sha256').update('applyfirst-waitlist-email:returning+test@example.invalid').digest('hex');
  assert.equal(await shortcut(restored.session), undefined);
  w.env.ADMIN_NAV_RECIPIENT_HASH = hash;
  w.run("update beta_invitations set status='paused'");
  assert.equal((await load(restored.session)).status, 403);
});

test('remembered recovery and manual sessions revoke per device and respect invitation changes', async t => {
  const { w, user, request, token, load } = recoveryLab(t);
  const code = { accessCode: user.accessCode };
  const temporary = await w.api('/devices/code', code);
  assert.equal(temporary.device, undefined);
  assert.ok((await load(temporary.session)).ok);
  const laptop = await w.api('/devices/code', { ...code, remember: true });
  await request();
  const phone = await w.api('/recovery/redeem', { token: token(), remember: true });
  const secondTab = await w.api('/devices/restore', { device: phone.device });
  assert.ok((await load(secondTab.session)).ok);
  await w.api('/invitations/logout', { accessCode: phone.session });
  for (const session of [phone.session, secondTab.session]) assert.equal((await load(session)).status, 403);
  assert.equal((await w.request('/devices/restore', { device: phone.device })).status, 403);
  assert.ok((await load(laptop.session)).ok);
  w.run("update beta_invitations set status='paused'");
  w.run("update beta_invitations set status='active'");
  assert.equal((await w.request('/devices/restore', { device: laptop.device })).status, 403);
  assert.equal((await load(temporary.session)).status, 403);
  const next = await w.api('/devices/code', { ...code, remember: true });
  w.run("update beta_invitations set recipient_email_hash='changed'");
  assert.equal((await load(next.session)).status, 403);
  assert.equal(w.mail.length, 1);
});

test('Pages device cookie stays HttpOnly, rejects other origins and clears on logout', async t => {
  const { w, user, load } = recoveryLab(t);
  t.mock.method(globalThis, 'fetch', (url, init) => {
    assert.equal(new URL(url).origin, 'https://applyfirst-watch.kellychenmeiyi.workers.dev');
    assert.equal(init.redirect, 'manual');
    return worker.fetch(new Request(url, init), w.env, {});
  });
  const call = (body, cookie = '', origin = app) => deviceBridge({ request: new Request(app + '/api/device', {
    method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) });
  const body = { action: 'code', accessCode: user.accessCode, remember: true };
  assert.equal((await call(body, '', 'https://other.example.invalid')).status, 403);
  const login = await call(body);
  const header = login.headers.get('Set-Cookie');
  assert.match(header, /^__Host-applyfirst-device=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000$/);
  const cookie = header.split(';')[0];
  const payload = await login.json();
  assert.deepEqual(Object.keys(payload).sort(), ['expiresAt', 'ok', 'session']);
  assert.equal((await call({ action: 'restore', device: cookie.split('=')[1] })).status, 403);
  const restored = await (await call({ action: 'restore' }, cookie)).json();
  assert.ok((await load(restored.session)).ok);
  const logout = await call({ action: 'logout' }, cookie);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await call({ action: 'restore' }, cookie)).status, 403);
  assert.equal((await load(payload.session)).status, 403);
});

test('personal link exchange stays on one workspace, is single-use, and never activates or sends', async t => {
  const w = lab(t);
  const c = lab(t, true);
  w.env.CAPTURE_DB = c.env.DB;
  const email = 'alex@example.invalid';
  const accessCode = 'AF-LOCAL-ONLY';
  const hash = value => createHash('sha256').update(value).digest('hex');
  const recipient = hash('applyfirst-waitlist-email:' + email);
  const codeHash = hash('applyfirst-beta-workspace:' + accessCode);
  const register = "insert into beta_invitations(access_code_hash,recipient_email_hash,code_label,status) values(?,?,'...ONLY','sent')";
  w.run(register, codeHash, recipient);
  c.run(`insert into waitlist_requests(email,first_name,class_year,interest,email_confirmation_required,email_confirmed_at)
    values(?,'Alex','Freshman','Design',1,datetime('now'))`, email);
  const week = 7 * 24 * 60 * 60 * 1000;
  const issue = async () => {
    const before = Date.now();
    const { url, expiresAt } = await w.api('/invitations/issue', { email });
    assert.ok(Date.parse(expiresAt) >= before + week);
    assert.ok(Date.parse(expiresAt) <= Date.now() + week);
    assert.equal(w.one('select expires_at from beta_invitation_links where redeemed_at is null').expires_at, Date.parse(expiresAt));
    assert.match(url, /^https:\/\/app\.example\.invalid\/#invite=[a-f0-9]{64}$/);
    return url.split('=')[1];
  };
  const redeem = token => w.request('/invitations/redeem', { token }, false);
  const load = credential => w.request('/workspace/load', { accessCode: credential }, false);
  assert.equal((await w.request('/invitations/issue', { email }, false)).status, 401);
  assert.equal((await w.request('/invitations/issue', { email: 'other@example.invalid' })).status, 409);
  w.run(register, 'duplicate', recipient);
  assert.equal((await w.request('/invitations/issue', { email })).status, 409);
  w.run("delete from beta_invitations where access_code_hash='duplicate'");
  const replaced = await issue();
  const token = await issue();
  assert.equal((await redeem(replaced)).status, 410);
  assert.equal((await redeem('wrong')).status, 410);
  assert.equal((await w.request('/invitations/redeem', undefined, false)).status, 404);
  const responses = await Promise.all([redeem(token), redeem(token)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 410]);
  const success = responses.find(r => r.ok);
  assert.equal(success.headers.get('cache-control'), 'no-store');
  const { session } = await success.json();
  const stored = JSON.stringify(w.one('select * from beta_invitation_links'));
  for (const secret of [accessCode, session, token, email]) assert.ok(!stored.includes(secret));
  const initial = await (await load(session)).json();
  assert.equal(initial.prefill.email, email);
  assert.equal(initial.prefill.confirmedLink, true);
  assert.equal(initial.exists, false);
  await w.api('/workspace', { accessCode: session, revision: initial.revision, state: { savedIds: [program] } });
  const manual = await (await load(accessCode)).json();
  assert.deepEqual(manual.state.savedIds, [program]);
  assert.equal(manual.codeLabel, '...ONLY');
  assert.equal((await (await load(session)).json()).workspaceId, manual.workspaceId);
  for (const path of ['program-watches', 'program-evidence', 'application-attempts']) {
    const response = await worker.fetch(new Request(base + '/analytics/' + path, {
      headers: { Authorization: 'Bearer ' + session },
    }), w.env, {});
    assert.equal(response.status, 200);
    assert.equal((await w.request('/analytics/' + path + '?code=' + session)).status, 403);
  }
  await w.api('/invitations/logout', { accessCode: session });
  assert.equal((await load(session)).status, 403);
  let now = Date.now();
  const clock = t.mock.method(Date, 'now', () => now);
  const almostExpired = await issue();
  now += week - 1;
  assert.equal((await redeem(almostExpired)).status, 200);
  const expired = await issue();
  now += week;
  assert.equal((await redeem(expired)).status, 410);
  clock.mock.restore();
  const next = await (await redeem(await issue())).json();
  w.run('update beta_invitation_links set session_expires_at=0');
  assert.equal((await load(next.session)).status, 403);
  const active = await (await redeem(await issue())).json();
  const pending = await issue();
  w.run("update beta_invitations set status='paused'");
  w.run("update beta_invitations set status='sent'");
  assert.equal((await redeem(pending)).status, 410);
  assert.equal((await load(active.session)).status, 403);
  assert.equal((await load(accessCode)).status, 200);
  assert.equal(w.one('select count(*) n from watch_requests').n, 0);
  const reassigned = await issue();
  w.run('update beta_invitations set recipient_email_hash=?', hash('other'));
  w.run('update beta_invitations set recipient_email_hash=?', recipient);
  assert.equal((await redeem(reassigned)).status, 410);
  const final = await (await redeem(await issue())).json();
  w.env.PROACTIVE_DELIVERY_ENABLED = 'false';
  await w.api('/analytics/program-watches', { accessCode: final.session, programId: program, watching: true });
  assert.equal((await w.api('/analytics/program-watches?code=' + accessCode)).watches[0].isWatching, true);
  const activation = { accessCode: final.session, email, notificationConsentAt: iso(),
    alertRevision: initial.alertRevision,
    workspaceRevision: (await (await load(final.session)).json()).revision,
    confirmedLink: true, firstName: 'Alex', lastName: 'Test', notificationConsentText: 'I agree to email alerts',
    classYear: 'Freshman', roleTrack: 'Design', sendTiming: 'openOnly' };
  const attempt = changes => w.request('/watch', { ...activation, ...changes }, false);
  for (const changes of [{ accessCode }, { confirmedLink: false }, { email: 'wrong@example.invalid' }, { notificationConsentText: '' },
    { notificationConsentAt: '' }, { accessCode: session }]) {
    assert.equal((await attempt(changes)).status, 403);
  }
  c.run('update waitlist_requests set email_confirmed_at=null');
  assert.equal((await attempt({})).status, 403);
  c.run("update waitlist_requests set email_confirmed_at=datetime('now')");
  assert.equal(w.one('select count(*) n from watch_requests').n, 0);
  const attempts = await Promise.all([attempt({}), attempt({})]);
  assert.equal(attempts.filter(response => response.status === 201).length, 1);
  assert.equal(w.one("select count(*) n from beta_product_events where event_name='alerts_enabled'").n, 1);
  assert.equal(w.one("select count(*) n from beta_product_events where event_name='focus_saved'").n, 1);
  assert.equal(w.one('select count(*) n from watch_requests').n, 1);
  assert.equal(c.one("select count(*) n from waitlist_requests where source='applyfirst-beta-email-alert'").n, 1);
  assert.equal(w.one('select workspace_id from watch_requests').workspace_id, manual.workspaceId);
  assert.equal(w.one('select count(*) n from beta_access_workspaces').n, 1);
  assert.equal(w.mail.length + c.mail.length, 0);
});

test('only a unique active invitation and matching confirmed signup can prefill a workspace', async t => {
  const w = lab(t);
  const c = lab(t, true);
  w.env.CAPTURE_DB = c.env.DB;
  const accessCode = 'AF-LOCAL-PREFILL';
  const email = 'student@example.invalid';
  const hash = value => createHash('sha256').update(value).digest('hex');
  const codeHash = hash('applyfirst-beta-workspace:' + accessCode);
  const recipient = hash('applyfirst-waitlist-email:' + email);
  const insert = "insert into beta_invitations(access_code_hash,recipient_email_hash,code_label,status) values(?,?,'test','sent')";
  w.run(insert, codeHash, recipient);
  const load = (signupEmail = email) => w.api('/workspace/load', { accessCode, signupEmail });
  const profile = { firstName: 'Test', lastName: 'Student', email, classYear: 'Sophomore', interest: 'Design' };
  await c.api('/waitlist', { ...profile, source: 'applyfirst-waitlist', turnstileToken: 'simulation',
    school: 'Private school', note: 'Not for the workspace', emailConsentAt: iso(), emailConsentText: 'Test' });
  assert.equal((await load()).prefill, undefined);
  const confirmation = c.mail[0].text.match(/https:\/\/[^\s]+\/waitlist\/confirm\?token=[a-f0-9]+/)[0];
  assert.equal((await c.request(confirmation)).status, 303);
  const result = await w.request('/workspace/load', { accessCode, signupEmail: ' STUDENT@example.invalid ' }, false);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await result.json()).prefill, profile);
  assert.equal((await load('someone@example.invalid')).prefill, undefined);
  assert.equal((await load('')).prefill, undefined);
  const foreign = await worker.fetch(new Request(base + '/workspace/load', {
    method: 'POST', headers: { Origin: 'https://other.example.invalid', 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessCode, signupEmail: email }),
  }), w.env, {});
  assert.equal(foreign.status, 403);
  assert.equal((await w.api('/workspace?code=' + accessCode)).prefill, undefined);
  assert.equal(w.one('select count(*) n from beta_access_workspaces').n, 0);
  c.run(`insert into waitlist_requests(email,source,email_confirmation_required,email_confirmed_at)
         values(?,'applyfirst-beta-email-alert',1,?), (?,'applyfirst-waitlist',0,?)`, email, iso(1), email, iso(1));
  assert.deepEqual((await load()).prefill, profile);
  w.run(insert, 'duplicate', recipient);
  assert.equal((await load()).prefill, undefined);
  w.run("update beta_invitations set status='paused' where access_code_hash='duplicate'");
  w.run("insert into beta_access_workspaces(id,access_code_hash,state_json) values('saved',?,?)",
    codeHash, JSON.stringify({ alertPrefs: { roleTrack: 'Product Management' } }));
  assert.equal((await load()).state.alertPrefs.roleTrack, 'Product Management');
  assert.deepEqual((await load()).prefill, profile);
  w.run("insert into watch_requests(id,workspace_id,status) values('old','saved','inactive')");
  assert.equal((await load()).prefill, undefined);
  w.run("update beta_invitations set status='paused'");
  assert.equal((await w.request('/workspace/load', { accessCode, signupEmail: email }, false)).status, 403);
  assert.equal(w.one("select count(*) n from watch_requests where status='active'").n, 0);
  assert.equal(w.mail.length, 0);
});

test('manual activation must pass Capture verification before any subscription is saved', async t => {
  const w = lab(t);
  const c = lab(t, true);
  w.env.PROACTIVE_DELIVERY_ENABLED = 'false';
  w.env.CAPTURE_SERVICE = { fetch: (url, init) => capture.fetch(new Request(url, init), c.env, {}) };
  const { accessCode, email } = w.person('manual');
  const form = { accessCode, email, firstName: 'Test', lastName: 'Student',
    alertRevision: 'initial',
    workspaceRevision: 1,
    notificationConsentText: 'Receive email alerts', notificationConsentAt: iso(),
    classYear: 'Freshman', roleTrack: 'Design', sendTiming: 'openOnly' };
  assert.equal((await w.request('/watch', form, false)).status, 403);
  assert.equal(w.one('select count(*) n from watch_requests').n, 0);
  assert.equal(c.one('select count(*) n from waitlist_requests').n, 0);
  const result = await w.api('/watch', { ...form, turnstileToken: 'simulation' });
  assert.equal(result.captureHandled, true);
  assert.equal(w.one('select count(*) n from watch_requests').n, 1);
  assert.equal(c.one("select count(*) n from waitlist_requests where source='applyfirst-beta-email-alert'").n, 1);
});

test('capture confirmation, owner notice, repeat confirmation and beta activation receipt', async t => {
  const l = lab(t, true);
  const form = {
    source: 'applyfirst-waitlist', firstName: 'Test', lastName: 'Student', email: 'test@example.invalid',
    classYear: 'Freshman', interest: 'Software Engineering', referralSource: 'Other', referralDetail: 'Campus',
    turnstileToken: 'simulation', emailConsentAt: iso(), emailConsentText: 'I agree to receive email updates.',
  };
  const result = await l.api('/waitlist', form);
  assert.equal(result.confirmationRequired, true);
  assert.deepEqual(l.mail.map(m => m.to), [form.email]);
  const url = l.mail[0].text.match(/https:\/\/[^\s]+\/waitlist\/confirm\?token=[a-f0-9]+/)[0];
  for (let i = 0; i < 2; i++) assert.equal((await l.request(url)).status, 303);
  assert.deepEqual(l.mail.map(m => m.to), [form.email, l.env.OWNER_NOTIFY_EMAIL]);
  const setup = { ...form, source: 'applyfirst-beta-email-alert', notificationMode: 'Beta Email Alerts',
    preferenceSummary: 'Freshman / Software Engineering / Openings Only' };
  await l.api('/waitlist', setup);
  await l.api('/waitlist', setup);
  assert.deepEqual(l.mail.map(m => m.to), [form.email, l.env.OWNER_NOTIFY_EMAIL, l.env.OWNER_NOTIFY_EMAIL]);
});

test('a failed roundup can retry in the next period with working item links', async t => {
  const l = lab(t);
  await l.person('late').activate();
  l.ageProfiles();
  l.publish();
  l.reject(true);
  await l.cron();
  l.run("update proactive_delivery_batches set period_key='2001-01-01', dedupe_key='previous-day', attempted_at=? where status='failed'", iso(-1));
  l.reject(false);
  await l.cron();
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'action_roundup');
});

test('monitored opening sent by scheduler cannot be replayed by manual candidate send', async t => {
  const l = lab(t);
  const user = l.person('monitored');
  await user.watch();
  await user.activate();
  l.ageProfiles();
  const url = l.publish('watching', { age: 60 });
  l.pages.set(url, 'Applications are closed.');
  await l.api('/watch/run', { force: true, programIds: [program] });
  l.pages.set(url, 'Applications are open. Eligible students apply now. Apply by ' + date(12) + '.');
  l.run('update source_schedule_profiles set next_check_at=? where program_id=?', iso(-1), program);
  await l.cron();
  await l.cron();
  assert.equal(l.mail.length, 1, JSON.stringify(l.one('select * from program_alert_states')));
  const { id } = l.one('select id from alert_candidates');
  await l.api('/watch/candidates/' + id + '/send', { dryRun: false });
  assert.equal(l.mail.length, 1, 'manual send duplicated scheduled opening');
});

test('daily priority and rolling weekly caps, Watch before Focus and no duplicate after unwatch', async t => {
  const l = lab(t);
  const user = l.person('limited');
  await user.watch();
  await user.activate();
  l.ageProfiles();
  l.publish();
  l.publish('open', { id: second, deadline: 'Rolling' });
  await l.cron();
  assert.equal(l.batches()[0].entry_source, 'watched_program_alert');
  await user.watch(false);
  await l.cron();
  assert.equal(l.mail.length, 1);
  l.run('update proactive_delivery_batches set sent_at=?', iso(-2));
  l.env.PROACTIVE_EMAIL_CAP_7_DAYS = '1';
  await l.cron();
  assert.equal(l.mail.length, 1);
  l.run('update proactive_delivery_batches set sent_at=?', iso(-8));
  await l.cron();
  assert.equal(l.mail.length, 2);
  assert.equal(l.batches()[1].entry_source, 'focus_match_alert');
  assert.equal(l.one('select count(*) n from proactive_delivery_items where program_id=?', program).n, 1);
});

test('closed, disabled, stale, unverified and opted-out deadlines never generate opening reminders', async t => {
  const l = lab(t);
  const user = l.person('quiet');
  await user.watch();
  await user.activate({ sendTiming: 'openOnly' });
  l.ageProfiles();
  l.publish('open', { deadline: date(2), age: 30 });
  await l.cron();
  for (const status of ['closed', 'needs_review', 'watching']) {
    l.publish(status);
    await l.cron();
  }
  for (const flag of ['delivery_enabled', 'verified', 'monitoring_ready']) {
    l.publish();
    l.run('update program_delivery_catalog set ' + flag + '=0 where program_id=?', program);
    await l.cron();
  }
  assert.equal(l.mail.length, 0);
});

test('overlapping delivery runs send only one Watch email', async t => {
  const l = lab(t);
  const u = l.person('overlap');
  await u.watch();
  await u.activate();
  l.ageProfiles();
  l.publish();
  await Promise.all([l.deliver(), l.deliver()]);
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'watched_program_alert');
});

async function manualCandidate(t) {
  const l = lab(t);
  const u = l.person('manual');
  await u.watch();
  await u.activate();
  l.ageProfiles();
  l.env.AUTO_SEND_WATCHED_OPEN_ALERTS = 'false';
  const url = l.publish('watching', { age: 60 });
  l.pages.set(url, 'Applications are open. Apply now. Eligible students may apply by ' + date(12) + '.');
  await l.api('/watch/run', { programIds: [program], force: true, dryRun: false });
  const { id } = l.one('select id from alert_candidates');
  const path = '/watch/candidates/' + id + '/send';
  return { l, path, id };
}

for (const reason of ['dismissed', 'disabled', 'closed', 'superseded', 'stale', 'newer closure', 'review hold']) {
  test(reason + ' candidate cannot be previewed or delivered', async t => {
    const { l, path, id } = await manualCandidate(t);
    if (reason === 'dismissed') {
      const review = await l.api('/watch/candidates/' + id + '/review', { decision: 'dismiss' });
      assert.equal(review.status, 'dismissed');
    }
    if (reason === 'disabled') l.run('update official_sources set enabled=0 where program_id=?', program);
    if (reason === 'closed') l.run("update program_alert_states set status='closed' where program_id=?", program);
    if (reason === 'newer closure') l.run("update program_delivery_catalog set current_status='closed',verified_at=? where program_id=?", iso(0), program);
    if (reason === 'review hold') l.run("update program_alert_states set result='Registration closed',status='watching' where program_id=?", program);
    if (reason === 'superseded') l.run("update alert_candidates set status='superseded' where id=?", id);
    if (reason === 'stale') {
      l.run('update source_checks set created_at=? where program_id=?', iso(-20), program);
      l.run('update program_alert_states set last_checked_at=? where program_id=?', iso(-20), program);
    }
    for (const dryRun of [true, false]) {
      const result = await l.api(path, { dryRun });
      assert.equal(result.recipients, 0);
      assert.ok(result.blockedReason);
    }
    await l.deliver();
    assert.equal(l.mail.length, 0);
  });
}

test('manual deadline respects opening-only and deadline preferences', async t => {
  const { l, path, id } = await manualCandidate(t);
  l.run("update alert_candidates set candidate_type='deadline',summary=? where id=?", 'Detected signal: ' + date(2) + '.', id);
  l.run("update program_alert_states set status='deadline',review_decision='Deadline Candidate' where program_id=?", program);
  const preview = await l.api(path, { dryRun: true });
  assert.equal(preview.recipients, 0);
  assert.equal((await l.request(path, { dryRun: false })).status, 409);
  assert.equal(l.mail.length, 0);
  l.run("update watch_requests set send_timing='openAndDeadline' where workspace_id='manual'");
  const updated = await l.api(path, { dryRun: true });
  await l.api(path, { dryRun: false, confirmation: { ...updated.preview, sourceVerified: true } });
  assert.equal(l.mail.length, 1);
  assert.match(l.mail[0].subject, /deadline/i);
});

test('manual candidate preview stays silent and authorized send delivers once', async t => {
  const { l, path } = await manualCandidate(t);
  const result = await l.api(path, { dryRun: true });
  assert.equal(l.mail.length, 0);
  assert.equal(result.preview.count, 1);
  assert.equal(result.variants.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /manual@example|href=|unsubscribeToken|requestId=/);
  const confirmation = { ...result.preview, sourceVerified: true };
  for (const patch of [{ sourceVerified: false }, { token: 'a'.repeat(64) }, { count: 2 }, { expiresAt: 1 }]) {
    assert.equal((await l.request(path, { dryRun: false, confirmation: { ...confirmation, ...patch } })).status, 409);
  }
  assert.equal((await l.request(path, {})).status, 400);
  assert.equal((await l.request(path, { dryRun: false, trigger: 'auto' })).status, 409);
  assert.equal(l.mail.length, 0);
  await l.api(path, { dryRun: false, confirmation });
  assert.equal(l.mail[0].subject, result.variants[0].subject);
  assert.equal(l.mail[0].html.replace(/ href="[^"]*"/g, ''), result.variants[0].html);
  const replay = await l.api(path, { dryRun: false, confirmation });
  assert.ok(replay.blockedReason);
  await l.cron();
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'watched_program_alert');
});

test('manual preview cannot be reused after an address swap, unwatch or content change', async t => {
  const { l, path, id } = await manualCandidate(t);
  const result = await l.api(path, { dryRun: true });
  const send = () => l.request(path, { dryRun: false, confirmation: { ...result.preview, sourceVerified: true } });
  l.run("update watch_requests set email='other@example.invalid' where workspace_id='manual'");
  assert.equal((await send()).status, 409);
  l.run("update watch_requests set email='manual@example.invalid' where workspace_id='manual'");
  l.run("update alert_candidates set title='Changed' where id=?", id);
  assert.equal((await send()).status, 409);
  l.run("update beta_program_watches set is_watching=0 where workspace_id='manual'");
  const empty = await l.api(path, { dryRun: true });
  assert.equal(empty.preview.count, 0);
  assert.equal((await send()).status, 409);
  const review = '/watch/candidates/' + id + '/review';
  assert.equal((await l.request(review, { decision: 'approve' })).status, 409);
  const approval = await l.api(review, { decision: 'approve', confirmation: { ...empty.preview, sourceVerified: true } });
  assert.equal(approval.status, 'approved_no_recipients');
  assert.equal(l.mail.length, 0);
});

test('monitoring counts saved fetches for enabled sources and scopes previews to a single page', async t => {
  const l = lab(t);
  const url = l.publish('watching');
  l.pages.set(url, 'Applications are closed.');
  const { id } = l.one('select id from official_sources where program_id=? and enabled=1', program);
  const disabled = l.one('select id from official_sources where enabled=0 limit 1').id;
  for (const [key, source, day, code, error] of [
    ['healthy', id, -1, 200, null], ['redirect', id, -1, 302, ''],
    ['failed', id, -1, 503, null], ['blocked', id, -1, 200, 'Blocked'],
    ['old', id, -8, 200, null], ['inactive', disabled, -1, 200, null],
  ]) {
    l.run('insert into page_snapshots (id,official_source_id,fetched_at,http_status,error_message,content_hash,normalized_text) values (?,?,?,?,?,?,?)',
      key, source, iso(day), code, error, key, 'Sample');
  }
  const queue = await l.api('/watch/readiness');
  assert.deepEqual(queue.fetchHistory, [{ day: iso(-1).slice(0, 10), checks: 4, successful: 2 }]);
  assert.ok(queue.groups.flatMap(g => g.items).some(item => item.sourceId === id));
  const input = { programIds: [program], dryRun: true, sourceId: id };
  assert.equal((await l.api('/watch/run', input)).checked, 1);
  assert.equal((await l.api('/watch/run', { ...input, sourceId: 'different' })).checked, 0);
  assert.equal((await l.request('/watch/run', { ...input, dryRun: false })).status, 400);
  assert.deepEqual((await l.api('/watch/readiness')).fetchHistory, queue.fetchHistory);
  assert.equal(l.mail.length, 0);
});

test('notification history protects references, merges immediate records and keeps standalone channels', async t => {
  const { l, path } = await manualCandidate(t);
  const history = '/watch/notification-history';
  const count = () => l.one('select count(*) n from notification_decisions').n;
  const before = count();
  const preview = await l.api(path, { dryRun:true });
  assert.equal(count(),before);
  assert.ok([401,403].includes((await l.request(history,undefined,false)).status));
  await l.api(path, { dryRun:false, confirmation:{ ...preview.preview,sourceVerified:true } });
  assert.equal(l.one('select count(*) n from alert_deliveries').n,1);
  const { rows } = await l.api(history);
  assert.equal(rows.length,1);
  assert.equal(rows[0].programs,program);
  assert.equal(rows[0].status,'sent');
  const decisions = await l.api(history+'?view=decisions&q='+rows[0].id);
  assert.equal(decisions.rows[0].route,'manual_watch');
  assert.equal(decisions.rows[0].items[0].reason,'sent');
  assert.doesNotMatch(JSON.stringify([rows,decisions]),/@|unsubscribe|destination|provider_message/i);
  l.run("insert into alert_deliveries(id,alert_candidate_id,watch_request_id,channel,destination,status) select 'sms',alert_candidate_id,watch_request_id,'phone','5555555555','failed' from alert_deliveries");
  assert.equal((await l.api(history)).rows.length,2);
  assert.equal((await l.api('/watch/history')).alertDeliveries.length,2);
  assert.equal((await l.api(history+'?q=failed')).rows[0].channel,'phone');
});

test('scheduler explains Watch, Focus, duplicate, cap and excluded Watch decisions without dry run writes', async t => {
  const l = lab(t);
  const u = l.person('trace');
  await u.watch();
  await u.activate();
  l.ageProfiles();
  const history = '/watch/notification-history';
  const latest = async () => (await l.api(history+'?view=decisions')).rows[0];
  await l.cron();
  assert.ok((await latest()).items.some(x=>x.program===program && x.reason==='Source disabled'));
  l.publish();
  l.publish('open',{id:second, deadline:'Rolling'});
  const before = await latest();
  await l.api('/delivery/run',{dryRun:true});
  assert.deepEqual(await latest(),before);
  await l.cron();
  const decision = await latest();
  assert.ok(l.one('select id from proactive_delivery_runs where id=?',decision.runId));
  const sent = decision.items.find(x=>x.reason==='sent');
  assert.equal(sent.path,'Watch');
  assert.equal((await l.api(history)).rows[0].id,sent.batch);
  await l.cron();
  const items = (await latest()).items;
  assert.ok(items.some(x=>x.path==='Watch' && x.reason==='already_sent'), JSON.stringify(items));
  assert.ok(items.some(x=>x.path==='Focus' && x.reason==='frequency_capped'), JSON.stringify(items));
  l.run("update notification_decisions set created_at='2001-01-01'");
  await l.cron();
  assert.equal(l.one('select count(*) n from notification_decisions').n,1);
  l.run("insert into notification_decisions(run_id,trigger,outcome,details) select 'test','test','held','[]' from program_delivery_catalog limit 21");
  assert.equal((await l.api(history+'?view=decisions&q=held')).more,true);
  assert.equal((await l.api(history+'?view=decisions&q=held&offset=20')).rows.length,1);
  assert.equal(l.mail.length,1);
});

test('a catalog hold is visible without delivery and a preview never creates a decision', async t => {
  const {l,path} = await manualCandidate(t);
  l.run('update program_delivery_catalog set delivery_enabled=0 where program_id=?',program);
  const decisions = () => l.api('/watch/notification-history?view=decisions&q=held');
  const preview = await l.api(path,{dryRun:true});
  assert.equal(preview.blockedReason,'Delivery disabled by catalog');
  assert.equal((await decisions()).rows.length,0);
  await l.api(path,{dryRun:false});
  assert.equal((await decisions()).rows[0].items[0].reason,preview.blockedReason);
  assert.equal(l.mail.length,0);
});

test('a failed diagnostic write cannot requeue or duplicate an accepted email', async t => {
  const l = lab(t);
  const user = l.person('logging');
  await user.watch();
  await user.activate();
  l.ageProfiles();
  l.publish();
  l.db.exec('drop table notification_decisions');
  const warnings = [];
  t.mock.method(console,'warn',(...args)=>warnings.push(args));
  await l.cron();
  await l.cron();
  assert.equal(l.mail.length,1);
  assert.equal((await l.api('/watch/notification-history')).rows.length,1);
  assert.match(JSON.stringify(warnings),/decision log unavailable/);
  assert.doesNotMatch(JSON.stringify(warnings),/@|token/i);
});

test('manual lock allows previews and scheduled delivery but rejects both admin send paths', async t => {
  const {l,path} = await manualCandidate(t);
  l.env.MANUAL_OPPORTUNITY_SENDS_PAUSED = 'true';
  const preview = await l.api(path,{dryRun:true});
  assert.equal(preview.preview.count,1);
  assert.equal((await l.request(path,{dryRun:false,confirmation:{...preview.preview,sourceVerified:true}})).status,409);
  assert.equal((await l.request('/delivery/run',{dryRun:false,force:true})).status,409);
  assert.equal(l.mail.length,0);
  await l.cron();
  assert.equal(l.mail.length,1);
});

test('a refreshed page cannot make an old opening new again for a Watch', async t => {
  const {l,id} = await manualCandidate(t);
  l.run('update alert_candidates set created_at=? where id=?',iso(-30),id);
  l.run('update program_alert_states set last_changed_at=? where program_id=?',iso(-1),program);
  await l.cron();
  assert.equal(l.mail.length,0);
});

test('release pause blocks manual, scheduled and setup emails while monitoring and previews remain live', async t => {
  const {l,path} = await manualCandidate(t);
  l.env.OPPORTUNITY_EMAIL_PAUSED = 'true';
  l.env.AUTO_SEND_WATCHED_OPEN_ALERTS = 'true';
  l.env.AUTO_ALERT_EXISTING_OPEN_ON_WATCH = 'true';
  const preview = await l.api(path,{dryRun:true});
  assert.equal(preview.preview.count,1);
  assert.equal((await l.request(path,{dryRun:false,confirmation:{...preview.preview,sourceVerified:true}})).status,409);
  assert.equal((await l.request('/delivery/run',{dryRun:false,force:true})).status,409);
  assert.equal((await l.api('/delivery/run',{dryRun:true})).dryRun,true);
  assert.equal((await l.api('/watch/status')).deliveryConfig.opportunityEmailPaused,true);
  const url=l.publish('watching',{id:second,age:60});
  l.pages.set(url,'Applications are open. Eligible students apply now. Apply by '+date(10)+'.');
  const user=l.person('paused');
  await user.watch(true,second);
  await user.activate();
  assert.equal((await user.status()).emailStatus.opportunityEmailPaused,true);
  l.run('update source_schedule_profiles set next_check_at=? where program_id=?',iso(-1),second);
  const tasks=[];
  await worker.scheduled({cron:'*/30 * * * *',scheduledTime:Date.now()},l.env,{waitUntil:p=>tasks.push(p)});
  await Promise.all(tasks);
  assert.ok(l.one('select id from source_checks where program_id=?',second));
  assert.ok(l.one("select id from notification_decisions where outcome='delivery_paused'"));
  const health = (await l.api('/watch/history')).automationHealth;
  assert.equal(health.pausedRuns,1);
  assert.equal(health.sent,0);
  assert.equal(health.paused,true);
  assert.equal((await l.api('/watch/status')).automationHealth,undefined);
  assert.equal(l.mail.length,0);
  assert.equal(l.batches().length,0);
});

test('published admissions articles recover a blocked source and isolate the correct intake', async t => {
  t.mock.timers.enable({apis:['Date'], now:Date.parse('2026-12-26T12:00Z')});
  const l = lab(t);
  for (const [id, articleId, body, expected] of [
    ['break-through-tech-ai-program', 54057675102235,
      'Break Through Tech Sprinternships (Spring/Summer 2027) Applications are closed. ' +
      'Break Through Tech AI Program (Summer/Fall 2027) The Summer / Fall 2027 AI Program application is now open. ' +
      'Applications are due by March 1, 2027. Apply Now. Break Through Tech Agentic AI Program (Winter) Closed.', 'open'],
    ['break-through-tech-agentic-ai', 56270638773275,
      'Winter applications are closed. The Summer 2027 Agentic AI program will open in early 2027. Join the interest form.', 'opening_soon'],
  ]) {
    const url = l.one('select url from official_sources where program_id=?',id).url;
    const feed = 'https://breakthroughtechadmissions.zendesk.com/api/v2/help_center/en-us/articles/' + articleId + '.json';
    const article = { id: articleId, locale:'en-us', html_url:url, draft:false, body };
    l.run("update official_sources set enabled=1,last_http_status=403,last_error_message='Blocked',failure_count=2 where program_id=?",id);
    const check = () => l.api('/watch/run',{ force:true, programIds:[id], dryRun:false });
    const record = () => l.one('select * from official_sources where program_id=?',id);
    l.run('update program_delivery_catalog set delivery_enabled=1 where program_id=?',id);
    l.pages.set(feed, Response.json({article}));
    const restored = await check();
    assert.equal(restored.alertCandidates, 0);
    assert.equal(record().failure_count, 0, record().last_error_message);
    assert.equal(record().last_http_status, 200);
    assert.equal(l.one('select status from program_alert_states where program_id=?',id).status, expected);
    l.pages.set(feed, Response.json({article:{...article,draft:true}}));
    await check();
    assert.match(record().last_error_message,/published admissions article/);
  }
  assert.equal(l.mail.length,0);
});

for (const sameDeadline of [true, false]) {
  test('first readable check after outage ' + (sameDeadline ? 'confirms a known application' : 'detects a different window'), async t => {
    const w = sourceRecoveryLab(t);
    await w.check();
    w.run("update source_schedule_profiles set curated_status='open', curated_status_reviewed_at=?, curated_deadline=? where program_id=?",
      iso(-1), sameDeadline ? date(12) : date(-7), program);
    w.advance(2);
    w.reply(() => new Response('Applications are open. Apply now. Eligible students may apply by ' + date(12) + '.'));
    const result = await w.check();
    assert.equal(result.alertCandidates, sameDeadline ? 0 : 1);
    assert.equal(w.row().failure_count, 0);
    assert.equal(w.one('select status from program_alert_states where program_id=?',program).status,'open');
    assert.equal(w.mail.length, 0);
  });
}

for (const newerReview of [true, false]) {
  test('recovery follows the newer evidence when an opening review ' +
    (newerReview ? 'follows' : 'predates') + ' a closed snapshot', async t => {
    const w = sourceRecoveryLab(t);
    w.reply(() => new Response('Applications are closed. No longer accepting applications.'));
    await w.check();
    w.advance(1);
    w.run("update source_schedule_profiles set curated_status='open', curated_status_reviewed_at=?, curated_deadline=? where program_id=?",
      newerReview ? iso() : iso(-1), date(12), program);
    w.reply(() => new Response('Unavailable', {status:503}));
    await w.check();
    w.advance(2);
    w.reply(() => new Response('Applications are open. Apply now. Eligible students may apply by ' + date(12) + '.'));
    const result = await w.check();
    assert.equal(result.alertCandidates, newerReview ? 0 : 1);
    assert.equal(w.row().failure_count, 0);
    assert.equal(w.mail.length, 0);
  });
}

test('listing metadata stays in monitoring history and never creates a reminder or deadline', async t => {
  const w = sourceRecoveryLab(t);
  const user = w.person('metadata');
  await user.watch();
  await user.activate({sendTiming:'openAndDeadline'});
  w.ageProfiles();
  const name = w.row().program_name;
  const post = { '@type':'JobPosting', title:name, datePosted:iso(-5), validThrough:iso(2),
    description:'Eligible students can learn about this program.' };
  w.reply(() => new Response('<script type="application/ld+json">'+JSON.stringify(post)+'</script>'));
  const result = await w.check();
  assert.equal(result.alertCandidates,0);
  const record = w.one('select * from source_checks where program_id=?',program);
  assert.ok(record.note.includes('Listing expiration (metadata only) ' + post.validThrough));
  assert.doesNotMatch(record.note,/Detected signal:/);
  assert.equal(record.confirmed_open_until,null);
  await w.cron();
  assert.equal(w.mail.length,0);
});

for (const watched of [true,false]) {
  test('listing expiration cannot generate ' + (watched ? 'Watch' : 'Focus') + ' reminders', async t => {
    const w = lab(t);
    const user = w.person('listing');
    if (watched) await user.watch();
    await user.activate({roleTrack:'Software Engineering', sendTiming:'openAndDeadline'});
    w.ageProfiles();
    w.publish('open',{deadline:'Listing expires ' + date(2), age:15});
    await w.cron(false);
    await w.cron();
    for (const msg of w.mail) {
      assert.doesNotMatch(msg.subject,/deadline/i);
      assert.ok(!JSON.stringify(msg).includes(date(2)));
    }
    assert.equal(w.one("select count(*) n from proactive_delivery_items where deadline_snapshot like 'Listing expires%'").n,0);
  });
}

const manualEndpoint = '/watch/source-verifications';
test('monitoring reports the latest failure independently of cycle evidence and clears it on recovery', async t => {
  const w = sourceRecoveryLab(t);
  for (const [status,body,health] of [
    [503,'Unavailable','temporary'], [429,'Rate limited','limited'],
    [403,'Denied','blocked'], [200,'Just a moment...','blocked'],
    [404,'Missing','missing'], [410,'Gone','gone'], [200,'','unreadable'],
    [200,'Applications are closed.','closed'],
  ]) {
    w.reply(()=>new Response(body,{status}));
    await w.check();
    const item = await w.health();
    assert.equal(item.health,health,JSON.stringify(item));
    if (health === 'closed') {
      assert.equal(item.state,'Closed');
      assert.equal(item.recovery,null);
      assert.equal(item.needsAttention,false);
    } else assert.equal(item.recovery.kind,health);
    w.advance(400);
  }
  w.run("update official_sources set url='https://example.invalid/new' where program_id=?",program);
  assert.equal((await w.health()).health,'unknown');
  assert.equal(w.mail.length,0);
});

async function blockedLab(t, status = 403) {
  const w = sourceRecoveryLab(t);
  w.reply(() => new Response('Blocked', {status}));
  await w.check();
  const row = await w.health();
  const input = { action:'verify', sourceId:row.sourceId, programId:row.programId, url:row.url,
    revision:0, sourceCheckedAt:row.sourceCheckedAt, outcome:'open', hours:72, confirmed:true,
    evidence:'Checked the 2027 US student application on the official form.' };
  const history = () => w.api(manualEndpoint + '?sourceId=' + encodeURIComponent(row.sourceId));
  return {...w, input, history};
}

test('manual verification requires admin, current source, evidence, attestation and bounded expiry', async t => {
  const w = await blockedLab(t);
  for (const body of [undefined, w.input]) assert.equal((await w.request(manualEndpoint,body,false)).status,401);
  for (const change of [{ action:'publish' },{evidence:'ok'},{confirmed:false},{hours:168},{hours:0},
    {outcome:'deadline'}, {cutoffAt:'tomorrow'}, {cutoffAt:iso(-1)}, {evidence:'x'.repeat(601)}]) {
    assert.equal((await w.request(manualEndpoint,{...w.input,...change})).status,400,JSON.stringify(change));
  }
  for (const change of [{sourceId:'other'},{programId:second},{url:'https://example.invalid/other'},
    {sourceCheckedAt:iso(-1)},{revision:3}]) {
    assert.equal((await w.request(manualEndpoint,{...w.input,...change})).status,409);
  }
  assert.equal((await w.history()).events.length,0);
});

test('manual verification expires at the earlier boundary and leaves recovery and delivery independent', async t => {
  const w = await blockedLab(t);
  const user = w.person('manual');
  await user.watch();
  await user.activate();
  const before = w.row();
  const visible = await w.api('/library/status');
  const {event} = await w.api(manualEndpoint,{...w.input,cutoffAt:iso(1),actor:'forged',expiresAt:iso(50)});
  assert.equal(event.expiresAt,iso(1));
  assert.equal(event.actor,'maintainer');
  assert.deepEqual(w.row(),before);
  assert.deepEqual((await w.api('/library/status')).programs,visible.programs);
  assert.equal((await w.health()).manual.active,true);
  assert.ok(!sourceDecisions(await w.api('/watch/readiness')).some(x=>x.programId===program));
  assert.equal(w.one('select count(*) n from alert_candidates').n,0);
  await w.deliver();
  assert.equal(w.mail.length,0);
  w.advance(24);
  const expired = await w.health();
  assert.ok(expired.manual.expired && !expired.manual.active && expired.needsAttention);
  assert.ok(sourceDecisions(await w.api('/watch/readiness')).some(x=>x.programId===program));
  assert.equal((await w.history()).events.length,1);
  assert.equal(w.requests.length,1);
});

test('manual verification renews and withdraws with append-only history and stale tab protection', async t => {
  const w = await blockedLab(t);
  const {event} = await w.api(manualEndpoint,w.input);
  assert.equal(event.expiresAt,iso(3));
  assert.equal((await w.request(manualEndpoint,w.input)).status,409);
  const newer = (await w.api(manualEndpoint,{...w.input,revision:event.id,outcome:'closed',hours:168})).event;
  assert.equal(newer.expiresAt,iso(7));
  assert.equal((await w.health()).manual.outcome,'closed');
  assert.equal((await w.health()).health,'blocked');
  await w.api(manualEndpoint,{...w.input,revision:newer.id,action:'revoke',evidence:'Incorrect intake selected.'});
  const {events} = await w.history();
  assert.deepEqual(events.map(e=>e.action),['revoke','verify','verify']);
  assert.equal(events[2].evidence,w.input.evidence);
  assert.equal((await w.health()).manual.active,false);
  assert.ok((await w.health()).needsAttention);
  assert.throws(()=>w.run('delete from manual_source_events'),/append-only/);
  assert.throws(()=>w.run("update manual_source_events set evidence='changed'"),/append-only/);
});

test('manual verification survives repeated access denials but never revives after recovery', async t => {
  const w = await blockedLab(t);
  await w.api(manualEndpoint,w.input);
  w.advance(1);
  await w.check();
  assert.equal((await w.health()).manual.active,true);
  assert.equal((await w.request(manualEndpoint,{...w.input,revision:1})).status,409);
  w.reply(()=>new Response('Applications are closed.'));
  await w.check();
  assert.equal((await w.health()).manual.action,'invalidate');
  w.reply(()=>new Response('Blocked',{status:403}));
  await w.check();
  assert.equal((await w.health()).manual.active,false);
  assert.equal((await w.history()).events[0].evidence,'Automated check recovered');
});

test('manual verification is tied to the reviewed URL even if it changes back', async t => {
  const w = await blockedLab(t);
  await w.api(manualEndpoint,w.input);
  for (const url of ['https://example.invalid/next',w.input.url]) {
    w.run('update official_sources set url=? where program_id=?',url,program);
  }
  await w.check();
  const audit = await w.history();
  assert.equal(audit.events[0].evidence,'Source replaced');
  assert.equal(audit.events[1].url,w.input.url);
  assert.equal((await w.health()).manual.active,false);
});

for (const status of [404,410,429,503]) test('manual verification rejects a missing URL or first retry for HTTP '+status, async t=>{
  const w = await blockedLab(t,status);
  assert.equal((await w.health()).canVerify,false);
  assert.equal((await w.request(manualEndpoint,w.input)).status,409);
});

test('manual verification keeps independent alert and URL decisions visible', async t => {
  const w = await blockedLab(t);
  const src = w.input.sourceId;
  const check = w.one('select id from source_checks where official_source_id=?',src);
  w.run("insert into discovery_candidates(id,program_id,official_source_id,candidate_url,created_at) values('link',?,?,?,'2026')",
    program,src,'https://example.invalid/other');
  w.run("insert into alert_candidates(id,program_id,official_source_id,source_check_id,title,created_at) values('alert',?,?,?,'Alert','2026')",
    program,src,check.id);
  await w.api(manualEndpoint,w.input);
  const row = await w.health();
  assert.equal(row.pendingAlertCount,1);
  assert.equal(row.pendingDiscoveryCount,1);
  assert.equal(row.needsAttention,true);
  assert.equal(row.independentReview,false);
  assert.equal((await w.api('/watch/candidates')).candidates.length,1);
  assert.equal((await w.api('/watch/discovery/candidates')).candidates.length,1);
  assert.equal(w.mail.length,0);
});

test('manual verification history paginates across reviews made at the same instant', async t => {
  const w = await blockedLab(t);
  let revision = 0;
  for (let i=0; i<21; i++) {
    revision = (await w.api(manualEndpoint,{...w.input,revision})).event.id;
  }
  const first = await w.history();
  const secondPage = await w.api(manualEndpoint+'?sourceId='+w.input.sourceId+'&before='+first.next);
  assert.equal(first.events.length,20);
  assert.equal(secondPage.next,null);
  assert.equal(secondPage.events.length,1);
  assert.equal(new Set([...first.events,...secondPage.events].map(e=>e.id)).size,21);
  w.run('update official_sources set enabled=0 where program_id=?',program);
  assert.equal((await w.history()).events[0].evidence,'Source disabled');
});

test('manual verification filters preserve failed health and surface expiry', async t => {
  const {sourceRows,visibleSources} = await import('../src/source-health.js');
  const w = await blockedLab(t);
  await w.api(manualEndpoint,w.input);
  const count = async filter => visibleSources(sourceRows(await w.api('/watch/readiness')),filter,'','priority').length;
  assert.equal(await count('verified'),1);
  assert.equal(await count('failed'),1);
  assert.equal(await count('attention'),0);
  w.advance(72);
  assert.equal(await count('verified'),0);
  assert.equal(await count('expired'),1);
  assert.equal(await count('attention'),1);
  assert.equal(await count('failed'),1);
});
