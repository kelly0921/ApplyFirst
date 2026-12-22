import React, { useId, useState } from 'react';
import './beta-overview.css';

const icons = [
  'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a3.5 3.5 0 0 1 0 7 M18 15q4 1 4 6',
  'M3 5h18v14H3z M3 6l9 7 9-7',
  'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8 M10 20q2 3 4 0',
  'M5 12l5 5L21 5 M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10',
];
const percent = (n, base) => base ? Number((100 * n / base).toFixed(1)) + '%' : '—';
const shortDate = day => new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', timeZone: 'UTC',
});

function ActivityChart({ daily }) {
  const gradient = useId();
  const [range, setRange] = useState(14);
  const [selected, select] = useState(null);
  const days = daily.slice(-range);
  const index = selected ?? days.length - 1;
  const current = days[index];
  const peak = Math.max(2, ...days.map(d => d.students));
  const top = Math.ceil(peak / 2) * 2;
  const points = days.map((d, i) => [i * 400 / (days.length - 1), 110 - d.students * 108 / top]);
  const line = 'M' + points.map(p => p.join(',')).join(' L');
  const caption = shortDate(current.day) + (index === days.length - 1 ? ' so far' : '');
  return <article className="bo-panel">
    <div className="bo-head">
      <h3>Student activity</h3>
      <div className="bo-period" role="group" aria-label="Chart period">
        {[7, 14, 30].map(n => <button key={n} type="button" aria-pressed={range === n}
          onClick={() => { setRange(n); select(null); }}>{n}d</button>)}
      </div>
    </div>
    <p>Unique student workspaces with recorded events per UTC day</p>
    <div className="bo-reading"><strong>{current.students}</strong> {current.students === 1 ? 'student' : 'students'} · {caption}</div>
    <div className="bo-plot">
      {[top, top / 2, 0].map(n => <span className="bo-y" key={n} style={{ top: (1 - n / top) * 100 + '%' }}>{n}</span>)}
      <svg viewBox="0 0 400 110" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#5662dd" stopOpacity=".26"/><stop offset="1" stopColor="#5662dd" stopOpacity=".02"/>
        </linearGradient></defs>
        <path d={line + ' L400,110 L0,110 Z'} fill={'url(#' + gradient + ')'}/>
        <path key={range} className="bo-line" d={line} stroke="#575bcb" strokeWidth="2.5"
          vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="round"/>
      </svg>
      <i style={{ left: points[index][0] / 4 + '%', top: points[index][1] / 1.1 + '%' }}/>
      <input type="range" min="0" max={days.length - 1} value={index}
        aria-label="Explore daily student activity" aria-valuetext={caption + ', ' + current.students + ' students'}
        onChange={e => select(Number(e.target.value))}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse') return;
          const rect = e.currentTarget.getBoundingClientRect();
          select(Math.min(days.length - 1, Math.max(0, Math.round((days.length - 1) * (e.clientX - rect.left) / rect.width))));
        }} />
    </div>
    <div className="bo-x">{[0, Math.floor(days.length / 2), days.length - 1].map(i =>
      <span key={i}>{shortDate(days[i].day)}</span>)}</div>
  </article>;
}

