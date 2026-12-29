// Keep quoted phrases and path case intact. Rotate scheduled variants only.
export function planQueries(item, scheduled, at) {
  const queries = [...new Map(item.discoveryQueries.map(q =>
    [q.query.trim().replace(/\s+/g, ' '), q])).values()];
  if (!scheduled || queries.length < 2 || item.programId === 'microsoft-explore-watch') return queries;
  const interval = Math.max(1, Number(item.discoveryCheckIntervalHours) || 72);
  const offset = Math.floor(Date.parse(at) / (interval * 3600000)) % queries.length;
  return queries.slice(offset).concat(queries.slice(0, offset));
}

// Only suggest links already present on an official page. No crawling, no status change.
export function directoryLinks(source, html) {
  if (source.source_volatility !== 'moving_cycle_page' || !URL.canParse(source.url)) return [];
  const base = new URL(source.url);
  const tokens = new Set(source.program_name.toLowerCase().match(/[a-z]{4,}/g) || []);
  for (const word of ['program','programs','student','students','apply','application','internship','internships','summer','career','careers']) tokens.delete(word);
  const found = new Map();
  for (const match of html.matchAll(/<a\b[^>]{0,1200}?\bhref\s*=\s*["']([^"']{1,600})["'][^>]{0,500}>([^<]{3,180})<\/a>/gi)) {
    const title = match[2].trim();
    const link = URL.parse(match[1],base);
    if (!link || link.protocol !== 'https:' || link.origin !== base.origin || link.username || link.password ||
        link.search || link.hash || link.pathname.replace(/\/$/,'') === base.pathname.replace(/\/$/,'') ||
        link.href === source.previous_url || !/\b(apply|application|fellowship|internship|program|cohort)\b/i.test(title)) continue;
    const matches = (title.toLowerCase().match(/[a-z]{4,}/g) || []).filter(word=>tokens.has(word));
    if (new Set(matches).size < 2) continue;
    found.set(link.href, { candidateUrl:link.href, title });
    if (found.size >= 2) break;
  }
  return [...found.values()];
}
