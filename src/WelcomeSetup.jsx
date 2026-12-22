import React, { useEffect, useRef, useState } from 'react';
import './welcome.css';

function Icon({ name }) {
  const paths = {
    bell: 'M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4z M10 21q2 2 4 0',
    check: 'M5 12l4 4L19 6',
    mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
    down: 'M6 9l6 6 6-6',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    cap: 'M2 9l10-5 10 5-10 5z M6 11v5q6 5 12 0v-5 M22 9v7',
    case: 'M3 7h18v13H3z M9 7V4h6v3 M3 11q9 5 18 0 M12 12v3',
    calendar: 'M4 5h16v16H4z M8 3v4m8-4v4 M4 10h16 M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function Flight() {
  return (
    <svg className="welcome-flight" viewBox="0 0 380 210" aria-hidden="true">
      <defs>
        <linearGradient id="wf-wing" x2="1" y2="1">
          <stop stopColor="#6be3e2"/><stop offset="1" stopColor="#0796b4"/>
        </linearGradient>
        <linearGradient id="wf-front" x2=".65" y2="1">
          <stop stopColor="#26bdd0"/><stop offset="1" stopColor="#087d99"/>
        </linearGradient>
      </defs>
      <circle cx="246" cy="98" r="88" fill="#fff" opacity=".56"/>
      <circle cx="246" cy="98" r="103" stroke="#9ed7df" strokeDasharray="2 7" fill="none"/>
      <path fill="#fff" d="M16 88q0-14 16-14 5-34 39-24 13 4 17 20 24-2 26 18zM271 174q0-12 15-14 4-25 27-21 13 2 17 15 23-4 26 20z"/>
      <path d="M-4 156C37 204 140 183 128 137S52 141 102 164Q149 185 210 123" fill="none" stroke="#319eb0" strokeWidth="2.4" strokeDasharray="5 7" strokeLinecap="round"/>
      <g className="welcome-plane">
        <path d="M131 79L313 28 206 101Z" fill="url(#wf-wing)"/>
        <path d="M206 101L313 28 211 145Z" fill="#0d506b"/>
        <path d="M211 145L224 111 249 123Z" fill="#086d84"/>
        <path d="M224 111L313 28 274 137Z" fill="url(#wf-front)"/>
        <path d="M131 79L313 28 224 111 211 145 206 101Z" fill="none" stroke="#086982" strokeLinejoin="round" strokeWidth="1.5"/>
        <path d="M206 101L313 28" stroke="#fff" strokeWidth="1.6"/>
      </g>
      <path fill="#ffa75e" d="M148 21l3 10 10 3-10 3-3 10-3-10-10-3 10-3zM326 84l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>
      <path fill="#359fb5" d="M185 158l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>
      <circle fill="#ffa75e" cx="57" cy="129" r="4"/>
    </svg>
  );
}

function Choice({ name, label, icon, options, labels, prefs, setAlertPrefs }) {
  return (
    <label className="welcome-choice">
      {label}
      <span>
        <Icon name={icon} />
        <select required value={prefs[name]} onChange={event => {
          const value = event.target.value;
          setAlertPrefs(previous => ({ ...previous, [name]: value }));
        }}>
          <option value="" disabled>Choose {label.toLowerCase()}</option>
          {options.map(value => <option key={value} value={value}>{labels?.[value] || value}</option>)}
        </select>
        <Icon name="down" />
      </span>
    </label>
  );
}

export function WatchEmailPrompt({ name, returning = false, onReview, onDismiss, trackSetup }) {
  const [flow] = useState(() => ({ path: returning ? 'returning' : 'watch', id: crypto.randomUUID() }));
  const element = useRef(null);
  const seen = useRef(false);
  const markSeen = () => {
    if (seen.current) return;
    seen.current = true;
    trackSetup(flow, 'prompt_viewed');
  };
  useEffect(() => {
    if (seen.current || !window.IntersectionObserver) return;
    let visible = false;
    const check = () => {
      if (visible && !document.hidden) markSeen();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      check();
    }, { threshold: 0.5 });
    observer.observe(element.current);
    document.addEventListener('visibilitychange', check);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  const respond = (event, action) => {
    markSeen();
    trackSetup(flow, event);
    action(name, flow);
  };
  return (
    <section ref={element} className={returning ? 'watch-email-prompt watch-reminder' : 'watch-email-prompt'}
      aria-label={returning ? 'Watch email reminder' : 'Watch saved'}>
      <div role="status">
        {!returning && <span><Icon name="check" /> Watch saved</span>}
        <strong>You’re watching {name}.</strong>
        <p>{returning ? 'Email alerts are off. Turn them on to hear when applications open.'
          : 'Email is off. Turn it on to hear about future openings, even when you’re away from ApplyFirst.'}</p>
      </div>
      <footer>
        <button type="button" onClick={() => respond('setup_reviewed', onReview)}><Icon name="bell" />Set up email alerts</button>
        <button type="button" onClick={() => respond('setup_dismissed', onDismiss)}>{returning ? 'Don’t show again' : 'Maybe later'}</button>
      </footer>
    </section>
  );
}

export function WelcomeSetup({
  mark, signup, watchName, prefs, setAlertPrefs, options, timingLabels, firstName, lastName, email,
  setFirstName, setLastName, setEmail, disabled, busy, message, failed, onActivate, onSkip, onExit, onRetry, children,
}) {
  const [editing, setEditing] = useState(!firstName || !lastName || !email);
  const choices = { prefs, setAlertPrefs };
  const greeting = signup?.firstName?.trim();
  return (
    <section className="welcome-card" aria-labelledby="welcome-title">
      <div className="welcome-intro">
        <div className="welcome-brand">{mark}ApplyFirst</div>
        <Flight />
        <h1 id="welcome-title">{watchName ? <>Your Watch is <span>saved.</span></>
          : <>Know when applications <span>open.</span></>}</h1>
        <p>{watchName
          ? <>You’re watching <strong>{watchName}</strong>. Activate email for future updates that match your eligibility and timing.</>
          : 'We check official program pages so you don’t have to. Get an email when a matching opportunity opens.'}</p>
        <ul>
          <li><Icon name="check" />Programs that fit your class year and interests</li>
          <li><Icon name="check" />Updates for programs you Watch</li>
          {prefs.sendTiming === 'prepOpenDeadline' && <li><Icon name="check" />Early preparation reminders</li>}
          {['openAndDeadline', 'prepOpenDeadline'].includes(prefs.sendTiming) && <li><Icon name="check" />Reminders before verified deadlines</li>}
        </ul>
      </div>
      <form className="welcome-form" onSubmit={event => {
        event.preventDefault();
        if (!disabled && !busy) onActivate();
      }}>
        <h2>{watchName ? 'Review your email alerts' : greeting ? `Welcome, ${greeting}!` : 'Set up your alerts'}</h2>
        <p>{signup ? 'Check your details below, then activate your alerts.' : 'Choose your preferences. You can change them anytime in My Focus.'}</p>
        <fieldset disabled={busy}>
          {editing ? (
            <div className="welcome-contact-fields">
              <label>First name<input required autoComplete="given-name" maxLength={80} value={firstName} onChange={e => setFirstName(e.target.value)} /></label>
              <label>Last name<input required autoComplete="family-name" maxLength={80} value={lastName} onChange={e => setLastName(e.target.value)} /></label>
              <label>Email address<input required type="email" autoComplete="email" maxLength={180} value={email} onChange={e => setEmail(e.target.value)} /></label>
            </div>
          ) : (
            <div className="welcome-contact">
              <Icon name="mail" />
              <div><strong>{firstName} {lastName}</strong><span>{email}</span></div>
              <button type="button" onClick={() => setEditing(true)} aria-label="Edit name and email">Edit</button>
            </div>
          )}
          <Choice {...choices} name="classYear" icon="cap" label="Class year" options={options.classYears} />
          <Choice {...choices} name="roleTrack" icon="case" label="Career interest" options={options.roleTracks} />
          <Choice {...choices} name="sendTiming" icon="calendar" label="Alert timing" options={Object.keys(timingLabels)} labels={timingLabels} />
        </fieldset>
        <p className="welcome-consent">By activating, you agree to email recommendations and alerts for programs you Watch, even outside your interests. Unsubscribe anytime.</p>
        {children}
        {onRetry ? <p role="alert">We couldn’t check your settings. <button type="button" onClick={onRetry}>Try again</button></p>
          : failed ? <p role="alert">Alerts weren’t activated. Please try again.</p>
          : message && !busy ? <p role="status">{message}</p> : null}
        <button className="welcome-action" disabled={disabled} type="submit">
          <Icon name="bell" />{busy ? 'Activating…' : 'Activate email alerts'}
        </button>
        <button type="button" className="welcome-skip" disabled={busy} onClick={onSkip}>
          {watchName ? 'Back to programs without email' : 'Browse without email alerts'}
        </button>
        <p className="welcome-later">You can turn on email later in My Focus.</p>
      </form>
      <button className="welcome-exit" type="button" onClick={onExit} disabled={busy}>Sign out</button>
    </section>
  );
}

export function WelcomeComplete({ email, timing, onExplore, onExit }) {
  return <section className="welcome-done">
    <div role="status">
      <span><Icon name="check" /></span>
      <h1>Your email alerts are on.</h1>
      <p>We’ll send matching updates to <strong>{email}</strong>.</p>
      <p>{timing} · Change anytime in My Focus</p>
    </div>
    <button className="welcome-action" onClick={onExplore}>Explore programs <Icon name="arrow" /></button>
    <button className="welcome-exit" type="button" onClick={onExit}>Sign out</button>
  </section>;
}