function SetupPaths({ paths }) {
  return <section className="bo-setup" aria-label="Email setup paths">
    <h3>Email setup · Last 30 days</h3>
    <p>Each student counts once per path at their furthest step. A student can appear in multiple paths.
      Only activations confirmed by the server in the same setup flow count here.</p>
    <div className="bo-paths">
      {[
        ['onboarding', 'First login', 'Browsed without alerts'],
        ['watch', 'After Watch', 'Chose Maybe later'],
        ['returning', 'Returning reminder', 'Chose Don’t show again'],
      ].map(([path, title, skip]) => {
        const row = paths[path];
        if (!row?.viewed) return <article className="bo-panel" key={path}>
          <h3>{title}</h3><p>No tracked views yet</p>
        </article>;
        const stops = [
          ['No action recorded', row.viewOnly], [skip, row.dismissed],
          ['Opened setup only', row.reviewOnly], ['Went back', row.backed],
          ['Submission error or conflict', row.failed], ['No confirmation recorded', row.unconfirmed],
        ];
        return <article className="bo-panel" key={path}>
          <h3>{title}</h3>
          <p>{percent(row.activated, row.viewed)} activated</p>
          {[
            ['Viewed', row.viewed],
            ...(path === 'onboarding' ? [] : [['Opened setup', row.reviewed]]),
            ['Submitted', row.attempted], ['Activated', row.activated],
          ].map(([label, count]) => <div className="bo-stage" key={label} data-step={label}>
            <div><b>{label}</b><strong>{count}</strong></div>
            <div className="bo-track"><div style={{ width: percent(count, row.viewed) }}/></div>
          </div>)}
          <div className="bo-stops">
            <b>{row.viewed - row.activated} without activation here</b>
            {stops.map(([label, count]) => count > 0 && <p key={label}><span>{label}</span><strong>{count}</strong></p>)}
          </div>
        </article>;
      })}
    </div>
    <small>Tracking starts with this release. Missing activity can reflect an unfinished visit or a missing event.</small>
  </section>;
}

export default function BetaOverview({ overview, updated, waiting, setupPaths }) {
  if (!overview || overview.invited == null) return <p>Overview unavailable. See detailed metrics below.</p>;
  const { invited, joined, activated, active, watching, applied, daily, withoutEmail } = overview;
  const stages = [
    ['Invited', invited, 'Sent or active invitations'],
    ['Joined', joined, invited ? percent(joined, invited) + ' of invited' : 'No invitations'],
    ['Activated email', activated, joined ? percent(activated, joined) + ' of joined' : 'No joins'],
    ['Email still active', active, activated ? percent(active, activated) + ' of activated' : 'No activations'],
  ];
  return <div className="bo">
    <div className="bo-title">
      <div><span>Beta metrics</span><h2>Student overview</h2></div>
      <small>Updated {updated}</small>
    </div>
    <p>Sent and active invitations across all cohorts · Each workspace counts once per metric</p>
    <div className="bo-kpis">
      {[
        ['Joined', joined, invited, 'invited'],
        ['Email active', active, joined, 'joined'],
        ['Watching', watching, joined, 'joined'],
        ['Reported applying', applied, joined, 'joined'],
      ].map(([label, n, total, base], i) => <div key={label}>
        <div><svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true"><path d={icons[i]}/></svg>{label}</div>
        <strong>{n}</strong><small>{total ? percent(n, total) + ' of ' + total + ' ' + base : 'No ' + base + ' students'}</small>
      </div>)}
    </div>
    <div className="bo-charts">
      <article className="bo-panel">
        <h3>Activation funnel</h3>
        <p>Bar lengths show the share of all invitations.</p>
        {stages.map(([name, n, hint], i) => <div className="bo-stage" key={name}>
          <div><b>{name}</b><span>{hint}</span><strong>{n}</strong></div>
          <div className="bo-track"><div style={{ width: (invited ? n / invited * 100 : 0) + '%', animationDelay: i * 75 + 'ms' }}/></div>
        </div>)}
      </article>
      {daily?.length >= 30 && <ActivityChart daily={daily}/>}
    </div>
    <div className="bo-gaps">
      <b>Access &amp; setup</b>
      <span><strong>{waiting ?? '—'}</strong> waiting for access</span>
      <span><strong>{invited - joined}</strong> invited, yet to join</span>
      <span><strong>{joined - activated}</strong> joined without recorded activation</span>
      <span><strong>{withoutEmail ?? '—'}</strong> watching without email</span>
    </div>
    {setupPaths && <SetupPaths paths={setupPaths}/>}
  </div>;
}
