# Bronco Ops — MVP Demo

Custom job-management software for **Bronco Plumbing** (Blue Mound, TX). Demo build: everything is simulated — no API keys, no env vars, no real integrations. Seed data lives in `data/seed.json`; all demo interactions persist to `localStorage` and sync live across browser tabs.

## Run it

```bash
npm i
npm run dev
```

Open http://localhost:3000. Deploys to Vercel with zero configuration.

## The 5-minute run-through

Tap the red **Demo** button (top right) for the in-app guide. In order:

1. **Simulate missed call** — AI assistant answers, captures the lead, texts the caller back, and drops a job in the New column.
2. **Assign to Danny** — open the new job, assign it, then switch roles (or open a second tab side-by-side) and watch Danny's phone update live.
3. **Quote → sign → deposit** — build the quote, text it, open the customer link, sign with a typed name. Board flips to Scheduled and the deposit invoice auto-generates.
4. **On my way → GPS tracking** — Danny taps one button; the customer gets a live dark-map with the Bronco truck moving and an ETA counting down. One job (`/track/bp-3307`) is pre-loaded mid-route.
5. **Paid → review → QR** — mark the invoice paid, the review request texts itself. Scan the QR in the Demo drawer live off the screen → `/review` captures the email and routes to Google stars.

## Roles

- **Colton (owner)** — board, quotes, invoices, notifications, everything.
- **Danny (tech)** — only his assigned jobs, big status buttons, **no prices anywhere**.
- **Customer** — public tokenized links: `/quote/[id]`, `/track/[id]`, `/review`. No login.

## Stack

Next.js (App Router) · Tailwind v4 · Leaflet + CARTO dark tiles (no key) · `qrcode` (client-side) · PWA manifest (installs to home screen).

Reset the demo anytime from the bottom of the Demo drawer.
