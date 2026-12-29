import assert from 'node:assert/strict';
import captureWorker from '../workers/applyfirst-capture-worker.js';
import { mountVerification } from '../src/verification.js';

{
  const widgets = [];
  const removed = [];
  const timers = new Set();
  const clock = {
    setTimeout(fn, delay) {
      assert.equal(delay, 15000);
      timers.add(fn);
      return fn;
    },
    clearTimeout(fn) { timers.delete(fn); },
  };
  function tick() {
    assert.equal(timers.size, 1);
    const [fn] = timers;
    timers.delete(fn);
    fn();
  }
  const api = {
    render: (_, options) => widgets.push(options),
    remove: id => removed.push(id),
  };
  let result;
  const start = () => mountVerification(api, {}, { action: 'waitlist' },
    (...args) => { result = args; }, clock);
  const stop = start();
  tick();
  assert.deepEqual(removed, [1]);
  assert.equal(widgets[1].action, 'waitlist');
  widgets[0].callback('stale');
  assert.deepEqual(result, ['retrying', '']);
  tick();
  assert.deepEqual(result, ['error', 'stalled']);
  assert.equal(timers.size, 0);
  stop();
  const cleanup = start();
  const current = widgets[2];
  current['before-interactive-callback']();
  assert.equal(timers.size, 0);
  current['after-interactive-callback']();
  assert.equal(timers.size, 1);
  current.callback('valid');
  current['after-interactive-callback']();
  assert.deepEqual(result, ['ready', 'valid']);
  assert.equal(timers.size, 0);
  current['expired-callback']();
  assert.deepEqual(result, ['expired', '']);
  tick();
  widgets[3]['timeout-callback']();
  assert.deepEqual(result, ['error', '110620']);
  cleanup();
  widgets[3].callback('late');
  assert.deepEqual(result, ['error', '110620']);
  assert.deepEqual(removed, [1, 2, 3, 4]);
  assert.equal(timers.size, 0);
}

const originalFetch = globalThis.fetch;
const savedRows = [];
const waitlistRows = [];
const sentEmails = [];

const env = {
  TURNSTILE_SECRET: 'test-secret',
  TURNSTILE_HOSTNAMES: 'applyfirst-careers.pages.dev,applyfirst.kellychen.dev',
  CORS_ORIGIN: 'https://applyfirst-careers.pages.dev,https://applyfirst.kellychen.dev',
  PUBLIC_APP_URL: 'https://applyfirst.kellychen.dev',
  ENABLE_WAITLIST_EMAIL_CONFIRMATION: 'true',
  ENABLE_OWNER_WAITLIST_NOTIFICATIONS: 'true',
  OWNER_NOTIFY_EMAIL: 'owner@example.com',
  CAPTURE_FROM_EMAIL: 'applyfirst@example.com',
  CAPTURE_FROM_NAME: 'ApplyFirst',
  EMAIL: {
    async send(message) {
      sentEmails.push(message);
      return { messageId: `message-${sentEmails.length}` };
    },
  },
  DB: {
    prepare(sql) {
      const statement = {
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async run() {
          if (/insert into waitlist_requests/i.test(sql)) {
            savedRows.push({ sql, values: this.values });
            const id = waitlistRows.length + 1;
            waitlistRows.push({
              id,
              source: this.values[0],
              referralSource: this.values[1],
              referralDetail: this.values[2],
              firstName: this.values[3],
              lastName: this.values[4],
              email: this.values[5],
              classYear: this.values[6],
              interest: this.values[7],
              school: this.values[8],
              note: this.values[9],
              preferenceSummary: this.values[10],
              notificationMode: this.values[11],
              emailConfirmationRequired: this.values[14],
              emailConfirmationTokenHash: this.values[15],
              emailConfirmationExpiresAt: this.values[16],
              savedAt: this.values[17],
              createdAt: '2026-10-25T12:00:00.000Z',
              emailConfirmationSentAt: null,
              emailConfirmedAt: null,
            });
            return { meta: { last_row_id: id, changes: 1 } };
          }

          if (/set email_confirmation_sent_at/i.test(sql)) {
            const row = waitlistRows.find((candidate) => candidate.id === this.values[1]);
            if (row) row.emailConfirmationSentAt = this.values[0];
            return { meta: { changes: row ? 1 : 0 } };
          }

          if (/set email_confirmed_at/i.test(sql)) {
            const row = waitlistRows.find((candidate) => (
              candidate.id === this.values[1]
              && candidate.emailConfirmationTokenHash === this.values[2]
              && !candidate.emailConfirmedAt
            ));
            if (row) row.emailConfirmedAt = this.values[0];
            return { meta: { changes: row ? 1 : 0 } };
          }

          return { meta: { changes: 0 } };
        },
        async first() {
          if (/datetime\(created_at\)[\s\S]*-2 minutes/i.test(sql)) {
            const [source, email, preferenceSummary, note] = this.values;
            const match = [...waitlistRows].reverse().find((row) => (
              row.source === source
              && row.email.toLowerCase() === email
              && row.preferenceSummary === preferenceSummary
              && row.note === note
            ));
            return match ? { id: match.id, createdAt: match.createdAt } : null;
          }
          if (/email_confirmation_token_hash = \?/i.test(sql)) {
            return waitlistRows.find((row) => row.emailConfirmationTokenHash === this.values[0]) || null;
          }
          return null;
        },
      };
      return statement;
    },
  },
};

