import React, { useEffect, useRef, useState } from 'react';
import { stages, pageChange, webPage } from './research';
import './research.css';

const primary = {
  candidate: ['verified', 'Mark verified', 'Confirm the evidence and choose medium or high confidence.'],
  verified: ['added', 'Mark as added', 'After publishing the program in the library, enter its ID here to record that step.'],
  added: ['monitored', 'Confirm monitoring', 'ApplyFirst will check that the library ID has an enabled official source.'],
  monitored: ['added', 'Return to added', 'Reopen this record for a monitoring check. The live schedule stays unchanged.'],
  rejected: ['candidate', 'Reopen candidate', 'Record why this program should be considered again.'],
};
const label = value => value?.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());

export function WorkflowFilters({ research, items, selected, select }) {
  const groups = research ? Object.keys(stages) : [...new Set(items.map(pageChange))];
  if (!items.length) return null;
  return (
    <div className="wf-filters" role="group" aria-label={research ? 'Research stages' : 'Page comparison'}>
      {groups.map((key, index) => (
        <button type="button" key={key} aria-pressed={selected === key} onClick={() => select(key === selected ? '' : key)}>
          {research && <small>{index === 4 ? '×' : '0' + (index + 1)}</small>}
          {research ? stages[key] : key}
          <strong>{items.filter(row => (research ? row.status : pageChange(row)) === key).length}</strong>
        </button>
      ))}
    </div>
  );
}

export function ReviewDrawer({ title, subtitle, children, busy, close, error }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="wf-drawer" aria-labelledby="wf-title" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
      <header>
        <div><small>{subtitle}</small><h2 id="wf-title">{title}</h2></div>
        <button type="button" aria-label="Close panel" disabled={busy} onClick={close}>×</button>
      </header>
      {error && <p role="alert" className="wf-warning">{error}</p>}
      {children}
    </dialog>
  );
}

function Page({ title, value }) {
  const page = webPage(value);
  return <section className="wf-page">
    <small>{title}</small>
    {page ? <><strong>{page.host}</strong><span>{page.href}</span>
      <a href={page.href} target="_blank" rel="noreferrer">Open {title.toLowerCase()} ↗</a></> : <p>No valid page recorded</p>}
  </section>;
}

