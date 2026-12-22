import React, { useState } from 'react';
import { MetricBar } from './BetaDetails';

const labels = {
  invitation: 'New invitations',
  reminder: 'Standard reminders',
  rsa_reminder: 'RSA reminders',
};

function Counts({ row }) {
  return <>
    <td data-label="Sent">{row.sent}</td>
    <td data-label="Joined">{row.joined}</td>
    <td data-label="Join rate">{row.sent ? `${(100 * row.joined / row.sent).toFixed(1)}%` : 'N/A'}</td>
    <td data-label="Email active">{row.alerts}</td>
    <td data-label="Saves">{row.saves}</td>
    <td data-label="Watches">{row.watches}</td>
  </>;
}

export function AlertReminderOutreach({ rows, formatTime }) {
  if (!rows) return <p role="status">Reminder tracking is unavailable.</p>;
  if (!rows.length) return <p>No email activation reminders recorded yet.</p>;
  const activated = rows.filter(row => row.activatedAt).length;
  return <>
    <p><strong>{activated} of {rows.length}</strong> activated after the reminder · {rows.filter(row => row.active).length} currently active</p>
    <div className="beta-participant-table-wrap" tabIndex={0} role="region" aria-label="Activation reminder results">
      <table className="beta-participant-table outreach-table" aria-label="Email activation reminders">
        <thead><tr><th scope="col">Student</th><th scope="col">Reminder sent</th>
          <th scope="col">First activation after send</th><th scope="col">Email now</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.firstName + row.sentAt}>
          <th scope="row">{row.firstName}</th>
          <td data-label="Sent">{formatTime(row.sentAt)}</td>
          <td data-label="Activated">{row.activatedAt ? formatTime(row.activatedAt) : 'None recorded'}</td>
          <td data-label="Email now">{row.active ? 'On' : 'Off'}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </>;
}

export default function InvitationOutreach({ rows }) {
  const [selected, setSelected] = useState('');
  if (!rows) return <p role="status">Outreach data is unavailable.</p>;
  if (!rows.length) return <p>No invitation sends recorded yet.</p>;

  // The summary orders sends from newest to oldest. Keep a manual choice across refreshes.
  const campaigns = [...new Set(rows.map(row => row.campaign))];
  const campaign = campaigns.includes(selected) ? selected : campaigns[0];
  const group = rows.filter(row => row.campaign === campaign)
    .sort((a, b) => a.kind.localeCompare(b.kind));
  const total = { sent: 0, joined: 0, alerts: 0, saves: 0, watches: 0 };
  for (const row of group) {
    for (const key of Object.keys(total)) total[key] += row[key];
  }
  return <>
    <label className="outreach-campaign">Campaign
      {campaigns.length === 1 ? <strong>{campaign}</strong> : (
        <select value={campaign} onChange={event => setSelected(event.target.value)}>
          {campaigns.map(id => <option key={id}>{id}</option>)}
        </select>
      )}
    </label>
    <div className="bd-outreach">
      <div>
        <strong>{total.sent ? Number((total.joined * 100 / total.sent).toFixed(1)) + '%' : '—'}</strong>
        <b>{total.joined} of {total.sent} joined</b>
        <span>{total.sent - total.joined} sends without an attributed join</span>
      </div>
      <div>{group.map(row => <div key={row.kind}>
        <div><b>{labels[row.kind] || row.kind}</b><span>{row.joined} of {row.sent} joined</span></div>
        <MetricBar value={row.joined} max={row.sent} />
      </div>)}</div>
    </div>
    <div className="beta-participant-table-wrap" tabIndex={0} role="region" aria-label="Invitation results">
      <table className="beta-participant-table outreach-table" aria-label={`Outreach for ${campaign}`}>
        <thead><tr>
          {['Email type', 'Sent', 'Joined', 'Join rate', 'Active email alerts', 'Saves', 'Watches'].map(
            label => <th scope="col" key={label}>{label}</th>
          )}
        </tr></thead>
        <tbody>{group.map(row => (
          <tr key={row.kind}><th scope="row">{labels[row.kind]}</th><Counts row={row} /></tr>
        ))}</tbody>
        <tfoot><tr><th scope="row">Total</th><Counts row={total} /></tr></tfoot>
      </table>
    </div>
  </>;
}
