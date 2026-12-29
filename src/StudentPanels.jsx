import { usableDeadline } from './application-deadlines';
import React, { useEffect, useRef, useState } from 'react';
import { filterOptions } from './opportunities';
import { timingDescription } from './notification-status';
import './student-panels.css';

function Icon({ name }) {
  const paths = {
    bell: 'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4',
    edit: 'M13 6H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-7M17 3l4 4-9 9-5 1 1-5z',
    arrow: 'm9 6 6 6-6 6', back: 'M20 12H4m7 7-7-7 7-7',
    close: 'm6 6 12 12M18 6 6 18',
  };
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function deliveryStatus({ email, checking, preview, watches }) {
  const paused = email?.opportunityEmailPaused;
  const active = email?.active;
  const heading = preview ? 'Local preview' : checking ? 'Checking your email settings…'
    : !email ? 'Email status unavailable' : paused ? 'Opportunity emails paused'
    : active ? 'Email alerts on' : 'Email alerts off';
  const message = preview ? 'Explore matches and edit preferences here. Email is disabled in this preview.'
    : checking ? 'Your saved preferences will appear shortly.'
    : !email ? 'Check again before changing your subscription.'
    : paused ? (active ? 'You’re subscribed. ' : 'You’re not subscribed. ') +
      'Programs are still monitored. No opportunity emails will go out until delivery resumes.'
    : active ? 'You’re subscribed to ' + timingDescription(email.sendTiming) + '. Eligibility and verification still apply.'
    : watches ? 'Turn on email to receive eligible updates for programs you follow.'
    : 'Turn on email for matching recommendations and programs you follow.';
  const state = preview || checking || !email ? 'unknown' : paused ? 'paused' : active ? 'on' : 'off';
  return { heading, message, state };
}

export function EmailBell({ onManage, ...props }) {
  const panel = useRef(null);
  const { heading, message, state } = deliveryStatus(props);
  return (
    <>
      <button className="email-bell" type="button" popoverTarget="email-summary"
        data-state={state} title={heading} aria-label={'Email notifications. ' + heading}>
        <Icon name="bell" />
      </button>
      <div id="email-summary" ref={panel} popover="auto" aria-label="Email notification status">
        <strong>{heading}</strong>
        <p>{message}</p>
        <button type="button" onClick={() => { panel.current.hidePopover(); onManage(); }}>
          Manage alerts
        </button>
      </div>
    </>
  );
}

function DeliverySummary({ email, checking, preview, onRetry, edit, watches, needsSetup, allowEdit }) {
  const { heading, message } = deliveryStatus({ email, checking, preview, watches });
  const paused = email?.opportunityEmailPaused;
  const active = email?.active;
  return (
    <div className={'fc-notice' + (paused || (!preview && !checking && !email) ? ' caution' : '')}>
      <span className="fc-bell"><Icon name="bell" /></span>
      <div role="status"><strong>{heading}</strong><p>{message}</p></div>
      {!preview && !checking && !email && <button type="button" onClick={onRetry}>Check again</button>}
      {allowEdit && !checking && !preview && email && !paused && !active && (
        <button type="button" className="fc-primary" onClick={edit}>
          {needsSetup ? 'Set up alerts' : 'Set up email alerts'}
        </button>
      )}
    </div>
  );
}

export function FocusEditor({ initial, timingLabels, close, renderSetup }) {
  const ref = useRef(null);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function dismiss() {
    if (!busy) close();
  }
  return (
    <dialog className="student-sheet fc-editor" ref={ref} aria-labelledby="fc-editor-title"
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
      <div className="fc-editor-inner">
        <div className="fc-editor-title">
          <h2 id="fc-editor-title">Edit preferences</h2>
          <button type="button" aria-label="Close preferences" disabled={busy} onClick={dismiss}><Icon name="close" /></button>
        </div>
        <div className="fc-editor-body">
          <p>Changes affect recommendations. Programs you follow stay on your list.</p>
          <fieldset disabled={busy}>
            {[
              ['classYear','Class year',filterOptions.classYears],
              ['roleTrack','Career interest',filterOptions.roleTracks],
              ['sendTiming','Alert timing',Object.keys(timingLabels)],
            ].map(([key,label,options]) => (
              <label key={key}>{label}
                <select value={draft[key] || ''} onChange={event => setDraft({ ...draft, [key]:event.target.value })}>
                  <option value="">Choose {label.toLowerCase()}</option>
                  {options.map(option => <option key={option} value={option}>{timingLabels[option] || option}</option>)}
                </select>
              </label>
            ))}
          </fieldset>
          {renderSetup(draft, setBusy)}
          <button type="button" className="fc-cancel" disabled={busy} onClick={dismiss}>Cancel</button>
        </div>
      </div>
    </dialog>
  );
}

export function AlertsCenter({ prefs, timingLabels, email, checking, onRetry, preview, automatic, watches,
  onProgram, onBrowse, edit, allowEdit }) {
  const [limit, setLimit] = useState(6);
  const complete = Boolean(prefs.classYear && prefs.roleTrack && prefs.sendTiming);
  const confirmations = watches.filter(item => item.notice.action === 'confirm').length;
  const covered = watches.filter(item => item.notice.covered).length;
  const unknown = automatic == null;
  return (
    <section className="focus-center" aria-label="Alert settings">
      <div className="fc-title">
        <h1>Alerts</h1>
        <button type="button" disabled={!allowEdit} onClick={edit} aria-haspopup="dialog"><Icon name="edit" />Edit preferences</button>
      </div>
      <DeliverySummary {...{ email, checking, preview, onRetry, edit, allowEdit }} needsSetup={!complete} watches={watches.length} />
      <dl className="fc-summary">
        {['Class year','Career interest','Alert timing'].map((label,i) =>
          <div key={label}><dt>{label}</dt><dd>{[prefs.classYear,prefs.roleTrack,timingLabels[prefs.sendTiming]][i] || 'Not set'}</dd></div>)}
      </dl>
      <section className="fc-coverage" aria-labelledby="coverage-title">
        <h2 id="coverage-title">Notification coverage</h2>
        <dl>
          <div><dt>Automatic matches</dt><dd>{automatic ?? '—'}</dd></div>
          <div><dt>Programs followed</dt><dd>{watches.length}</dd></div>
        </dl>
        <p>{checking ? 'Checking your coverage…' : unknown ? 'Automatic coverage is unavailable right now.'
          : !email.active ? 'Your preferences are saved separately from your email subscription.'
          : 'Automatic matches exclude programs you follow.' +
            (watches.length ? ' Alerts configured for ' + covered + ' of ' + watches.length + ' programs.' : '')}</p>
      </section>
      <section className="fc-programs" aria-labelledby="watch-title">
        <h2 id="watch-title">Following</h2>
        {!!watches.length && <p>{confirmations
          ? confirmations + (confirmations === 1 ? ' program needs' : ' programs need') + ' eligibility confirmation. Select a program to review its requirements.'
          : 'You follow these programs even if your interests change.'}</p>}
        {watches.slice(0,limit).map(item => (
          <button key={item.id} className="fc-program" type="button" onClick={() => onProgram(item.id)}>
            <span><strong>{item.name}</strong><small>{item.organization}</small>
              {['open','deadlineSoon'].includes(item.status) && usableDeadline(item.deadline,item.id) &&
                <small className="focus-due">Apply by {usableDeadline(item.deadline,item.id)}</small>}</span>
            <span className="fc-label" data-action={item.notice.action} data-ready={item.notice.covered && !email?.opportunityEmailPaused}>{preview ? 'Following' : item.notice.label}</span>
            <Icon name="arrow" />
          </button>
        ))}
        {!watches.length && <div className="fc-empty">
          <span>Choose Get alerts on a program to follow it here.</span>
          <button type="button" onClick={onBrowse}>Browse programs</button>
        </div>}
        {watches.length > limit && <button className="fc-more" type="button" onClick={() => setLimit(watches.length)}>
          Show all {watches.length} programs</button>}
      </section>
    </section>
  );
}

export function useMobileDetails(selectedId, active) {
  const [media] = useState(() => window.matchMedia('(max-width: 980px)'));
  const [mobile, setMobile] = useState(media.matches);
  const [detailId, setDetailId] = useState(() => media.matches && active ? selectedId : '');
  const returnPoint = useRef(null);
  const open = mobile && active && Boolean(detailId);

  function show(id) {
    if (!media.matches) return;
    returnPoint.current = { y:window.scrollY, element:document.activeElement };
    if (!window.history.state?.programSheet) {
      window.history.pushState({ ...window.history.state, programSheet:true }, '');
    }
    setDetailId(id);
  }

  function back() {
    if (window.history.state?.programSheet) window.history.back();
    else setDetailId('');
  }

  useEffect(() => {
    const resize = () => setMobile(media.matches);
    const pop = event => {
      if (!event.state?.programSheet) {
        setDetailId('');
        const point = returnPoint.current;
        returnPoint.current = null;
        if (point) requestAnimationFrame(() => {
          point.element?.focus({ preventScroll:true });
          window.scrollTo({ top:point.y, behavior:'instant' });
        });
      }
    };
    media.addEventListener('change', resize);
    window.addEventListener('popstate', pop);
    return () => {
      media.removeEventListener('change', resize);
      window.removeEventListener('popstate', pop);
    };
  }, [media]);

  useEffect(() => {
    if (detailId && !open) {
      returnPoint.current = null;
      setDetailId('');
      if (window.history.state?.programSheet) window.history.back();
    }
  }, [detailId, open]);
  return { mobile, open, detailId, show, back };
}

export function ProgramPane({ mobile, open, onBack, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!mobile || !open) return;
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, [mobile, open]);
  if (!mobile) return <aside className="opportunity-detail-column" aria-label="Selected program details">{children}</aside>;
  if (!open) return null;
  return (
    <dialog ref={ref} className="student-sheet mobile-program" aria-label="Selected program details"
      onCancel={event => { event.preventDefault(); onBack(); }}>
      <div className="mobile-detail-bar">
        <button type="button" onClick={onBack}><Icon name="back" />Back to programs</button>
      </div>
      <div className="mobile-detail-scroll">{children}</div>
    </dialog>
  );
}
