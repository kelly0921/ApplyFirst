import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import worker from '../workers/applyfirst-capture-worker.js';

for (const legacy of [false, true]) test(`verified waitlist resends rotate one pending record, recover from failures and confirm once (${legacy ? 'legacy without surname' : 'full name'})`, async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const dir = new URL('../cloudflare/d1-capture/', import.meta.url);
  for (const file of readdirSync(dir).filter(file => file.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL(file, dir), 'utf8'));
  }
  const messages = [];
  let failDelivery = false;
  const origin = 'http://127.0.0.1:5208';
  const env = {
    DB: { prepare(sql) {
      const statement = db.prepare(sql);
      return { bind: (...args) => ({
        first: () => statement.get(...args),
        run() {
          const { changes, lastInsertRowid } = statement.run(...args);
          return { meta: { changes, last_row_id: Number(lastInsertRowid) } };
        },
      }) };
    } },
    TURNSTILE_SECRET:'mock', TURNSTILE_HOSTNAMES:'127.0.0.1', CORS_ORIGIN:origin,
    PUBLIC_APP_URL:origin, ENABLE_WAITLIST_EMAIL_CONFIRMATION:'true',
    ENABLE_OWNER_WAITLIST_NOTIFICATIONS:'true', OWNER_NOTIFY_EMAIL:'owner@example.invalid',
    CAPTURE_FROM_EMAIL:'app@example.invalid',
    EMAIL:{ send(message) {
      if (failDelivery) throw new Error('simulated failure');
      messages.push(message);
      return { messageId:String(messages.length) };
    } },
  };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    return Response.json({success:options.body.get('response')==='pass',action:'waitlist',hostname:'127.0.0.1'});
  });
  const post = data => worker.fetch(new Request(origin+'/waitlist',{
    method:'POST', headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({source:'applyfirst-waitlist', turnstileToken:'pass', ...data}),
  }),env);
  const link = index => messages[index].text.match(/http:\/\/[^\s]+\/waitlist\/confirm\?token=[a-f0-9]{64}/)[0];
  async function confirm(url) {
    const response = await worker.fetch(new Request(url),env);
    assert.equal(response.status,303);
    return new URL(response.headers.get('location')).searchParams;
  }
  const signup = {firstName:'Maya',lastName:'Park',email:'maya@example.invalid',classYear:'Junior',interest:'Software Engineering'};
  const first = await (await post(signup)).json();
  assert.ok(first.confirmationRequired);
  assert.equal(db.prepare('SELECT last_name FROM waitlist_requests').get().last_name, signup.lastName);
  if (legacy) db.exec("UPDATE waitlist_requests SET last_name = ''");
  const resend = {id:first.id,key:first.resendKey};
  assert.equal((await post({resend,turnstileToken:'invalid'})).status,403);
  assert.equal((await post({resend:{...resend,key:first.confirmationRef}})).status,409);
  assert.equal((await post({resend})).status,429);
  assert.equal(messages.length,1);
  db.exec("UPDATE waitlist_requests SET email_confirmation_sent_at='2020-01-01', email_confirmation_expires_at='2020-01-03'");
  const expired = await confirm(link(0));
  assert.equal(expired.get('waitlist'),'expired');
  assert.equal(expired.get('waitlistRef'),first.confirmationRef);
  failDelivery = true;
  assert.equal((await post({resend})).status,503);
  failDelivery = false;
  assert.equal((await confirm(link(0))).get('waitlist'),'expired');
  const next = await (await post({resend,email:'other@example.invalid'})).json();
  assert.equal(next.id,first.id);
  assert.notEqual(next.resendKey,first.resendKey);
  assert.equal(messages[1].to,signup.email);
  assert.equal((await post({resend})).status,409);
  assert.equal((await confirm(link(0))).get('waitlist'),'invalid');
  assert.equal(messages.length,2);
  for (let i=0; i<2; i++) {
    const result = await confirm(link(1));
    assert.equal(result.get('waitlist'),'confirmed');
    assert.equal(result.get('waitlistRef'),next.confirmationRef);
    assert.ok(!result.toString().includes(next.resendKey));
  }
  assert.equal((await post({resend:{id:next.id,key:next.resendKey}})).status,409);
  assert.equal(messages.length,3);
  const rows=db.prepare('SELECT * FROM waitlist_requests').all();
  assert.equal(rows.length,1);
  assert.ok(rows[0].email_confirmed_at);
  assert.equal(rows[0].last_name,legacy ? '' : signup.lastName);
  assert.equal(rows[0].class_year,signup.classYear);
  assert.equal(rows[0].interest,signup.interest);
});
