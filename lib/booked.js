// Booked-job tracking for the ads reports. Pure functions only (imported by
// tests and by the server). A job is "booked" the first time it reaches
// Scheduled or any later stage; Job.bookedAt records that moment once.

export const BOOKED_STATUSES = new Set(["scheduled", "in_progress", "done", "paid"]);

export function isBookedStatus(status) {
  return BOOKED_STATUSES.has(String(status || ""));
}

// Google click ids are URL-safe base64-ish strings. Keep only those
// characters and cap the length so nothing odd reaches the database.
export function cleanClickId(raw) {
  const v = String(raw || "").trim().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 200);
  return v.length >= 10 ? v : "";
}

// Which ad channel a job counts toward in the ads report.
//   lsa    = came through Local Services Ads
//   search = clicked a paid Search ad (source says so, or the website form
//            carried a Google click id)
//   other  = everything else (calls, referrals, organic, memberships)
export function adsChannel(job) {
  const source = String(job?.source || "");
  if (source === "Google LSA" || job?.lsaLeadId) return "lsa";
  if (source === "Google Search" || job?.gclid || job?.gbraid || job?.wbraid) return "search";
  return "other";
}

// Phone to E.164 for the US numbers this business takes. Returns "" when the
// number cannot be normalised (Google rejects anything else when hashed).
export function phoneE164(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return "";
}

// Google's normalisation for hashed email: trimmed and lowercased.
export function normalizeEmailForAds(raw) {
  const v = String(raw || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : "";
}

// "yyyy-mm-dd hh:mm:ss+|-hh:mm" in America/Chicago, the format the Google
// Ads conversion upload wants.
export function adsDateTime(date) {
  const d = new Date(date);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
      timeZoneName: "longOffset",
    }).formatToParts(d).map((p) => [p.type, p.value])
  );
  const off = (parts.timeZoneName || "GMT-06:00").replace("GMT", "") || "+00:00";
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}${off}`;
}

// Start of a Chicago calendar day as a Date (handles DST).
export function chicagoDayStart(ymd) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return null;
  // Noon UTC on that day is always the same Chicago date; read its offset.
  const probe = new Date(`${ymd}T12:00:00Z`);
  const off = adsDateTime(probe).slice(-6); // e.g. -06:00
  return new Date(`${ymd}T00:00:00${off}`);
}

// The ads billing window (10th to 9th) that contains a Chicago date.
export function billingWindow(ymd) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  let sy = y, sm = m;
  if (d < 10) { sm -= 1; if (sm === 0) { sm = 12; sy -= 1; } }
  let ey = sy, em = sm + 1;
  if (em === 13) { em = 1; ey += 1; }
  const pad = (n) => String(n).padStart(2, "0");
  return { from: `${sy}-${pad(sm)}-10`, to: `${ey}-${pad(em)}-09` };
}

// Leads and booked jobs per ads channel for [from, to] (Chicago dates,
// inclusive). Leads count by createdAt, bookings by bookedAt. Test jobs never
// count. Revenue uses the job's value (dollars) as passed in valueOf.
export function summarizeBooked(jobs, from, to, valueOf = (j) => Number(j.value) || 0) {
  const start = chicagoDayStart(from);
  const endDay = chicagoDayStart(to);
  if (!start || !endDay) throw new Error("from/to must be YYYY-MM-DD");
  const end = new Date(endDay.getTime() + 36 * 3600 * 1000); // past the last day
  const endExclusive = chicagoDayStart(adsDateTime(end).slice(0, 10));
  const inRange = (t) => t && new Date(t) >= start && new Date(t) < endExclusive;

  const blank = () => ({ leads: 0, booked: 0, bookedRevenue: 0, lost: 0 });
  const out = { search: blank(), lsa: blank(), other: blank(), total: blank() };
  for (const j of jobs) {
    if (j.isTest) continue;
    const ch = adsChannel(j);
    if (inRange(j.createdAt)) {
      out[ch].leads++; out.total.leads++;
      if (j.lostAt) { out[ch].lost++; out.total.lost++; }
    }
    if (j.bookedAt && !j.lostAt && inRange(j.bookedAt)) {
      const v = valueOf(j);
      out[ch].booked++; out.total.booked++;
      out[ch].bookedRevenue += v; out.total.bookedRevenue += v;
    }
  }
  return { from, to, ...out };
}
