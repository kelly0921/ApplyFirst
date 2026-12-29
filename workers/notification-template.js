function escapeHtml(value) {
  return String(value ?? '').trim().slice(0, 2000)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Inline styling and real text keep the hierarchy intact with images disabled.
function notificationLayout(label, title, intro, cards, footer) {
  // Inline borders and gaps also separate cards in clients that strip styles or invert colors.
  return `<!doctype html><html lang="en"><head>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <style>
    @media (prefers-color-scheme: dark) {
      .af-page,.af-stack{background:#080f19!important}
      .af-head,.af-foot{background:#142334!important;color:#eff6ff!important}
      .af-card{background:#1b2b3e!important;border-color:#5e768d!important;border-top-color:#72c9d6!important;color:#e2edf6!important}
      .af-card h2,.af-head h1,.af-date{color:#fff!important}
      .af-card p,.af-card td,.af-head p,.af-foot p{color:#e2edf6!important}
      .af-card th,.af-card .af-muted,.af-card .af-feedback{color:#b9cbdd!important}
      .af-card table,.af-feedback{border-color:#4a6076!important}
      .af-card .af-highlight,.af-card a,.af-foot a{color:#86dfed!important}
      .af-card .af-cta{background:#93e0eb!important;color:#0b2834!important}
    }
    </style></head><body style="margin:0">
    <div class="af-page" style="background:#eef2f6;padding:12px 0">
    <div style="max-width:640px;margin:auto;font:15px/1.5 Arial,sans-serif;color:#15243a;overflow-wrap:anywhere">
      <div class="af-head" style="background:#fff;border-radius:14px 14px 0 0;padding:16px 5%">
        <strong style="font-size:17px">${escapeHtml(label)}</strong>
        <h1 style="font-size:25px;line-height:1.2;letter-spacing:-.5px;margin:6px 0 0">${escapeHtml(title)}</h1>
        ${intro ? `<p style="margin:8px 0 0;color:#36526a;font-size:16px">${escapeHtml(intro)}</p>` : ''}
      </div>
      <div class="af-stack" style="background:#f4f7f9;padding:0 3% 22px">${cards}</div>
      <div class="af-foot" style="background:#fff;border-radius:0 0 14px 14px;padding:18px 5%;color:#526478;font-size:13px">${footer}</div>
    </div></div></body></html>`;
}

function notificationCard(content) {
  return `<div style="height:22px;line-height:22px" aria-hidden="true">&nbsp;</div>
    <div class="af-card" style="background:#fff;border:1px solid #d6e1e7;border-top:3px solid #458497;border-radius:13px;padding:19px 4%">${content}</div>`;
}

function notificationDetails(card) {
  const rows = [
    [card.timingLabel, card.timingValue],
    ['Location', card.location],
    ['Eligibility', card.eligibilityNote],
    ['To apply', card.requirement],
  ];
  return `<table cellpadding="0" cellspacing="0" width="100%" style="margin:12px 0 0;border-top:1px solid #d6e1e7;border-collapse:collapse;font:15px/1.45 Arial,sans-serif;color:#35495c">
    ${rows.map(([label, value], i) => !value ? '' : `<tr>
      <th scope="row" align="left" valign="top" width="26%" style="padding:8px 10px 0 0;color:#506479;font-size:14px">${escapeHtml(label)}</th>
      <td valign="top" style="padding:8px 0 0">${i === 0 ? `<strong class="af-date">${escapeHtml(value)}</strong>` : escapeHtml(value)}</td>
    </tr>`).join('')}</table>`;
}

function notificationActions(sourceUrl, programUrl, secondaryLabel) {
  return `<p style="margin:14px 0 8px;font-size:14px;font-weight:bold">
    <a class="af-cta" href="${escapeHtml(sourceUrl)}" style="display:inline-block;background:#10647a;color:#fff;text-decoration:none;border-radius:8px;padding:11px 14px;margin-right:12px">View Official Source</a>
    <a href="${escapeHtml(programUrl)}" style="display:inline-block;color:#11627d;padding:10px 0">${escapeHtml(secondaryLabel)}</a>
  </p>`;
}

function notificationFeedback(links, digest) {
  if (!links.useful) return '';
  const link = (url, label) => `<a href="${escapeHtml(url)}" style="display:inline-block;color:#11627d;padding:4px 0;margin-right:10px">${label}</a>`;
  return `<div class="af-feedback" style="border-top:1px solid #e2e9ef;padding-top:8px;font-size:13px;color:#43566a">
    <strong>${digest ? 'Good match?' : 'Was this alert useful?'}</strong>
    ${link(links.useful, digest ? 'Yes' : 'Useful')}
    ${link(links.notRelevant, digest ? 'No' : 'Not relevant')}
    ${link(links.alreadyKnew, 'Already knew')}
    ${link(links.inaccurate, digest ? 'Report incorrect info' : 'Information looks wrong')}
  </div>`;
}

function notificationUnsubscribe(url) {
  return `<a href="${escapeHtml(url)}" style="color:#11627d">Unsubscribe from ApplyFirst alerts</a>.`;
}

function renderOpeningEmail({ alertCopy, matchExplanation, trackedSourceUrl, programUrl, feedbackUrls, unsubscribeUrl }) {
  const card = notificationCard(`
    <p style="margin:0 0 6px"><strong>Applications:</strong> ${escapeHtml(alertCopy.applicationStatus)}</p>
    <p style="margin:0 0 15px;font-size:13px;color:#526478">${escapeHtml(alertCopy.trustLine)}</p>
    <strong>Why you are seeing this</strong>
    <p style="margin:4px 0;color:#34455a">${escapeHtml(matchExplanation)}</p>
    ${alertCopy.facts ? `<p class="af-highlight" style="margin:8px 0;color:#185f71;font-weight:bold">${escapeHtml(alertCopy.facts)}</p>` : ''}
    ${notificationDetails(alertCopy)}
    ${notificationActions(trackedSourceUrl, programUrl, 'View in ApplyFirst')}
    <p style="margin:0 0 14px;color:#526478;font-size:13px"><strong>Beta alert:</strong> ${escapeHtml(alertCopy.betaNote)}</p>
    ${notificationFeedback(feedbackUrls, false)}`);
  return notificationLayout(
    `ApplyFirst ${alertCopy.label}`, alertCopy.headline, alertCopy.summary, card,
    `You are receiving this through your ApplyFirst alert setup. ${notificationUnsubscribe(unsubscribeUrl)}`,
  );
}

export { escapeHtml, notificationLayout, notificationCard, notificationDetails, notificationActions, notificationFeedback, notificationUnsubscribe, renderOpeningEmail };
