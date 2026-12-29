// Render only. Invitation issuance and sending remain separate operations.
function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function buildAccessEmail({ kind, url, firstName = '', code }) {
  const returning = kind === 'recovery';
  const reminder = kind === 'reminder';
  const link = new URL(url);
  const fragment = returning ? /^#recover=[a-f0-9]{64}$/ : /^#invite=[a-f0-9]{64}$/;
  if (!['invitation', 'reminder', 'recovery'].includes(kind) || !fragment.test(link.hash) ||
      link.protocol !== 'https:' || link.username || link.password || link.search || link.pathname !== '/') {
    throw new Error('Invalid access email link');
  }
  if (!returning && !/^AF-[A-Z0-9][A-Z0-9-]{4,58}[A-Z0-9]$/.test(code)) {
    throw new Error('An invitation needs its original invite code');
  }
  const home = link.origin + '/';
  const subject = returning ? 'Your ApplyFirst workspace link'
    : reminder ? 'Your ApplyFirst invitation' : 'Your ApplyFirst beta access is ready';
  const plain = [];
  const content = [];
  function paragraph(text, markup = escape(text), muted = false) {
    plain.push(text);
    content.push(`<p style="margin:0 0 14px;${muted ? 'color:#486074;font-size:14px' : ''}">${markup}</p>`);
  }
  const anchor = (href, label) => `<a style="color:#195eac;text-decoration:underline" href="${escape(href)}">${label}</a>`;
  const action = returning ? 'Sign in to ApplyFirst' : 'Open your ApplyFirst invitation';
  const trust = 'On your own device, you can select “Remember this device for 30 days.” On a shared device, leave it unchecked and sign out when you finish.';
  if (!returning) {
    paragraph(firstName.trim() ? `Hi ${firstName.trim()},` : 'Hi there,');
    paragraph(reminder ? 'Here’s a fresh link in case you missed my first invitation.'
      : 'Thanks for joining the waitlist! Your ApplyFirst invitation is ready.');
    paragraph(reminder
      ? 'It’s easy to bookmark a fellowship and forget to check back. Select Get alerts on a program’s page and enable email for eligible opening updates.'
      : 'Fellowships and research programs open at different times. I built ApplyFirst to check official pages for you and let you know when programs that match your interests open.');
  }
  paragraph(action + '\n' + url, '<strong>' + anchor(url, action) + '</strong>');
  if (returning) {
    paragraph('This private link works once and expires in 15 minutes.',
      'This private link works once and expires in <strong>15 minutes</strong>.');
    paragraph('Open the link on the device you want to use, then select Open my workspace.',
      'Open the link on the device you want to use, then select <strong>Open my workspace</strong>.');
    paragraph(trust, undefined, true);
    paragraph('Your bookmarks, followed programs and alert settings will be there. Signing in won’t change your email preferences.');
  } else {
    const steps = [
      'Select <strong>Continue to Alerts</strong>.',
      'Review your class year, interests and alert timing.',
      'Choose <strong>Activate email alerts</strong> or <strong>Browse without email alerts</strong>.',
    ];
    plain.push(steps.map((step, i) => (i + 1) + '. ' + step.replace(/<\/?strong>/g, '')).join('\n'));
    content.push('<ol style="margin:0 0 16px;padding-left:23px">' +
      steps.map(step => '<li style="margin:6px 0">' + step + '</li>').join('') + '</ol>');
    paragraph(trust, undefined, true);
    const fallback = 'Your link works once and expires in 7 days. If it expires before you join, select Sign in on the ApplyFirst homepage, choose Invite code, and enter the code above.';
    plain.push('Your private invite code\n' + code + '\n' + fallback + '\n' + home);
    content.push(`<div class="code" style="background:#e7f6f2;border-radius:8px;padding:12px 16px;margin-bottom:16px;font-size:14px">
      <strong>Your private invite code</strong>
      <div style="font:bold 20px/1.6 monospace;overflow-wrap:anywhere">${escape(code)}</div>
      ${fallback.replace('ApplyFirst homepage', anchor(home, 'ApplyFirst homepage'))}</div>`);
  }
  const next = returning ? 'Link expired?' : 'Returning on another device?';
  const instructions = 'Sign in with email using the address that received your original invitation. Choose Email link, then Email me a sign-in link.';
  paragraph(next + ' ' + instructions + '\n' + home + '#recover',
    '<strong>' + next + '</strong> ' + instructions.replace('Sign in with email', anchor(home + '#recover', 'Sign in with email')));
  if (returning) {
    paragraph('If you didn’t request this link, you can ignore this email. Please don’t forward it.', undefined, true);
  } else {
    paragraph(reminder ? 'Trouble getting in? Reply here and I’ll help.' : 'Is there a program you’d like us to track? Just reply and let me know.');
    paragraph('Kelly', 'Kelly');
  }
  plain.push('ApplyFirst');
  content.push(`<div style="font-weight:bold;font-size:15px"><img src="${escape(home)}applyfirst-email-mark.png" width="27" height="27" alt="" style="vertical-align:middle;border-radius:5px;margin-right:6px">ApplyFirst</div>`);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="color-scheme" content="light dark"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>@media(prefers-color-scheme:dark){body,.note{background:#192939!important;color:#e6edf3!important}
    .note p{color:#d4e2ed!important}.note a{color:#92c9ff!important}.note .code{background:#203d45!important}}</style>
    </head><body style="margin:0"><div class="note" style="max-width:550px;margin:auto;padding:22px 6%;font:16px/1.55 Arial,sans-serif;color:#142a40;background:white">${content.join('')}</div></body></html>`;
  return { subject, html, text: plain.join('\n\n') };
}
