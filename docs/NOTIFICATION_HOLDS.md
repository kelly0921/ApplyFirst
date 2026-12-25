# Notification review · December 25, 2026 UTC

Read-only production D1 review, compared with the local catalog and its monitoring rules. These are internal delivery decisions. Application dates and eligibility have not been independently reverified with each organization.

## Local follow-up on the four category exclusions

The snapshot below predates the following changes. Production records are unchanged. The local catalog uses versioned eligibility confirmations for three specific intakes. A ready catalog row permits Watch setup. It does not establish an opening. All three are excluded from Focus and direct sends, including manual sends. Existing watchers must confirm the updated requirements.

| Intake | Scheduled delivery rule |
|---|---|
| [MLT Career Prep 2029](https://mlt.smapply.org/prog/careerprep2029_application/) | Verify the cohort, application link and February 15 final cutoff. January 15 is a general round. |
| [CodePath Spring 2027](https://www.codepath.org/courses) | Verify the Spring application and assessment dates, expected redirect and portal loader. The [eligibility screen](https://applications.codepath.org/) was reviewed in a browser. The Worker cannot read the rendered JavaScript form. Stop at the January 31 assessment cutoff. |
| [SEO Core](https://tech.seo-usa.org/) | Watch setup only. Verify the 2027 Core form and reconcile the [FAQ](https://tech.seo-usa.org/tech-developer-frequently-asked-questions/) before changing the release gate. Academy evidence cannot release Core. |
| [ACM-W](https://women.acm.org/scholarships/) | Keep monitoring only. The February deadline applies to April and May conferences. |

MLT and CodePath require evidence less than 24 hours old. Recheck both official pages after reseeding. Do not replay older candidates. The CodePath monitor uses up to two additional ordinary HTTP requests per current intake check with the existing schedule and search budgets.

## Pending alerts at the time of review

Production still has 20 pending rows. The [queue simulation](QUEUE_RECONCILIATION.md) removes five superseded rows locally. Of the 15 current rows, Microsoft Explore, MLT Ascend Career Accelerator and SEO Tech Developer First Year Academy require the scheduled planner. A ready catalog flag does not establish a qualifying posting, confirmed eligibility or a recipient. None of those three can be sent manually.

| Held program | Current blocker and evidence | Review needed |
|---|---|---|
| ACM-W Research Conference Scholarships | Category excluded. Dates changed. | Decide whether conference funding warrants alerts before checking the next eligible conference window. |
| CodePath Career Ready Courses | Category excluded. An opening was detected without a confirmed course deadline. | Verify the course and cohort and review the prep program policy. |
| MLT Career Prep | Category excluded. The monitor marked the deadline passed. | Separate the technology priority date from the later final date before considering an exception. |
| SEO Tech Developer Core | Category excluded. Dates changed. | Check the Core cohort separately from First Year Academy and review the prep program policy. |
| Virtu Women’s Winternship | Current cycle timing missing. Follow-up requested. | Confirm the current application window and applicable location. |
| Weiss Underclassmen Fellowship | Current cycle timing missing. Exact posting needed. | Verify a current posting and application dates. |
| Amazon Future Engineer Scholarship | Delivery disabled in the catalog. The local funding category is also excluded. | Review the funding policy and distinguish the student deadline from the recommendation deadline. |
| MLH Open Source Fellowship | Delivery disabled and unverified. Source conflicts with the audit. | Reconcile the track and current intake against an official application. |
| MLH Web3 Engineering Fellowship | Delivery disabled and unverified. Source conflicts with the audit. | Confirm the track still accepts applications separately. |
| Develop for Good Student Projects | Official verification missing. The monitor flagged an application form. | Verify the student form, partner cycle, eligibility and window. |
| Perella Weinberg Advisory Prep Program | Timing-only exception unavailable. The monitor marked a deadline passed. | Check the next cycle. Clear stale review only after checking the evidence. |
| Standard Chartered Spring Insight US | Timing-only exception unavailable. Dates changed. | Verify the specific US posting, current dates and application state. |

The final two need a dated, high-confidence live opening with fresh successful checks, a matching URL and no unresolved newer review for conditional Watch delivery. Clearing the queue alone is insufficient. No holds were removed.

## What Activity can establish

At review time D1 held 75 provider-accepted batch records and four direct records with zero matching duplicates. These counts include internal accounts. A batch can contain several opportunities. Historical records show the latest state of each batch or direct delivery, not individual retries or proof of inbox receipt.

Apply migration 028 after earlier migrations before rolling out the Worker. No backfill is needed for existing delivery records. The unified view excludes a duplicate direct record only when the immediate batch matches the same candidate, subscription and channel. Beta Metrics uses the same exclusion while keeping its student filters and program-level attribution.

New decisions are recorded on actual runs, including onboarding, scheduled or forced planning, direct Watch and manual send attempts. Previews do not write decisions. Search by program slug, reference or stored reason such as `frequency_capped`. Use a batch reference to trace failures and retries. A recipient-level outcome summarizes the planner result. Expand the row for individual program reasons.

The log starts at rollout. The planner records evaluated subscriptions, explicit watches and matched Focus programs. It does not create a record for every unrelated program or for people filtered out before planning, including inactive or unsubscribed accounts. Direct attempts with zero eligible subscriptions record the aggregate reason. No past skips are inferred. Consent, exclusions and delivery limits remain in force.

Diagnostics use internal references, omit addresses, tokens and provider payloads, and expire on subsequent writes after 30 days. Deleting a subscription cascades to its linked decisions. A logging failure emits a warning and does not repeat delivery. The feature uses existing D1 and Worker resources. It adds database reads, storage and writes on rollout but no new service, search activity, schedule or higher quota.
