import React, { useState } from 'react';
import './beta-details.css';

export function MetricExplorer({ children }) {
  const [active, setActive] = useState('Outreach');
  const sections = React.Children.toArray(children);
  return <div className="bd" id="metric-details">
    <div className="bd-nav" role="group" aria-label="Explore beta metrics">
      {sections.map(section => {
        const name = section.props['aria-label'];
        return <button key={name} type="button" aria-pressed={name === active}
          onClick={() => setActive(name)}>{name}</button>;
      })}
    </div>
    {sections.map(section => React.cloneElement(section, {
      hidden: section.props['aria-label'] !== active,
    }))}
  </div>;
}

export function MetricBar({ value, max }) {
  return <span className="bd-bar" aria-hidden="true">
    <i style={{ width: max ? Math.min(100, value * 100 / max) + '%' : '0%' }} />
  </span>;
}

const fields = {
  uniqueViewers: 'Viewed', saves: 'Saved', sourceClicks: 'Visited source',
  relevantStudents: 'Found relevant', newDiscoveryStudents: 'Discovered', externalActionStudents: 'Applied',
};

export function ProgramRanking({ programs, nameFor }) {
  const [metric, setMetric] = useState('uniqueViewers');
  const [all, setAll] = useState(false);
  const ranked = [...programs].sort((a,b) => (b[metric] || 0) - (a[metric] || 0)
    || nameFor(a.programId).localeCompare(nameFor(b.programId)));
  const peak = ranked[0]?.[metric] || 0;
  return <article className="bd-card">
    <div className="bd-heading">
      <div><h3>Program activity</h3><p>Unique students per action in the last 30 days</p></div>
      <label>Rank by <select value={metric} onChange={e => setMetric(e.target.value)}>
        {Object.entries(fields).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    {ranked.length ? ranked.slice(0, all ? ranked.length : 6).map((row,i) =>
      <details key={row.programId} className="bd-rank">
        <summary>
          <span>{i + 1}</span><b>{nameFor(row.programId)}</b>
          <MetricBar value={row[metric] || 0} max={peak} />
          <strong>{row[metric] || 0}</strong>
        </summary>
        <dl>{Object.entries(fields).map(([key,label]) =>
          <div key={key}><dt>{label}</dt><dd>{row[key] || 0}</dd></div>)}
          <div><dt>Application attempts</dt><dd>{row.submissions || 0}</dd></div>
        </dl>
      </details>) : <p>No program activity recorded yet.</p>}
    {ranked.length > 6 && <button type="button" className="bd-link" onClick={() => setAll(!all)}>
      {all ? 'Show top six' : 'Show all ' + ranked.length + ' programs'}</button>}
  </article>;
}

export function MonitoringOverview({ reliability }) {
  const { sourceFreshness, informationAccuracy, knownOpenings, deliveries } = reliability;
  const rates = [
    ['Fresh sources', sourceFreshness],
    ['Audited accuracy', informationAccuracy],
    ['Confirmed alert accuracy', informationAccuracy?.byField?.alertCorrect],
    ['Known openings detected', knownOpenings],
  ];
  return <article className="bd-card">
    <div className="bd-heading">
      <div><h3>Monitoring health</h3><p>Current source checks and audit results from the last 30 days</p></div>
    </div>
    <dl className="bd-queue">
      {[['Checks due',sourceFreshness?.due],['Failed checks',reliability.failedChecks],
        ['URLs to review',reliability.pendingDiscoveryReview],['Delivery failures',deliveries?.failed]]
        .map(([name,count]) => <div key={name} className={count > 0 ? 'bd-attention' : ''}>
          <dt>{name}</dt><dd>{count ?? '—'}</dd></div>)}
    </dl>
    <div className="bd-rates">
      {rates.map(([label, data]) => <div key={label}>
        <div><b>{label}</b><span>{data?.denominator
          ? data.numerator + ' of ' + data.denominator + ' · ' + Math.round(data.numerator * 100 / data.denominator) + '%'
          : 'No data'}</span></div>
        <MetricBar value={data?.numerator} max={data?.denominator} />
      </div>)}
    </div>
  </article>;
}
