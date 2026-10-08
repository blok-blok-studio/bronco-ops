# Bronco Ops

Custom job-management platform for **Bronco Plumbing** (Blue Mound, TX), built and
operated by **Blok Blok Studio**. Live at the Vercel production deployment; this
is Colton's daily command center, not a demo.

## What it does

- **Job board** (Kanban) + **calendar** with drag-to-schedule and **reports**
  (revenue, margin, conversion by lead source)
- **Call-in intake** and a public **/book** page (Google Business Profile
  appointment link) with real address geocoding
- **Quotes** with e-signature, renegotiation, deposits; **service agreements the
  crew writes** (headed sections, pasted from their own template) and the
  customer signs at /contract/[id] (one signature covers both)
- **Dynamic invoicing** from each job: Bronco Ops creates a Stripe customer and
  one-off invoice, then sends Stripe's hosted payment link; signed webhooks
  reconcile deposits/final payments back into the job board and Money ledger
- **Live GPS tracking**: the tech's phone streams position, OSRM computes the
  road route and a traffic-honest ETA, the customer watches a direction arrow
  drive the road at /track/[id]
- **Reviews + newsletter**: every path funnels through /review (consented email
  capture, then Google Maps stars), printable QR truck card
- Crew passcode gate on ops screens; customer links stay open

## Run locally

```bash
npm i
npm run dev
```

## Environment variables (Vercel)

Required in production today (the app fails closed / degrades without them):

| Var | Purpose |
| --- | --- |
| `OPS_PASSCODE` | Crew login passcode; **required in prod** (no default) |
| `SESSION_SECRET` | Signs session cookies (32+ random chars); **required in prod** |
| `DATABASE_URL` | Shared Postgres — every API route needs it |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob for job-photo uploads / close-out |
| `CRON_SECRET` | Authorizes the daily cron; automations 401 without it |
| `PUBLIC_BASE_URL` | Absolute origin for SMS/email links + webhook signatures |
| `EMAIL_FROM` | Newsletter/welcome sender; domain must be Resend-verified |
| `RESEND_API_KEY` | Newsletter/welcome sends; **absent = sends silently no-op** |
| `TWILIO_ACCOUNT_SID` / `TWILIO_NUMBER` | Twilio account that owns the sending number; the number must be E.164 (`+1…`) |
| `TWILIO_API_KEY` / `TWILIO_API_SECRET` | Preferred production credentials for outbound SMS; a partial pair fails closed |
| `TWILIO_AUTH_TOKEN` | Validates Twilio webhook signatures; also retained as a legacy outbound fallback during API-key rollout |
| `FORWARD_TO_NUMBER` | Voice: ring this cell first; missed calls auto-text + voicemail→job |
| `CREW_NOTIFY_NUMBERS` | Comma-separated E.164 crew cells texted on leads/replies/missed calls. Set on **production only** — preview is deliberately empty so PR builds can't text a real person. Store as encrypted, not Vercel "sensitive", or the value can never be read back and audited |
| `STRIPE_SECRET_KEY` | Server-only Stripe key for the Money tab's live balances, activity, fees, and payouts |
| `ELEVENLABS_API_KEY` / `ELEVENLABS_AGENT_ID` / `ELEVENLABS_WEBHOOK_SECRET` | AI receptionist takes missed calls and books jobs; **absent = voicemail flow** (see `docs/ai-receptionist-setup.md`) |
| `STRIPE_INVOICE_SECRET_KEY` | Separate restricted Stripe key with write access to Customers and Invoices (including invoice items/finalization); creates dynamic hosted invoices. **Holding a card as security also needs SetupIntents write and PaymentMethods read+write** (see `docs/card-on-file.md`) |
| `STRIPE_WEBHOOK_SECRET` | Verifies `invoice.paid` / `invoice.payment_failed` events before Bronco Ops changes payment state |
| `STRIPE_INVOICE_DAYS_UNTIL_DUE` | Optional invoice due window; defaults to `7` days |
| `STRIPE_TAX_RATE_ID` | Optional Stripe TaxRate id (`txr_…`) for sales tax. **Absent = no job is ever taxed**, and the per-job toggle is hidden. Tax applies only when this is set *and* the individual job is flagged taxable |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Publishable key (`pk_live_…` / `pk_test_…`) for the in-person card form. Safe in the browser by design, so store it **encrypted, never Vercel "sensitive"**. **Absent = the Take a card now button never renders** and every other payment path is unchanged. Must be from the same Stripe account and mode as `STRIPE_INVOICE_SECRET_KEY`, or the client secret will not match the key |

## Maps, geocoding and routing

**No API key, and deliberately so.** All three pieces are free and keyless:

| Piece | Service | Notes |
| --- | --- | --- |
| Map tiles | Esri Dark Gray Canvas | Keyless, allowlisted in `img-src`, credited via Leaflet's attribution control (their terms ask for it). Leaflet loads these as `<img>`, not `fetch` — a `fetch()` to the tile host is blocked by CSP and that is correct, not a bug |
| Address → coordinates | Nominatim (OpenStreetMap) | Via `/api/geo/geocode` |
| Route line + ETA | OSRM | Via `/api/geo/directions` |

> **Do not switch back to CARTO.** `basemaps.cartocdn.com` still returns HTTP 200 and a
> valid 256×256 PNG without a key — but the image now has **"API KEY REQUIRED"** stamped
> diagonally across it, and the customer sees that on the tracking page. A status-code or
> image-size check passes; only looking at the tile catches it. Verify basemaps by eye.

Geocoding and routing go through **our own API routes**, never the browser. That is what
makes them reliable, because both upstreams are community services governed by usage
policies rather than contracts:

- Nominatim **returns 403 without a User-Agent** identifying the app, and asks for at most
  one request per second. Calling it from the browser sent the visitor's own User-Agent and
  could be neither cached nor throttled.
- `router.project-osrm.org` is explicitly a **demo server with no SLA**. Treat every call to
  it as optional.

So `lib/server/geo.js` caches, times out, and always has a second answer:

- **Geocodes are cached** in the `Setting` table. Hits are kept indefinitely — an address
  that resolved once resolves the same way forever. Misses expire after a week, so a street
  OSM has since imported gets another chance. A repeat customer costs no upstream call.
- **Run-order optimization degrades instead of throwing.** With the router unreachable it
  falls back to straight-line estimates over an assumed surface-street average. Those are
  wrong in the same direction for every pair, so the resulting *order* still holds, which is
  all the optimizer uses them for. The notification then says "estimated distance" rather
  than reporting a minutes-saved figure it cannot actually measure.
- **The tracking map** falls back to its own synthetic grid route when the router is down.

If volume ever outgrows these services, the swap is a keyed provider behind the same two
routes. Nothing outside `lib/server/geo.js` would change.

## Docs

- [PRODUCTION.md](PRODUCTION.md): production setup and remaining operator steps
- [SECURITY.md](SECURITY.md): security posture, accepted risks, roadmap
- [docs/sales-tax.md](docs/sales-tax.md): the per-job sales tax toggle and how to turn it on
