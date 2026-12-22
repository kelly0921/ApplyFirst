import React, { useState } from 'react';
import './beta-engagement.css';

function rate(n, total) {
  return total ? Math.round(n * 1000 / total) / 10 + '%' : '—';
}

function Bar({ value, total }) {
  return <div className="be-track" aria-hidden="true">
    <div style={{ width: total ? value / total * 100 + '%' : '0%' }} />
  </div>;
}

function Retention({ rows }) {
  const [baseline, setBaseline] = useState(false);
  return <article className="bo-panel be-retention">
    <h3>Student retention</h3>
    <p>Recorded return sessions after joining</p>
    <div className="be-bars">
      {rows.map(row => {
        const total = baseline ? row.initial : row.eligible;
        const n = baseline ? row.initialReturned : row.returned;
        return <div key={row.firstDay}>
          <div className="bo-head">
            <b>{row.firstDay === 1 ? 'Days 1–7' : 'Days 8–30'}</b>
            <strong>{rate(n, total)}</strong>
          </div>
          <Bar value={n} total={total} />
          <small>{total ? n + ' of ' + total + ' returned' : row.eligible
            ? 'No first-day sessions recorded' : 'No complete observation windows'}</small>
        </div>;
      })}
    </div>
    <label className="be-filter"><input type="checkbox" checked={baseline}
      onChange={e => setBaseline(e.target.checked)} />Require a first-day session</label>
    <small>Only complete windows count. Missing sessions can lower observed returns.</small>
  </article>;
}

function Notifications({ rows }) {
  const [kind, setKind] = useState('all');
  const row = rows.find(item => item.kind === kind);
  if (!row) return <article className="bo-panel"><h3>Notification effectiveness</h3><p>Send data unavailable</p></article>;
  const { clicked, recipients, useful, messages } = row;
  return <article className="bo-panel be-notifications">
    <h3>Notification effectiveness</h3>
    <p>Proactive emails sent in the last 30 days</p>
    <div className="bo-period" role="group" aria-label="Notification format">
      {['all', 'immediate', 'digest'].map(format => <button key={format} type="button"
        aria-pressed={format === kind} onClick={() => setKind(format)}>
        {{ all: 'All', immediate: 'Immediate', digest: 'Digest' }[format]}
      </button>)}
    </div>
    <div aria-live="polite">
      <div className="be-result">
        <div className="be-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="43" fill="none" stroke="#edf2f7" strokeWidth="10" />
            <circle cx="50" cy="50" r="43" fill="none" stroke="#087e81" strokeWidth="10"
              pathLength="100" strokeDasharray="100" transform="rotate(-90 50 50)"
              strokeDashoffset={recipients ? 100 - clicked * 100 / recipients : 100} />
          </svg>
          <strong>{rate(clicked, recipients)}</strong>
        </div>
        <div><b>{recipients ? clicked + ' of ' + recipients + ' recipients' : 'No recipients yet'}</b>
          <p>{recipients ? 'clicked an official source' : 'Waiting for a recorded send'}</p></div>
      </div>
      <div className="be-stat">Emails sent <b>{messages}</b></div>
      <div className="be-stat">Recipients giving positive feedback <b>{useful}</b></div>
    </div>
  </article>;
}

function Outcomes({ value }) {
  const measurements = [
    ['Gave relevance feedback', value.eligibleActivation?.denominator],
    ['Found a relevant program', value.foundRelevant],
    ['Discovered a new match', value.newToStudentDiscovery?.students],
    ['Reported applying', value.externalActions?.students],
  ];
  const max = Math.max(0, ...measurements.map(([, n]) => n ?? 0));
  return <article className="bo-panel be-outcomes">
    <h3>Student outcomes</h3>
    <p>Unique students per action · Last 30 days</p>
    <div className="be-bars">
      {measurements.map(([label, count]) => <div key={label}>
        <div className="bo-head"><b>{label}</b><strong>{count ?? '—'}</strong></div>
        <Bar value={count ?? 0} total={max} />
      </div>)}
    </div>
    <small>{max ? 'Bars compare counts. A student can appear in several rows.' : 'No student reports recorded in this window.'}</small>
  </article>;
}

export default function BetaEngagement({ engagement, studentValue }) {
  if (!engagement) return null;
  return <section className="bo be-grid" id="engagement" aria-label="Engagement and outcomes">
    <Retention rows={engagement.retention} />
    <Notifications rows={engagement.notifications} />
    <Outcomes value={studentValue} />
  </section>;
}
