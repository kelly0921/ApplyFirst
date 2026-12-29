import React, { useEffect, useState } from 'react';
import './alert-preview.css';

const reasons = {
  ready: 'Ready',
  skipped_duplicate: 'Duplicate destination',
  already_sent: 'Already sent or queued',
  skipped_state: 'Watch or application status',
  not_available: 'Channel unavailable',
};

function DeliveryList({ rows, variants }) {
  return (
    <ul className="ap-list">
      {rows.map((row, i) => (
        <li key={i}>
          <span>{row.channel === 'phone' ? 'SMS' : 'Email'} · {row.destination}</span>
          <small>{row.reason?.replaceAll('_', ' ') || reasons[row.status] || row.status}
            {variants.length > 1 && row.variant != null && ' · Version ' + (row.variant + 1)}
          </small>
        </li>
      ))}
    </ul>
  );
}

export default function AlertPreview({ locked, result, candidate, busy, onClose, onConfirm }) {
  const { preview, variants = [], deliveries = [], blockedReason } = result;
  const [selected, setSelected] = useState(0);
  const [seen, setSeen] = useState([0]);
  const [verified, setVerified] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!preview) return;
    const timer = setTimeout(() => setExpired(true), Math.max(0, preview.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [preview]);
  if (blockedReason || !preview?.token) {
    return <p role="alert" className="ap-warning">Delivery blocked. {blockedReason || 'Refresh the preview to continue.'}</p>;
  }
  const ready = deliveries.filter(row => row.status === 'ready');
  const excluded = deliveries.filter(row => row.status !== 'ready');
  const emails = ready.filter(row => row.channel === 'email').length;
  const sms = ready.length - emails;
  const count = [emails && emails + (emails === 1 ? ' email' : ' emails'), sms && sms + (sms === 1 ? ' text message' : ' text messages')].filter(Boolean).join(' and ');
  const message = variants[selected];
  const complete = ready.length === preview.count && variants.reduce((n, v) => n + v.count, 0) === ready.length;
  const reviewed = variants.every((_, i) => seen.includes(i));
  const canConfirm = !(locked && ready.length) && complete && reviewed && verified && !busy && !expired;
  const label = locked && ready.length ? 'Sending paused' : ready.length ? 'Send ' + count : 'Approve without sending';
  function confirm() {
    if (!canConfirm || Date.now() >= preview.expiresAt) { setExpired(true); return; }
    const question = ready.length
      ? label + ' now for ' + candidate.programName + '? This cannot be undone.'
      : 'Mark ' + candidate.programName + ' reviewed without sending any notifications?';
    if (window.confirm(question)) onConfirm({ ...preview, sourceVerified: true });
  }
  return (
    <section className="ap-review" aria-label="Alert preview">
      <div className="ap-heading">
        <strong role="status">Preview only · Nothing sent</strong>
        <button type="button" onClick={onClose}>Close preview</button>
      </div>
      <div className="ap-columns">
        {message && (
          <div className="ap-message">
            {variants.length > 1 && (
              <label>Message version
                <select value={selected} onChange={event => {
                  const index = Number(event.target.value);
                  setSelected(index);
                  setSeen(previous => [...previous, index]);
                  setVerified(false);
                }}>
                  {variants.map((item, i) => <option key={i} value={i}>Version {i + 1} · {item.channel === 'email' ? 'Email' : 'SMS'} ({item.count})</option>)}
                </select>
              </label>
            )}
            {message.channel === 'email' ? (
              <>
                <div><small>Subject</small><h4>{message.subject}</h4></div>
                <iframe title="Student email preview" sandbox="" referrerPolicy="no-referrer"
                  srcDoc={message.html} />
                <small>Personal links are disabled in this preview.</small>
              </>
            ) : <p>{message.text}</p>}
          </div>
        )}
        <div className="ap-audience">
          <h4>Watch recipients</h4>
          <p>{ready.length ? count + ' ready' : 'No new deliveries are ready.'}</p>
          <small>Only matched Watch records are shown. Addresses are masked.</small>
          {ready.length > 0 && <details open={ready.length <= 5}>
            <summary>Ready to send ({ready.length})</summary>
            <DeliveryList rows={ready} variants={variants} />
          </details>}
          {excluded.length > 0 && <details>
            <summary>Skipped ({excluded.length})</summary>
            <DeliveryList rows={excluded} variants={variants} />
          </details>}
          <div className="ap-confirm">
            {expired || !complete ? <p className="ap-warning" role="alert">Preview expired or incomplete. Refresh preview to continue.</p> : (
              <>
                <small>Valid until {new Date(preview.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small>
                {!reviewed && <p>Review each message version before confirming.</p>}
                <label>
                  <input type="checkbox" checked={verified} disabled={!reviewed || busy} onChange={event => setVerified(event.target.checked)} />
                  <span>I verified the <a href={result.sourceUrl || candidate.url} target="_blank" rel="noreferrer">official source</a> and reviewed {ready.length ? 'the messages and recipients.' : 'the empty delivery list.'}</span>
                </label>
              </>
            )}
            <button type="button" disabled={!canConfirm} onClick={confirm}>{label}</button>
          </div>
        </div>
      </div>
    </section>
  );
}
