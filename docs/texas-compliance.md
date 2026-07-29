# Texas legal posture — calls, texts, and the AI receptionist

Current as of July 2026. This is an engineering compliance summary, **not
legal advice** — have the attorney doing the Phase 5 contract review confirm
this posture too.

## Texting (SB 140 / Bus. & Com. Code Ch. 302 & 305, TCPA, CTIA)

Texas SB 140 (effective 2025-09-01) made marketing texts "telephone
solicitations" under Ch. 302, with a DTPA private right of action (treble
damages). Key mitigations, all implemented:

- **Consent-based only.** Every text the app sends goes to a customer who
  initiated contact (called us, filled /book, requested a quote, booked a
  job). There is no cold outreach and no purchased-list sending anywhere in
  the codebase. Under the November 2025 settlement, genuinely consent-based
  programs are exempt from Ch. 302 registration/bonding — this exemption is
  what we rely on, so **keep it true**: never add cold-text features.
- **Quiet hours (§305.001: 9am–9pm Mon–Sat, noon–9pm Sunday).** The daily
  cron runs at 16:00 UTC (mid-morning Central), and the solicitation-leaning
  nudges (quote follow-ups, invoice reminders) skip Sundays entirely.
  Event-driven texts (booking confirmations, on-my-way, review link) fire in
  response to the customer's own transaction and are transactional.
- **Opt-out.** STOP/CANCEL/etc. are honored app-side (paused instantly,
  reflected in the UI) and carrier-side by Twilio. The first text on any
  thread carries "Reply STOP to opt out of texts." Every message identifies
  Bronco Plumbing by name.
- **Record-keeping.** Every outbound/inbound message is stored on the job
  thread with timestamps, delivery status, and the triggering context — this
  is the consent/record trail if ever challenged.

## Calls + AI receptionist (TRAIGA, Penal Code §16.02, TCPA)

- **AI disclosure**: TRAIGA (HB 149, effective 2026-01-01) requires AI
  disclosure from government agencies and healthcare providers, not
  plumbing companies — but the agent discloses in its first sentence anyway.
  That also keeps us clear of FTC/DTPA deception theories and any future
  tightening.
- **Recording**: Texas is one-party consent (Penal Code §16.02) and the
  business is a party to the call — recording/transcribing is lawful. The
  agent still discloses "recorded line" in the greeting because DFW callers
  can be traveling in two-party states (e.g. California).
- **TCPA artificial-voice rules** restrict *outbound* robocalls. The AI only
  ever *answers* inbound calls the customer placed; the app initiates no
  outbound calls. If outbound AI calling is ever added, that's a new legal
  analysis — don't bolt it on casually.
- **Do-not-contact requests**: the agent is instructed to flag "DO NOT
  CONTACT" in call notes and skip the confirmation-text promise. Colton
  should honor those manually (and the STOP list covers texts).

## Plumbing licensing (TSBPE)

- The RMP license number (M-40213) appears on every customer-facing page:
  /book, quote, contract, pay, track, and inside the contract text.
- **Open item (Colton):** confirm M-40213 is the correct, current RMP
  number — it predates this compliance pass and has never been verified
  against the actual license.

## Data (TDPSA)

Texas Data Privacy & Security Act applies to businesses above the SBA
small-business threshold; Bronco is under it, and the app sells no data and
collects no sensitive categories. Obligations that apply regardless: don't
sell personal data (we don't), honor deletion requests if one ever arrives
(manual via Prisma is acceptable at this scale).

## Standing rules for future work

1. No cold outreach features — texting stays consent-based, ever.
2. No outbound AI calls without a fresh legal review.
3. Marketing email stays in the newsletter system (CAN-SPAM handled:
   one-click unsubscribe, physical-area identification).
4. Anything the AI or a text promises, a human (Colton) confirms.
5. Attorney review still pending for: the contract template (Phase 5) and a
   once-over of this posture.
