import { intakeAcceptsAlerts } from '../src/confirmed-watch.js';

const host = 'https://breakthroughtechadmissions.zendesk.com';
const articles = new Map([
  ['break-through-tech-ai-program', '54057675102235'],
  ['break-through-tech-agentic-ai', '56270638773275'],
]);

// The published Help Center JSON represents the same article as the student link.
// Only use it for these exact intakes. Never follow a URL supplied by the payload.
export function admissionsEndpoint(source) {
  const id = articles.get(source.program_id);
  return id && source.url?.startsWith(host + '/hc/en-us/articles/' + id + '-')
    ? host + '/api/v2/help_center/en-us/articles/' + id + '.json' : null;
}

export function admissionsText(source, payload, normalize) {
  const a = payload?.article;
  if (!admissionsEndpoint(source) || !a || a.draft !== false || a.locale !== 'en-us' ||
      String(a.id) !== articles.get(source.program_id) || a.html_url !== source.url ||
      typeof a.body !== 'string' || !normalize(a.body)) {
    throw new Error('Check the published admissions article and intake before resuming monitoring.');
  }
  const page = normalize(a.body);
  if (source.program_id === 'break-through-tech-agentic-ai') return page;
  // The dates article also lists Sprinternships, Agentic AI and a closed winter intake.
  const blocks = page.split(/(?=Break Through Tech (?:AI Program|Agentic AI Program|Sprinternships?)\s*\()/i);
  const matches = blocks.filter(block => /^Break Through Tech AI Program \(Summer\s*\/\s*Fall 2027\)/i.test(block) &&
    /Summer\s*\/\s*Fall 2027 AI Program/i.test(block));
  if (matches.length !== 1) throw new Error('Verify the Summer/Fall 2027 AI Program section.');
  return matches[0].trim();
}

export function admissionsSignal(id, page, now) {
  if (!articles.has(id)) return null;
  if (id === 'break-through-tech-agentic-ai') {
    if (/Summer 2027 Agentic AI program will open in early 2027/i.test(page) &&
        !/Summer 2027 Agentic AI program (?:is|are|has|now)/i.test(page)) return 'upcoming';
    return 'review';
  }
  if (!intakeAcceptsAlerts(id, now)) return 'expired';
  if (/^Break Through Tech AI Program \(Summer\s*\/\s*Fall 2027\)/i.test(page) &&
      /application is now open/i.test(page) &&
      (page.match(/applications are due by/gi) || []).length === 1 &&
      /applications are due by March 1, 2027\b/i.test(page) && /apply now/i.test(page) &&
      !/closed|no longer|not accepting|deadline passed|waitlist|not open/i.test(page)) return 'open';
  return 'review';
}