export function ResearchDecision({ item, draft, update, events, transition, library, busy }) {
  const [next, action, hint] = primary[item.status];
  const previous = { verified: 'candidate', added: 'verified' }[item.status];
  const needsId = ['verified', 'added'].includes(item.status);
  const validId = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/.test(draft.programId.trim());
  const disabled = busy || !draft.reviewNote.trim();
  const canAdvance = (!needsId || validId) && (item.status !== 'candidate' || ['high','medium'].includes(draft.confidence));
  const facts = [
    ['Organization', item.organization], ['Opportunity', item.opportunityType], ['Evidence date', item.evidenceDate],
    ['Research source', label(item.source)], ['Confidence', label(item.confidence)], ['Classification', label(item.duplicateType)],
    ['Related program', item.duplicateProgramId], ['Class years', item.classYears?.join(', ')], ['Roles', item.roles?.join(', ')],
    ['Location', item.location], ['Format', item.format], ['Duration', item.duration], ['Applications', item.applicationStatus],
    ['Deadline', item.deadline], ['Library ID', item.programId],
  ];
  return (
    <div className="wf-body">
      <Page title="Official page" value={item.officialUrl} />
      <div><h3>Official evidence</h3><p>{item.evidenceNote}</p></div>
      <div><h3>Why it fits ApplyFirst</h3><p>{item.fitReason}</p></div>
      <dl className="wf-facts">{facts.filter(([, value]) => value).map(([name, value]) =>
        <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {item.reviewNote && <div><h3>Last review</h3><p>{item.reviewNote}</p></div>}
      {!!events.length && <details><summary>Recent history ({events.length})</summary>
        {events.map(event => <p key={event.id}><strong>{stages[event.toStatus]}</strong> · {new Date(event.createdAt).toLocaleDateString()}<br/>{event.note}</p>)}
      </details>}
      <section className="wf-controls">
        <div><h3>{action}</h3><p>{hint}</p></div>
        {item.status === 'candidate' && <label>Confidence
          <select value={draft.confidence} onChange={e => update('confidence', e.target.value)}>
            <option value="needs_review">Needs review</option><option value="medium">Medium</option><option value="high">High</option>
          </select></label>}
        {needsId && <label>Library program ID
          <input list="wf-library" placeholder="Search by program or ID" value={draft.programId} onChange={e => update('programId', e.target.value.toLowerCase())} />
          <datalist id="wf-library">{library.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}</datalist>
          {draft.programId && !validId && <small>Use lowercase letters, numbers and internal hyphens.</small>}
        </label>}
        <label>Review note (required)
          <textarea rows="3" maxLength={700} value={draft.reviewNote} onChange={e => update('reviewNote', e.target.value)} placeholder="What did you confirm or rule out?" />
        </label>
        <div className="wf-buttons">
          <button className="wf-primary" type="button" disabled={disabled || !canAdvance} onClick={() => transition(next)}>{busy ? 'Saving…' : action}</button>
          {previous && <button type="button" disabled={disabled} onClick={() => transition(previous)}>Return to {previous}</button>}
          {item.status === 'candidate' && <button type="button" disabled={disabled} onClick={() => transition('rejected')}>Reject lead</button>}
        </div>
      </section>
    </div>
  );
}

export function UrlDecision({ item, explore, busy, review, note, updateNote, snippet }) {
  const [checks, setChecks] = useState({});
  const change = pageChange(item);
  const questions = [
    'The organization owns or authorizes this page.',
    explore ? 'The posting is for US Summer 2027 Explore.' : 'The application cycle is current.',
    explore ? 'I checked class year and application requirements.' : 'The intended audience matches this program.',
  ];
  const canAccept = !['Invalid URL', 'Same URL'].includes(change) && questions.every((_, i) => checks[i]);
  return (
    <div className="wf-body">
      <div><h3>{item.title || 'Proposed page'}</h3>
        <p>{label(item.confidence || 'unknown')} confidence · {change}</p></div>
      <div className="wf-compare">
        <Page title="Current page" value={item.currentOfficialUrl} />
        <Page title="Proposed page" value={item.candidate_url} />
      </div>
      {change === 'Different host' && <p className="wf-warning">The host changed. Check the organization’s official site for a link to this new host.</p>}
      {item.reason && <div><h3>Why this page surfaced</h3><p>{item.reason}</p></div>}
      {(snippet || item.discovery_query) && <details><summary>Search evidence</summary>
        {item.discovery_query && <p>Search terms · {item.discovery_query}</p>}{snippet && <p>{snippet}</p>}</details>}
      <section className="wf-controls">
        <div><h3>Before approving</h3>
          <p>{explore ? 'ApplyFirst checks this posting separately. The overview stays monitored.'
            : 'Approval replaces the monitored URL and queues an immediate check.'}</p></div>
        {questions.map((text, i) => <label className="wf-check" key={text}>
          <input type="checkbox" checked={!!checks[i]} onChange={e => setChecks({ ...checks, [i]: e.target.checked })} />{text}
        </label>)}
        {!explore && <label>Review note (optional)
          <textarea rows="2" maxLength={500} value={note} onChange={e => updateNote(e.target.value)} placeholder="What supports your decision?" />
        </label>}
        <div className="wf-buttons">
          <button type="button" className="wf-primary" disabled={busy || !canAccept} onClick={() => review('accepted')}>
            {explore ? 'Verify Explore posting' : 'Replace URL and queue check'}
          </button>
          <button type="button" disabled={busy} onClick={() => review('rejected')}>Reject URL</button>
        </div>
      </section>
    </div>
  );
}
