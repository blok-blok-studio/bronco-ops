# Bronco Ops

Custom job-management platform for **Bronco Plumbing** (Blue Mound, TX), built and
operated by **Blok Blok Studio**. Live at the Vercel production deployment; this
is Colton's daily command center, not a demo.

## What it does

- **Job board** (Kanban) + **calendar** with drag-to-schedule and **reports**
  (revenue, margin, conversion by lead source)
- **Call-in intake** and a public **/book** page (Google Business Profile
  appointment link) with real address geocoding
- **Quotes** with e-signature, renegotiation, deposits; **AI-drafted service
  agreements** the customer signs at /contract/[id] (one signature covers both)
- **Checkout** at /pay/[id] (Stripe-hosted in production; simulated until keys
  land, refuses real card numbers) with financing option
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

| Var | Purpose |
| --- | --- |
| `OPS_PASSCODE` | Crew login passcode (set a strong one) |
| `SESSION_SECRET` | Signs session cookies (32+ random chars) |
| `DATABASE_URL` | Phase 1: shared Postgres (Neon) |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Phase 2: live payments |
| `TWILIO_*`, `FORWARD_TO_NUMBER`, `PUBLIC_BASE_URL` | Phase 3: real calls/SMS |
| `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY` | Phase 4: AI answering |

## Docs

- [PRODUCTION.md](PRODUCTION.md): phased path from simulated to fully real
- [SECURITY.md](SECURITY.md): security posture, accepted risks, roadmap
