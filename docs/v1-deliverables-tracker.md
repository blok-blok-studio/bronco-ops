# Bronco Ops v1 — Deliverables Tracker (from meeting transcripts)

Source: July 24 meeting w/ Colton (Fathom: C6nf1wdHNaCwZpYL4yYxhWaQVGq6hGgq)
Status legend: [ ] not started · [~] partial/needs fix · [x] done · [?] open question

> Meeting 1 cut off at ~57 min and continued in a second recording
> ("Impromptu Google Meet Meeting - July 24", 25 min) — captured in the
> Transcript 2 section at the bottom.

## 1. New Job form

- [x] **Remove price point field** from New Job creation (0:32)
- [x] **Scheduling in 2-hour windows, 8am–6pm** — slots: 8–10, 10–12, 12–2, 2–4, 4–6 (0:50)
- [x] **Calendar date picker in New Job scheduling** — not just Today/Tomorrow; small calendar under the quick options so jobs can be booked days/weeks out (35:34)
- [x] **Embedded availability calendar inside the New Job form** — dispatcher sees everything already booked while collecting caller info, books in the same flow without leaving the form (36:09–37:46)
- [x] Assign/unassign tech at creation — Colton likes as-is (1:14)
- [x] Auto-book onto calendar when date/time set at creation — confirmed working (34:56–35:32)
- [x] **Remove the "new job added" confirmation pop-up** (33:25–33:55)
- [x] **Add email field** to customer info + **consent checkbox** for marketing emails (47:24–48:34)
    - [?] Chase to research CAN-SPAM/consent legality for emails collected over the phone

## 2. Kanban board

- [x] **Remove "Quoted" column** — flow becomes New → Scheduled → In Progress → Done → Paid; quotes happen on-site (40:06–40:47)
- [x] Priority reordering — exists, demoed fine
- [x] Real-time sync without refresh — confirmed working live (31:11)

## 3. Quoting (biggest section — "this is where we're selling the work")

- [x] **Unify "Single Price" and "Good, Better, Best" tabs into ONE quoting module** (18:34–20:23)
    - Defaults to a single estimate
    - Button to **add more options** (2, 3, 4+ — NOT locked to 3; Colton sometimes writes 4+ estimates) (4:23)
- [x] **Fully editable option titles** — not auto-generated; e.g. "6-Year Warranty Water Heater", "12-Year Warranty Water Heater", "Tankless Water Heater" (15:40–16:12, 17:09)
- [x] **One flat price per option** — no per-line-item pricing shown; title + total + full scope description only (6:07–7:19)
- [x] **"Preview Quote" button** in the quote builder (bottom, next to line items) that opens the customer-facing view (17:50–18:19)
- [x] **Full-screen customer-facing presentation page** (iPad-first) (11:35–14:49):
    - Takes up the whole screen; logo top-left
    - One column per option, however many options exist
    - Each column: title at top, dollar amount underneath — **nothing else visible by default**
    - Details hidden behind a "See more" / "Read more" expander (Facebook-comments style)
    - Simplicity is the explicit #1 goal — "a confused buyer doesn't buy"
- [x] **Keep: text quote to customer** — needed for landlord/tenant and phone-only customers (8:39–9:42)
- [x] **Keep: optional deposit/approval toggle** — used sometimes, case-by-case (8:28)
- [x] **Keep: price book** — saved prices for quick add (7:37); populate with Colton's real prices later
- [x] Techs **quote AND collect payment on site** — make sure tech-facing flow supports both (41:54–42:08)

## 4. Contracts

- [x] **Removed 2026-10-08: generated contract wording** — Colton asked for it gone on the 2026-10-07 call (9:24–19:24). The contract is fully manual: headed sections he writes or pastes, `*` lines render as bullets, no generated prose, no default warranty. (Originally kept at 9:42–10:46 of the July call.)
- [x] Flow confirmed: tech/company signs first → send → customer signs

## 5. Memberships / seasonal visits

- [x] **Keep the seasonal-visit / membership section** — no program yet but "I will have a membership program at some point, for sure" (20:42–22:14)

## 6. Live tracking / GPS

- [x] **Fix "Track Me Live" activation** — works when job assigned to Luke, broken when assigned to Colton / under Colton's account; dispatch → GPS handoff needs to activate for any assigned tech (23:00–23:47, 31:51–32:37)
- [x] Route-based ETA (follows real roads, updates with phone GPS) — working; needs **field testing by Colton + Luke**, screenshot issues (23:47–26:45)

