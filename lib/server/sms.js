// Outbound SMS via the Twilio REST API. Same shape as email.js: no SDK
// dependency, one authenticated fetch, and sending is a no-op until the
// TWILIO_* env vars are set — so local dev and a keyless production behave
// exactly as before (message thread + toast, nothing leaves the building).

// PUBLIC_BASE_URL with any trailing slash stripped — Twilio signs the exact
// callback URL we hand it, so "https://host//api/…" (double slash) would make
// every webhook signature check 403.
export const publicBase = () => (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");

// Production REST calls prefer a revocable API key. The account Auth Token is
// retained as a rollout fallback because Twilio still requires it separately
// to verify incoming webhook signatures. A half-configured API-key pair fails
// closed instead of silently falling back to the broader Auth Token.
export function twilioRestCredentials(env = process.env) {
  const apiKey = env.TWILIO_API_KEY;
  const apiSecret = env.TWILIO_API_SECRET;
  if (apiKey || apiSecret) {
    return apiKey && apiSecret ? { username: apiKey, password: apiSecret, kind: "api-key" } : null;
  }
  return env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN
    ? { username: env.TWILIO_ACCOUNT_SID, password: env.TWILIO_AUTH_TOKEN, kind: "auth-token" }
    : null;
}

export const smsEnabled = (env = process.env) =>
  Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_NUMBER && twilioRestCredentials(env));

// "(817) 555-0139", "817-555-0139", "+1 817 555 0139" → "+18175550139".
// Returns null when the input isn't a routable US number; callers keep the
// raw string for display and skip the real send.
export function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

// Storage is E.164; screens and tel:/sms: links want "(817) 555-0139".
// Anything that doesn't normalize passes through untouched.
export function formatPhone(stored) {
  const e164 = normalizePhone(stored);
  if (!e164) return String(stored || "");
  const d = e164.slice(2);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

// Returns the Twilio message SID, or null when disabled. Throws on API
// errors — pushSms catches and records the failure on the message instead of
// failing the whole op. statusCallback (optional) gets Twilio's delivery
// receipts so "sent" vs "actually delivered" shows up in the thread.
export async function sendSms({ to, body, statusCallback }) {
  if (!smsEnabled()) return null;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const credentials = twilioRestCredentials();
  const params = new URLSearchParams({
    To: to,
    From: process.env.TWILIO_NUMBER,
    Body: body,
  });
  if (statusCallback) params.set("StatusCallback", statusCallback);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${credentials.username}:${credentials.password}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
    // Bounded so a hung Twilio API can't stall the op (or a voice webhook)
    // that triggered the text.
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Twilio ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.sid || null;
}

// Texts the crew's own phones ("new lead", "customer texted back", "missed
// call") — set CREW_NOTIFY_NUMBERS to a comma-separated list of cell numbers.
// Unset, or keyless, it's a no-op like everything else here. Failures are
// logged and swallowed: a crew ping must never break the customer-facing op.
export async function notifyCrewSms(body) {
  if (!smsEnabled()) return 0;
  const numbers = String(process.env.CREW_NOTIFY_NUMBERS || "")
    .split(",")
    .map((n) => normalizePhone(n))
    .filter(Boolean);
  let sent = 0;
  for (const to of numbers) {
    try {
      await sendSms({ to, body });
      sent += 1;
    } catch (e) {
      console.error("crew sms failed:", e?.message);
    }
  }
  return sent;
}
