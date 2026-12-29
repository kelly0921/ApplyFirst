import React, { useEffect, useRef, useState } from 'react';
import './welcome.css';

function Icon({ name }) {
  const paths = {
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8Q12 12.2 12 14M12 17h.01',
    bookmark: 'M6 3h12v18l-6-4-6 4z',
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

export function ProgramsGuide({ onFocus }) {
  const dialog = useRef(null);
  const close = () => dialog.current.close();
  return (
    <>
      <button type="button" className="program-guide-link" aria-haspopup="dialog"
        onClick={() => dialog.current.showModal()}>
        <Icon name="help" />Quick guide
      </button>
      <dialog ref={dialog} className="program-guide" aria-labelledby="guide-title"
        onClick={e => { if (e.target === dialog.current) close(); }}>
        <div>
          <header>
            <h2 id="guide-title">How ApplyFirst works</h2>
            <button type="button" aria-label="Close guide" onClick={close}>×</button>
          </header>
          <dl>
            <div><dt><Icon name="cap" />Find a fit</dt>
              <dd>For you uses your class year and interests from your preferences. Check each program’s requirements. All programs shows the full library.</dd></div>
            <div><dt><Icon name="bookmark" />Save for later</dt>
              <dd>Bookmark a program to find it in Saved. Adding or removing a bookmark leaves alerts unchanged.</dd></div>
            <div><dt><Icon name="bell" />Get alerts</dt>
              <dd>Follow a program without saving it. Turn on email and confirm eligibility when prompted. Check delivery status in Alerts.</dd></div>
            <div><dt><Icon name="check" />Track applications</dt>
              <dd>Apply on the official site. Then choose Mark applied to track your outcome in History.</dd></div>
          </dl>
          <footer>
            <button type="button" onClick={() => { close(); onFocus(); }}>Open Alerts</button>
            <button type="button" onClick={close}>Browse programs</button>
          </footer>
        </div>
      </dialog>
    </>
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
      aria-label={returning ? 'Email reminder' : 'Following'}>
      <div role="status">
        {!returning && <span><Icon name="check" /> Following</span>}
        <strong>You’re following {name}.</strong>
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
  mark, signup, paused, watchName, prefs, setAlertPrefs, options, timingLabels, firstName, lastName, email,
  setFirstName, setLastName, setEmail, disabled, busy, message, failed, onActivate, onSkip, onExit, onRetry, children,
}) {
  const [editing, setEditing] = useState(!firstName || !lastName || !email);
  const choices = { prefs, setAlertPrefs };
  const greeting = signup?.firstName?.trim();
  return (
    <section className="welcome-card" aria-labelledby="welcome-title">
      <header className="welcome-top">
        <div className="welcome-brand">{mark}ApplyFirst</div>
        <button type="button" onClick={onExit} disabled={busy}>Sign out</button>
      </header>
      <form className="welcome-form" onSubmit={event => {
        event.preventDefault();
        if (!disabled && !busy) onActivate();
      }}>
        <h1 id="welcome-title">{watchName ? 'You’re following this program' : greeting ? 'Welcome, ' + greeting + '!' : 'Welcome to ApplyFirst'}</h1>
        <p>{watchName
          ? <>Get eligible updates about <strong>{watchName}</strong> and other programs you follow.</>
          : 'Choose what you’d like to hear about. We check official program pages for openings that match your interests.'}</p>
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
        {paused && <p className="welcome-pause" role="status">Email delivery is paused. You can subscribe now and receive eligible updates when delivery resumes.</p>}
        <p className="welcome-consent">By activating, you agree to email recommendations and alerts for programs you follow, including those outside your interests. Unsubscribe anytime.</p>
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
        <p className="welcome-later">You can change these settings anytime in Alerts.</p>
      </form>
    </section>
  );
}

export function WelcomeComplete({ email, timing, onExplore, onExit, paused }) {
  return <section className="welcome-done">
    <div role="status">
      <span><Icon name="check" /></span>
      <h1>{paused ? 'You’re subscribed.' : 'Your email alerts are on.'}</h1>
      <p>{paused ? 'Delivery is paused. When it resumes, eligible updates will go to ' : 'We’ll send matching updates to '}<strong>{email}</strong>.</p>
      <p>{timing} · Change anytime in Alerts</p>
    </div>
    <button className="welcome-action" onClick={onExplore}>Explore programs <Icon name="arrow" /></button>
    <button className="welcome-exit" type="button" onClick={onExit}>Sign out</button>
  </section>;
}
