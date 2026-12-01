// Google Ads link for booked jobs.
//
// 1. uploadBookedConversions: every booked job that is not an LSA lead is
//    sent to the Search account as an offline "Booked job" conversion. The
//    website's Google click id is sent when we have one; the customer's
//    phone and email always go along hashed (SHA-256), which lets Google
//    match phone-call leads to the ad click too ("enhanced conversions for
//    leads"). Google ignores anything it cannot tie to an ad, so sending
//    non-ad jobs is harmless. orderId = job id, so a retry never double counts.
//
// 2. matchLsaLeads: reads recent LSA leads and tags the matching Bronco Ops
//    job (same phone, within 3 days) with its LSA lead id, so LSA bookings
//    are counted even when the lead was typed in as a plain "Call". Google
//    does not let apps mark an LSA lead "Booked"; that stays a tap in the
//    LSA app.
//
// Nothing here runs until the env vars below are set; each step reports why
// it skipped instead of throwing, so the nightly cron never breaks.
//
//   GOOGLE_ADS_CLIENT_ID             Google Cloud OAuth client (the Cloud
//                                    project holds the API access level;
//                                    developer tokens were sunset Sep 2026)
//   GOOGLE_ADS_CLIENT_SECRET
//   GOOGLE_ADS_REFRESH_TOKEN         signed in as chase@blokblokstudio.com
//   GOOGLE_ADS_LOGIN_CUSTOMER_ID     9712650064 (Blok Blok manager)
//   GOOGLE_ADS_SEARCH_CUSTOMER_ID    9737695996 (Bronco Plumbing Search)
//   GOOGLE_ADS_LSA_CUSTOMER_ID       3943825997 (Bronco LSA)
//   GOOGLE_ADS_BOOKED_CONVERSION_ACTION_ID   id of the "Booked job" action
//   GOOGLE_ADS_API_VERSION           optional, default v25
//   GOOGLE_ADS_DEVELOPER_TOKEN       optional, legacy; sent only if set

import { createHash } from "node:crypto";
import { prisma } from "../prisma";
import { adsChannel, adsDateTime, normalizeEmailForAds, phoneE164 } from "../booked";

const API = () => `https://googleads.googleapis.com/${process.env.GOOGLE_ADS_API_VERSION || "v25"}`;
const digits = (v) => String(v || "").replace(/\D/g, "");
const sha256 = (v) => createHash("sha256").update(v).digest("hex");
const DAY_MS = 24 * 3600 * 1000;
// Google accepts offline conversions up to 90 days after the click.
const UPLOAD_WINDOW_MS = 89 * DAY_MS;

function missing(keys) {
  return keys.filter((k) => !process.env[k]);
}

const BASE_KEYS = [
  "GOOGLE_ADS_CLIENT_ID",
  "GOOGLE_ADS_CLIENT_SECRET",
  "GOOGLE_ADS_REFRESH_TOKEN",
  "GOOGLE_ADS_LOGIN_CUSTOMER_ID",
];

