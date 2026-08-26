# Security posture

Last reviewed: 2026-08-26. Scope: the live Bronco Ops deployment on Vercel.
Jobs, customers, messages, payments, and settings live in a shared Postgres
database (Phase 1 complete); the customer-facing pages read a single job by id
through `/api/job/[id]`, which serves only whitelisted customer-facing fields.

## Controls in place

**Authentication (crew areas `/` and `/settings`)**
- Per-user accounts (colton/luke/chase) with scrypt-hashed personal passwords
  (N=16384, per-user salt). First login bootstraps with the crew passcode and
  sets the personal password; after that only the password works.
- HMAC-SHA256 signed session tokens with 30-day expiry, bound to the username;
  the cookie never contains a password. `httpOnly`, `secure`, `SameSite=Lax`.
- Every authenticated action writes an AuditLog row (user, action, job id,
  server timestamp).
- Constant-time comparisons for passcode and token signatures.
- Login rate limiting: 6 attempts per 15 minutes per IP with a fixed response
  delay; generic 401s (no oracle).
- Rotation: change `OPS_PASSCODE` (and set a dedicated `SESSION_SECRET`) in
  Vercel env; changing either invalidates all sessions.

**Transport & browser hardening (all routes)**
- HSTS (2 years, includeSubDomains, preload), HTTPS enforced by Vercel.
- Content-Security-Policy: `default-src 'self'`, images restricted to self +
  data URIs + CARTO map tiles, `frame-ancestors 'none'`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`.
- `X-Frame-Options: DENY` (clickjacking), `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, restrictive
  Permissions-Policy, COOP `same-origin`, `X-Powered-By` removed.

**API abuse & cost protection**
- Edge rate limiting per IP on every /api route (login 15/min, actions 90/min,
  uploads 30/min, state 40/min, job reads 120/min, export 10/min) returning
  429; per-isolate in-memory, layered on the durable login limiter.
- Payload caps enforced at the edge before a function runs (128KB JSON,
  1MB upload token requests) returning 413.
- Database-operation cost control: pollers send a revision cursor and get a
  single-query "unchanged" response; hidden tabs stop polling entirely; GPS
  pings skip revision bumps so dashboards stay on the fast path.

**Injection surface**
- React auto-escaping everywhere; no `dangerouslySetInnerHTML`, no `eval`.
- The only raw-HTML sink (Leaflet `divIcon`) renders static constants, never
  user input.
- User-supplied values in `sms:`/`tel:` links are URI-encoded.

**Payments**
- Card and bank details are collected only by Stripe's Hosted Invoice Page;
  Bronco Ops never renders, receives, logs, or stores them.
- Invoice amounts/descriptions come from authenticated server-side job data.
  The public fallback accepts only an unguessable job token and cannot choose
  an amount or mark a payment complete.
- Payment state changes automatically only after a signed `invoice.paid`
  event. Stripe invoice IDs are unique in the Payment table, making webhook
  retries idempotent. Authenticated crew retain an audited manual-payment path
  for cash/check or exceptional reconciliation.
- Read-only Money access and invoice-writing access use separate restricted
  keys, both server-only.

**Webhooks (active when their secrets are configured)**
- Twilio routes (`/api/twilio/sms`, `/voice`, `/voice/after`,
  `/transcription`, `/status`) all verify `X-Twilio-Signature` (HMAC-SHA1
  with the account's primary Auth Token per Twilio spec, full URL including
  query string) and 503 tokenless. Outbound REST calls prefer a separately
  revocable API key so the account-wide Auth Token is not sent to the API.
- `/api/elevenlabs/post-call` verifies `ElevenLabs-Signature` (timestamped
  HMAC-SHA256, 30-minute tolerance per their spec) and 503s without the
  webhook secret.
- Stripe route verifies `Stripe-Signature` (timestamped HMAC-SHA256, 5-minute
  replay tolerance). Unsigned or stale requests get 403; only Bronco-tagged
  invoices with the exact expected USD amount are applied.

**Supply chain**
- The current locked dependency tree passes `npm audit` with zero known
  vulnerabilities. Re-check on each dependency update.
- No secrets in the repository (grep-audited); all keys live in Vercel env.

## Required operator actions

1. Set a strong `OPS_PASSCODE` and a random 32+ char `SESSION_SECRET` in Vercel
   env. These are now **mandatory in production**: `lib/auth.js` throws at
   runtime rather than falling back to the repo-derivable default, so a missing
   secret fails closed instead of silently enabling forgeable sessions. (Both
   are currently set on the production deployment.)
2. Set `PUBLIC_BASE_URL` (already set) so webhook signatures validate behind
   Vercel's proxy when Twilio/Stripe go live.
3. Newsletter/welcome email requires `RESEND_API_KEY` in Vercel; without it,
   sends silently no-op (a crew toast is shown, no email leaves).

## Known gaps / roadmap

- Rate limiting is per-serverless-instance; moves to a durable store with the
  database.
- CSP still allows inline scripts (Next hydration); nonce-based CSP planned.
- Customer job links (quote/pay/track/contract) treat the job id as the
  capability. New jobs use collision-resistant cuids; a handful of legacy
  imported jobs keep short enumerable ids (e.g. `bp-3307`). The public endpoint
  now returns only whitelisted customer-facing fields (`shapePublicJob` — no
  crew notes, internal SMS thread, materials cost, or margin), but the id is
  still the sole gate. Planned hardening: a separate unguessable per-job
  `publicToken` so links no longer key on the primary id, closing the
  enumeration/IDOR gap on legacy ids.
- Commission an external penetration test once Phase 1-3 land (real auth,
  payments, telephony) — that's the point where a pentest tests the real
  attack surface rather than the simulation.
