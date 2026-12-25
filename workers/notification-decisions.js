export function plannerTrace(recipient, relationships) {
  const items = new Map();
  for (const [id, relation] of relationships) {
    if (relation.isWatching) {
      const reason = relation.readinessReason;
      mark(id, 'Watch', reason && !['ready','watch_only'].includes(reason) ? reason : 'outside_ready_catalog');
    }
  }
  function mark(program, path, reason) {
    const row = { program, path, reason };
    items.set(program, row);
    return row;
  }
  function selected(list, reason, batch) {
    for (const item of list) {
      const row = items.get(item.programId);
      if (!row) continue;
      row.reason = reason;
      if (batch) row.batch = batch;
    }
  }
  function finish(results) {
    const outcome = [...new Set(results.map(result => result.status))].join(', ') || 'no_match';
    return { request: recipient.id, outcome, items: [...items.values()] };
  }
  return { mark, selected, finish };
}

// Diagnostics are best effort and never participate in authorization or delivery retries.
export async function writeDecisions(env, trigger, rows, run = crypto.randomUUID()) {
  if (!rows.length) return;
  try {
    const insert = async chunk => {
      const data = JSON.stringify(chunk);
      if (data.length > 75000 && chunk.length > 1) {
        const middle = Math.floor(chunk.length / 2);
        await insert(chunk.slice(0, middle));
        await insert(chunk.slice(middle));
        return;
      }
      await env.DB.prepare(`insert into notification_decisions
        (run_id,watch_request_id,trigger,outcome,details)
        select ?,json_extract(value,'$.request'),?,json_extract(value,'$.outcome'),
          json_extract(value,'$.items') from json_each(?)`).bind(run, trigger, data).run();
    };
    await insert(rows);
    await env.DB.prepare(`delete from notification_decisions
      where created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 days')`).run();
  } catch {
    console.warn('Notification decision log unavailable', run);
  }
}

export async function notificationHistory(env, url) {
  const decisions = url.searchParams.get('view') === 'decisions';
  const offset = Math.min(1000000, Math.max(0, parseInt(url.searchParams.get('offset'), 10) || 0));
  const query = (url.searchParams.get('q') || '').trim().toLowerCase().slice(0, 120);
  const source = decisions
    ? `select id, run_id as runId, watch_request_id as requestId, trigger as route,
       outcome as status, details, created_at as createdAt from notification_decisions`
    : 'select * from notification_delivery_history';
  const fields = decisions ? 'details || runId' : "coalesce(programs,'') || channel || format || id";
  const { results } = await env.DB.prepare(`select * from (${source})
    where ? = '' or instr(lower(route || ' ' || status || ' ' || coalesce(requestId,'') || ' ' || ${fields}), ?) > 0
    order by createdAt desc,id desc limit 21 offset ?`).bind(query, query, offset).all();
  return { ok: true, more: results.length > 20, rows: results.slice(0,20).map(({details,...row}) =>
    decisions ? { ...row, items: JSON.parse(details) } : row) };
}
