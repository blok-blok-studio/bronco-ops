# Bronco Ops: path to full production

Status: the app is live and safe to use as Colton's command center today. Jobs,
customers, and settings run through a shared Postgres database (Phase 1 done);
texts shown in the app are simulated, and the checkout only accepts the demo
test card. The steps below turn each remaining simulation real. Items marked
**(Chase)** need an account or key only a human can create.

## Interim safeguards already live

- Ops board and settings are behind per-user logins plus a crew passcode
  (`OPS_PASSCODE` env var). `OPS_PASSCODE` and `SESSION_SECRET` are required in
  production — the app fails closed if either is unset (no weak default) — and
  both are set on the current deployment.
- `/book` submissions hand the customer a prefilled text to Colton's number,
  so real leads are never lost to browser storage.
- `/pay` refuses anything except the documented 4242 demo card and tells real
  customers how to actually pay.

## Phase 1: shared database — DONE 2026-07-16

Prisma Postgres is live. All jobs/customers/messages/newsletter/settings run
through /api/state, /api/job/[id] and /api/actions (lib/server/ops.js) against
the database. Cross-device board sync, real /book leads and phone-to-phone GPS
relay all verified. Legacy localStorage data auto-imports on first crew visit.

Per-user logins shipped same day: Colton, Luke and Chase each sign in with a
personal password (first login bootstraps with the crew passcode + sets the
password; scrypt-hashed). Sessions are bound to the user and every crew action
writes an AuditLog row (who, what, which job, when) for the paper trail.

## Phase 2: real payments (Stripe)

The Money tab's read-only Stripe feed is wired: with `STRIPE_SECRET_KEY` set it
loads live/test balances, the newest balance transactions and fees, and recent
bank payouts through an authenticated server route. The key never reaches the
browser, office users can refresh the one-minute cache, and tech sessions are
denied from the company-wide feed.

Still required for customer payment processing:

1. **(Chase/Colton)** Finish the Bronco Plumbing Stripe profile/verification,
   add a least-privilege read key as `STRIPE_SECRET_KEY` in Vercel for the Money
   feed, and add `STRIPE_WEBHOOK_SECRET` when the event destination is created.
2. Replace the simulated card form with Stripe Checkout sessions (hosted by
   Stripe, PCI handled, Klarna/Affirm financing enabled there).
3. Point the Stripe webhook at `/api/stripe/webhook` (stub already in place)
   so paid invoices flip the board automatically.

## Phase 3: real phone + texting (Twilio)

1. **(Chase)** Create the Twilio account, buy a DFW-area number, set
   `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY`, `TWILIO_API_SECRET`,
   `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER`, `PUBLIC_BASE_URL`, and
   `FORWARD_TO_NUMBER` in Vercel. Use a Standard API key for outbound REST
   calls; keep the account's primary Auth Token because Twilio uses it to sign
   inbound webhooks. Complete A2P 10DLC registration (required
   for business SMS in the US, takes days, start early).
2. Point the number's voice webhook at `/api/twilio/voice` (stub: ring Colton
   first, AI answers on miss) and SMS webhook at `/api/twilio/sms` (wired:
   inbound texts land on the sender's job thread and notify the crew). Use
   absolute URLs on `PUBLIC_BASE_URL`'s domain — signature verification
   depends on it.
3. Outbound texts are already wired: `pushSms` in `lib/server/ops.js` sends
   through Twilio (`lib/server/sms.js`) when the account SID, sending number,
   and complete API-key pair exist. During rollout only, the account SID +
   Auth Token remain a legacy REST fallback. Without either credential pair,
   texts stay a toast-only simulation. Going live also reveals the crew
   compose box on the job thread. Run the `normalize_customer_phone` migration
   (`sfw npm exec -- prisma migrate deploy`) so inbound sender matching is exact.
4. Also already wired, live the moment the keys exist:
   - **Missed calls**: no answer in 18s → caller gets a booking-link
     auto-text and the voicemail prompt; the transcription callback turns
     the voicemail into a board job (source "Missed Call", urgency guessed
     from keywords like "leak"/"burst"). Answered calls hang up clean.
   - **STOP/START compliance**: opt-out keywords pause all auto-texts to
     that number (tracked in the `smsOptOuts` setting; Twilio also blocks
     carrier-side) and the thread/toast say so instead of pretending to send.
   - **Delivery receipts**: `/api/twilio/status` flags bounced texts in the
     thread ("Not delivered") and notifies the crew to call instead.
   - **Crew pings**: set `CREW_NOTIFY_NUMBERS` (comma-separated cells) to
     text the crew on new leads, customer replies, missed calls and
     voicemails.

## Phase 4: AI answering (ElevenLabs agent, Claude as its LLM)

Fully wired app-side — see `docs/ai-receptionist-setup.md` for the one-time
console setup. Missed calls hand the live caller to an ElevenLabs agent
(register-call API keeps our Twilio number and ring-Colton-first flow); the
signed post-call webhook (`/api/elevenlabs/post-call`) creates the board job
(source "Missed Call", AI badge, urgency auto-flagged), texts the caller a
confirmation, and pings the crew. Falls back to the voicemail + booking-link
flow if ElevenLabs is unconfigured or down.

1. **(Chase)** Create the agent per the setup doc, then set
   `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_WEBHOOK_SECRET`.
   (No separate `ANTHROPIC_API_KEY` — Claude is selected as the agent's LLM
   inside ElevenLabs.)
2. Still open: the same rules engine answering inbound texts within
   guardrails (`/api/twilio/sms` currently records + notifies, no auto-reply).

## Phase 5: polish for real use

- Custom domain (e.g. broncoplumbing.com) on Vercel, `/book` on the Google
  Business Profile booking field, review QRs re-printed with the real domain.
- Attorney review of the service-agreement template (it says so in its
  footer; keep that until reviewed).
- Remove demo-only affordances (Simulate missed call, demo guide, demo card).

Newsletter sends via Resend with tokened one-tap unsubscribe are already built
(`lib/server/email.js`, `/api/unsubscribe`). To make sends actually leave,
set `RESEND_API_KEY` in Vercel and verify the `EMAIL_FROM` domain in Resend;
without the key, sends silently no-op.
