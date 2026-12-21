import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../workers/applyfirst-watch-worker.js';
import { buildAccessEmail } from '../workers/access-emails.js';
import capture from '../workers/applyfirst-capture-worker.js';
import { onRequestPost as deviceBridge } from '../functions/api/device.js';
import { mergeWorkspaceChanges } from '../src/workspace-api.js';
import { akunaForms, akunaSessions, confirmationKey, headstartId } from '../src/confirmed-watch.js';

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
});

for (const id of [headstartId, ...akunaForms.keys()]) {
  test(id + ' requires a live form, explicit Watch and eligible session', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T12:00:00Z') });
    const l = lab(t);
    const form = akunaForms.get(id);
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
      assert.ok(part.includes('sign out'));
      assert.equal(part.includes(code), !returning);
      assert.equal(part.includes('Activate email alerts'), !returning);
      assert.equal(part.includes('7 days'), !returning);
      assert.equal(part.includes('15 minutes'), returning);
      assert.ok(part.includes(returning ? 'Open my workspace' : 'Continue to My Focus'));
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
  await l.api(path, { dryRun: false });
  assert.equal(l.mail.length, 0);
  l.run("update watch_requests set send_timing='openAndDeadline' where workspace_id='manual'");
  await l.api(path, { dryRun: false });
  assert.equal(l.mail.length, 1);
  assert.match(l.mail[0].subject, /deadline/i);
});

test('manual candidate preview stays silent and authorized send delivers once', async t => {
  const { l, path } = await manualCandidate(t);
  await l.api(path, { dryRun: true });
  assert.equal(l.mail.length, 0);
  await l.api(path, { dryRun: false });
  await l.cron();
  assert.equal(l.mail.length, 1);
  await verifyMail(l, l.mail[0], 'watched_program_alert');
});