function waitlistRequest(token = '', overrides = {}) {
  return new Request('https://applyfirst-capture.example/waitlist', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://applyfirst-careers.pages.dev',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify({
      source: 'applyfirst-waitlist',
      firstName: 'Kelly',
      lastName: 'Chen',
      email: 'student@example.com',
      classYear: 'Freshman',
      interest: 'Software Engineering',
      emailConsentAt: '2026-10-25T12:00:00.000Z',
      emailConsentText: 'I agree to receive ApplyFirst beta access and opportunity updates by email.',
      referralSource: 'Other',
      referralDetail: 'Campus newsletter',
      turnstileToken: token,
      ...overrides,
    }),
  });
}

function betaAlertRequest(token = '', overrides = {}) {
  return new Request('https://applyfirst-capture.example/waitlist', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://applyfirst-careers.pages.dev',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify({
      source: 'applyfirst-beta-email-alert',
      firstName: 'Student',
      lastName: 'Tester',
      email: 'alert-student@example.com',
      classYear: 'Sophomore',
      interest: 'Software Engineering',
      note: 'Beta email alert setup.',
      preferenceSummary: 'Sophomore / Software Engineering / All Recommendations / Prep, Openings & Deadlines',
      notificationMode: 'Beta Email Alerts',
      emailConsentAt: '2026-10-28T12:00:00.000Z',
      emailConsentText: 'I agree to receive ApplyFirst beta alerts.',
      savedAt: '2026-10-28T12:00:00.000Z',
      turnstileToken: token,
      ...overrides,
    }),
  });
}

