# Manual verification for blocked official sources

Use **Admin → Monitoring** to expand a failed source or open its source check in **Review**. Check the official link for the correct intake and location. Record the result and brief evidence with **Verify manually**. Keep personal data, private links and credentials out of the evidence. Choose “No confirmed window” for an official overview without an application window. A listing expiration alone cannot verify an application deadline.

Access denials and access challenges qualify immediately. Temporary failures and rate limits qualify after three consecutive failures. Unreadable pages flagged for review also qualify. Missing pages (404 or 410) require URL review.

## Validity

- A review defaults to 72 hours. All outcomes allow 24 hours. Closed or unconfirmed windows also allow seven days.
- If the official opening or closing time is known, enter the earlier expiry in local time. The server stores UTC and applies the earlier of the two limits. This field only limits review validity.
- Active reviews remove the duplicate source task. The failed fetch stays in the health chart and retries continue. Existing alert, delivery and URL decisions remain independent.
- Expiry is evaluated on read. The next readiness request returns the source to review without a cron job. Refresh Monitoring if a tab was offline.
- Verify again to renew or correct a review. Withdraw a review with a reason to end it early. Successful monitoring, replacement, disabling or a missing page supersedes the observation.

## Audit and release

The protected source verification API uses the existing shared Admin credential. The actor records the authenticated role, so it cannot distinguish individual people sharing that credential. History shows the original URL, fetch status and time, observation, evidence, save time, scheduled expiry and subsequent decisions. Older events remain accessible in pages of 20.

Apply D1 migration 029 before deploying the Worker and Pages. No new secrets, paid services or schedule changes are needed. The verification table is separate from beta measurement audits. Manual reviews have no effect on student listings, alert creation, delivery eligibility or email activation.