let cachedToken = null;
async function accessToken() {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_ADS_CLIENT_ID,
      client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_ADS_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Google OAuth failed: ${data.error_description || data.error || res.status}`);
  }
  cachedToken = { value: data.access_token, exp: Date.now() + (data.expires_in || 3600) * 1000 };
  return cachedToken.value;
}

async function adsPost(path, body) {
  const res = await fetch(`${API()}/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      ...(process.env.GOOGLE_ADS_DEVELOPER_TOKEN
        ? { "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN }
        : {}),
      "login-customer-id": digits(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.details?.[0]?.errors?.[0]?.message || data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Google Ads API: ${msg}`);
  }
  return data;
}

// Row index -> error message, from a partial-failure response.
function partialFailures(data) {
  const out = new Map();
  for (const d of data?.partialFailureError?.details || []) {
    for (const e of d.errors || []) {
      const idx = e.location?.fieldPathElements?.find((f) => f.fieldName === "conversions")?.index;
      if (idx !== undefined) out.set(Number(idx), e.message || "rejected");
    }
  }
  if (!out.size && data?.partialFailureError?.message) out.set(-1, data.partialFailureError.message);
  return out;
}

export function buildConversion(job, conversionAction) {
  const conv = {
    conversionAction,
    conversionDateTime: adsDateTime(job.bookedAt),
    currencyCode: "USD",
    orderId: job.id,
  };
  const value = Number(job.value) || 0;
  if (value > 0) conv.conversionValue = value;
  // Only one click id may be sent per conversion.
  if (job.gclid) conv.gclid = job.gclid;
  else if (job.gbraid) conv.gbraid = job.gbraid;
  else if (job.wbraid) conv.wbraid = job.wbraid;
  const ids = [];
  const phone = phoneE164(job.customer?.phone);
  if (phone) ids.push({ hashedPhoneNumber: sha256(phone) });
  const email = normalizeEmailForAds(job.customer?.email);
  if (email) ids.push({ hashedEmail: sha256(email) });
  if (ids.length) conv.userIdentifiers = ids;
  return conv;
}

export async function uploadBookedConversions() {
  const need = missing([...BASE_KEYS, "GOOGLE_ADS_SEARCH_CUSTOMER_ID", "GOOGLE_ADS_BOOKED_CONVERSION_ACTION_ID"]);
  if (need.length) return { skipped: `missing env: ${need.join(", ")}` };

  const cid = digits(process.env.GOOGLE_ADS_SEARCH_CUSTOMER_ID);
  const action = `customers/${cid}/conversionActions/${digits(process.env.GOOGLE_ADS_BOOKED_CONVERSION_ACTION_ID)}`;
  const candidates = await prisma.job.findMany({
    where: {
      bookedAt: { not: null, gte: new Date(Date.now() - UPLOAD_WINDOW_MS) },
      adsUploadedAt: null,
      isTest: false,
      lostAt: null,
    },
    include: { customer: true },
    take: 500,
  });
  // LSA leads are paid and reported inside LSA, not the Search account.
  const jobs = candidates.filter(
    (j) => adsChannel(j) !== "lsa" && (j.gclid || j.gbraid || j.wbraid || phoneE164(j.customer?.phone) || normalizeEmailForAds(j.customer?.email))
  );
  if (!jobs.length) return { uploaded: 0, failed: 0 };

  const data = await adsPost(`customers/${cid}:uploadClickConversions`, {
    conversions: jobs.map((j) => buildConversion(j, action)),
    partialFailure: true,
  });
  const failures = partialFailures(data);
  if (failures.has(-1) && failures.size === 1) {
    // Whole-batch message without row detail: keep everything for retry.
    for (const j of jobs) {
      await prisma.job.update({ where: { id: j.id }, data: { adsUploadError: failures.get(-1).slice(0, 300) } });
    }
    return { uploaded: 0, failed: jobs.length, error: failures.get(-1) };
  }
  let uploaded = 0;
  for (const [i, j] of jobs.entries()) {
    if (failures.has(i)) {
      const msg = failures.get(i);
      // Google will never match these; stop retrying them.
      const permanent = /no matching|could not be matched|too old|expired|unparseable|not found|already exists|duplicate/i.test(msg);
      await prisma.job.update({
        where: { id: j.id },
        data: { adsUploadError: msg.slice(0, 300), ...(permanent ? { adsUploadedAt: new Date() } : {}) },
      });
    } else {
      uploaded++;
      await prisma.job.update({ where: { id: j.id }, data: { adsUploadedAt: new Date(), adsUploadError: null } });
    }
  }
  return { uploaded, failed: jobs.length - uploaded };
}

// Sources a matched LSA lead may overwrite: the generic ones a lead typed in
// by hand would get. A lead filed as Website or Search keeps its source.
const OVERWRITABLE = new Set(["", "Call", "Missed Call", "Google", "Google Organic"]);

export async function matchLsaLeads({ days = 14 } = {}) {
  const need = missing([...BASE_KEYS, "GOOGLE_ADS_LSA_CUSTOMER_ID"]);
  if (need.length) return { skipped: `missing env: ${need.join(", ")}` };

  const cid = digits(process.env.GOOGLE_ADS_LSA_CUSTOMER_ID);
  const since = adsDateTime(new Date(Date.now() - days * DAY_MS)).slice(0, 19);
  const leads = [];
  let pageToken;
  do {
    const data = await adsPost(`customers/${cid}/googleAds:search`, {
      query:
        "SELECT local_services_lead.id, local_services_lead.contact_details, local_services_lead.creation_date_time, " +
        "local_services_lead.lead_type, local_services_lead.lead_charged FROM local_services_lead " +
        `WHERE local_services_lead.creation_date_time >= '${since}'`,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const r of data.results || []) leads.push(r.localServicesLead);
    pageToken = data.nextPageToken;
  } while (pageToken);

  let matched = 0;
  for (const lead of leads) {
    const phone = digits(lead?.contactDetails?.phoneNumber).slice(-10);
    if (phone.length !== 10 || !lead.id) continue;
    if (await prisma.job.findFirst({ where: { lsaLeadId: String(lead.id) } })) continue;
    const created = new Date(String(lead.creationDateTime || "").replace(" ", "T") + "Z");
    const t = isNaN(created) ? Date.now() : created.getTime();
    const jobs = await prisma.job.findMany({
      where: {
        lsaLeadId: null,
        isTest: false,
        createdAt: { gte: new Date(t - 3 * DAY_MS), lte: new Date(t + 3 * DAY_MS) },
      },
      include: { customer: true },
      orderBy: { createdAt: "asc" },
    });
    const job = jobs.find((j) => digits(j.customer?.phone).slice(-10) === phone);
    if (!job) continue;
    await prisma.job.update({
      where: { id: job.id },
      data: {
        lsaLeadId: String(lead.id),
        ...(OVERWRITABLE.has(job.source || "") ? { source: "Google LSA" } : {}),
      },
    });
    matched++;
  }
  return { leads: leads.length, matched };
}

// Calls from the Search ads (call assets and the website forwarding number)
// reach Bronco as plain phone calls. Google reports each one in call_view
// with its start time and the caller's area code, never the full number, so
// a "Call"/"Missed Call" lead created within 15 minutes of an ad call from
// the same area code is re-tagged "Google Search". Leads already tagged LSA
// or Website are left alone.
export async function matchSearchCalls({ days = 14 } = {}) {
  const need = missing([...BASE_KEYS, "GOOGLE_ADS_SEARCH_CUSTOMER_ID"]);
  if (need.length) return { skipped: `missing env: ${need.join(", ")}` };
  const cid = digits(process.env.GOOGLE_ADS_SEARCH_CUSTOMER_ID);
  const since = adsDateTime(new Date(Date.now() - days * DAY_MS)).slice(0, 19);
  const calls = [];
  let pageToken;
  do {
    const data = await adsPost(`customers/${cid}/googleAds:search`, {
      query:
        "SELECT call_view.start_call_date_time, call_view.caller_area_code, call_view.call_duration_seconds, " +
        "call_view.call_status FROM call_view " +
        `WHERE call_view.start_call_date_time >= '${since}'`,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const r of data.results || []) calls.push(r.callView);
    pageToken = data.nextPageToken;
  } while (pageToken);

  let matched = 0;
  for (const call of calls) {
    const area = digits(call?.callerAreaCode).slice(-3);
    // Account time zone is Central; the API returns local time without offset.
    const local = String(call?.startCallDateTime || "").slice(0, 19);
    if (area.length !== 3 || !local) continue;
    const offset = adsDateTime(new Date(`${local.replace(" ", "T")}Z`)).slice(-6);
    const t = new Date(`${local.replace(" ", "T")}${offset}`).getTime();
    if (isNaN(t)) continue;
    const jobs = await prisma.job.findMany({
      where: {
        lsaLeadId: null,
        isTest: false,
        source: { in: ["Call", "Missed Call", "Google", "Google Organic", ""] },
        createdAt: { gte: new Date(t - 15 * 60 * 1000), lte: new Date(t + 15 * 60 * 1000) },
      },
      include: { customer: true },
    });
    const job = jobs.find((j) => digits(j.customer?.phone).slice(-10).slice(0, 3) === area);
    if (!job) continue;
    await prisma.job.update({ where: { id: job.id }, data: { source: "Google Search" } });
    matched++;
  }
  return { calls: calls.length, matched };
}
