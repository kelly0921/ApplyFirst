import React, { useState } from 'react';

const outcomes = { open: 'Applications open', upcoming: 'Opening announced', closed: 'Applications closed', watching: 'No confirmed window' };
const actions = { verify: 'Verified', revoke: 'Withdrawn', invalidate: 'Superseded' };

const localTime = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
const formatTime = value => value ? localTime.format(new Date(value)) : 'Unknown';

export default function ManualSourceVerification({ item, disabled, save, history }) {
  const [mode, setMode] = useState('');
  const [outcome, setOutcome] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [events, setEvents] = useState(null);
  const [next, setNext] = useState(null);
  const review = item.manual;
  if (!item.canVerify && !review) return null;

  async function loadHistory(before) {
    setBusy(true);
    setError('');
    try {
      const result = await history(item.sourceId, before);
      setEvents(previous => before ? [...previous, ...result.events] : result.events);
      setNext(result.next);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await save({
        action: mode, sourceId: item.sourceId, programId: item.programId,
        url: item.url, sourceCheckedAt: item.sourceCheckedAt, revision: review?.revision ?? 0,
        evidence: form.get('evidence'), confirmed: form.has('confirmed'), outcome,
        hours: Number(form.get('hours')),
        cutoffAt: form.get('cutoff') ? new Date(form.get('cutoff')).toISOString() : null,
      });
      setMode('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const editing = mode === 'verify';
  return (
    <section className="source-proof" aria-label="Manual verification">
      <strong>{review?.active ? outcomes[review.outcome] : review?.expired ? 'Verification expired' : 'Manual verification'}</strong>
      {review?.action === 'verify' && <>
        <span>Reviewed {formatTime(review.recordedAt)} · {review.active ? 'Expires' : 'Expired'} {formatTime(review.expiresAt)}</span>
        <span>{review.evidence}</span>
      </>}
      {review?.action === 'invalidate' && <span>Previous review ended · {review.evidence}</span>}
      {review?.action === 'revoke' && <span>Withdrawn · {review.evidence}</span>}
      <small>Admin only. Verification leaves the public listing, email eligibility and automatic retries unchanged.</small>
      <div className="proof-actions">
        {!mode && item.canVerify && <button type="button" disabled={disabled || busy} onClick={() => { setMode('verify'); setError(''); }}>
          {review?.active ? 'Verify again' : 'Verify manually'}
        </button>}
        {!mode && review?.active && <button type="button" disabled={disabled || busy} onClick={() => { setMode('revoke'); setError(''); }}>Withdraw verification</button>}
        {review && <button type="button" disabled={busy || disabled} onClick={() => events ? setEvents(null) : loadHistory()}>
          {events ? 'Hide history' : 'Review history'}
        </button>}
      </div>
      {mode && <form onSubmit={submit}>
        {editing && <>
          <a href={item.url} target="_blank" rel="noreferrer">Check the official source ↗</a>
          <label>What did you confirm?
            <select required value={outcome} onChange={e => setOutcome(e.target.value)}>
              <option value="">Select a result</option>
              {Object.entries(outcomes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <div className="proof-fields">
            <label>Review again in
              <select key={outcome} name="hours" defaultValue="72">
                <option value="24">24 hours</option><option value="72">3 days</option>
                {['closed','watching'].includes(outcome) && <option value="168">7 days</option>}
              </select>
            </label>
            <label>Earlier expiry if known (local time)
              <input type="datetime-local" name="cutoff" />
            </label>
          </div>
          <small>Use the earlier expiry for a confirmed opening or closing time. Leave it blank if unknown. A listing expiration is not an application deadline.</small>
        </>}
        <label>{editing ? 'Evidence from the official page' : 'Reason for withdrawal'}
          <textarea name="evidence" required minLength={12} maxLength={600} rows={3}
            placeholder={editing ? 'Include the intake, location and exact wording or dates. Omit personal information.' : 'What changed?'} />
        </label>
        {editing && <label className="proof-confirm"><input required type="checkbox" name="confirmed" />I checked this official page for the correct program and intake.</label>}
        <div className="proof-actions">
          <button type="submit" disabled={busy || disabled}>{busy ? 'Saving…' : editing ? 'Save verification' : 'Confirm withdrawal'}</button>
          <button type="button" disabled={busy} onClick={() => { setMode(''); setError(''); }}>Cancel</button>
        </div>
      </form>}
      {error && <span role="alert">{error}</span>}
      {events && <div className="proof-history">
        {events.map(entry => <div key={entry.id}>
          <strong>{actions[entry.action]}{entry.outcome && ' · ' + outcomes[entry.outcome]}</strong>
          <span>{entry.actor} · {formatTime(entry.createdAt)}{entry.expiresAt && ' · Scheduled expiry ' + formatTime(entry.expiresAt)}</span>
          <span>{entry.evidence}</span>
          <small>{entry.url} · {entry.httpStatus ? 'HTTP ' + entry.httpStatus : 'No HTTP status'} · {formatTime(entry.sourceCheckedAt)}</small>
        </div>)}
        {next && <button type="button" disabled={busy} onClick={() => loadHistory(next)}>Older reviews</button>}
      </div>}
    </section>
  );
}
