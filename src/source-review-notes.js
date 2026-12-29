// Dated observations for Admin only. Never feed these into the classifier or delivery.
const observations = new Map([
  ['sig-quant-trading-strategy-discovery-2027', {
    url: 'https://careers.sig.com/jobs/11148',
    note: 'SIG job 11148 timed out three times. The snapshot contains a listing expiration. Verify the New York application cutoff separately.',
  }],
  ['citadel-conference-travel-grant', {
    url: 'https://www.citadel.com/careers/programs-and-events/conference-travel-grant/apply-for-the-conference-travel-grant-other/',
    note: 'The form is for unlisted conferences. Verify the specific conference and grant terms before treating it as an opening.',
  }],
  ['citadel-datathon-watch', {
    url: 'https://www.citadel.com/careers/programs-and-events/datathons/',
    note: 'The January 11 deadline belongs to the Women’s Datathon. Do not reuse it for the general competition.',
  }],
  ['citadel-discover-watch', {
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply/',
    note: 'The US application lists March 5, 2027. Retain the US form and verify eligibility and availability again before release.',
  }],
  ['citadel-trading-invitational-watch', {
    url: 'https://www.citadel.com/careers/programs-and-events/the-trading-invitational/',
    note: 'The event overview does not establish an application window. Look for a dated invitation for the correct region.',
  }],
  ['citadel-womens-datathon-2027', {
    url: 'https://www.citadel.com/careers/programs-and-events/datathons/apply-womens-datathon/',
    date: '2026-12-28',
    note: 'Miami deadline January 11. Recheck fields and terms by January 4. Keep delivery held until confirmed.',
  }],
  ['goldman-sachs-emerging-leaders-series', {
    url: 'https://www.goldmansachs.com/careers/students/programs-and-internships/americas/emerging-leaders-series',
    note: 'The listed intake is closed. Spring 2027 program dates do not mean applications reopened.',
  }],
  ['goldman-sachs-possibilities-series', {
    url: 'https://www.goldmansachs.com/careers/students/programs-and-internships/americas/possibilities-series',
    note: 'The listed application is closed. Wait for a new application window.',
  }],
  ['hrt-explore-hrt-us', {
    url: 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/',
    date: '2026-12-28',
    note: 'The December 26 intake review confirmed all four locations including Mumbai. Job 636 blocked a fresh check. Recheck before release.',
  }],
  ['hrt-inside-hrt', {
    url: 'https://www.hudsonrivertrading.com/student-opportunities/',
    note: 'The spring NYC program is listed without a confirmed application. The Apply Today link belongs to Explore HRT.',
  }],
  ['hrt-women-trading-technology', {
    url: 'https://www.hudsonrivertrading.com/student-opportunities/',
    note: 'January 2027 applications are closed. Check for a dated January 2028 application before release.',
  }],
  ['bloomberg-nextgen-leadership-summit', {
    url: 'https://bloomberg.avature.net/events/EventDetailsPage?jobId=21511&source=LinkedIn&tags=lvalleburgue',
    note: 'The previous New York summit link returns 404. Look for an exact NextGen event page. Do not substitute a full-time job or a general careers page.',
  }],
  ['loreal-usa-fellowship-2027', {
    url: 'https://careers.loreal.com/en/job/new-york/2027-l-oreal-usa-fellowship-program/3456/46557101440',
    note: 'The 2027 fellowship posting lists December 31, 2026. Recheck reference 254788 before changing the application link.',
  }],
  ['nvidia-ignite', {
    url: 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/',
    note: 'The university overview describes Ignite. Require a live Ignite posting with a matching track and location.',
  }],
  ['bank-of-america-student-leaders', {
    url: 'https://about.bankofamerica.com/en/making-an-impact/student-leaders',
    note: 'The official FAQ lists February 15, 2027 at 11:59 PM Eastern. Confirm eligible markets and rising sophomore requirements.',
  }],
  ['break-through-tech-agentic-ai', {
    url: 'https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/56270638773275-How-do-I-apply-to-the-Break-Through-Tech-Agentic-AI-Program',
    note: 'Summer 2027 dates are pending. The interest form is for updates and the winter cycle is closed.',
  }],
  ['break-through-tech-ai-program', {
    url: 'https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/54057675102235-2026-2027-Key-Admissions-Dates-and-Deadlines',
    note: 'Use the Summer/Fall 2027 section and March 1 deadline. The earlier January deadline applies to Sprinternships.',
  }],
]);

export function manualSourceReview(item) {
  const review = observations.get(item.programId);
  return item.lastErrorMessage && review && review.url === item.url
    ? { date: review.date || '2026-12-25', note: review.note } : null;
}
