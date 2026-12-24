import { extractJsonLdObjects } from './source-adapters.js';
import { exploreJobUrl, exploreCycle } from '../src/explore.js';

// Require a single job with its own audience, dates and location. The overview,
// recommendations, search snippets and unrelated page text cannot establish any of these.
export function explorePosting(url, html, now) {
  if (!exploreJobUrl(url)) return null;
  const jobs = extractJsonLdObjects(html).filter(item => item['@type'] === 'JobPosting');
  if (jobs.length !== 1) return null;
  const job = jobs[0];
  const title = String(job.title || '');
  const us = [].concat(job.jobLocation || []).map(location => location?.address?.addressCountry);
  if (!us.length || !us.every(country => /^(US|USA|United States|United States of America)$/i.test(country?.name || country)) ||
      !/^Microsoft(?: Corporation)?$/i.test(job.hiringOrganization?.name) ||
      !/\b(?:Explore Microsoft|Microsoft Explore|Explore Program)\b/i.test(title) ||
      !/\bintern(?:ship)?\b/i.test(title) || /\b(senior|india|graduate student)\b/i.test(title)) return null;
  const first = /\b(?:(?:first|1st)[ -]year|freshman)\b/i.test(title);
  const second = /\b(?:(?:second|2nd)[ -]year|sophomore)\b/i.test(title);
  const details = title + ' ' + String(job.description || '').replace(/<[^>]+>/g, ' ');
  const seasons = details.match(/\b(?:spring|summer|fall|winter)\s+20\d\d\b/gi) || [];
  if (first === second || /\b(?:first|second|1st|2nd)\s*(?:and|or|&|\/)\s*(?:first|second|1st|2nd)\b/i.test(title) ||
      !seasons.length || seasons.some(s => s.toLowerCase() !== exploreCycle.toLowerCase())) return null;
  const id = url.split('/').filter(Boolean).at(-1);
  if (String(job.identifier?.value) !== id || (job.url && job.url !== url)) return null;
  const visible = html.replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  if (!/<(?:button|a)\b(?![^>]*(?:disabled|hidden))[^>]*>\s*Apply now\s*<\/(?:button|a)>/i.test(visible) ||
      /\b(closed|expired|no longer|not accepting|unavailable|not found|filled)\b/i.test(visible.replace(/<[^>]+>/g, ' ') + ' ' + details)) return null;
  // Missing or timezone-ambiguous expiry must go back to review.
  if (!/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?$/.test(job.validThrough) ||
      !(Date.parse(job.datePosted) <= Date.parse(now) && Date.parse(now) < Date.parse(job.validThrough))) return null;
  return { year: first ? 'Freshman' : 'Sophomore', until: job.validThrough };
}
