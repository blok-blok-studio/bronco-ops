# Security posture

Last reviewed: 2026-07-16. Scope: the live Bronco Ops deployment on Vercel,
pre-database phase (job data still lives in each browser's localStorage; the
server holds no customer data yet).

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
- Login rate limiting: 5 attempts per 15 minutes per IP with a fixed response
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
- No real card data can be processed or stored: the simulated checkout
  refuses everything except the documented Stripe test card and directs real
  customers to phone payment. Live payments will use Stripe-hosted Checkout
  (PCI SAQ-A), never a self-built card form.

**Webhooks (dormant until keys exist)**
- Twilio routes verify `X-Twilio-Signature` (HMAC-SHA1 per Twilio spec).
- Stripe route verifies `Stripe-Signature` (timestamped HMAC-SHA256, 5-minute
  replay tolerance). Unsigned or stale requests get 403.

**Supply chain**
- `npm audit` (prod deps): 2 moderate advisories, both the postcss `</style>`
  stringify issue inside Next's bundled copy. Accepted for now: the fix only
  exists in Next canary builds, and exploitation requires feeding untrusted
  CSS to the build, which this project never does. Re-check on each Next
  stable release.
- No secrets in the repository (grep-audited); all keys live in Vercel env.

## Required operator actions

1. Set a strong `OPS_PASSCODE` in Vercel env (the code falls back to a weak
   default for first-run continuity) and a random 32+ char `SESSION_SECRET`.
2. When Twilio/Stripe go live, also set `PUBLIC_BASE_URL` so webhook
   signatures validate behind Vercel's proxy.

## Known gaps / roadmap

- Rate limiting is per-serverless-instance; moves to a durable store with the
  database.
- CSP still allows inline scripts (Next hydration); nonce-based CSP planned.
- Customer job links (quote/pay/track) use guessable short IDs; they carry no
  server data today, but IDs become unguessable 128-bit tokens with the
  database migration.
- Commission an external penetration test once Phase 1-3 land (real auth,
  payments, telephony) — that's the point where a pentest tests the real
  attack surface rather than the simulation.
