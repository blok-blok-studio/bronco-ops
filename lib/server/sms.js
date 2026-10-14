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

// US numbers may be entered without a country code for porch-side convenience.
// International numbers must start with "+" and are normalized to E.164.
// E.164 permits at most 15 digits and never starts with a zero country code;
// Twilio remains the authority on whether a structurally valid number routes.
export function normalizePhone(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (value.startsWith("+")) {
    if (!/^\+[0-9\s().-]+$/.test(value)) return null;
    const e164 = `+${digits}`;
    return /^\+[1-9]\d{1,14}$/.test(e164) ? e164 : null;
  }
  if (!/^[0-9\s().-]+$/.test(value)) return null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

// Storage is E.164. US numbers get the familiar local display format;
// international numbers stay in E.164 so their country code remains clear.
export function formatPhone(stored) {
  const e164 = normalizePhone(stored);
  if (!e164) return String(stored || "");
  if (!e164.startsWith("+1") || e164.length !== 12) return e164;
  const d = e164.slice(2);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function maskedPhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits ? `***${digits.slice(-4)}` : "missing";
}

// Twilio error codes, in words the crew can act on. Two families: 2xxxx
// comes back on the send itself (the API said no), 3xxxx arrives later on
// the delivery receipt (the carrier said no). The last entry is ours: the
// number on file never made it to E.164, so nothing was ever sent.
const SMS_FAILURE_TEXT = {
  21211: "Invalid phone number",
  21214: "Invalid phone number",
  21408: "Texting to this region is off",
  21610: "They blocked texts from us (STOP)",
  21614: "Not a mobile number (landline?)",
  21617: "Message too long",
  21635: "Not a mobile number (landline?)",
  // Our side, not theirs: TWILIO_NUMBER is not owned by the account that
  // TWILIO_ACCOUNT_SID names. Every text fails until the two match again.
  21660: "Our texting number doesn't match the Twilio account",
  30003: "Phone off or unreachable",
  30004: "Blocked by the carrier or the phone",
  30005: "Number unknown or inactive",
  30006: "Landline or can't receive texts",
  30007: "Filtered as spam by the carrier",
  30008: "Carrier error, no reason given",
  30009: "Missing part of a long message",
  30024: "Our number isn't verified for this",
  30034: "Our number isn't A2P registered",
  "invalid-recipient": "Number on file isn't a valid mobile number",
  "send-failed": "Twilio couldn't send it",
};

// A short, crew-readable reason for a text that did not arrive. Unknown
// codes keep the number so it can be looked up on twilio.com.
export function describeSmsFailure(code) {
  if (code == null || code === "") return null;
  const key = String(code).trim();
  return SMS_FAILURE_TEXT[key] || `Twilio error ${key}`;
}

export function logSmsEvent(level, event, details = {}) {
  const method = ["info", "warn", "error"].includes(level) ? level : "info";
  console[method](`[sms] ${event} ${JSON.stringify(details)}`);
}

function redactLogText(value) {
  return String(value || "").replace(/\+\d{7,15}/g, (phone) => maskedPhone(phone));
}

// Returns the Twilio message SID, or null when disabled. Throws on API
// errors — pushSms catches and records the failure on the message instead of
// failing the whole op. statusCallback (optional) gets Twilio's delivery
// receipts so "sent" vs "actually delivered" shows up in the thread.
export async function sendSms({ to, body, statusCallback }) {
  if (!smsEnabled()) {
    logSmsEvent("warn", "skipped", { reason: "not-configured", to: maskedPhone(to) });
    return null;
  }
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const credentials = twilioRestCredentials();
  const params = new URLSearchParams({
    To: to,
    From: process.env.TWILIO_NUMBER,
    Body: body,
  });
  if (statusCallback) params.set("StatusCallback", statusCallback);
  let res;
  try {
    res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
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
  } catch (error) {
    logSmsEvent("error", "request-failed", {
      to: maskedPhone(to),
      error: redactLogText(error?.message || "unknown error"),
    });
    throw error;
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const safeDetail = redactLogText(detail).slice(0, 300);
    // Twilio's error body is JSON with a numeric "code" (21211, 21614…).
    // Surface it so the thread can say why instead of just "Not delivered".
    let code = null;
    try {
      code = JSON.parse(detail)?.code ?? null;
    } catch {
      code = null;
    }
    logSmsEvent("error", "rejected", {
      to: maskedPhone(to),
      status: res.status,
      code,
      detail: safeDetail,
    });
    const error = new Error(`Twilio ${res.status}: ${safeDetail}`);
    error.code = code;
    throw error;
  }
  const data = await res.json();
  logSmsEvent("info", "accepted", {
    to: maskedPhone(to),
    sid: data.sid || null,
    status: data.status || "accepted",
  });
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
