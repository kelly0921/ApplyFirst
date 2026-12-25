import { recoveryPolicy } from './source-recovery.js';

const fields = `id, source_id as sourceId, program_id as programId, url, checked_at as sourceCheckedAt,
  http_status as httpStatus, action, outcome, actor, evidence, created_at as createdAt,
  expires_at as expiresAt, cutoff_at as cutoffAt`;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function canVerifySource(row) {
  if (!row.lastErrorMessage || !row.sourceLastCheckedAt || !row.url?.startsWith('https://')) return false;
  const policy = recoveryPolicy(row.lastHttpStatus, row.lastErrorMessage, row.failureCount || 1, false);
  return policy.review && ['Access blocked','Rate limited','Temporary failure','Unreadable source'].includes(policy.reason);
}

export async function verificationHistory(db, params) {
  const id = params.get('sourceId');
  const before = Number(params.get('before') ?? Number.MAX_SAFE_INTEGER);
  if (!id || id.length > 240 || !Number.isSafeInteger(before) || before <= 0) fail(400, 'Invalid history request.');
  const { results } = await db.prepare(`select ${fields} from manual_source_events
    where source_id=? and id<? order by id desc limit 21`).bind(id, before).all();
  return { ok:true, events:results.slice(0,20), next:results.length > 20 ? results[19].id : null };
}

export async function recordVerification(db, input) {
  if (!input || !['verify','revoke'].includes(input.action) ||
      typeof input.sourceId !== 'string' || !Number.isSafeInteger(input.revision) ||
      typeof input.evidence !== 'string' || input.evidence.trim().length < 12 || input.evidence.length > 600) {
    fail(400, 'Enter a short evidence note or withdrawal reason (12 to 600 characters).');
  }
  const row = await db.prepare(`select s.id, s.program_id as programId, s.url,
    s.last_checked_at as sourceLastCheckedAt, s.last_http_status as lastHttpStatus,
    s.last_error_message as lastErrorMessage, s.failure_count as failureCount,
    e.id as revision, e.action, e.expires_at as expiresAt
    from official_sources s left join manual_source_events e on e.id=(
      select max(id) from manual_source_events where source_id=s.id)
    where s.id=? and s.enabled=1`).bind(input.sourceId).first();
  const stale = 'The source or review changed. Refresh Monitoring and check the current page again.';
  if (!row || row.programId !== input.programId || row.url !== input.url ||
      row.sourceLastCheckedAt !== input.sourceCheckedAt || (row.revision ?? 0) !== input.revision) fail(409, stale);
  const now = new Date();
  let outcome = null;
  let cutoff = null;
  let expiresAt = null;
  if (input.action === 'verify') {
    if (!canVerifySource(row)) fail(409, 'Only blocked or repeatedly failing official sources can be verified.');
    if (input.confirmed !== true || !['open','closed','upcoming','watching'].includes(input.outcome)) {
      fail(400, 'Confirm that you checked this program and intake on the official page.');
    }
    outcome = input.outcome;
    const maxHours = ['open','upcoming'].includes(outcome) ? 72 : 168;
    if (![24,72,168].includes(input.hours) || input.hours > maxHours) fail(400, 'Invalid verification period.');
    let end = now.getTime() + input.hours * 3600000;
    if (input.cutoffAt) {
      if (typeof input.cutoffAt !== 'string' || !Number.isFinite(Date.parse(input.cutoffAt)) ||
          new Date(input.cutoffAt).toISOString() !== input.cutoffAt || Date.parse(input.cutoffAt) <= now.getTime()) {
        fail(400, 'Use a future time for the next status change.');
      }
      cutoff = input.cutoffAt;
      end = Math.min(end, Date.parse(cutoff));
    }
    expiresAt = new Date(end).toISOString();
  } else if (row.action !== 'verify' || row.expiresAt <= now.toISOString()) {
    fail(409, 'There is no active verification to withdraw.');
  }

  // Compare the saved fetch and event revision in the write itself. Two open
  // tabs cannot silently overwrite each other or move evidence to a new URL.
  const event = await db.prepare(`insert into manual_source_events
    (source_id, program_id, url, checked_at, http_status, action, outcome, actor, evidence, created_at, expires_at, cutoff_at)
    select s.id,s.program_id,s.url,s.last_checked_at,s.last_http_status,?,?,'maintainer',?,?,?,?
    from official_sources s where s.id=? and s.program_id=? and s.enabled=1 and s.url=?
      and s.last_checked_at=? and s.last_http_status is ? and s.last_error_message=?
      and coalesce((select max(id) from manual_source_events where source_id=s.id),0)=?
    returning ${fields}`).bind(input.action, outcome, input.evidence.trim(), now.toISOString(), expiresAt, cutoff,
      row.id, row.programId, row.url, row.sourceLastCheckedAt, row.lastHttpStatus, row.lastErrorMessage, input.revision).first();
  if (!event) fail(409, stale);
  return { ok:true, event };
}
