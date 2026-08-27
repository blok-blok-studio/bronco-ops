# Bronco Plumbing — SMS / A2P 10DLC Handoff

**Date:** 2026-08-25
**Scope:** two repos — `blok-blok-studio/bronco-ops` (the app that sends/receives) and
`blok-blok-studio/broncoplumbing` (the public site carrying the consent flow and legal pages).

---

## 0. Do these first

Three things are actively degraded in production. In priority order:

**A. Nobody's phone rings on inbound calls.** `FORWARD_TO_NUMBER` was removed (it pointed at
the wrong cell). Every call now goes straight to voicemail + AI receptionist. Get Colton's
cell and:

```bash
cd bronco-ops
printf '+1XXXXXXXXXX' | vercel env add FORWARD_TO_NUMBER production
vercel redeploy <latest-prod-deployment-url>
```

**B. Contact-form consent is not being stored.** The checkbox is live and customers are
checking it, but the answer only reaches Colton by email. Branch `feature/persist-sms-consent`
is pushed and ready. Apply the column first, then merge:

```bash
cd broncoplumbing
npx prisma db push          # ALTER TABLE "Contact" ADD COLUMN "smsConsent" BOOLEAN NOT NULL DEFAULT false
git checkout main && git merge --no-ff feature/persist-sms-consent && git push origin main
```

Do **not** merge before `db push`. `prisma.contact.create` would throw on every submission;
the error is caught so leads still email, but they'd stop being persisted entirely.

**C. The published number and the sending number are different.** See §1. Needs a decision
from Chase and Colton, not a code change.

Everything else in this doc is either already done or waiting on that decision.

---

## 1. Read this first: the number identity problem

The Twilio account owns **exactly one** phone number:

| | |
|---|---|
| Owned in Twilio | **+1 (682) 345-8899** — Grapevine, TX, voice + SMS + MMS |
| Published on the website, GBP, truck | **(682) 540-5053** — *not in the Twilio account* |

These are different numbers. Until someone decides which is the real business line, the
public-facing number and the number that actually sends texts disagree.

Two options:

1. **Adopt +1 (682) 345-8899** as the business number and update the website
   (`src/config/site.ts` → `PHONE_DISPLAY` / `PHONE_HREF`), Google Business Profile,
   truck, and invoices.
2. **Port (682) 540-5053 into Twilio** and use that. Requires an LOA signed by Colton,
   a recent carrier bill, and the losing carrier's account number + PIN. Do not cancel
   the old carrier before the port completes or the number is lost permanently.

Option 2 is better for SEO/NAP consistency because the 540-5053 number is already
published everywhere. Option 1 is faster.

**DECIDED 2026-08-27: option 2 — port (682) 540-5053 into Twilio.** Not
negotiable; the number is on vehicle wraps, and re-wrapping costs more than the
port. Hosting was ruled out (Twilio hosting supports Messaging but not Voice,
and the AI receptionist depends on Twilio receiving the inbound call).

Twilio's eligibility check returned **type: mobile** — 540-5053 is Colton's
personal cell doubling as the business line. He is adding a second personal line
first, then the port runs, then `FORWARD_TO_NUMBER` points at the new personal
number. See [`AI-RECEPTIONIST-HANDOFF.md`](AI-RECEPTIONIST-HANDOFF.md) §5–§7 for
the full plan, the blockers, and the port-day runbook.

The campaign must be attached to 540-5053 once the port completes — it does not
inherit registration from 345-8899.

---

## 2. What was broken and is now fixed

`TWILIO_NUMBER` was set to `+17372508034` (an Austin number). **That number is not owned
by the Twilio account** — verified against the IncomingPhoneNumbers API, 0 matches. Every
outbound SMS was failing with Twilio error 21606 (`From` is not a valid SMS-capable number
for your account). Sends are wrapped in try/catch in `pushSms`, so the failure was silent:
the message row was written and flagged `failed`, and nobody saw an error.

Fixed by pointing `TWILIO_NUMBER` at the number the account actually owns.

---

## 3. Current configuration (bronco-ops, production)

| Variable | Value | Notes |
|---|---|---|
| `TWILIO_NUMBER` | `+16823458899` | changed today from the unowned 737 number |
| `FORWARD_TO_NUMBER` | *(removed)* | **must be set to Colton's cell — see §4** |
| `PUBLIC_BASE_URL` | `https://ops.broncoplumbingdfw.com` | changed today from `broncoops.vercel.app` |

Twilio webhooks on `PNdd9de51598b8eebb4403396d85bfd55b` (+16823458899), both set today:

- Voice → `https://ops.broncoplumbingdfw.com/api/twilio/voice` (POST)
- Messaging → `https://ops.broncoplumbingdfw.com/api/twilio/sms` (POST)

Both verified returning `403` to unsigned requests, i.e. signature verification is active.
Message delivery receipts are set per-message via `StatusCallback` in `pushSms`, pointing at
`/api/twilio/status` — no number-level config needed.

### DNS

`ops.broncoplumbingdfw.com` was added today. DNS is at **Bluehost**, not Vercel:
CNAME `ops` → `cname.vercel-dns.com`. The TLS cert did not auto-issue; it needed an explicit
`vercel certs issue`. If the domain ever shows an SSL error again, that's the fix.

---

## 4. Call flow

`app/api/twilio/voice/route.js` — rings `FORWARD_TO_NUMBER` for 18 seconds with `callerId`
set to `TWILIO_NUMBER`, so Colton sees the business number and knows to answer "Bronco
Plumbing." The `<Dial action>` hands off to `/api/twilio/voice/after`, which hangs up if he
answered or runs the voicemail + missed-call auto-text + AI receptionist flow if he didn't.

