import React from 'react';
import './automation-health.css';

export default function AutomationHealth({health:h,quota:q,config,format}) {
  if (!h) return <p role="status">Automation history unavailable. Refresh to retry.</p>;
  const minutes = Math.max(0,Math.floor((Date.now()-Date.parse(h.pauseObserved))/60000));
  const time = v => v ? format(v) : 'No record';
  const late = !h.lastRun || Date.now()-Date.parse(h.lastRun)>75*60000;
  const delivery = h.paused ? 'Paused' : !h.enabled ? 'Disabled' : !config?.email ? 'Missing sender'
    : late ? 'Check schedule' : h.failed ? 'Review failures' : 'Running';
  const search = !h.searchEnabled ? 'Disabled' : !q || q.reason==='unavailable' ? 'Unknown'
    : q.reason === 'credits_exhausted' ? 'Needs review' : q.reason ? 'Waiting' : q.recoveryPending ? 'Recovering' : 'Available';
  const card = (name,value,note,warning) => <div className={warning?'ah-warning':''}>
    <span>{name}</span><strong>{value}</strong><small>{note}</small></div>;
  return <section className="automation-health" aria-label="Automation health">
    <header><h2>Automation health</h2><small>Last 24 hours · Student email only</small></header>
    <div className="ah-grid">
      {card('Official sources',h.checks+' checks','Last success · '+time(h.lastGoodCheck),!h.checks)}
      {card('Search',search,q?.retryAt ? 'Eligible after '+time(q.retryAt) : 'Last success · '+time(q?.lastSuccess),search!=='Available')}
      {card('Scheduled email',delivery,h.subscribers+' subscribed · '+h.pausedRuns+' paused runs',delivery!=='Running')}
      {card('Student emails',h.sent+' sent · '+h.failed+' failed','Last sent · '+time(h.lastSent),h.failed>0)}
    </div>
    <details><summary>Schedule and delivery decisions</summary>
      <p>Next monitoring run · {time(h.nextCheck)}. Last delivery run · {time(h.lastRun)}.</p>
      {h.paused && <p>{Number.isFinite(minutes)
        ? 'Pause observed for at least '+Math.floor(minutes/60)+'h '+(minutes%60)+'m, since '+time(h.pauseObserved)+'.'
        : 'Waiting for a paused schedule record.'}</p>}
      <p>Configured windows · Daily roundup {time(h.roundup)} · Weekly digest {time(h.weekly)}.
        {h.paused && ' Both are paused.'} Manual sends {h.paused || config?.manualSendsPaused ? 'locked' : 'require review'}.</p>
      <p>{h.directoryLeads} new official page links. {q?.monthly != null &&
        (q.reason ? 'Provider search is paused.' : Math.max(0,q.monthly-q.month)+' requests left under the local monthly cap.')} Last search success · {time(q?.lastSuccess)}.</p>
      <p>{h.eligibleStudents ?? 0} students with eligible items before deduplication and frequency limits. {h.skipped} skipped student decisions. {h.outcomes?.length ? h.outcomes.map(o=>o.outcome.replaceAll('_',' ')+' '+o.n).join(' · ')
        : 'No student decisions recorded in this window.'} See Activity for individual reasons.</p>
    </details>
  </section>;
}
