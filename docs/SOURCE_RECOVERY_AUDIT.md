# Source recovery audit · December 25, 2026 UTC

Read-only production D1 snapshot before deployment. All 25 source records still had a fetch error. Eight programs had an active Watch selection. The nine selections can include the same person more than once. An active selection does not imply email consent. Twelve records had no prior error-free snapshot in the retained history.

## What needs a decision

- **Bloomberg NextGen Leadership Summit** has two Watch selections, 11 consecutive failed checks and no pending replacement URL. Verify the exact cycle and official event link first. A missing event page does not prove closure.
- **Discover Citadel, Inside HRT and Goldman Sachs Emerging Leaders** each have an active Watch selection and repeated access denials. Check the official sources manually. The Worker has no successful snapshot for these three records.
- **NVIDIA Ignite and L’Oréal** returned 404 to the Worker, but the linked official pages were readable in a separate check. Keep the URLs pending a fresh Worker verification.
- **Five SIG timeouts, three Workday rate limits and Code2040’s service error** qualify for automatic retry based on current streaks. Verify Code2040 manually if it fails again. The five SIG failures share a host and all five have prior successful snapshots.

## All affected sources

Each link is the URL monitored by ApplyFirst. The independent check used the web reader, which may return cached content. Readability does not confirm a current application, new opening, valid deadline or successful Worker recovery. Inconclusive means the reader could not access the page. The three Workday responses contained no readable lines. Pending URLs have not been approved.

| Official page | Last Worker result | Watch selections | Prior error-free snapshots | Pending URLs | Independent check | Next action |
|---|---|---:|---:|---:|---|---|
| [Capital Markets Discovery Program](https://careers.sig.com/machine-learning-engineering/jobs/11259?lang=en-us) | Timeout | 0 | 10 | 3 | Inconclusive | Retry with backoff |
| [First-Year Quantitative Trading Discovery Event](https://careers.sig.com/jobs/11571?lang=en-us) | Timeout | 1 | 3 | 5 | Inconclusive | Retry with backoff |
| [Growth Equity Discovery Program](https://careers.sig.com/jobs/11191?lang=en-us) | Timeout | 0 | 1 | 2 | Inconclusive | Retry with backoff |
| [Quantitative Trading & Strategy Discovery Program](https://careers.sig.com/jobs/11148) | Timeout | 1 | 23 | 8 | Inconclusive | Retry with backoff |
| [Trading System Engineer Discovery Program](https://careers.sig.com/predictions/jobs/11491?lang=en-us) | Timeout | 1 | 23 | 7 | Inconclusive | Retry with backoff |
| [Student Leaders](https://about.bankofamerica.com/en/making-an-impact/student-leaders) | 403 | 0 | 0 | 2 | Page readable | Check access and official alternatives |
| [Agentic AI Program — Summer 2027](https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/56270638773275-How-do-I-apply-to-the-Break-Through-Tech-Agentic-AI-Program) | 403 | 0 | 0 | 0 | Page readable | Check access and official alternatives |
| [AI Program — Summer/Fall 2027](https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/54057675102235-2026-2027-Key-Admissions-Dates-and-Deadlines) | 403 | 0 | 30 | 2 | Page readable | Check access and official alternatives |
| [Conference Travel Grant](https://www.citadel.com/careers/programs-and-events/conference-travel-grant/apply-for-the-conference-travel-grant-other/) | 403 | 0 | 0 | 0 | Page readable | Check access and official alternatives |
| [Datathon](https://www.citadel.com/careers/programs-and-events/datathons/) | 403 | 0 | 0 | 1 | Page readable | Check access and official alternatives |
| [Discover Citadel](https://www.citadel.com/careers/programs-and-events/discover-citadel/apply/) | 403 | 1 | 0 | 0 | Page readable | Check access and official alternatives |
| [Trading Invitational](https://www.citadel.com/careers/programs-and-events/the-trading-invitational/) | 403 | 0 | 0 | 2 | Inconclusive | Verify exact program page |
| [Women’s Datathon 2027](https://www.citadel.com/careers/programs-and-events/datathons/apply-womens-datathon/) | 403 | 0 | 0 | 3 | Page readable | Check access and official alternatives |
| [Emerging Leaders Series](https://www.goldmansachs.com/careers/students/programs-and-internships/americas/emerging-leaders-series) | 403 | 1 | 0 | 0 | Page readable | Check access and official alternatives |
| [Possibilities Series](https://www.goldmansachs.com/careers/students/programs-and-internships/americas/possibilities-series) | 403 | 0 | 0 | 0 | Page readable | Check access and official alternatives |
| [Explore HRT](https://www.hudsonrivertrading.com/hrt-job/explore-hrt/) | 403 | 0 | 0 | 4 | Page readable | Check access and official alternatives |
| [Inside HRT](https://www.hudsonrivertrading.com/student-opportunities/) | 403 | 1 | 0 | 0 | Page readable | Check access and official alternatives |
| [Women in Trading & Technology (WiTTI)](https://www.hudsonrivertrading.com/student-opportunities/) | 403 | 0 | 4 | 0 | Page readable | Check access and official alternatives |
| [NextGen Leadership Summit](https://bloomberg.avature.net/events/EventDetailsPage?jobId=21511&source=LinkedIn&tags=lvalleburgue) | 404 | 2 | 6 | 0 | Inconclusive | Verify event and replacement first |
| [L'Oréal USA Fellowship Program](https://careers.loreal.com/en/job/new-york/2027-l-oreal-usa-fellowship-program/3456/46557101440) | 404 | 0 | 3 | 0 | Page readable | Recheck original URL before replacement |
| [NVIDIA Ignite](https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/) | 404 | 1 | 12 | 8 | Page readable | Recheck original URL before replacement |
| [Investors of Tomorrow](https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406) | 429 | 0 | 21 | 6 | No readable text | Respect cooldown and retry |
| [Software Engineering Fellowship](https://cmegroup.wd1.myworkdayjobs.com/en-US/cme_careers/job/Software-Engineering-Fellowship---Summer-2027_34824) | 429 | 0 | 7 | 2 | No readable text | Respect cooldown and retry |
| [Investment Banking Insight Day](https://hl.wd1.myworkdayjobs.com/Campus/job/New-York-NY-USA/XMLNAME-2026-Houlihan-Lokey-Investment-Banking-Insight-Day_R3628) | 429 | 0 | 12 | 0 | No readable text | Respect cooldown and retry |
| [Code2040 Fellows Program](https://programs.code2040.org/pages/fellows) | 503 | 0 | 0 | 0 | Inconclusive | Respect cooldown and retry |

## Release checks

Apply D1 migration 027 after migration 026 and before switching Worker code. Confirm the migration preserved disabled sources and earlier due times. Verify automatic retries in Monitoring after the next scheduled runs. Check for a new successful snapshot and a cleared failure count before marking any incident resolved. Use Review for persistent failures and URL approval. The migration does not replace URLs or change eligibility, notification consent or spending limits.