## 7. Payments / money

- [x] **Stripe integration (app-side)** — dynamic job/deposit invoices create Stripe-hosted payment links; signed, idempotent webhooks update the board + numbers. Production key/webhook/branding setup remains an operator step
- [x] **Stripe Money dashboard feed** — server-side balances, balance transactions/fees, and payouts with office-only auth and no browser-exposed key
- [ ] Money tab → becomes the Reports area fed by materials/part costs etc. (22:18)

## 8. Roles & permissions

- [x] **Make Colton an admin** (44:37)
- [x] **Restricted tech view** — Luke (and future techs) sees ONLY his own jobs/My Stops screen; techs must not see the dispatcher board or the full day's call load (43:18–45:00)
    - Rationale: seeing a hard job at end of day affects how techs run earlier calls
- [x] Tech can call the customer directly from their job card (44:37)
- [?] **Company-number caller ID for tech calls** — customers shouldn't get techs' personal numbers; likely phone-service scope (AI number routing), Chase researching, get back to Colton (45:10–46:34)

## 9. Job closeout — two-step flow

- [x] **Step 1 — Tech checklist (private, tech-only screen):**
    - Required photo upload — proposal: 4 images + 1 video ([?] confirm exact requirement with Colton)
    - Accountability checkboxes (self-accountability, skippable but logged)
- [x] **Step 2 — Customer signature (separate screen, shown after tech hits Next):**
    - Simple: just a signature box + disclaimer "by signing, you state the job has been completed and you are satisfied with the work"
    - **Timestamp the signature** (legal protection)
    - Customer does NOT see the checklist/photos step (51:34–54:08)
- [x] Job history: filter by customer, review media, download, shareable link — exists

## 10. Tech-facing reports dashboard (meeting cut off here — expect more in transcript 2)

- [x] **Per-tech metrics:** conversion rate (jobs run → closed), **sold revenue**, **completed revenue** (55:09–55:57)
- [?] Colton plans to **split roles: sales vs install** — salespeople get… (cut off; continue from second transcript)

## Transcript 2 — Impromptu meeting, July 24 (Fathom: gwUQDzLsCd6x9WMWUcPnWCthv7Y3WzgE)

- [x] **Metrics corrected: conversion rate, sold revenue, COLLECTED revenue** (not
  "completed") — three tiles, technician-facing per individual tech (2:19–5:00)
- [x] **Techs see only their own numbers; admin sees everybody's totals AND the
  per-tech breakdown** (3:35–4:02) — tech tiles on My Stops; admin table in
  Reports with an "Everybody" total row
- [x] **Monthly reset + year-to-date + archives** (5:07–5:31) — period picker:
  This month (resets monthly), Year to date, archived months, prior years
- [x] **Reports download / CSV export** (5:34–6:14) — money ledger CSV button in
  Reports (plus the existing one in Money); Stripe reports later once connected
- [x] **PWA safe-area bug** Colton found on his phone: top bar (logo, role
  switcher) hidden under the iOS status bar in the home-screen app (20:45–21:14)
  — headers now carry `env(safe-area-inset-top)`
- [ ] **Sales vs install role split** — different metrics per role; installers
  shouldn't collect on site except deposits (2:19–3:04). Colton settled on the
  three metrics for now; revisit when he actually splits the roles
- [?] **Price book contents** — Colton may send a list of his real items/prices,
  or edit them in Settings himself (8:15–8:43)
- [ ] Twilio + ElevenLabs (AI answering) — acknowledged not plugged in yet
- [ ] Stripe — acknowledged not plugged in yet ("next step")
- Presentation screen re-confirmed as the killer feature: Housecall Pro can't
  present options cleanly — "your conversion reference" (7:46–8:15)
- Timeline: v1 updates in the next day or two; follow-up call ~1 week out;
  ~6 weeks to have ~95% locked in; no weekend work
- Non-app: Dillon Ashton referral (BlokBlok lead, tracked outside this repo)

## Field testing asks (Colton/Luke)

- [ ] Test live GPS tracking on real drives; screenshot anything wrong
- [ ] Colton logged in on mobile during meeting (crew password flow worked); continue mobile use and report issues
- [ ] Colton to re-check the top bar on his iPhone home-screen app after the safe-area fix
