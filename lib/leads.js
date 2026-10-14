// Lead attribution and loss tracking, shared by the server ops and the crew
// UI. Pure functions and constants only: this is imported from client
// components, so nothing server-side belongs here.

// Where a lead came from. The three Google entries replace the old single
// "Google": Local Services Ads (pay per lead), Search (the pay-per-click
// campaigns) and Organic (found the site without an ad). Jobs already filed
// under plain "Google" keep that label; nothing rewrites history.
export const LEAD_SOURCES = [
  "Call",
  "Missed Call",
  "Google LSA",
  "Google Search",
  "Google Organic",
  "Website",
  "Referral",
  "Instagram DM",
];

export const GOOGLE_SOURCES = new Set(["Google", "Google LSA", "Google Search", "Google Organic"]);

// Why a lead went nowhere. Short, mutually exclusive, and few enough to pick
// from on a phone. "Other" takes a free-text note.
export const LOST_REASONS = [
  "Price too high",
  "No answer / went quiet",
  "Went with someone else",
  "Out of service area",
  "Not a job we do",
  "Spam / wrong number",
  "Duplicate lead",
  "Other",
];

// Integrations (the ChatGPT/LSA relay, Zapier, a human typing fast) spell
// the Google sources every which way. Fold the common spellings onto the
// canonical three so Reports does not grow a row per variant. Anything
// unrecognised is passed through as typed.
const SOURCE_ALIASES = [
  [/^(google\s*)?(lsa|local\s*services?(\s*ads?)?)$/i, "Google LSA"],
  [/^(google\s*)?(search|ads?|ppc|paid(\s*search)?|cpc|sem)$/i, "Google Search"],
  [/^(google\s*)?(organic|seo|maps|business\s*profile|gbp)$/i, "Google Organic"],
  [/^(web\s*form|web|website|site)$/i, "Website"],
];

export function normalizeSource(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  for (const [pattern, canonical] of SOURCE_ALIASES) {
    if (pattern.test(value)) return canonical;
  }
  return value;
}

// A record is a test when the caller says so, or when the customer name
// says so loudly enough ("TEST LSA Lead", "Test Customer"). Word-bounded so
// a real Testa or Battestini is never swept up.
export function looksLikeTest(name) {
  return /(^|[^a-z])test(ing)?([^a-z]|$)/i.test(String(name || ""));
}

// Stripped to what the LSA dashboard shows: digits, letters and dashes.
export function cleanLsaLeadId(raw) {
  return String(raw || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 64);
}

export function isLostReason(reason) {
  return LOST_REASONS.includes(reason);
}
