# Personal invitation links

Apply Watch D1 migration `020_personal_invitation_links.sql` before deploying the Watch Worker. Deploy the frontend after the Worker. There is no Capture migration. Check that the Worker has its existing `CAPTURE_DB` binding, `WATCH_ADMIN_TOKEN` secret and the correct public origin. Link generation uses `INVITATION_APP_URL`, then `PUBLIC_APP_URL`, then `https://applyfirst.kellychen.dev`. Use the canonical HTTPS origin.

## Issuing a link

The trusted admin client calls `POST /invitations/issue` on the Watch Worker with the existing admin bearer token and a JSON body such as `{"email":"student@example.invalid"}`. Never put the admin token in the frontend. The email must match exactly one already registered invitation with status `sent` or `active`. A missing or ambiguous match returns 409. Check the registry before reissuing.

The 201 response includes `url` and `expiresAt`. Issuance does not send messages, mark the invitation sent, activate notifications or create a workspace. Use the complete URL, including the fragment, only for that recipient. Avoid logging it or wrapping it in a click tracker. Include their existing personal code as a fallback. The Worker cannot reconstruct that code from the hash.

## Access and revocation

- The frontend removes the fragment from the address bar and waits for **Continue to My Focus** before exchanging it. Reloading before continuing requires opening the original link again.
- New links expire seven days after issuance. Existing links keep their original expiry. Reissuing replaces any pending link. A redeemed session lasts up to 12 hours and survives refresh in the same tab when session storage is available. Reissuing does not sign out active sessions.
- Anyone who obtains an unused link can redeem it. Keep links and codes private. Pausing the invitation revokes all its links and sessions and blocks its code. Resuming requires a fresh link. If a personal code itself was disclosed, keep it paused and issue a new code.
- A confirmed waitlist record can prefill My Focus. A legacy invitation without a confirmed signup still opens the assigned workspace with manual setup. Existing preferences take priority. Opening a link never opts someone into email.
- Session and link secrets are stored as hashes in D1. The browser uses tab session storage for its session credential and skips the normal local workspace cache. Signing out clears the tab credential and requests server-side revocation.

## Local verification

The first email activation can use the redeemed session when the address matches the confirmed signup linked at issuance. Watch rechecks the active invitation, recipient, signup, consent and absence of earlier subscriptions. A single conditional insert protects against double submission. The public signup still requires Turnstile and email confirmation. Manual codes, edited email addresses and later changes use Turnstile through the Watch Worker's CAPTURE_SERVICE binding to applyfirst-capture before saving a subscription. Deploy the updated client before enforcing this binding so it forwards the token. Reload older tabs before changing settings.

Run `npm run watch:notifications:test` for the in-memory exchange, replay, revocation, fallback, Watch and activation checks. The suite uses synthetic recipients and simulated email delivery.
