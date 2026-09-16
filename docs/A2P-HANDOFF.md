# Bronco Plumbing — SMS / A2P 10DLC Handoff

**Date:** 2026-08-25
**Scope:** two repos — `blok-blok-studio/bronco-ops` (the app that sends/receives) and
`blok-blok-studio/broncoplumbing` (the public site carrying the consent flow and legal pages).

---

## 0. Do these first

> **Updated 2026-09-16.** A and B below are **done**. C is the only one still open,
> and it is the item everything else waits on.

**A. ~~Nobody's phone rings on inbound calls.~~ DONE.** `FORWARD_TO_NUMBER` is set to
`+16825405053` (Colton's cell) in production and is live in the running deployment.
Verified by an inbound call on 2026-08-27 that forwarded and was answered (122s).

**B. ~~Contact-form consent is not being stored.~~ DONE.** Shipped on `broncoplumbing`
`main`, and it went further than the plan here: the schema now carries **two** consents,
because TCPA treats them differently.

| Column | Covers |
|---|---|
| `smsConsent` | service messages about a job the customer asked for |
| `smsMarketingConsent` | promotional outreach — needs separate express written consent |
| `consentVersion` | the exact disclosure wording shown, since a defence turns on proving *what* was agreed |

The site also forwards leads into Ops via `BRONCO_OPS_URL` → `createBookingJob`, passing
the consent flag across so a lead who declined texts is worked by phone instead.

**C. The published number and the sending number are different.** See §1. Needs a decision
from Chase and Colton, not a code change. **Still open.**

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
| `TWILIO_NUMBER` | `+16823458899` | the only number the account owns |
| `FORWARD_TO_NUMBER` | `+16825405053` | Colton's cell — set and live |
| `CREW_NOTIFY_NUMBERS` | `+16825405053` | set 2026-09-16; **production only**, cleared on preview so PR builds can't text a real person |
| `PUBLIC_BASE_URL` | `https://ops.broncoplumbingdfw.com` | live, DNS resolving, cert issued |

Note on `CREW_NOTIFY_NUMBERS`: the previous value was stored as Vercel type **sensitive**,
which cannot be read back by anyone, including from the dashboard. It was replaced with an
ordinary encrypted value so it can be audited. Store phone numbers as encrypted, not
sensitive — they are configuration, not secrets.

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

**APPROVED.** Verified against the Twilio API on 2026-09-16:

- Brand `BN71d9d28689d0e4e4fa2364e06eccee9a` — status **APPROVED**, type STANDARD, no failure reason
- Campaign `CN2ZNLL` — status **VERIFIED**
- `+16823458899` is attached to Messaging Service `MGd0850c3d86554c5045c8b2617ad66674` with SMS, MMS and Voice

Outbound delivery confirmed: of 23 outbound messages, 19 delivered with no error code.
The 4 failures were all explainable — 3 from the retired `+17372508034` placeholder
(error 21660, a `From` the account never owned) and 1 international geo-permission
rejection (21408). **No failure has come from the current number.**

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

*Status as of 2026-09-16.*

| # | Item | Owner | Status |
|---|---|---|---|
| 1 | Port (682) 540-5053 into Twilio (§1) | Colton | **OPEN — the one real blocker.** Needs CSR, a bill from the last 30 days, port-out PIN, number lock off, and a second personal line first |
| 2 | `FORWARD_TO_NUMBER` → Colton's cell | backend | ✅ done, live, call-verified |
| 3 | Persist contact-form consent on the site | backend | ✅ done, shipped with a two-consent TCPA model |
| 4 | Attach the number to the Messaging Service | backend | ✅ done — `MGd0850c3d86554c5045c8b2617ad66674` |
| 5 | Add DBAs to the brand registration | Chase | open, not blocking |
| 6 | Register CNAM so "BRONCO PLUMBING" shows on caller ID | Chase | open, nice to have |
| 7 | Attorney review of the compliance posture (Phase 5) | Chase | open |

**On item 1:** everything else in this document is finished. The port is the last thing
standing between a working system and a system real customers can reach, because a caller
dialling the published number never touches Twilio at all.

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
