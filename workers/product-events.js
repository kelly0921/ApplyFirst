import { ACTIVE_EMAIL_SQL } from './beta-metrics.js';

export const setupEvents = new Set(['prompt_viewed', 'setup_reviewed', 'setup_attempted',
  'setup_failed', 'setup_conflict', 'setup_dismissed', 'setup_back']);

export function setupContext(flow) {
  if (!['onboarding', 'watch', 'returning'].includes(flow?.path) ||
      typeof flow.id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(flow.id)) return null;
  return { path: flow.path, flowId: flow.id };
}

export const serverEvents = new Set([
  'browse_without_alerts',
  'session_started', 'program_saved', 'program_unsaved', 'watch_started', 'watch_stopped',
  'focus_saved', 'alerts_enabled', 'application_recorded', 'application_outcome_updated', 'outcome_reported',
]);

export function trackingId(value) {
  return typeof value === 'string' && /^[a-z0-9_-]{1,120}$/i.test(value) && !/^afs?-/i.test(value) ? value : null;
}

// Execute inside the same D1 batch as the change. The predicate runs against
// the transaction's state, even if another device raced the initial read.
export function productEvent(db, workspace, body, name, at, {
  program = '', context = {}, outcome = '', condition = '1', args = [],
} = {}) {
  const session = trackingId(body.sessionId);
  const id = name === 'session_started' ? `session:${workspace}:${session}` : crypto.randomUUID();
  return db.prepare(`insert into beta_product_events
    (id,workspace_id,session_id,event_name,program_id,outcome,context_json,occurred_at)
    select ?,?,?,?,?,?,?,? where ${condition} on conflict(id) do nothing`)
    .bind(id, workspace, session, name, program, outcome, JSON.stringify(context), at, ...args);
}

export function activationEvents(db, workspace, body, id, now) {
  const flow = setupContext(body.setupFlow);
  const inserted = 'exists (select 1 from watch_requests where id=? and workspace_id=?';
  return [
    productEvent(db, workspace, body, 'focus_saved', now, {
      condition: inserted + ')', args: [id, workspace],
    }),
    // Evaluate before retiring the previous subscription. Editing an active
    // profile is a Focus save, even when the replacement has a new request ID.
    db.prepare(`insert into beta_product_events
      (id,workspace_id,session_id,event_name,context_json,occurred_at)
      select ?,?,?,'alerts_enabled',json_object('source','email','path',?,'flowId',?,'status',
        case when exists (select 1 from watch_requests where workspace_id=? and id!=?
          and preferred_contact_method in ('email','both') and trim(coalesce(email,''))!=''
          and coalesce(notification_consent_at,'')!='' and (status in ('inactive','unsubscribed')
            or coalesce(unsubscribed_at,'')!='')) then 'reactivated' else 'first_observed' end),?
      where ${inserted} and ${ACTIVE_EMAIL_SQL})
        and not exists (select 1 from watch_requests where workspace_id=? and id!=? and ${ACTIVE_EMAIL_SQL})`)
      .bind(crypto.randomUUID(), workspace, trackingId(body.sessionId), flow?.path ?? null, flow?.flowId ?? null, workspace, id, now,
        id, workspace, workspace, id),
  ];
}

export function workspaceEvents(db, workspace, body, previous, next, now, attribution) {
  const before = new Set(Array.isArray(previous?.savedIds) ? previous.savedIds : []);
  const after = new Set(next.savedIds);
  const changes = [];
  function add(event, program) {
    const context = attribution && body.deliveryProgramId === program ? attribution : {};
    changes.push({ event, program, context });
  }
  for (const id of after) if (!before.has(id)) add('program_saved', id);
  for (const id of before) if (!after.has(id)) add('program_unsaved', id);
  const outcome = next.betaOutcome?.outcome;
  if (next.onboardingProgress.browseWithoutAlerts && !previous?.onboardingProgress?.browseWithoutAlerts) {
    changes.push({ event: 'browse_without_alerts' });
  }
  if (outcome && previous?.betaOutcome?.outcome !== outcome) changes.push({ event: 'outcome_reported', outcome });

  const statements = [];
  if (!previous && trackingId(body.sessionId)) statements.push(productEvent(db, workspace, body, 'session_started', now, {
    condition: 'exists (select 1 from beta_access_workspaces where id=?)', args: [workspace],
  }));
  if (changes.length) {
    // One statement even for a large merge. Existing workspaces are checked
    // before UPDATE, newly allocated UUIDs after INSERT.
    statements.push(db.prepare(`insert into beta_product_events
      (id,workspace_id,session_id,event_name,program_id,outcome,context_json,occurred_at)
      select lower(hex(randomblob(16))),?,?,value->>'event',coalesce(value->>'program',''),
        coalesce(value->>'outcome',''),coalesce(value->'context','{}'),?
      from json_each(?) where exists (select 1 from beta_access_workspaces where id=?
        ${previous ? 'and revision=?' : ''})`)
      .bind(workspace, trackingId(body.sessionId), now, JSON.stringify(changes), workspace,
        ...(previous ? [body.revision] : [])));
  }
  return statements;
}
