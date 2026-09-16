/** @type {import('next').NextConfig} */

// Content-Security-Policy notes:
// - script-src needs 'unsafe-inline' for Next's hydration payload (nonce-based
//   CSP is the planned hardening once the app has a session-aware layout).
// - style-src 'unsafe-inline' for Tailwind's inline style attributes.
// - img-src allows the Esri basemap tiles used by the live tracking map and
//   data: URIs for the generated QR codes. (Was CARTO, until their keyless
//   tiles started arriving stamped "API KEY REQUIRED".)
const csp = [
  "default-src 'self'",
  // dev builds need eval for source maps; production stays strict
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://server.arcgisonline.com https://*.public.blob.vercel-storage.com",
  "font-src 'self'",
  "media-src 'self' https://*.public.blob.vercel-storage.com",
  // Geocoding and routing now go through /api/geo/*, so the browser never
  // talks to Nominatim or OSRM directly and neither needs an allowlist entry.
  "connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com",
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
