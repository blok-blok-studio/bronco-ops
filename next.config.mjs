/** @type {import('next').NextConfig} */

// Content-Security-Policy notes:
// - script-src needs 'unsafe-inline' for Next's hydration payload (nonce-based
//   CSP is the planned hardening once the app has a session-aware layout).
// - style-src 'unsafe-inline' for Tailwind's inline style attributes.
// - img-src allows the Esri basemap tiles used by the live tracking map and
//   data: URIs for the generated QR codes. (Was CARTO, until their keyless
//   tiles started arriving stamped "API KEY REQUIRED".)
// - the js.stripe.com entries are what let the in-person card form load at
//   all. Stripe.js must be loaded from Stripe's own domain to stay PCI
//   compliant, it renders the card fields in a cross-origin iframe, and it
//   talks to api.stripe.com directly — which is exactly why the card number
//   never reaches us. Miss any one of these and the form fails silently as
//   an empty box, so check the console, not the page, when it looks blank.
const csp = [
  "default-src 'self'",
  // dev builds need eval for source maps; production stays strict
  `script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.js.stripe.com${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://server.arcgisonline.com https://*.public.blob.vercel-storage.com",
  "font-src 'self'",
  "media-src 'self' https://*.public.blob.vercel-storage.com",
  // Geocoding and routing now go through /api/geo/*, so the browser never
  // talks to Nominatim or OSRM directly and neither needs an allowlist entry.
  "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com https://api.stripe.com",
  // Stripe renders the card fields in these frames; hooks.stripe.com is where
  // a 3D Secure challenge appears.
  "frame-src 'self' https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    // geolocation stays same-origin only: the tech's phone shares GPS for
    // live tracking. Everything else is denied.
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
