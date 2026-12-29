// A listing's lifetime is operational metadata. It is never an application window.
// Guard pre-fix D1 catalog rows and queued candidates until they are refreshed.
const unverifiedListingDates = new Map([
  ['sig-quant-trading-strategy-discovery-2027', '2027-08-03'],
  ['sig-trading-system-engineer-discovery-2027', '2027-09-09'],
  ['sig-growth-equity-discovery-2027', '2027-08-13'],
  ['sig-capital-markets-discovery-2027', '2027-08-06'],
]);

const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const month = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const date = String.raw`(?:${month}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2}|20\d{2}-\d\d-\d\d|\d{1,2}/\d{1,2}/20\d{2})`;
const listing = /\b(?:(?:job|posting|listing|advert(?:isement)?|requisition|vacancy|position|link)\s+(?:is\s+)?(?:valid|expir\w*|clos\w*|deadline|end\w*|available until)|valid\s*through|expir(?:es|ation|y)\b|posted (?:on|until)|last updated)\b/i;

function calendarDate(raw) {
  const value = raw.replace(/(\d)(st|nd|rd|th)\b/i, '$1').replace('.', '');
  const iso = value.match(/^(20\d\d)-(\d\d)-(\d\d)$/);
  const numeric = value.match(/^(\d{1,2})\/(\d{1,2})\/(20\d\d)$/);
  const named = value.match(/^([a-z]+)\s+(\d{1,2}),?\s+(20\d\d)$/i);
  if (!iso && !numeric && !named) return null;
  const year = Number(iso?.[1] || numeric?.[3] || named?.[3]);
  const m = named ? monthNames.indexOf(named[1].slice(0, 3).toLowerCase()) + 1
    : Number(iso?.[2] || numeric?.[1]);
  const d = Number(iso?.[3] || numeric?.[2] || named?.[2]);
  const parsed = new Date(Date.UTC(year, m - 1, d));
  return parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d ? parsed : null;
}

export function isListingTiming(value, programId) {
  const text = String(value || '');
  const prior = unverifiedListingDates.get(programId);
  return listing.test(text) || Boolean(prior && [...text.matchAll(new RegExp(date, 'gi'))]
    .some(match => calendarDate(match[0])?.toISOString().slice(0, 10) === prior));
}

export function deadlineTimestamp(value) {
  const match = String(value || '').match(new RegExp(date, 'i'));
  return match ? calendarDate(match[0])?.getTime() ?? NaN : NaN;
}

export function openingDateFromText(text) {
  const match = text.match(new RegExp(
    '\\b(?:applications?|registration) (?:will |are |is )?opens? (?:on |from )?(' + date + ')\\b', 'i'));
  return match ? calendarDate(match[1])?.toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric',
  }) || '' : '';
}

export function usableDeadline(value, programId) {
  const text = String(value || '').trim();
  if (isListingTiming(text, programId) ||
      /\b(?:no (?:\w+ ){0,3}deadline|not (?:yet )?(?:listed|posted|confirmed|announced|published)|previous cycle|end of (?:the )?build window|rolling|boundary unclear|batch starts|event date|priority (?:application )?deadline|application window opens|event starts|posted|publication date|closing date for (?:the )?(?:posting|listing)|job posting|listing date|program starts|deadline unknown)\b/i.test(text)) return '';
  const matches = [...text.matchAll(new RegExp(date, 'gi'))];
  if (matches.length !== 1 || !calendarDate(matches[0][0])) return '';
  // The catalog stores reviewed dates with optional time and timezone details.
  // Free-form notes must contain an explicit application instruction.
  if (matches[0].index !== 0 && !applicationDateFromText(text)) return '';
  return text.split(';').find(part => part.includes(matches[0][0]))?.trim() || '';
}

// Dates must be attached to the application instruction, not just within a
// fixed distance. Generic labels are accepted at sentence boundaries.
export function applicationDateFromText(text) {
  const final = new Set();
  const ordinary = new Set();
  for (const match of text.matchAll(new RegExp('\\b' + date + '\\b', 'gi'))) {
    const before = text.slice(Math.max(0, match.index - 150), match.index)
      .replace(/\s+/g, ' ').trimEnd();
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 65);
    const label = before.replace(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?$/i, '').trimEnd()
      .replace(/(?:\s+(?:is|on|of|at)|[:–—-]|\s+\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?(?: [A-Z]{2,4})?)+\s*$/i, '').trimEnd();
    const trailing = /^\s+(?:student |volunteer |fellowship )*(?:application|registration) deadline\b/i.test(after);
    const explicit = /\b(?:(?:application|registration) deadline|deadline for (?:applications|registration)|apply by|submit (?:your |the )?(?:application |resume )?by|applications? (?:are |is )?(?:must be submitted by|due(?: by)?|accepted until|open until|will close|closes?)|registration closes|final deadline|application deadline by|applications? (?:are )?(?:now )?open through)$/i.test(label);
    const closing = /\bapplications?\b[^.!?;]{0,110}\band (?:will )?close$/i.test(label);
    if (/\b(?:listing|job posting|posting|requisition|advertisement|vacancy|previous cycle|last year|past cycle|priority|early action)\b[^.!?;]{0,25}$/i.test(label) && !/\bfinal (?:application )?deadline$/i.test(label)) continue;
    if (!trailing && !explicit && !closing && !/(?:^|[.!?;]\s+)deadline$/i.test(label)) continue;
    if (/\b(?:priority|early|preferred|recommendation|reference|nomination|project|video|demo|essay|assignment|challenge|abstract|previous|past|former|extended from|no|not) (?:\w+ ){0,2}deadline$/i.test(label)) continue;
    const parsed = calendarDate(match[0]);
    if (!parsed) continue;
    const formatted = parsed.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });
    (/\bfinal (?:application )?deadline$/i.test(label) ? final : ordinary).add(formatted);
  }
  const candidates = final.size ? final : ordinary;
  return candidates.size === 1 ? [...candidates][0] : '';
}

// Do not assign a precise cutoff to a date with an unknown time zone.
// After the last possible local day, ask for confirmation of a new cycle.
export function pastApplicationDate(item, now = Date.now()) {
  const date = usableDeadline(item.deadline, item.id || item.programId);
  return Boolean(date) && deadlineTimestamp(date) + 36 * 3600000 <= now;
}
