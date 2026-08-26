// Webhook signature verification, implemented per each provider's spec with
// Web Crypto only (no SDK dependency), shared by the API routes.

import { timingSafeEqualStr } from "./auth";

const enc = new TextEncoder();

async function hmac(algo, secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: algo },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function toBase64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Twilio: X-Twilio-Signature = base64(HMAC-SHA1(url + sorted POST params, auth token))
// https://www.twilio.com/docs/usage/security#validating-requests
export async function verifyTwilioSignature(req, formParams) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers.get("x-twilio-signature");
  if (!token || !signature) return false;
  // Twilio signs the full public URL including any query string; rebuild it
  // on PUBLIC_BASE_URL because req.url behind Vercel's proxy is internal.
  const u = new URL(req.url);
  const url = process.env.PUBLIC_BASE_URL
    ? new URL(u.pathname + u.search, process.env.PUBLIC_BASE_URL).toString()
    : req.url;
  const sorted = [...formParams.keys()].sort();
  const data = url + sorted.map((k) => k + formParams.get(k)).join("");
  const expected = toBase64(await hmac("SHA-1", token, data));
  return timingSafeEqualStr(signature, expected);
}

// Shared "t=<ts>,vN=<hex hmac-sha256 of '<ts>.<rawBody>'>" scheme used by
// both Stripe and ElevenLabs (they differ only in version key and tolerance).
async function verifyTimestampedHmac(rawBody, sigHeader, secret, versionKey, toleranceSec) {
  if (!secret || !sigHeader) return false;
  const parts = sigHeader.split(",").map((part) => {
    const separator = part.indexOf("=");
    return separator < 0
      ? [part.trim(), ""]
      : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  });
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false;
  const expected = toHex(await hmac("SHA-256", secret, `${timestamp}.${rawBody}`));
  return parts
    .filter(([key]) => key === versionKey)
    .some(([, signature]) => timingSafeEqualStr(signature, expected));
}

// Stripe: Stripe-Signature: t=<ts>,v1=<hex hmac-sha256 of "<ts>.<rawBody>">
// https://docs.stripe.com/webhooks#verify-manually
export async function verifyStripeSignature(rawBody, sigHeader, toleranceSec = 300) {
  return verifyTimestampedHmac(rawBody, sigHeader, process.env.STRIPE_WEBHOOK_SECRET, "v1", toleranceSec);
}

// ElevenLabs: ElevenLabs-Signature: t=<ts>,v0=<hex hmac-sha256 of "<ts>.<rawBody>">
// 30-minute documented tolerance window.
export async function verifyElevenLabsSignature(rawBody, sigHeader, toleranceSec = 1800) {
  return verifyTimestampedHmac(rawBody, sigHeader, process.env.ELEVENLABS_WEBHOOK_SECRET, "v0", toleranceSec);
}