async function run() {
  let response = await captureWorker.fetch(waitlistRequest(), env);
  assert.equal(response.status, 403, 'missing tokens must fail closed');
  assert.equal(savedRows.length, 0, 'failed verification must not write to D1');

  globalThis.fetch = async () => Response.json({
    success: true,
    action: 'contribution',
    hostname: 'applyfirst-careers.pages.dev',
  });
  response = await captureWorker.fetch(waitlistRequest('wrong-action'), env);
  assert.equal(response.status, 403, 'wrong actions must be rejected');
  assert.equal(savedRows.length, 0);

  globalThis.fetch = async () => Response.json({
    success: true,
    action: 'waitlist',
    hostname: 'preview.example.com',
  });
  response = await captureWorker.fetch(waitlistRequest('wrong-host'), env);
  assert.equal(response.status, 403, 'unapproved hostnames must be rejected');
  assert.equal(savedRows.length, 0);

  for (const origin of env.CORS_ORIGIN.split(',')) {
    const preflight = await captureWorker.fetch(new Request('https://applyfirst-capture.example/waitlist', {
      method: 'OPTIONS', headers: { Origin: origin },
    }), env);
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(preflight.headers.get('Vary'), 'Origin');
  }
  for (const method of ['OPTIONS', 'POST']) {
    const rejected = await captureWorker.fetch(new Request('https://applyfirst-capture.example/waitlist', {
      method, headers: { Origin: 'https://applyfirst.kellychen.dev.example.org' },
    }), env);
    assert.equal(rejected.status, 403);
    assert.equal(rejected.headers.has('Access-Control-Allow-Origin'), false);
  }
  let verificationCount = 0;
  globalThis.fetch = async () => {
    verificationCount += 1;
    return Response.json(
      verificationCount <= 6
        ? { success: true, action: 'waitlist', hostname: verificationCount === 1 ? 'applyfirst.kellychen.dev' : 'applyfirst-careers.pages.dev' }
        : { success: false, 'error-codes': ['timeout-or-duplicate'] },
    );
  };

  const signup = waitlistRequest('single-use-token');
  signup.headers.set('Origin', 'https://applyfirst.kellychen.dev');
  response = await captureWorker.fetch(signup, env);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://applyfirst.kellychen.dev');
  assert.equal(response.status, 200, 'a valid token should allow the existing handler');
  const acceptedPayload = await response.json();
  assert.equal(acceptedPayload.confirmationRequired, true);
  assert.equal(savedRows.length, 1, 'a valid request should write exactly once');
  assert.ok(savedRows[0].sql.includes('referral_source'), 'referral attribution must be persisted');
  assert.ok(savedRows[0].sql.includes('referral_detail'), 'conditional referral detail must be persisted');
  assert.ok(savedRows[0].sql.includes('first_name'), 'student first name must be persisted');
  assert.ok(savedRows[0].sql.includes('last_name'), 'student last name must be persisted');
  assert.equal(savedRows[0].values[1], 'Other', 'self-reported referral must reach D1 separately from technical source');
  assert.equal(savedRows[0].values[2], 'Campus newsletter', 'conditional referral detail must reach D1');
  assert.equal(savedRows[0].values[3], 'Kelly');
  assert.equal(savedRows[0].values[4], 'Chen');
  assert.match(savedRows[0].values[12], /^\d{4}-\d{2}-\d{2}T/, 'consent time must be recorded by the server');
  assert.match(savedRows[0].values[13], /agree to receive ApplyFirst beta access/);
  assert.match(savedRows[0].values[13], /Opportunity alerts require separate activation/);
  assert.equal(savedRows[0].values[14], 1, 'new public waitlist rows must require email confirmation');
  assert.match(savedRows[0].values[15], /^[a-f0-9]{64}$/, 'only a confirmation token hash may be stored');
  assert.ok(savedRows[0].values[16], 'confirmation expiry must be stored');
  assert.ok(waitlistRows[0].emailConfirmationSentAt, 'confirmation send time must be stored');
  assert.equal(sentEmails.length, 1, 'a confirmation email must be sent before accepting the signup');
  assert.match(sentEmails[0].subject, /Confirm your ApplyFirst waitlist email/);

  const confirmationUrl = sentEmails[0].text.match(/https:\/\/[^\s]+\/waitlist\/confirm\?token=[a-f0-9]{64}/)?.[0];
  assert.ok(confirmationUrl, 'the confirmation email must include an expiring confirmation URL');
  const rawToken = new URL(confirmationUrl).searchParams.get('token');
  assert.notEqual(rawToken, waitlistRows[0].emailConfirmationTokenHash, 'the raw token must never be stored');

  let confirmationResponse = await captureWorker.fetch(new Request(confirmationUrl), env);
  assert.equal(confirmationResponse.status, 303);
  assert.equal(
    confirmationResponse.headers.get('Location'),
    'https://applyfirst.kellychen.dev/?waitlist=confirmed&waitlistRef=' + acceptedPayload.confirmationRef + '#waitlist',
  );
  assert.ok(waitlistRows[0].emailConfirmedAt, 'confirmation must activate the waitlist row');
  assert.equal(sentEmails.length, 2, 'the owner should be notified only after the student confirms');
  assert.match(sentEmails[1].subject, /New ApplyFirst Signup/);

  confirmationResponse = await captureWorker.fetch(new Request(confirmationUrl), env);
  assert.equal(confirmationResponse.status, 303, 'confirmation links should be safe to reopen');
  assert.equal(sentEmails.length, 2, 'reopening a confirmation link must not duplicate the owner notification');

  confirmationResponse = await captureWorker.fetch(
    new Request('https://applyfirst-capture.example/waitlist/confirm?token=not-a-valid-token'),
    env,
  );
  assert.match(confirmationResponse.headers.get('Location'), /waitlist=invalid/);

  response = await captureWorker.fetch(waitlistRequest('missing-name', {
    firstName: '',
  }), env);
  assert.equal(response.status, 400, 'public waitlist requests must include a first name');
  const beforeInvalidNames = sentEmails.length;
  for (const [token, lastName] of [['missing-last', undefined], ['blank-last', '   ']]) {
    response = await captureWorker.fetch(waitlistRequest(token, { lastName }), env);
    assert.equal(response.status, 400, 'public waitlist requests must include a last name');
  }
  assert.equal(sentEmails.length, beforeInvalidNames);
  assert.equal(savedRows.length, 1, 'invalid identity data must not write to D1');

  response = await captureWorker.fetch(waitlistRequest('invalid-interest', {
    interest: 'General technology',
  }), env);
  assert.equal(response.status, 400, 'public waitlist requests must use a supported interest');
  assert.equal(savedRows.length, 1, 'invalid profile data must not write to D1');

  response = await captureWorker.fetch(waitlistRequest('valid-without-detail', {
    referralSource: 'APIA Scholars',
    referralDetail: 'must not be retained',
  }), env);
  assert.equal(response.status, 200, 'waitlist signup without referral detail should be accepted');
  assert.equal(savedRows.length, 2, 'the second valid request should write exactly once');
  assert.equal(savedRows[1].values[1], 'APIA Scholars');
  assert.equal(savedRows[1].values[2], null, 'hidden referral detail must not be stored for unrelated choices');
  assert.equal(
    sentEmails.filter((message) => message.subject === 'Confirm your ApplyFirst waitlist email').length,
    2,
    'each valid public signup should receive one confirmation email',
  );

  const secondConfirmationEmail = sentEmails.findLast(
    (message) => message.subject === 'Confirm your ApplyFirst waitlist email',
  );
  const secondConfirmationUrl = secondConfirmationEmail.text.match(
    /https:\/\/[^\s]+\/waitlist\/confirm\?token=[a-f0-9]{64}/,
  )?.[0];
  waitlistRows[1].emailConfirmationExpiresAt = '2026-01-01T00:00:00.000Z';
  confirmationResponse = await captureWorker.fetch(new Request(secondConfirmationUrl), env);
  assert.match(confirmationResponse.headers.get('Location'), /waitlist=expired/);
  assert.equal(waitlistRows[1].emailConfirmedAt, null, 'expired links must not activate waitlist rows');

  response = await captureWorker.fetch(waitlistRequest('single-use-token'), env);
  assert.equal(response.status, 403, 'replayed tokens must be rejected');
  assert.equal(savedRows.length, 2, 'a replay must not create another row');

  globalThis.fetch = async () => Response.json({
    success: true,
    action: 'waitlist',
    hostname: 'applyfirst-careers.pages.dev',
  });

  response = await captureWorker.fetch(betaAlertRequest('beta-alert-missing-name', { firstName: '' }), env);
  assert.equal(response.status, 400, 'beta alert opt-ins must include both name fields');
  assert.equal(savedRows.length, 2, 'a nameless beta alert opt-in must not write to D1');

  response = await captureWorker.fetch(betaAlertRequest('beta-alert-first'), env);
  assert.equal(response.status, 200);
  const firstBetaAlertPayload = await response.json();
  assert.equal(firstBetaAlertPayload.duplicate, false);
  assert.equal(savedRows.length, 3, 'the first beta alert opt-in should be stored');
  assert.equal(savedRows[2].values[3], 'Student');
  assert.equal(savedRows[2].values[4], 'Tester');
  assert.equal(savedRows[2].values[12], '2026-10-28T12:00:00.000Z');
  assert.equal(savedRows[2].values[13], 'I agree to receive ApplyFirst beta alerts.');
  assert.match(sentEmails.at(-1).subject, /Student Tester/);
  assert.match(sentEmails.at(-1).html, /A student enabled opening alerts from Alerts/);
  assert.match(sentEmails.at(-1).html, />Alert Setup</);
  assert.doesNotMatch(sentEmails.at(-1).html, />School</);
  assert.doesNotMatch(sentEmails.at(-1).html, />Referral</);

  const ownerEmailCount = sentEmails.length;
  response = await captureWorker.fetch(betaAlertRequest('beta-alert-retry'), env);
  assert.equal(response.status, 200);
  const repeatedBetaAlertPayload = await response.json();
  assert.equal(repeatedBetaAlertPayload.duplicate, true);
  assert.equal(savedRows.length, 3, 'an identical beta alert retry must not create another row');
  assert.equal(sentEmails.length, ownerEmailCount, 'an identical beta alert retry must not send another owner email');
  assert.equal(repeatedBetaAlertPayload.ownerNotification.status, 'duplicate_suppressed');

  console.log('Capture Worker Turnstile checks passed.');
}

try {
  await run();
} finally {
  globalThis.fetch = originalFetch;
}
