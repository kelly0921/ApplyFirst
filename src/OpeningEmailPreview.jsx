import React, { useLayoutEffect, useRef } from 'react';
import { opportunities } from './opportunities';
import { renderOpeningEmail } from '../workers/notification-template';

export const demoProgram = opportunities.find(program => program.id === 'microsoft-explore-watch');

// Reuse the individual Watch template without a recipient, tracking ID or live status.
const sample = renderOpeningEmail({
  alertCopy: {
    label: '· Opening Signal',
    headline: `${demoProgram.name} is now open`,
    summary: 'Work with other interns to design, build and test software with a mentor.',
    applicationStatus: 'Open',
    trustLine: 'Check Microsoft’s site for current availability.',
    facts: 'Paid · 12 weeks · Software engineering',
    timingLabel: 'Deadline',
    timingValue: 'Check the official posting',
    location: demoProgram.location,
    eligibilityNote: demoProgram.eligibilitySummary,
    requirement: 'Choose the posting for your class year.',
    betaNote: 'Check eligibility and dates on the official site before applying.',
  },
  matchExplanation: 'You asked ApplyFirst to watch this program.',
  trackedSourceUrl: demoProgram.url,
  programUrl: '',
  feedbackUrls: { useful: '#', notRelevant: '#', alreadyKnew: '#', inaccurate: '#' },
  unsubscribeUrl: '',
});

// Isolate email typography and dark mode from the surrounding marketing page.
export function OpeningEmailPreview({ miniature = false }) {
  const host = useRef(null);
  useLayoutEffect(() => {
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    const doc = new DOMParser().parseFromString(sample, 'text/html');
    for (const link of doc.querySelectorAll('a')) {
      if (!miniature && link.getAttribute('href') === demoProgram.url) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.removeAttribute('href');
      }
    }
    const styles = document.createElement('style');
    styles.textContent = miniature ? `
      .af-page {padding:0!important}
      .af-head {padding:12px 14px!important}
      .af-head strong {font-size:13px!important}
      .af-head h1 {font-size:20px!important;margin-top:3px!important;text-wrap:balance}
      .af-stack {padding:10px!important}
      .af-card {padding:10px!important;font-size:14px}
      .af-head p,.af-stack>div:first-child,.af-card>:not(.af-highlight),.af-foot {display:none}
      .af-card .af-highlight {font-size:13px;margin-top:6px!important;text-wrap:balance}
      .af-card p {margin-bottom:4px!important;line-height:1.35}
    ` : `
      a:not([href]) {color:inherit!important;opacity:.75}
      .af-head h1 {text-wrap:balance}
      .af-card th {white-space:nowrap}
    `;
    root.replaceChildren(doc.querySelector('style'), styles, ...doc.body.children);
  }, [miniature]);
  return <div ref={host} aria-hidden={miniature || undefined} />;
}
