import React, { useState } from 'react';

const labels = {
  invitation: 'New invitations',
  reminder: 'Standard reminders',
  rsa_reminder: 'RSA reminders',
};

function Counts({ row }) {
  return <>
    <td>{row.sent}</td>
    <td>{row.joined}</td>
    <td>{row.sent ? `${(100 * row.joined / row.sent).toFixed(1)}%` : 'N/A'}</td>
    <td>{row.alerts}</td>
    <td>{row.saves}</td>
    <td>{row.watches}</td>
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