**`FORWARD_TO_NUMBER` is currently unset.** It was pointing at the wrong cell and has been
removed. With no forward target, `voice/route.js` skips the `<Dial>` entirely and sends every
inbound call straight to the voicemail + AI receptionist flow — nobody's phone rings.

Set it to Colton's cell in E.164 (`+1XXXXXXXXXX`) in the bronco-ops production env and
redeploy to restore ring-first behavior.

---

## 5. Keyword handling (`lib/server/ops.js`)

| Keywords | Behavior |
|---|---|
| `STOP STOPALL UNSUBSCRIBE CANCEL END QUIT` | sets the opt-out row; no reply from us (Twilio sends the carrier-mandated confirmation) |
| `START YES UNSTOP` | clears the opt-out row **only if the number was actually opted out**, then sends `smsOptInReply()` |
| `HELP INFO` | sends `smsHelpReply()`, **even to opted-out numbers** (CTIA requirement) |

Implementation notes worth preserving:

- HELP and opt-in replies go through `sendSms`, **not** `pushSms`. `pushSms` suppresses
  sends to opted-out numbers, which would swallow exactly the case HELP exists for.
- HELP is answered *before* the job lookup so an unknown sender still gets a reply.
- Only a bare keyword matches. `"help my toilet is overflowing"` still reaches the crew as
  a normal message.
- A bare `YES` from a number that was never opted out is treated as answering a question,
  not an opt-in, and does not trigger the confirmation.
- Both replies catch and log send failures rather than throwing, so the inbound webhook
  still returns 200 and Twilio doesn't retry the whole message.
- `smsHelpReply()` builds its callback number from `TWILIO_NUMBER`, so it self-corrects
  when that variable changes.
- The first outbound message on any thread gets `"Reply STOP to opt out of texts."`
  appended (`pushSms`, ~line 242).

Commits: `39020f7` (HELP), `4fdcfbe` (opt-in confirmation). Both on `main`, deployed.

---

## 6. Public site compliance (broncoplumbingdfw.com)

Live on `main` at `52c5c2c`:

- **`/terms`** — new page. Site use, quote requests, and a full SMS section: program
  description, opt-in, frequency, rates, STOP/START, HELP, carrier disclaimer, non-sharing.
- **`/privacy`** — new "Text Messages (SMS)" section carrying the three disclosures
  carriers require: mobile numbers never shared, message frequency, and
  "message and data rates may apply."
- **Contact form** — unchecked-by-default SMS consent checkbox with disclosure text and
  links to both legal pages. Submit button reads **"Send to Colton"** (matters: the A2P
  filing describes it verbatim).
- **Contact API** — reads `smsConsent`, treating only literal `true` as consent, and
  records it in the notification email to Colton.

---

## 7. A2P 10DLC registration status

**Submitted, in review.**

| Field | Value |
|---|---|
| Brand type | Low Volume Standard (< 6,000 msg/day) |
| Registered name | `COLTON STALEY SOLE MBR` |
| Friendly name | `BRONCO PLUMBING AND DRAIN LLC` |
| Campaign use case | Low Volume Mixed |
| Opt-in methods declared | Web Form, Verbal |
| Message contents | Embedded links, Phone numbers |

The first submission was rejected because the campaign description said "Bronco Plumbing"
while the brand is registered as `COLTON STALEY SOLE MBR`. Resubmitted with the registered
name in the first line and the trade-name relationship spelled out.

**Still recommended:** add `Bronco Plumbing` and `Bronco Plumbing and Drain LLC` as DBAs on
the brand registration. Every message body says "Bronco Plumbing" and carriers separately
check that sender identity in content matches the registered brand.

**Worth investigating:** `COLTON STALEY SOLE MBR` is the shape of an SSN-based or
member-name IRS record. If Bronco Plumbing and Drain LLC has its own EIN, re-registering
the brand under it would return the LLC name directly and remove this whole class of
mismatch.

---

## 8. Open items

| # | Item | Owner | Blocking? |
|---|---|---|---|
| 1 | Decide the business number (§1), update site/GBP or port | Chase + Colton | campaign attachment |
| 2 | `FORWARD_TO_NUMBER` → Colton's cell (currently unset; all calls go straight to voicemail) | backend | **yes** |
| 3 | `npx prisma db push` in the site repo, then merge `feature/persist-sms-consent` | backend | consent not stored |
| 4 | Attach the number to the Messaging Service tied to the campaign, after approval | backend | campaign coverage |
| 5 | Add DBAs to the brand registration | Chase | future content checks |
| 6 | Register CNAM so "BRONCO PLUMBING" shows on caller ID | Chase | no, nice to have |

### On item 3

`feature/persist-sms-consent` (pushed) adds `Contact.smsConsent Boolean @default(false)` and
writes it on insert. **Do not merge before the column exists.** `prisma.contact.create` would
throw on every submission; the error is caught so leads still email, but they'd stop being
persisted entirely.

The schema change is purely additive:
`ALTER TABLE "Contact" ADD COLUMN "smsConsent" BOOLEAN NOT NULL DEFAULT false`

This repo has no `prisma/migrations` directory — the database was created with `db push`, so
stay on `db push` rather than introducing `migrate` against a live DB with no baseline.

---

## 9. Branches

**bronco-ops** — `main` is current and deployed. `feature/sms-help-keyword` still exists but
its content is on `main` via cherry-pick; note it was branched off `multi-tech-roster`, so
merging it would also ship the unreleased crew-roster feature. `multi-tech-roster` (`461d97a`,
"Crew roster from the User table") is **not** on `main` and remains unshipped.

**broncoplumbing** — `main` at `52c5c2c` is deployed. `feature/persist-sms-consent` is pushed
and waiting on item 3.
