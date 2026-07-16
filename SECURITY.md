# Security posture

Last reviewed: 2026-07-16. Scope: the live Bronco Ops deployment on Vercel,
pre-database phase (job data still lives in each browser's localStorage; the
server holds no customer data yet).

## Controls in place

**Authentication (crew areas `/` and `/settings`)**
- HMAC-SHA256 signed session tokens with 30-day expiry; the cookie never
  contains the passcode. `httpOnly`, `secure`, `SameSite=Lax`.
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

- Per-user accounts with hashed credentials and server-side sessions replace
  the shared passcode in Phase 1 (database) — see PRODUCTION.md.
- Rate limiting is per-serverless-instance; moves to a durable store with the
  database.
- CSP still allows inline scripts (Next hydration); nonce-based CSP planned.
- Customer job links (quote/pay/track) use guessable short IDs; they carry no
  server data today, but IDs become unguessable 128-bit tokens with the
  database migration.
- Commission an external penetration test once Phase 1-3 land (real auth,
  payments, telephony) — that's the point where a pentest tests the real
  attack surface rather than the simulation.
