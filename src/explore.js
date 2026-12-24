export const exploreId = 'microsoft-explore-watch';
export const exploreYears = ['Freshman', 'Sophomore'];
export const exploreCycle = 'Summer 2027';

export function exploreKey(year) {
  return exploreYears.includes(year) ? exploreId + '/2027-v1/' + year : '';
}

export function exploreYear(key) {
  return exploreYears.find(year => exploreKey(year) === key);
}

export function exploreJobUrl(url) {
  return /^https:\/\/(?:apply\.careers\.microsoft\.com\/careers\/job|careers\.microsoft\.com\/v2\/global\/en\/job)\/\d+\/?$/.test(url);
}

// Scheduling estimates only. Never treat an expected month as an opening.
export function exploreHours(date) {
  const month = new Date(date).getUTCMonth() + 1;
  return month >= 8 && month <= 10 ? 24 : 168;
}

export function nextExploreCheck(date) {
  const start = new Date(date);
  const next = new Date(start.getTime() + exploreHours(start) * 3600000);
  const august = new Date(Date.UTC(start.getUTCFullYear(), 7, 1));
  return (start < august && next > august ? august : next).toISOString();
}
