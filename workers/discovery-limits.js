// Request ceilings, not a currency conversion. Never change the provider plan.
const daily = 20;
const monthly = 600;
// Leave half the daily allowance for noon research and later source changes.
const released = now => now.getUTCHours() < 12 ? daily / 2 : daily;
const iso = ms => new Date(ms).toISOString();
const nextMonth = now => iso(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

export function quotaState(row, provider, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const today = row?.day_key === day ? row.day_count : 0;
  const month = row?.day_key?.slice(0,7) === day.slice(0,7) ? row.month_count : 0;
  const creditHold = row?.reason === 'credits_exhausted';
  const active = creditHold || Date.parse(row?.paused_until) > now.getTime();
  const reason = active ? row.reason || 'provider_error' : month >= monthly ? 'monthly_limit' : today >= daily ? 'daily_limit'
    : today >= released(now) ? 'paced' : null;
  const retryAt = creditHold ? null : active ? row.paused_until : reason === 'monthly_limit' ? nextMonth(now)
    : reason === 'daily_limit' ? iso(Date.parse(day) + 86400000)
    : reason === 'paced' ? iso(Date.parse(day) + 43200000) : null;
  return { provider, today, daily, month, monthly, reason, retryAt,
    recoveryPending: !reason && Boolean(row?.reason), lastSuccess: row?.last_success || null };
}

export async function getQuota(env, provider) {
  provider = provider.trim().toLowerCase();
  const row = await env.DB.prepare('select * from discovery_limits where provider=?').bind(provider).first();
  return quotaState(row, provider);
}

// Brave reports per-second, monthly, then (optionally) organization limits.
// A zero monthly limit means *no request quota*, not zero spend remaining.
function monthlyHeader(response, name) {
  const value = response.headers.get('x-ratelimit-' + name)?.split(',')[1]?.trim();
  return /^\d+$/.test(value) ? Number(value) : null;
}

export function braveMonthPause(response, now = new Date(), exhausted = false) {
  if (!exhausted && !(monthlyHeader(response, 'limit') > 0 &&
      monthlyHeader(response, 'remaining') === 0)) return null;
  const reset = monthlyHeader(response, 'reset');
  const at = now.getTime() + reset * 1000;
  return { reason: 'provider_quota', until: iso(Math.max(Date.parse(nextMonth(now)),
    Number.isFinite(at) && at < 8.64e15 ? at : 0)) };
}

export async function braveFailure(response, now = new Date()) {
  if (![402, 429].includes(response.status)) return providerFailure(response, now);
  // Only persist a known reason. Never include provider bodies in diagnostics.
  const payload = await response.json().catch(() => null);
  const code = payload?.error?.code;
  const error = providerFailure(response, now);
  if (code === 'CREDIT_EXHAUSTED') {
    return Object.assign(error, { reason: 'credits_exhausted', until: null });
  }
  const month = braveMonthPause(response, now, response.status === 402 ||
    code === 'QUOTA_LIMITED' || code === 'USAGE_LIMIT_EXCEEDED' ||
    payload?.error?.meta?.usage_limit_type === 'monthly');
  if (month) {
    error.reason = month.reason;
    error.until = iso(Math.max(Date.parse(month.until), Date.parse(error.until)));
  }
  return error;
}

export function providerFailure(response, now = new Date()) {
  const status = response.status;
  const header = response.headers.get('retry-after');
  const retry = header && /^\d+$/.test(header) ? now.getTime() + Number(header) * 1000 : Date.parse(header);
  const reason = status === 402 ? 'provider_quota' : status === 429 ? 'rate_limit'
    : [401,403].includes(status) ? 'credentials' : 'provider_error';
  const wait = reason === 'credentials' ? 24 : reason === 'rate_limit' ? 1 : 0.5;
  const base = status === 402 ? Date.parse(nextMonth(now)) : now.getTime() + wait * 3600000;
  const until = iso(Math.max(base, Number.isFinite(retry) && retry < 8.64e15 ? retry : 0));
  return Object.assign(new Error('Search provider returned HTTP ' + status), { reason, until });
}

// Reserve before fetch. Concurrent Workers cannot both spend the last request or
// both probe a recovering provider. Expiry allows recovery from a crashed Worker.
export async function guardedSearch(env, provider, fetchResults) {
  const now = new Date().toISOString();
  const day = now.slice(0,10);
  const lease = crypto.randomUUID();
  const reserved = await env.DB.prepare(`
    insert into discovery_limits(provider,day_key,day_count,month_count,lease,lease_until)
    values (?1,?2,1,1,?3,?4)
    on conflict(provider) do update set
      day_key=?2, day_count=case when day_key=?2 then day_count+1 else 1 end,
      month_count=case when substr(day_key,1,7)=substr(?2,1,7) then month_count+1 else 1 end,
      lease=?3, lease_until=?4
    where coalesce(reason,'') <> 'credits_exhausted'
      and (paused_until is null or julianday(paused_until)<=julianday(?5)) and coalesce(lease_until,'')<=?5
      and (day_key<>?2 or day_count<?6)
      and (substr(day_key,1,7)<>substr(?2,1,7) or month_count<?7)
  `).bind(provider, day, lease, iso(Date.now()+60000), now, released(new Date(now)), monthly).run();
  if (!reserved.meta.changes) {
    const quota = await getQuota(env, provider);
    throw Object.assign(new Error(quota.reason || 'Search already in progress'), { deferred: true, quota });
  }
  let pause;
  let succeeded = false;
  try {
    const results = await fetchResults(AbortSignal.timeout(15000), response => {
      if (provider === 'brave') pause = braveMonthPause(response);
    });
    succeeded = true;
    return results;
  } catch (error) {
    const knownFailure = error?.until || error?.reason === 'credits_exhausted';
    const failure = knownFailure ? error : Object.assign(new Error('Search provider unavailable'), {
      reason: 'provider_error', until: iso(Date.now()+1800000),
    });
    pause ??= failure;
    failure.providerFailure = true;
    throw failure;
  } finally {
    await env.DB.prepare(`update discovery_limits set lease=null, lease_until=null,
      paused_until=?, reason=?, last_success=coalesce(?,last_success) where provider=? and lease=?`)
      .bind(pause?.until ?? null, pause?.reason ?? null, succeeded ? iso(Date.now()) : null, provider, lease).run();
  }
}

// Keep exact totals outside the bounded diagnostics. Never slice serialized JSON.
export function discoveryLog(run) {
  const results = run.results || [];
  const queries = results.flatMap(item => item.queries || []);
  const summary = {
    version: 2, dryRun: !!run.dryRun, force: !!run.force, errorCount: run.errorCount || 0,
    updatedCandidates: run.updatedCandidates || 0,
    keptCandidates: run.keptCandidates ?? results.reduce((n, item) => n + (item.candidates?.length || 0), 0),
    ignoredResults: queries.reduce((n, q) => n + (q.ignored || 0), 0),
    reusedQueries: run.reusedQueries || 0,
    reason: run.quota?.reason || null, retryAt: run.quota?.retryAt || null,
    results: results.map(item => ({
      programId: item.programId, programName: item.programName,
      queries: (item.queries || []).map(({intent, found, kept, ignored, error, reused, ignoredSamples}) =>
        ({intent, found, kept, ignored, error, reused,
          sampleFilters: ignoredSamples?.map(sample => sample.filter).filter(Boolean)})),
    })),
  };
  return JSON.stringify(summary);
}
