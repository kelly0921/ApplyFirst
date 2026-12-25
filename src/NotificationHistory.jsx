import React, { useState, useRef } from 'react';

const label = value => value === 'sent' ? 'Provider accepted' : String(value || '').replaceAll('_', ' ');
const displayProgram = value => String(value || '').replaceAll('-', ' ');

export default function NotificationHistory({ loadHistory, formatTime }) {
  const [view, setView] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState({});
  const request = useRef(0);
  async function load(next, q = '', offset = 0) {
    const sequence = ++request.current;
    setView(next);
    setTerm(q);
    setPage({ loading: true });
    if (!next) return;
    try {
      const result = await loadHistory('/watch/notification-history?' + new URLSearchParams({ view: next, q, offset }));
      if (request.current === sequence) setPage({ ...result, q, offset });
    } catch {
      if (request.current === sequence) setPage({ error: true });
    }
  }
  const decisions = view === 'decisions';
  return <section className="notification-history">
    <div><h3>Notification history</h3>
      <p>Trace an email from the eligibility check to the provider response. Acceptance doesn’t confirm inbox delivery.</p></div>
    <div className="notification-controls">
      {['deliveries','decisions'].map(key => <button type="button" key={key} aria-pressed={view === key}
        onClick={() => load(view === key ? '' : key)}>{key === 'deliveries' ? 'Delivery records' : 'Decisions · 30 days'}</button>)}
    </div>
    {view && <>
      <p>{decisions ? 'Each row covers one subscription check or a blocked alert. Includes Watch and matching Focus programs since tracking began.'
        : 'One row per delivery record. Digests list all included programs. Retried batches show their latest status.'}</p>
      <form className="notification-controls" onSubmit={e => { e.preventDefault(); load(view, term); }}>
        <input type="search" aria-label="Search notification history" value={term}
          placeholder="Program ID, status or reference" onChange={e => setTerm(e.target.value)} />
        <button>Search history</button>
      </form>
      {page.loading && <p role="status">Loading history…</p>}
      {page.error && <p role="alert">History unavailable. Search again to retry.</p>}
      {page.rows && <div className="ops-feed">
        {!page.rows.length && <p>No matching records.</p>}
        {page.rows.map(row => <article key={row.id} className={row.status === 'sent' ? 'success' :
          ['held','failed','not_configured'].includes(row.status) ? 'flag' : ''}>
          <div className="ops-kind">{label(row.status)}</div>
          <div><h4>{row.route?.includes('*') ? 'Scheduled check' : label(row.route)}</h4>
            {decisions ? <details open={row.items.length <= 3}>
              <summary>{row.items.length ? row.items.length + ' program decisions' : 'No matching programs'}</summary>
              {row.items.map((item,i) => <p key={i}><strong>{item.path} · {displayProgram(item.program)}</strong>
                <br/>{[item.channel, item.kind, item.reason].filter(Boolean).map(label).join(' · ')}
                {item.batch && <button type="button" onClick={() => load('deliveries', item.batch)}>View delivery</button>}</p>)}
            </details> : <p>{row.channel} · {row.format} · {displayProgram(row.programs)}</p>}
            <details><summary>References</summary>
              <p>{decisions ? 'Run ' + row.runId : 'Delivery ' + row.id}</p>
              {row.requestId && <p>Subscription {row.requestId}</p>}
              {!decisions && <button type="button" onClick={() => load('decisions', row.id)}>Find decisions</button>}
            </details>
          </div>
          <time dateTime={row.createdAt}>{formatTime(row.createdAt)}</time>
        </article>)}
      </div>}
      {page.rows && <div className="notification-controls">
        {page.offset > 0 && <button type="button" onClick={() => load(view,page.q,page.offset-20)}>Previous records</button>}
        {page.more && <button type="button" onClick={() => load(view,page.q,page.offset+20)}>Next records</button>}
        <button type="button" onClick={() => load('')}>Close history</button>
      </div>}
    </>}
  </section>;
}
