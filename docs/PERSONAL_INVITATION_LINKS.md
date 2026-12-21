# Personal invitation links

Apply Watch D1 migration `020_personal_invitation_links.sql` before deploying the Watch Worker. Deploy the frontend after the Worker. There is no Capture migration. Check that the Worker has its existing `CAPTURE_DB` binding, `WATCH_ADMIN_TOKEN` secret and the correct public origin. Link generation uses `INVITATION_APP_URL`, then `PUBLIC_APP_URL`, then `https://applyfirst.kellychen.dev`. Use the canonical HTTPS origin.

## Issuing a link

The trusted admin client calls `POST /invitations/issue` on the Watch Worker with the existing admin bearer token and a JSON body such as `{"email":"student@example.invalid"}`. Never put the admin token in the frontend. The email must match exactly one already registered invitation with status `sent` or `active`. A missing or ambiguous match returns 409. Check the registry before reissuing.

The 201 response includes `url` and `expiresAt`. Issuance does not send messages, mark the invitation sent, activate notifications or create a workspace. Use the complete URL, including the fragment, only for that recipient. Avoid logging it or wrapping it in a click tracker. Include their existing personal code as a fallback. The Worker cannot reconstruct that code from the hash.

## Email templates

Run `npm run dev` and open `/scripts/access-preview.html` for the three access messages with inactive sample links. The preview uses the same `buildAccessEmail` renderer as the Watch Worker. It never issues credentials or sends email.

For a manually prepared invitation or reminder, call `buildAccessEmail({ kind, firstName, url, code })` from `workers/access-emails.js` in the trusted outreach client. Use `invitation` or `reminder` for the kind. Supply the newly issued URL and the matching personal code from the private registry. Keep both out of logs. The result contains `subject`, `text` and `html`. Only the recovery request flow sends a returning access email.

## Access and revocation

- The frontend removes the fragment from the address bar and waits for **Continue to My Focus** before exchanging it. Reloading before continuing requires opening the original link again.
- New links expire seven days after issuance. Existing links keep their original expiry. Reissuing replaces any pending link. A redeemed session lasts up to 12 hours and survives refresh in the same tab when session storage is available. Reissuing does not sign out active sessions.
- Anyone who obtains an unused link can redeem it. Keep links and codes private. Pausing the invitation revokes all its links and sessions and blocks its code. Resuming requires a fresh link. If a personal code itself was disclosed, keep it paused and issue a new code.
- A confirmed waitlist record can prefill My Focus. A legacy invitation without a confirmed signup still opens the assigned workspace with manual setup. Existing preferences take priority. Opening a link never opts someone into email.
- Session and link secrets are stored as hashes in D1. The browser uses tab session storage for its session credential and skips the normal local workspace cache. Signing out clears the tab credential and requests server-side revocation.

## Returning to an existing workspace

Apply Watch migration `021_workspace_recovery.sql` before updating the Workers. Deploy Capture first, then Watch, then the frontend. The existing Capture service binding verifies the separate Turnstile action `recovery`. Watch needs its email binding and `ALERT_FROM_EMAIL`. Use the same canonical HTTPS origin as invitations.

The returning student link opens `#recover`. Enter the original invitation email, even if alerts go to another address. After Turnstile verification, `POST /recovery/request` returns the same acknowledgement for every address. Only one active or sent invitation matching that address with an existing workspace qualifies. The Worker limits requests to 30 per IP per hour and 3 per address per hour, with a minute between emails. Rate limits and delivery errors do not reveal account membership.

The email contains a single use link with a 15 minute lifetime. The page clears the fragment and waits for an explicit click before calling `POST /recovery/redeem`. A successful exchange starts a separate 12 hour tab session for the same workspace. Opening a recovery link grants no first activation shortcut. Recovery does not change an existing invitation, resend the permanent code or subscribe the student to alerts. Pausing, removing or reassigning the invitation revokes recovery access.

## Device sign in and sign out

Apply Watch migrations 020 through 022 in order before publishing the updated Workers. Deploy Capture and Watch before the Pages frontend. Include the root `functions/` directory in the Pages build. The same origin route `POST /api/device` requires HTTPS and targets the production ApplyFirst Watch Worker. For an isolated test deployment change the upstream to its test Worker first. Vite alone does not run Pages Functions.

Remembering a device is optional for invitation links, recovery links and manual codes. The default is a tab session for up to 12 hours. The frontend retires previously stored manual codes on upgrade, so returning users may need to sign in once. The personal code still works. Never use a personal code or a device token as a workspace URL parameter.

The Pages Function checks the request origin and holds the 30 day credential in a Secure, HttpOnly, SameSite=Strict host cookie. Local storage only records a nonsecret hint for automatic restore. Each restored tab gets a temporary credential, capped by the original device expiry. Restoring a tab cannot extend the deadline or grant the first activation shortcut.

Sign out removes the device record, revokes its tabs and expires the cookie. It leaves other devices and notification consent alone. A failed request locks the current view and offers a retry. Sign out must finish online for server revocation. Pausing or reassigning the invitation revokes all associated devices.

## Changes from multiple devices

Apply Watch migration `023_workspace_revisions.sql` before publishing the new Worker and frontend. Existing tabs must reload to use revision checks. A request without its required revisions fails with HTTP 428 instead of replacing newer data. Deploy the frontend and Worker together after the migration.

Workspace loads return a numeric `revision` and an independent `alertRevision`. Zero is reserved for creating a workspace. Include the last loaded or saved `revision` in each workspace save. A 409 means the caller must reload the state and reapply only its local changes. The frontend also checks for updates when the window regains focus. Bookmark additions and removals merge by program ID. For overlapping Focus changes, the latest saved value stays in place until the student chooses to restore their draft.

The alert form sends `workspaceRevision` and `alertRevision`. A subscription update checks both before verification and again at the database write. A background save of the same Focus settings is allowed. A successful update replaces the subscription and records its receipt in a single database transaction. Changes to subscription status, including unsubscribe, invalidate earlier forms. Merging a draft never grants consent or changes delivery.

## Local verification

The first email activation can use the redeemed session when the address matches the confirmed signup linked at issuance. Watch rechecks the active invitation, recipient, signup, consent and absence of earlier subscriptions. A single conditional insert protects against double submission. The public signup still requires Turnstile and email confirmation. Manual codes, edited email addresses and later changes use Turnstile through the Watch Worker's CAPTURE_SERVICE binding to applyfirst-capture before saving a subscription. Deploy the updated client before enforcing this binding so it forwards the token. Reload older tabs before changing settings.

Run `npm run watch:notifications:test` for the in-memory exchange, replay, revocation, fallback, Watch and activation checks. The suite uses synthetic recipients and simulated email delivery.
