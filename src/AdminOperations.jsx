import NotificationHistory from './NotificationHistory';
import React, { useState } from 'react';
import { activityMatches, parseProgramIds, searchLimits } from './admin-operations';
import './admin-operations.css';

const categories = [
  ['all', 'All events'], ['attention', 'Needs review'], ['source', 'Sources'],
  ['alert', 'Alerts'], ['url', 'URL decisions'], ['search', 'Searches'],
];

export function Activity({ loadHistory, events, errors, formatTime, operation }) {
  const [filter, setFilter] = useState('all');
  const [term, setTerm] = useState('');
  const [limit, setLimit] = useState(10);
  const summary = errors?.summary;
  const diagnostics = filter === 'errors';
  const matched = diagnostics ? (errors?.recent ?? []).filter(item =>
    [operation(item.operation), item.codeLabel, item.message, item.programId, item.view, item.httpStatus]
      .join(' ').toLowerCase().includes(term.trim().toLowerCase())) : activityMatches(events, filter, term);
  const choose = key => { setFilter(key); setTerm(''); setLimit(10); };
  const available = errors && !errors.unavailable;
  const counts = [
    ['all', 'Recent events', events.length, 'Loaded history'],
    ['attention', 'Needs review', events.filter(e => e.needsAttention).length, 'Flagged events'],
    ['errors', 'App errors', available ? summary?.occurrences7Days : null, 'Last 7 days'],
    ['errors', 'Workspaces affected', available ? summary?.affectedWorkspaces7Days : null, 'Last 7 days'],
  ];
  return <section className="maintainer-panel ops" aria-label="Activity">
    <div><h2>Activity</h2><p>Trace program decisions, alert attempts and student app errors.</p></div>
    <div className="ops-counts">
      {counts.map(([key, title, count, caption]) =>
        <button type="button" key={title} onClick={() => choose(key)} className={key === 'attention' && count ? 'flag' : ''}>
          {title}<strong>{count ?? '—'}</strong><small>{caption}</small>
        </button>)}
    </div>
    <NotificationHistory loadHistory={loadHistory} formatTime={formatTime} />
    {!available && <p role="alert">App error reporting is unavailable. {errors?.error}</p>}
    <div className="ops-nav">
      {[...categories, ['errors', 'App errors']].map(([key, title]) =>
        <button type="button" key={key} aria-pressed={filter === key} onClick={() => choose(key)}>{title}</button>)}
    </div>
    <div className="ops-search">
      <div><h3>{diagnostics ? 'Student app errors' : 'Event timeline'}</h3>
        <p role="status">{matched.length} {diagnostics ? 'error reports' : 'events'}
          {diagnostics && available && ' · ' + (summary?.occurrences30Days ?? '—') + ' occurrences in 30 days'}</p>
      </div>
      <input type="search" aria-label="Search activity" placeholder={diagnostics ? 'Search reports or HTTP codes' : 'Search programs, actions or status'}
        value={term} onChange={e => { setTerm(e.target.value); setLimit(10); }} />
    </div>
    {diagnostics && <p>Reports group repeated errors. Diagnostics are sanitized before display.</p>}
    <div className="ops-feed">
      {matched.slice(0, limit).map(row => {
        const date = diagnostics ? row.lastSeenAt : row.timestamp;
        const tags = diagnostics ? [row.codeLabel, row.httpStatus && 'HTTP ' + row.httpStatus, row.view, row.programId,
          (row.occurrenceCount ?? 1) + '×'] : row.meta;
        return <article key={row.id} className={diagnostics || row.needsAttention ? 'flag' : row.tone === 'success' ? 'success' : ''}>
          <div className="ops-kind">{diagnostics ? 'App error' : row.type}</div>
          <div><h4>{diagnostics ? operation(row.operation) : row.title}</h4>
            <p>{diagnostics ? row.message || 'No diagnostic message available.' : row.description}</p>
            <div className="ops-tags">{row.needsAttention && <b>Needs review</b>}
              {tags.filter(tag => tag && !(row.needsAttention && /^(needs|manual) review$/i.test(tag)))
                .map((tag, i) => <span key={i}>{tag}</span>)}</div>
            {diagnostics && (row.stack || row.componentStack || row.fingerprint || row.errorName) &&
              <details><summary>Technical details</summary>{row.errorName}
                {row.stack && <pre>{row.stack}</pre>}{row.componentStack && <pre>{row.componentStack}</pre>}
                {row.fingerprint && <small>Fingerprint · {String(row.fingerprint).slice(0,12)}</small>}</details>}
          </div>
          <time dateTime={date}>{formatTime(date)}</time>
        </article>;
      })}
      {!matched.length && (!diagnostics || available) && <p>{term ? 'No matches. Try another search.' : 'No records in this view.'}</p>}
    </div>
    {matched.length > limit && <button type="button" onClick={() => setLimit(limit + 10)}>Show {Math.min(10, matched.length - limit)} more</button>}
  </section>;
}

