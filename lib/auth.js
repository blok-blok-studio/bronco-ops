// Session auth shared by the login API route (Node runtime) and proxy.js
// (edge runtime). Uses only Web Crypto so it runs identically in both.

const enc = new TextEncoder();
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function hmacSha256(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export function getPasscode() {
  return process.env.OPS_PASSCODE || "bronco";
}

// Prefer a dedicated SESSION_SECRET; changing OPS_PASSCODE also rotates
// sessions when no dedicated secret is set.
function getSecret() {
  return process.env.SESSION_SECRET || `bronco-session::${getPasscode()}`;
}

// Constant-time string comparison (edge-safe, no Node crypto).
export function timingSafeEqualStr(a, b) {
  const max = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export async function createSessionToken() {
  const payload = `v1.${Date.now() + SESSION_TTL_MS}`;
  return `${payload}.${await hmacSha256(getSecret(), payload)}`;
}

export async function verifySessionToken(token) {
  if (!token || typeof token !== "string" || token.length > 256) return false;
  const i = token.lastIndexOf(".");
  if (i < 0) return false;
  const payload = token.slice(0, i);
  const sig = token.slice(i + 1);
  const [version, expStr] = payload.split(".");
  if (version !== "v1") return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  return timingSafeEqualStr(sig, await hmacSha256(getSecret(), payload));
}

export const SESSION_COOKIE = "bronco-ops-session";
