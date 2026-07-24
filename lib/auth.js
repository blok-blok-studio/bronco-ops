// Session auth shared by the login API route (Node runtime) and proxy.js
// (edge runtime). Uses only Web Crypto so it runs identically in both.

const enc = new TextEncoder();
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

// Cookie lifetime in seconds, kept in lockstep with the token TTL. The session
// is re-issued on every crew-page load (see proxy.js), so an active user's
// login slides forward and effectively never expires; this window only governs
// how long a phone can sit unopened before requiring a fresh login.
export const SESSION_MAX_AGE = SESSION_TTL_MS / 1000;

// One source of truth for the cookie attributes, shared by the login route and
// the sliding-refresh in proxy.js so they can never drift apart. maxAge (not a
// bare session cookie) is what makes a home-screen PWA remember the login
// across launches; httpOnly keeps the token out of JS.
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  };
}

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
  if (process.env.OPS_PASSCODE) return process.env.OPS_PASSCODE;
  // Fail closed in production: a missing passcode must never fall back to a
  // public default that would let anyone complete first-login setup.
  if (process.env.NODE_ENV === "production") {
    throw new Error("OPS_PASSCODE is required in production");
  }
  return "bronco";
}

// Prefer a dedicated SESSION_SECRET; changing OPS_PASSCODE also rotates
// sessions when no dedicated secret is set. In production a real secret is
// mandatory — never sign sessions with the repo-derivable default.
function getSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production");
  }
  return `bronco-session::${getPasscode()}`;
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

function b64urlStr(s) {
  return btoa(unescape(encodeURIComponent(s)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64urlStr(s) {
  try {
    return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
  } catch {
    return null;
  }
}

// v2 tokens bind the session to a named user for attribution/audit.
export async function createSessionToken(username) {
  const payload = `v2.${Date.now() + SESSION_TTL_MS}.${b64urlStr(username)}`;
  return `${payload}.${await hmacSha256(getSecret(), payload)}`;
}

// Returns the username string on success, false otherwise.
export async function verifySessionToken(token) {
  if (!token || typeof token !== "string" || token.length > 512) return false;
  const i = token.lastIndexOf(".");
  if (i < 0) return false;
  const payload = token.slice(0, i);
  const sig = token.slice(i + 1);
  const [version, expStr, userB64] = payload.split(".");
  if (version !== "v2" || !userB64) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  if (!timingSafeEqualStr(sig, await hmacSha256(getSecret(), payload))) return false;
  const username = fromB64urlStr(userB64);
  return username || false;
}

export const SESSION_COOKIE = "bronco-ops-session";