function ProgramPicker({ programs, value, update, query, setQuery }) {
  const ids = parseProgramIds(value);
  const options = [...programs].filter(([id, name]) => !ids.includes(id) &&
    (id + ' ' + name).toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6);
  return <div className="ops-picker">
    <label>Find a monitored program
      <input type="search" placeholder="Search by name or ID" value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    {query.trim() && <div className="ops-options">
      {options.map(([id, name]) => <button type="button" key={id} onClick={() => { update([...ids, id].join(', ')); setQuery(''); }}>
        {name} <small>{id}</small></button>)}
      {!options.length && <p>No other matches. You can enter program IDs below.</p>}
    </div>}
    {!!ids.length && <div className="ops-nav">{ids.map(id => <button type="button" key={id} aria-label={'Remove ' + id}
      onClick={() => update(ids.filter(item => item !== id).join(', '))}>{programs.get(id) || id} ×</button>)}</div>}
    <details><summary>Enter program IDs manually</summary>
      <label>Separate IDs with commas or line breaks
        <textarea rows="2" value={value} onChange={e => update(e.target.value)} /></label>
    </details>
  </div>;
}

export function AdminTools({ queue, disabled, discoveryPaused, source, search, changeSource, changeSearch, check, discover, clearMessages, SourceResult, SearchResult }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('source');
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState('');
  const discovery = mode === 'search';
  const draft = discovery ? search : source;
  const programs = new Map((queue?.groups ?? []).flatMap(group => group.items ?? []).map(item => [item.programId, item.programName]));
  const ids = parseProgramIds(draft.programIds);
  const limits = searchLimits(search);
  const valid = !query.trim() && (discovery ? !discoveryPaused && limits.valid : ids.length > 0);
  const reset = () => { setResult(null); clearMessages(); };
  const update = (key, value) => { reset(); (discovery ? changeSearch : changeSource)(key, value); };
  const run = async save => {
    if (!valid || disabled || pending) return;
    if (save && (!result?.preview || !window.confirm('Run this search again and save candidates for review? Results may change. Monitored URLs will stay unchanged.'))) return;
    setPending(save ? 'Saving…' : 'Running preview…');
    setResult(null);
    try {
      const payload = discovery ? await discover(!save) : await check();
      if (payload && !payload.previewError) setResult({ payload, preview: !save, key: JSON.stringify(draft) });
    } finally { setPending(''); }
  };
  const current = result && result.key === JSON.stringify(draft);
  return <section className="maintainer-panel ops" aria-label="Manual tools">
    <div><h2>Tools</h2><p>Check a monitored page or look for a new official URL. Neither tool sends email.</p></div>
    <fieldset disabled={disabled || !!pending}>
      <div className="ops-modes">
        {[['source', 'Check sources', 'Test the pages already on file.'], ['search', 'Find updated URLs', 'Search for replacement pages.']].map(([id, name, hint]) =>
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => { if (mode !== id) { reset(); setQuery(''); setMode(id); } }}>
            <strong>{name}</strong><small>{hint}</small></button>)}
      </div>
      <div className="ops-work">
        <div>
          <ProgramPicker key={mode} programs={programs} value={draft.programIds} update={value => update('programIds', value)}
            query={query} setQuery={value => { reset(); setQuery(value); }} />
          {discovery && <div className="ops-limits">
            {[[ 'limit', 'Programs', 20 ], ['maxQueriesPerProgram', 'Queries per program', 8], ['maxResultsPerQuery', 'Results per query', 10]].map(([key, title, max]) =>
              <label key={key}>{title}<input type="number" min="1" max={max} disabled={key === 'limit' && !!ids.length}
                value={key === 'limit' && ids.length ? ids.length : draft[key]} onChange={e => update(key, e.target.value)} /></label>)}
            {!ids.length && <label><input type="checkbox" checked={search.force} onChange={e => update('force', e.target.checked)} /> Include programs outside the normal search schedule</label>}
          </div>}
        </div>
        <aside>
          <small>Run summary</small>
          <h3>{ids.length ? ids.length + (ids.length === 1 ? ' program selected' : ' programs selected') : discovery ? 'Discovery queue' : 'Select a program'}</h3>
          <p>{discovery ? ids.length ? 'Targeted searches bypass the search schedule.' : 'Leave the selection empty to search the queue.' : 'A preview checks the official pages without changing records or creating alerts.'}</p>
          {query.trim() ? <p>Select a match or clear your search to continue.</p> : discovery && <p>{limits.valid ? 'Up to ' + limits.budget + ' queries per run. Previewing uses search quota without saving candidates.' : 'Use 1–20 programs, 1–8 queries and 1–10 results. Enter whole numbers.'}</p>}
          <button type="button" className="ops-go" disabled={!valid} onClick={() => run(false)}>{pending || (discovery ? 'Preview search' : 'Preview source check')}</button>
        </aside>
      </div>
      {current && <div className="ops-result">
        <h3 role="status">{result.preview ? 'Preview results' : 'Saved search results'}</h3>
        {discovery ? <SearchResult result={result.payload} /> : <SourceResult result={result.payload} />}
        {discovery && result.preview && <div><p>Running again uses search quota and saves candidates to Review. Results may change. Monitored URLs stay unchanged.</p>
          <button type="button" disabled={!valid} onClick={() => run(true)}>Run again and save candidates</button></div>}
      </div>}
    </fieldset>
  </section>;
}
