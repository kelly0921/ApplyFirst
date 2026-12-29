import { createHash } from 'node:crypto';

const fields = ['recordKey', 'organization', 'programName', 'edition', 'region',
  'officialUrl', 'applicationUrl', 'applicationStatus', 'deadline', 'deadlineZone',
  'eligibility', 'fitReason', 'evidenceNote', 'observedAt', 'verified', 'sourceAccess'];
const factFields = ['officialUrl', 'applicationUrl', 'applicationStatus', 'deadline',
  'deadlineZone', 'eligibility', 'fitReason', 'evidenceNote'];
const normalized = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const family = item => JSON.stringify([normalized(item.organization), normalized(item.programName)]);
const identity = item => JSON.stringify([family(item), normalized(item.edition), normalized(item.region)]);
const facts = item => factFields.map(key => item[key] ?? null);

function validate(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Candidate must be an object');
  for (const key of Object.keys(item)) if (!fields.includes(key)) throw new Error(`Unsupported field: ${key}`);
  for (const key of ['recordKey', 'organization', 'programName', 'edition', 'region', 'observedAt']) {
    if (typeof item[key] !== 'string' || !item[key].trim() || item[key].length > 300) {
      throw new Error(`Missing or invalid ${key}`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.observedAt)
      || !Number.isFinite(Date.parse(item.observedAt))
      || new Date(item.observedAt).toISOString().slice(0, 10) !== item.observedAt) {
    throw new Error('observedAt must be a real YYYY-MM-DD date');
  }
  if (typeof item.verified !== 'boolean') throw new Error('verified must be boolean');
  if (item.sourceAccess !== undefined && !['accessible', 'inaccessible'].includes(item.sourceAccess)) {
    throw new Error('Unsupported sourceAccess');
  }
  if (!['open', 'closed', 'unknown'].includes(item.applicationStatus)) throw new Error('Unsupported applicationStatus');
  for (const key of factFields) {
    if (item[key] !== undefined && item[key] !== null
        && (typeof item[key] !== 'string' || item[key].length > 6000)) throw new Error(`Invalid ${key}`);
  }
  for (const key of ['officialUrl', 'applicationUrl']) {
    if (!item[key] && key === 'applicationUrl') continue;
    let url;
    try { url = new URL(item[key]); } catch { throw new Error(`Invalid ${key}`); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error(`Invalid ${key}`);
  }
}

/** Offline proposal planner. Never fetches sources or writes to a service/database. */
export function previewResearchIntake(payload, { sourceId, existing = [], state = {} } = {}) {
  if (!payload || payload.schema !== 'applyfirst.research.v1' || !Array.isArray(payload.candidates)
      || payload.candidates.length > 100 || Object.keys(payload).some(k => !['schema', 'candidates'].includes(k))) {
    throw new Error('Expected a bounded applyfirst.research.v1 handoff');
  }
  if (typeof sourceId !== 'string' || !sourceId.trim() || sourceId.length > 500) throw new Error('sourceId required');
  if (!Array.isArray(existing)) throw new Error('existing must be an array');
  // Validate the entire batch before deriving any proposed state.
  payload.candidates.forEach(validate);
  existing.forEach(item => validate(Object.fromEntries(fields.filter(k => k in item).map(k => [k, item[k]]))));
  if ((state.receipts !== undefined && (!Array.isArray(state.receipts) || state.receipts.some(x => typeof x !== 'string')))
      || (state.proposals !== undefined && (!Array.isArray(state.proposals)
        || state.proposals.some(x => !x || typeof x.id !== 'string')))) throw new Error('Invalid preview state');
  const receipts = new Set(state.receipts ?? []);
  const proposals = structuredClone(state.proposals ?? []);
  const proposalIds = new Set(proposals.map(p => p.id));
  const results = [];
  let newProposals = 0;
  for (const item of payload.candidates) {
    const receipt = digest([sourceId, item.recordKey, item.observedAt, item.verified, item.sourceAccess ?? null, identity(item), facts(item)]);
    if (receipts.has(receipt)) {
      results.push({ recordKey: item.recordKey, action: 'already_processed' });
      continue;
    }
    const matches = existing.filter(record => identity(record) === identity(item));
    const reusedKey = existing.some(record => record.recordKey === item.recordKey && identity(record) !== identity(item));
    let action, reason, target;
    if (!item.verified || item.sourceAccess === 'inaccessible') {
      action = 'needs_review'; reason = 'source_unverified_or_inaccessible';
    } else if (reusedKey || matches.length > 1) {
      action = 'needs_review'; reason = reusedKey ? 'record_key_collision' : 'ambiguous_identity';
    } else if (matches.length === 1) {
      target = matches[0];
      if (item.observedAt < target.observedAt) action = 'ignored_stale';
      else if (JSON.stringify(facts(item)) === JSON.stringify(facts(target))) action = 'unchanged';
      else { action = 'propose_update'; reason = 'changed_facts_require_review'; }
    } else {
      const related = existing.filter(record => family(record) === family(item));
      if (related.some(record => normalized(record.edition) === normalized(item.edition))) {
        action = 'propose_region_variant';
      } else action = related.length ? 'propose_new_edition' : 'propose_candidate';
    }
    const result = { recordKey: item.recordKey, action, ...(reason ? { reason } : {}) };
    if (target) {
      result.existingId = target.id ?? target.recordKey;
      result.preservedDecision = target.decision ?? null;
    }
    if (action.startsWith('propose_') || action === 'needs_review') {
      // Observation date/source do not create a second proposal for identical facts.
      const id = digest([identity(item), facts(item), action, reason ?? null]);
      result.proposalId = id;
      if (!proposalIds.has(id)) {
        proposals.push({ id, ...result, candidate: structuredClone(item), sourceId,
          independentVerificationRequired: true });
        proposalIds.add(id); newProposals++;
      }
    }
    // Unresolved records stay retryable; no live source checkpoint is advanced.
    if (action !== 'needs_review') receipts.add(receipt);
    results.push(result);
  }
  return { mode: 'offline_preview', newProposals, results,
    state: { receipts: [...receipts], proposals },
    liveWrites: 0, studentEvents: 0, sourceVerificationPerformed: false };
}
