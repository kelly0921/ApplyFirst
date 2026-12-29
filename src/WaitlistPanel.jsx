import React, { useEffect, useRef, useState } from 'react';
import { PUBLIC_WAITLIST_CONSENT_TEXT } from './waitlist-consent';
import './waitlist.css';

const years = ['High school','Freshman','Sophomore','Junior','Senior','Graduate student','Recent graduate','Other / not sure'];
const interests = ['Software Engineering','Product Management','Design','Quant / Finance','Access & Prep','Not sure yet'];
const label = value => value === 'Access & Prep' ? 'Fellowships, funding, and prep' : value;

export function Mailbox() {
  return <svg className="wl-ink" viewBox="0 0 420 235" stroke="#161a1d" strokeWidth="3.6" fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path strokeDasharray="5 8" strokeWidth="2.7" d="M6 62q44 55 76 10c24-35-32-41-22-10s62 22 92-14"/>
    <g className="wl-plane" fill="#4cd9ff">
      <path d="M117 27 201 9l-44 59-13-18-12 11 1-23Z"/>
      <path d="M132 61l7-21 62-31-57 41" fill="white"/>
    </g>
    <path d="M216 25l11-5m-8 17 14 2M109 43l-11 1"/>
    <path d="M70 218Q197 213 380 218M91 225h44m196-2 28 1"/>
    <path d="M235 137h29l-2 79h-26Z" fill="white"/>
    <path d="M235 159h28v22l-28 15Z" fill="#161a1d"/>
    <path d="M155 155V96Q157 57 201 56l98-2q46 1 46 46l-1 52Z" fill="#65dcfa"/>
    <path d="M151 154V99c1-56 89-62 90 1l-1 54Z" fill="white"/>
    <path d="M161 148v-46c0-52 70-53 70 0v46Z" fill="#161a1d"/>
    <path d="M243 145 344 144m-11-54q6 11 4 35M246 70h49" strokeWidth="2.2"/>
    <path d="M278 108V26l46 2-2 25-35 1v54Z" fill="white"/>
    <circle cx="283" cy="108" r="9" fill="white"/><circle cx="283" cy="108" r="2" fill="#161a1d"/>
    <path d="M107 179l43-30h88l-35 32-96 4Z" fill="#fff"/>
    <g transform="rotate(-10 170 136)">
      <path d="M116 108h109v62H115Z" fill="white"/>
      <path d="m116 109 55 39 54-40m-109 61 40-32m68 31-37-31"/>
      <circle cx="172" cy="145" r="10" fill="#55daf9"/>
      <path d="m168 145 3 3 6-7" strokeWidth="2.4"/>
    </g>
    <path d="M100 127 86 117m12 27-18 2m23 11-10 9m219 49q3-30 22-43-2 21-16 41 17-26 35-25-3 15-27 27m-17-1q-23-18-20-31 18 8 20 31Z"/>
    <path d="m156 216-7-15m15 14 5-22m3 22 9-10"/>
  </svg>;
}

