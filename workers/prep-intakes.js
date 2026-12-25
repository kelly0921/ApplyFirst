import { careerPrepId, coursesId } from '../src/confirmed-watch.js';

const coursesPage = 'https://www.codepath.org/courses';
const coursesLink = 'https://applications.codepath.org/';
const requirements = 'https://apply.codepath.org/organizations/codepathorg/application/oneapp-funnel/versions/general/requirements';
const careerPortal = 'https://mlt.smapply.org/prog/careerprep2029_application/';
const closed = /\b(?:closed|unavailable|no longer (?:accepting|open)|not (?:currently )?(?:accepting|open)|not yet open|waitlist only|deadline (?:has )?passed)\b/i;

// Return evidence separately from free text. An Apply button alone cannot release a Watch.
export async function verifyPrepIntake(source, html, page, get, readBody) {
  const links = [...html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi, '')
    .matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  if (closed.test(page)) return false;
  if (source.program_id === careerPrepId) {
    return source.url === careerPortal && /2029 Career Prep Application/i.test(page) &&
      /Deadline\s+Feb(?:ruary)? 15,? 2027 11:59 PM \(EST\)/i.test(page) &&
      /Feb(?:ruary)? 15(?:th)?(?:,? 2027)?\s*[-–—]\s*Final/i.test(page) &&
      /college sophomore graduating in fall 2028/i.test(page) &&
      links.some(link => /^(?:https:\/\/mlt\.smapply\.org)?\/prog\/296016\/apply\/(?:\?next=\/prog\/careerprep2029_application\/)?$/.test(link));
  }
  if (source.program_id !== coursesId || source.url !== coursesPage ||
      !links.includes(coursesLink) || !/apply for spring 2027/i.test(page) ||
      !/apply by jan(?:uary)? 31\b/i.test(page) ||
      !/placement assessments are due by 11:59\s*pm ET on January 31, 2027/i.test(page)) return false;

  // Browser-verified Spring intake. Never follow a URL supplied by the page.
  const redirect = await get(coursesLink);
  if (![301,302,303,307,308].includes(redirect.status) ||
      ![requirements, requirements + '/'].includes(redirect.headers.get('location'))) return false;
  const form = await get(requirements + '/');
  if (form.status !== 200) return false;
  const body = await readBody(form);
  return /<script\b[^>]*\ssrc=["']\/static\/frontend\/browser\/main\.js(?:\?[^"']*)?["']/i.test(body) &&
    !closed.test(body) && !/captcha|access denied|verify you are human/i.test(body);
}

// Distinguish an explicit final cutoff from an earlier priority round.
export function applicationDeadline(text, fallback) {
  const date = String.raw`(?:[A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4})`;
  const final = text.match(new RegExp(String.raw`\bfinal (?:application )?deadline(?:\s+is)?\s*[:–—-]?\s*(${date})\b`, 'i'));
  if (final && /\d{4}$/.test(final[1])) {
    const value = final[1].replace(/(\d)(st|nd|rd|th)\b/i, '$1').replace(/(\d) (\d{4})$/, '$1, $2');
    if (Number.isFinite(Date.parse(value))) return value;
  }
  if (!fallback) return '';
  const before = text.slice(0, text.indexOf(fallback));
  return /\bpriority(?: (?:application|review))? deadlines?(?: is)?\s*[:–—-]?\s*$/i.test(before) ? '' : fallback;
}
