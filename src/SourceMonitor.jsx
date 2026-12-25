import React, { useState, useRef } from 'react';
import { fetchDays, failureLabels, healthLabels, summaryLabels, scheduleLabels, sourceRows, visibleSources } from './source-health';
import './source-monitor.css';

const filters = { all: 'All sources', attention: 'Needs attention', verified: 'Manually verified', expired: 'Verification expired', retrying: 'Automatic retries', watched: 'Watched', ...healthLabels, ...scheduleLabels };
const percent = (count, total) => total ? (count / total * 100).toLocaleString('en', { maximumFractionDigits: 1 }) + '%' : '—';
const size = 10;

function FetchChart({ days }) {
  const [selected, select] = useState(null);
  const total = days.reduce((sum, day) => sum + day.checks, 0);
  const success = days.reduce((sum, day) => sum + day.successful, 0);
  const peak = Math.max(1, ...days.map(day => day.checks));
  const current = days.find(day => day.day === selected);
  return (
    <article className="sm-card">
      <h3>Fetch reliability</h3>
      <div className="sm-value">{percent(success, total)} <small>Last 7 days · UTC</small></div>
      {total ? (
        <>
          <div className="sm-chart" role="group" aria-label="Fetches per UTC day, including today so far">
            {days.map(({ day, successful, failed, checks }) => {
              const label = day.slice(5).replace('-', '/');
              return (
                <button key={day} type="button" aria-pressed={day === selected}
                  aria-label={day + ', ' + successful + ' successful, ' + failed + ' failed'}
                  onClick={() => select(selected === day ? null : day)}>
                  <span>{checks || '–'}</span>
                  <span className="sm-bar" style={{ height: (checks / peak * 70) + 'px' }}>
                    {failed > 0 && <i className="sm-failed" style={{ height: percent(failed, checks) }} />}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div className="sm-key" aria-live="polite">
            {current && <strong>{current.day.slice(5).replace('-', '/')}</strong>}
            <span><i className="sm-healthy" />{current?.successful ?? success} successful</span>
            <span><i className="sm-failed" />{current?.failed ?? total - success} failed</span>
          </div>
        </>
      ) : <p>{days.length ? 'No recorded fetches in this period.' : 'Fetch history unavailable.'}</p>}
    </article>
  );
}

export default function SourceMonitor({ queue, status, formatTime, renderDetails }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState('priority');
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(null);
  const directory = useRef(null);
  const rows = sourceRows(queue);
  const shown = visibleSources(rows, filter, query, order);
  const current = Math.min(page, Math.max(0, Math.ceil(shown.length / size) - 1));
  const start = current * size;
  function changePage(index) {
    setPage(index);
    setExpanded(null);
  }
  function selectGroup(value) {
    setFilter(value);
    setQuery('');
    setOrder(scheduleLabels[value] ? 'next' : 'priority');
    changePage(0);
    directory.current.focus({ preventScroll: true });
    directory.current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  const counts = Object.fromEntries(Object.keys(healthLabels).map(key => [key, rows.filter(row => row.health === key).length]));
  counts.failed = Object.keys(failureLabels).reduce((sum, key) => sum + counts[key], 0);
  const attention = visibleSources(rows, 'attention', '', 'priority').length;
  const retrying = rows.filter(row => row.state === 'Retry scheduled').length;
  return (
    <section className="source-monitor" aria-label="Monitoring">
      <section className="sm-board">
        <div className="sm-heading">
          <h2>Monitoring health</h2>
          <span>{status.activeWatchRequests ?? '—'} active subscriptions · {status.alertDeliveries ?? '—'} alert delivery records</span>
        </div>
        <div className="sm-grid">
          <article className="sm-card">
            <h3>Source health</h3>
            <div className="sm-value">{rows.length} <small>Enabled sources</small></div>
            <div className="sm-stack" aria-hidden="true">
              {Object.keys(summaryLabels).map(key => counts[key] > 0 && <i key={key} className={'sm-' + key} style={{ flex: counts[key] }} />)}
            </div>
            {Object.entries(summaryLabels).map(([key, label]) => (
              <button key={key} className="sm-stat" type="button" onClick={() => selectGroup(key)} aria-pressed={filter === key}>
                <i className={'sm-' + key} />{label}<strong>{counts[key]}</strong>
              </button>
            ))}
          </article>
          <FetchChart days={fetchDays(queue)} />
          <article className="sm-card">
            <h3>Check schedule</h3>
            <div className="sm-value">{rows.filter(row => row.schedule === 'due').length} <small>Due now</small></div>
            <div className="sm-schedule">
              {Object.entries(scheduleLabels).map(([key, label]) => {
                const n = rows.filter(row => row.schedule === key).length;
                return (key !== 'unscheduled' || n > 0) && (
                  <button key={key} className="sm-stat" type="button" onClick={() => selectGroup(key)} aria-pressed={filter === key}>
                    <i />{label}<strong>{n}</strong>
                  </button>
                );
              })}
            </div>
          </article>
        </div>
        {counts.failed > 0 && <div className="sm-causes" role="group" aria-label="Failed checks by cause">
          <strong>Failed checks by cause</strong>
          {Object.entries(failureLabels).map(([key, label]) => counts[key] > 0 &&
            <button key={key} className="sm-attention" type="button" aria-pressed={filter === key}
              onClick={() => selectGroup(key)}>{label} ({counts[key]})</button>)}
        </div>}
        {retrying > 0 && <button className="sm-attention" type="button" onClick={() => selectGroup('retrying')}>Automatic retries ({retrying})</button>}
        {['verified','expired'].map(key => {
          const count = visibleSources(rows, key, '', 'priority').length;
          return count > 0 && <button type="button" className="sm-attention" key={key}
            onClick={() => selectGroup(key)}>{filters[key]} ({count})</button>;
        })}
        <details className="sm-about">
          <summary>How health is measured</summary>
          <p>Closed cycles have a closure signal or a passed application deadline. Old cycles and expired listings describe the page content. All three can still be fetched successfully.</p>
          <p>A missing or expired URL cannot confirm closure. Failed checks remain visible during retries and manual verification. Needs attention includes separate review tasks. Source health alone never enables email alerts.</p>
          <p>Reliability counts successful saved fetches divided by all saved fetches for enabled sources, including today so far in UTC. Dry runs are excluded. The schedule shows when pages become due as of the last refresh, including sources without a scheduled time marked due by the Worker.</p>
        </details>
      </section>
      <section className="sm-directory" aria-label="Source directory">
        <div className="sm-heading">
          <h2 ref={directory} tabIndex={-1}>Source directory</h2>
          <button className="sm-attention" type="button" onClick={() => selectGroup(filter === 'attention' ? 'all' : 'attention')}>
            {filter === 'attention' ? 'Show all sources' : 'Needs attention (' + attention + ')'}
          </button>
        </div>
        <div className="sm-controls">
          <input type="search" aria-label="Search sources" placeholder="Search programs, organizations or URLs" value={query}
            onChange={event => { setQuery(event.target.value); changePage(0); }} />
          <select aria-label="Filter sources" value={filter} onChange={event => { setFilter(event.target.value); changePage(0); }}>
            {Object.entries(filters).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
          <select aria-label="Sort sources" value={order} onChange={event => { setOrder(event.target.value); changePage(0); }}>
            <option value="priority">Priority first</option><option value="next">Next check</option>
            <option value="watchers">Most watched</option><option value="name">Program A to Z</option>
          </select>
        </div>
        <div className="sm-count">
          <span role="status">{shown.length ? (start + 1) + '–' + Math.min(start + size, shown.length) + ' of ' : ''}{shown.length} sources</span>
          {(filter !== 'all' || query) && <button type="button" onClick={() => selectGroup('all')}>Clear filters</button>}
        </div>
        {shown.length ? (
          <>
            <div className="sm-row sm-labels" aria-hidden="true"><span>Program</span><span>Health</span><span>Watchers</span><span>Last checked</span><span>Next check</span></div>
            {shown.slice(start, start + size).map(row => {
              const open = expanded === row.id;
              return (
                <article className="sm-record" key={row.id}>
                  <button type="button" className="sm-row" aria-expanded={open} onClick={() => setExpanded(open ? null : row.id)}>
                    <span className="sm-program"><strong>{row.programName}</strong><small>{row.organization} · {row.manual?.expired ? 'Verification expired' : row.state}
                      {row.manual?.active && row.manual.outcome === 'closed' && ' · Manually confirmed closed'}</small></span>
                    <span className="sm-badge"><i className={'sm-' + row.health} />{healthLabels[row.health]}</span>
                    <span><b>Watchers </b>{row.activeWatchCount}</span>
                    <span><b>Last checked </b>{formatTime(row.sourceCheckedAt ?? row.lastCheckedAt)}</span>
                    <span><b>Next check </b>{row.schedule === 'due' ? 'Due now' : formatTime(row.nextCheckAt)}</span>
                    <span className="sm-arrow" aria-hidden="true">{open ? '−' : '+'}</span>
                  </button>
                  {open && <div className="sm-detail">{renderDetails(row)}</div>}
                </article>
              );
            })}
          </>
        ) : <p className="sm-empty">{rows.length ? 'No sources match these filters.' : 'No enabled sources to display.'}</p>}
        {shown.length > size && <div className="sm-pages">
          <button type="button" disabled={!current} onClick={() => { changePage(current - 1); directory.current.focus(); }}>Previous</button>
          <span>Page {current + 1} of {Math.ceil(shown.length / size)}</span>
          <button type="button" disabled={start + size >= shown.length} onClick={() => { changePage(current + 1); directory.current.focus(); }}>Next</button>
        </div>}
      </section>
    </section>
  );
}