function Choice({title, options, field, data, update}) {
  const placeholder = field === 'classYear' ? 'Select year' : 'Select interest';
  return <label>{title}
    <span className="wl-choice">
      <select required name={field} value={data[field]} onChange={e => update(field, e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select>
      <span aria-hidden="true">{label(data[field]) || placeholder}</span>
    </span>
  </label>;
}

// Keep resend credentials out of workspace sync and analytics.
const recoveryKey = 'applyfirst-pending-waitlist';
function pendingRequest() {
  try { return JSON.parse(localStorage.getItem(recoveryKey)); } catch { return null; }
}
function rememberPending(result) {
  try {
    if (result?.resendKey) {
      const { id, resendKey, confirmationRef } = result;
      localStorage.setItem(recoveryKey, JSON.stringify({ id, resendKey, confirmationRef }));
    } else localStorage.removeItem(recoveryKey);
  } catch { /* Email confirmation still works without local storage. */ }
}

const pendingStatus = 'Confirmation Email Sent';
const confirmedStatus = 'Email Confirmed';
const empty = { firstName: '', lastName: '', email: '', classYear: '', interest: '' };

function clearReturn() {
  const url = new URL(location.href);
  url.searchParams.delete('waitlist');
  url.searchParams.delete('waitlistRef');
  history.replaceState(history.state, '', url);
}

export default function WaitlistPanel({
  Verification, onSignIn, notificationMode, waitlistIntent: saved, captureEndpoint, onSave, onReset, confirmationState,
}) {
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const panel = useRef(null);
  const submitting = useRef(false);
  const matches = saved?.confirmationRef && saved.confirmationRef === new URLSearchParams(location.search).get('waitlistRef');
  const returned = confirmationState === 'confirmed';
  const invalid = confirmationState === 'invalid' || confirmationState === 'expired';
  const pending = saved?.captureStatus === pendingStatus && !returned;
  const confirmed = returned || saved?.captureStatus === confirmedStatus;
  const direct = saved?.captureStatus === 'Submitted to Waitlist Endpoint';
  const request = pending ? pendingRequest() : null;
  const canResend = Boolean(request?.resendKey && request.confirmationRef === saved?.confirmationRef && captureEndpoint);
  const hasResult = confirmed || pending || direct;
  const update = (field, value) => setDraft(previous => ({...previous, [field]:value}));

  useEffect(() => {
    // The server verifies the link. Only update the local display for this exact request.
    if (returned && matches && saved.captureStatus === pendingStatus) {
      rememberPending(null);
      onSave({ ...saved, captureStatus: confirmedStatus });
    }
  }, [returned, matches, saved, onSave]);

  function edit() {
    clearReturn();
    setDraft(pending ? {
      firstName:saved.firstName || '', lastName:saved.lastName || '', email:saved.email || '',
      classYear:saved.classYear || '', interest:saved.interest || '',
    } : empty);
    setResending(false);
    setResent(false);
    setError('');
    setToken('');
    rememberPending(null);
    onReset();
    requestAnimationFrame(() => panel.current?.querySelector('input[type=email]')?.focus());
  }

  async function submit(event) {
    event.preventDefault();
    if (!captureEndpoint || !token || submitting.current || (resending && !canResend)) return;
    const payload = resending ? { resend: { id:request.id, key:request.resendKey } } : {
      ...draft, firstName:draft.firstName.trim(), lastName:draft.lastName.trim(), email:draft.email.trim().toLowerCase(),
      preferenceSummary:draft.classYear + ' / ' + draft.interest, notificationMode,
      emailConsentAt:new Date().toISOString(), emailConsentText:PUBLIC_WAITLIST_CONSENT_TEXT,
    };
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(captureEndpoint, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({source:'applyfirst-waitlist', ...payload, turnstileToken:token}),
      });
      if (!response.ok) {
        const messages = {
          403: 'Verification failed. Complete the new check and try again.',
          409: 'This request changed. Check your latest email or start a new request.',
          429: 'Please wait a minute between confirmation emails.',
        };
        setError(messages[response.status] || 'We couldn’t submit your request. Please try again.');
        return;
      }
      const result = await response.json();
      if (result.ok !== true || !result.id || (resending && !result.confirmationRequired)) {
        throw new Error('Unexpected waitlist response');
      }
      clearReturn();
      rememberPending(result);
      onSave({
        ...(resending ? saved : payload), confirmationRef:result.confirmationRef,
        captureStatus: result.confirmationRequired ? pendingStatus : 'Submitted to Waitlist Endpoint',
      });
      setResent(resending);
      setResending(false);
      requestAnimationFrame(() => panel.current?.querySelector('h3')?.focus());
    } catch {
      setError('We couldn’t verify your submission. Check your inbox before trying again.');
    } finally {
      setToken('');
      setResetKey(n=>n+1);
      submitting.current = false;
      setBusy(false);
    }
  }

  const verify = captureEndpoint && (resending || draft.email.trim())
    ? <Verification action="waitlist" onTokenChange={setToken} resetKey={resetKey}/> : null;
  const disabled = busy || !captureEndpoint || !token;
  const warning = invalid && <p role="alert">
    {confirmationState === 'expired' ? 'This link expired.' : 'This link is invalid.'}{' '}
    {canResend && matches ? 'Request a new confirmation email below.' : 'Use your latest link or submit a new request.'}
  </p>;
  const signIn = <p>Already invited? <button type="button" className="wl-link" onClick={onSignIn}>Sign in</button></p>;

  return <section className="wl-preview wl-c wl-combined" id="waitlist" aria-label="ApplyFirst waitlist">
    <div className="wl-body" ref={panel}>
      <div className="wl-intro">
        <h2>{hasResult ? 'Get ahead of the next opening.' : 'Join the waitlist'}</h2>
        <p>{hasResult ? 'We’ll invite you when a beta spot opens.' : 'Confirm your email to join. We’ll invite you when a beta spot opens.'}</p>
        <Mailbox/>
      </div>
      {hasResult ? <div className="wl-form wl-result">
        <span className="wl-badge" aria-hidden="true">{pending ? '✉' : '✓'}</span>
        <h3 tabIndex={-1}>{pending ? 'Check your inbox' : 'You’re on the list!'}</h3>
        {warning}
        {pending ? <>
          <p>Open the confirmation link sent to <strong>{saved.email}</strong> within 48 hours to join the waitlist.</p>
          {resent && <p role="status">New confirmation email sent. Only the latest link works.</p>}
          {canResend && (resending ? <form onSubmit={submit} className="wl-resend">
            {verify}
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="wl-submit" disabled={disabled}>{busy ? 'Sending…' : 'Send new link'}</button>
          </form> : <button type="button" className="wl-link" onClick={()=>{setResent(false);setResending(true)}}>Resend email</button>)}
          <button type="button" disabled={busy} className="wl-link" onClick={edit}>{canResend ? 'Change email' : 'Edit and resubmit'}</button>
        </> : <>
          <p>We’ll email you when a spot opens. You can turn on opportunity alerts after you join.</p>
          {saved && (!returned || matches) && <strong>{[saved.classYear,label(saved.interest)].filter(Boolean).join(' · ')}</strong>}
          {signIn}
          <button type="button" className="wl-link" onClick={edit}>Use a different email</button>
        </>}
      </div> : <form className="wl-form" aria-label="Join the waitlist" onSubmit={submit}>
        {warning}
        <fieldset className="wl-fields" disabled={busy}>
          <div className="wl-row wl-names">
            <label>First name<input required autoComplete="given-name" pattern=".*\S.*" maxLength={80} placeholder="First name" value={draft.firstName} onChange={e=>update('firstName',e.target.value)}/></label>
            <label>Last name<input required autoComplete="family-name" pattern=".*\S.*" maxLength={80} placeholder="Last name" value={draft.lastName} onChange={e=>update('lastName',e.target.value)}/></label>
          </div>
          <label>Email address<input type="email" required autoComplete="email" maxLength={180} placeholder="you@example.com" value={draft.email} onChange={e=>update('email',e.target.value)}/></label>
          <div className="wl-row">
            <Choice title="Class year" options={years} field="classYear" data={draft} update={update}/>
            <Choice title="Primary interest" options={interests} field="interest" data={draft} update={update}/>
          </div>
        </fieldset>
        {verify}
        {error && <p role="alert">{error}</p>}
        <button className="wl-submit" type="submit" disabled={disabled}>
          {busy ? 'Joining…' : <>Join the waitlist <span aria-hidden="true">→</span></>}
        </button>
        {!captureEndpoint && <p>Waitlist signup is unavailable in this preview.</p>}
        <small>{PUBLIC_WAITLIST_CONSENT_TEXT} <a href="?view=privacy">Privacy &amp; Data Use</a></small>
        {signIn}
      </form>}
    </div>
  </section>;
}
