import React, { useEffect, useRef, useState } from 'react';
import { filterOptions, statusLabels } from './opportunities';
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

function DeliverySummary({ email, checking, preview, onRetry, edit, watches, needsSetup, allowEdit }) {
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
    : watches ? 'Your Watches are saved. Turn on email to receive eligible updates.'
    : 'Turn on email for matching recommendations and programs you watch.';
  return (
    <div className={'fc-notice' + (paused || (!preview && !checking && !email) ? ' caution' : '')}>
      <span className="fc-bell"><Icon name="bell" /></span>
      <div role="status"><strong>{heading}</strong><p>{message}</p></div>
      {!preview && !checking && !email && <button type="button" onClick={onRetry}>Check again</button>}
      {allowEdit && !checking && !preview && email && !paused && !active && (
        <button type="button" className="fc-primary" onClick={edit}>
          {needsSetup ? 'Set up My Focus' : 'Set up email alerts'}
        </button>
      )}
    </div>
  );
}

function FocusEditor({ initial, timingLabels, close, renderSetup }) {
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
          <p>Changes affect recommendations. Programs you watch stay on your list.</p>
          <fieldset disabled={busy}>
            {[
              ['classYear','Class year',filterOptions.classYears],
              ['roleTrack','Role interest',filterOptions.roleTracks],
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

export function FocusCenter({ prefs, timingLabels, email, checking, onRetry, preview, matches, watches,
  onProgram, onBrowse, onSavePrefs, renderSetup, allowEdit }) {
  const [editing, setEditing] = useState(false);
  const [watching, setWatching] = useState(false);
  const [limit, setLimit] = useState(6);
  const complete = Boolean(prefs.classYear && prefs.roleTrack && prefs.sendTiming);
  const visible = complete ? matches : [];
  const list = watching ? watches : visible;
  const edit = () => setEditing(true);
  return (
    <section className="focus-center" aria-label="My Focus">
      <div className="fc-title">
        <h1>My Focus</h1>
        <button type="button" disabled={!allowEdit} onClick={edit} aria-haspopup="dialog"><Icon name="edit" />Edit preferences</button>
      </div>
      <DeliverySummary {...{ email, checking, preview, onRetry, edit, allowEdit }} needsSetup={!complete} watches={watches.length} />
      <dl className="fc-summary">
        {['Class year','Role interest','Alert timing'].map((label,i) =>
          <div key={label}><dt>{label}</dt><dd>{[prefs.classYear,prefs.roleTrack,timingLabels[prefs.sendTiming]][i] || 'Not set'}</dd></div>)}
      </dl>
      <section className="fc-programs" aria-label="Your programs">
        <div className="fc-switch" role="group" aria-label="Program lists">
          {['For you','Watching'].map((title,i) => (
            <button key={title} type="button" aria-pressed={watching === Boolean(i)}
              onClick={() => { setWatching(Boolean(i)); setLimit(6); }}>
              {title}<span>{i ? watches.length : visible.length}</span>
            </button>
          ))}
        </div>
        <p>{watching ? 'You chose to follow these programs, even when your interests change.'
          : 'Matches based on your preferences. Programs you watch are listed separately.'}</p>
        {list.slice(0,limit).map(item => (
          <button key={item.id} className="fc-program" type="button" onClick={() => onProgram(item.id)}>
            <span><strong>{item.name}</strong><small>{item.organization}</small></span>
            <span className={'fc-label ' + (watching ? '' : item.status)}>
              {watching ? (preview ? 'Watching' : item.notice.label) : statusLabels[item.status]}
            </span>
            <Icon name="arrow" />
          </button>
        ))}
        {!list.length && <div className="fc-empty">
          <strong>{watching ? 'No programs watched yet' : complete ? 'No additional matches yet' : 'Choose your interests to see matches'}</strong>
          {watching || complete ? <button type="button" onClick={onBrowse}>Browse programs</button>
            : <button type="button" disabled={!allowEdit} onClick={edit}>Choose preferences</button>}
        </div>}
        {list.length > limit && <button className="fc-more" type="button" onClick={() => setLimit(list.length)}>
          Show all {list.length} {watching ? 'programs' : 'matches'}</button>}
      </section>
      {editing && allowEdit && <FocusEditor initial={prefs} timingLabels={timingLabels}
        close={() => setEditing(false)} renderSetup={(draft, setBusy) => renderSetup(draft, setBusy, setup => {
          onSavePrefs(draft, setup);
          setEditing(false);
          setLimit(6);
        })} />}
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
