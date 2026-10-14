export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

// Can this number take a text? Mirrors normalizePhone in lib/server/sms.js
// (US numbers may omit the country code; anything else needs a "+"). The
// New Job form uses it to warn before a confirmation text is promised to a
// number that will never receive one.
export function textablePhone(raw) {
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
