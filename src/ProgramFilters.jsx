import React, { useRef, useState } from 'react';
import { filterOptions, statusLabels, verificationLabels } from './opportunities.js';
import { defaultFilters, matchesAdvanced } from './program-filters.js';
import './program-filters.css';

const recommendations = { recommended: 'Recommended programs', foundation: 'Prep resources' };
const years = ['Freshman', 'Sophomore', 'Junior', 'All class years'];

const mobileQuery = window.matchMedia('(max-width: 710px)');
const isMobile = () => mobileQuery.matches;
function subscribeMobile(listener) {
  mobileQuery.addEventListener('change', listener);
  return () => mobileQuery.removeEventListener('change', listener);
}

function QuickSelect({ label, value, options, labels, onChange, drawer = false }) {
  const year = label === 'Class year';
  const active = value !== 'all';
  return (
    <span className="pf-quick" data-active={active}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        {year ? <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v5q6 5 12 0v-5m4-2v7" />
          : <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>}
      </svg>
      <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
        <option value="all">{drawer || active ? (year ? 'Any class year' : 'Any status') : label}</option>
        {options.map(key => <option key={key} value={key}>{labels[key] ?? key}</option>)}
      </select>
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </span>
  );
}

export default function ProgramFilters({
  query, onSearch, internal,
  filters, onApply, onClear, baseResults, categories,
}) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState(null);
  const mobile = React.useSyncExternalStore(subscribeMobile, isMobile);
  const fields = [
    ...(mobile ? [
      {key:'classYear', label:'Class year', options:years, labels:{ 'All class years':'Open to all years' }},
      {key:'status', label:'Status', options:filterOptions.status, labels:statusLabels},
    ] : []),
    { key: 'roleTrack', label: 'Role track', options: filterOptions.roleTracks },
    { key: 'category', label: 'Opportunity type', options: categories },
    { key: 'timing', label: 'Timing', options: filterOptions.timing },
    { key: 'priority', label: 'Recommendation', options: Object.keys(recommendations), labels: recommendations },
  ];
  if (internal) fields.push({
    key: 'verification', label: 'Confirmation', options: filterOptions.verification, labels: verificationLabels,
  });
  const active = fields.filter(({ key }) => filters[key] !== 'all');
  const count = draft && baseResults.filter(item => matchesAdvanced(item, draft, internal)).length;

  const { classYear, status } = filters;
  function open() {
    setDraft(filters);
    dialog.current.showModal();
  }

  function apply(event) {
    event.preventDefault();
    onApply(draft);
    dialog.current.close();
  }

  return (
    <section className="program-filters" aria-label="Search and filter opportunities">
      <div className="pf-row">
        <label className="hero-search">
          <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="10" r="7" /><path d="m15.5 15.5 5 5" />
          </svg>
          <input type="search" aria-label="Search programs" value={query} onChange={event => onSearch(event.target.value)}
            placeholder="Search programs" />
          <span aria-hidden="true">Search</span>
        </label>
        {!mobile && (
          <>
            <QuickSelect label="Class year" value={classYear} onChange={classYear => onApply({...filters, classYear})}
              options={years} labels={{ 'All class years': 'Open to all years' }} />
            <QuickSelect label="Status" value={status} onChange={status => onApply({...filters, status})}
              options={filterOptions.status} labels={statusLabels} />
          </>
        )}
        <button type="button" className="pf-primary" onClick={open} aria-haspopup="dialog" aria-controls="advanced-filters">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 7h5m6 0h9M2 17h10m6 0h4" /><circle cx="10" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
          </svg>
          Filters{active.length > 0 && <span className="pf-number">{active.length}</span>}
        </button>
      </div>
      {(active.length > 0 || classYear !== 'all' || status !== 'all' || query.length > 0) && (
        <div className="pf-chips">
          {active.map(({ key, labels }) => {
            const value = labels?.[filters[key]] ?? filters[key];
            return <button type="button" key={key} aria-label={'Remove ' + value}
              onClick={() => onApply({ ...filters, [key]: 'all' })}>{value}<span aria-hidden="true">×</span></button>;
          })}
          <button type="button" className="pf-link" onClick={onClear}>Clear filters</button>
        </div>
      )}
      <dialog id="advanced-filters" ref={dialog} className="pf-drawer" aria-labelledby="pf-heading"
        onClose={() => setDraft(null)}
        onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}>
        <form onSubmit={apply}>
          <div className="pf-heading">
            <h2 id="pf-heading">Filters</h2>
            <button type="button" aria-label="Close filters" onClick={() => dialog.current.close()}>×</button>
          </div>
          <p>These filters only change your results. Your email preferences stay the same.</p>
          <div className="pf-fields">
            {fields.map(({ key, label, options, labels }) => (
              <label key={key}>{label}
                {key === 'classYear' || key === 'status' ? (
                  <QuickSelect drawer label={label} options={options} labels={labels}
                    value={draft?.[key] ?? 'all'} onChange={value => setDraft({ ...draft, [key]: value })} />
                ) : (
                  <select value={draft?.[key] ?? 'all'} onChange={event => setDraft({ ...draft, [key]: event.target.value })}>
                    <option value="all">Any</option>
                    {options.map(value => <option value={value} key={value}>{labels?.[value] ?? value}</option>)}
                  </select>
                )}
              </label>
            ))}
          </div>
          <div className="pf-actions">
            <button type="button" className="pf-link" onClick={() => setDraft(mobile ? defaultFilters : {...defaultFilters, classYear, status})}>Reset filters</button>
            <button type="submit" className="pf-primary" aria-live="polite">
              Show {count} {count === 1 ? 'program' : 'programs'}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
