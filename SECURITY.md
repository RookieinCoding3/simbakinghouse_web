# Sim Baking House — manual security setup

Everything in this file is a step that has to happen outside this codebase —
in the Firebase Console, the Google Cloud Console, or wherever the site is
hosted. None of it happens automatically just because the code is in the
repo. Nothing here has been run or verified by Claude Code; it's written
from the platform docs, not tested against your actual project.

## 1. Deploy the rules and index files

Editing the rules files in this repo does nothing to the live shop on its own.

- **Production** runs `firestore.production.rules` and `storage.rules`:
  `npm run test:rules`, then `npm run deploy:rules`.
- `firestore.rules` is the same plus the iPad stock app's permissions. It is
  for staging, and for production only when that app goes live. A plain
  `firebase deploy` goes to **staging** (`.firebaserc`), so it can't give the
  iPad app access to the live shop by accident.

The composite index in `firestore.indexes.json` (orders by `status` +
`createdAt`, both directions) is required for the admin order queue's
status tabs (`/admin`) — without it, every tab except "All" fails with a
"the query requires an index" error. Firestore normally hands you a direct
console link to create it the first time the query runs, which is often the
easiest path if the CLI isn't set up.

## 2. Create the admin account

`/admins/{uid}` has no client-writable path at all (by design — see the
comment in `firestore.rules`), so this can only be done from the Console:

1. Firebase Console → Authentication → add a user (email + password) for
   the shop owner. **If an admin account already exists for the iOS admin
   app**, the same email/password should work here unchanged — same
   Firebase project, same `isAdmin()` rule. Check before creating a new one.
2. Firebase Console → Firestore → `admins` collection → create a document
   whose **document ID is that user's UID** (from the Authentication tab).
   The document's contents don't matter — only its existence and ID.

## 3. Firebase App Check (Phase 5.3)

Defends every direct browser Firestore/Storage read or write against
scripted abuse. (`/api/orders` does not check App Check tokens; it has its
own rate limits, checkout timing check and WhatsApp code.) Optional until set up — the
site works identically without it, just without this extra layer.

1. Firebase Console → App Check → register this web app → provider:
   **reCAPTCHA v3** → create/paste a reCAPTCHA v3 site key (from
   [Google's reCAPTCHA admin console](https://www.google.com/recaptcha/admin)).
2. Set `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` in the deployment's environment
   variables to that site key. This makes the browser start attaching
   tokens (`lib/firebase/appCheck.ts`).
3. Firebase Console → App Check → Firestore, and → Storage → **Enforce**.
   Do this only after step 2 is live and working, or legitimate requests
   from a not-yet-updated deployment will start failing.

## 4. Order retention cleanup (Phase 5.5)

`/privacy` promises orders are deleted 12 months after they're placed.
`app/api/cron/cleanup-orders` implements the deletion; something still has
to call it on a schedule.

1. Set a `CRON_SECRET` environment variable (any long random string) in
   the deployment.
2. **On Vercel**: `vercel.json` already schedules this route daily at
   03:00. Vercel automatically sends `Authorization: Bearer $CRON_SECRET`
   for cron invocations once that env var is set — nothing else to do.
3. **Anywhere else**: point any external scheduler (a GitHub Actions cron
   workflow, cron-job.org, a server crontab running `curl`) at
   `https://<your-domain>/api/cron/cleanup-orders` with header
   `Authorization: Bearer <CRON_SECRET>`, on whatever schedule you like
   (daily is plenty). Running it by hand occasionally also satisfies the
   spec's "or a documented manual step" alternative — it doesn't have to
   be automated to start with.

Without step 1 the route always returns 500 and deletes nothing — the
retention promise in `/privacy` is not actually being kept until this is
wired up.

## 5. Backups (on since 25 Dec 2026)

- Daily Firestore backup, kept 14 days.
- Point-in-time recovery: any minute of the last 7 days.
- Delete protection: the database can't be deleted until it is switched off.
- Deleted or replaced files in Storage can be recovered for 7 days.

Check: `gcloud firestore backups list --project sim-baking-house`. Always
restore into a new database, compare, then copy back what is needed.

## 6. What was already checked (no action needed)

- No `.env*` file or service account JSON has ever been committed to this
  repo (checked full git history), and `.env.local`/`*.pem` are gitignored.
- `FIREBASE_PRIVATE_KEY`/`FIREBASE_CLIENT_EMAIL` are only read in
  `lib/firebase/admin.ts`, which is never imported from a Client Component
  — confirmed nothing under `'use client'` imports it, so these secrets
  never reach the browser bundle.

## 7. Protections in the order flow

- **Pickup QR**: the customer's QR holds a code derived (HMAC) from the order
  and the server secret. It is given out only while the order is `ready`, and
  only a signed-in admin can use it. A wrong code never completes an order.
  The bag tag QR has no code, so scanning it only opens the order.
- **Payment**: the DuitNow QR and receipt upload stay closed until the order
  is confirmed in the admin.
- **Order alerts** (`pushSubscriptions`): readable by the server only. The
  server calls only Apple, Google, Mozilla and Microsoft push addresses, and
  a device stops getting alerts once its owner is no longer an admin.
- **Packages**: run `npm audit --omit=dev` before each release.
- **Page policy** (`next.config.js`): the full Content-Security-Policy is
  enforced. A new outside service (App Check's reCAPTCHA, a chat widget, …)
  must be added to it first, or the browser blocks it.
