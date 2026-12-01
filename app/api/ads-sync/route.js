import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { stampBookedJobs } from "@/lib/server/ops";
import { matchLsaLeads, matchSearchCalls, uploadBookedConversions } from "@/lib/server/google-ads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Runs only the ads steps of the nightly cron (stamp booked jobs, match LSA
// leads, upload booked jobs to Google Ads) on demand, so the Google link can
// be tested without re-running the customer texting automations.
// Auth: signed-in crew session, or Bearer/?key= ADS_REPORT_SECRET.
async function authorized(req) {
  const secret = process.env.ADS_REPORT_SECRET || "";
  const header = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const given = header || new URL(req.url).searchParams.get("key") || "";
  if (secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return true;
  }
  return Boolean(await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value));
}

export async function GET(req) {
  if (!(await authorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const out = {};
  for (const [name, fn] of [
    ["stamped", stampBookedJobs],
    ["lsaMatch", matchLsaLeads],
    ["searchCallMatch", matchSearchCalls],
    ["upload", uploadBookedConversions],
  ]) {
    try {
      out[name] = await fn();
    } catch (e) {
      out[name] = { error: e?.message || "failed" };
    }
  }
  return NextResponse.json({ ok: true, ...out, ranAt: new Date().toISOString() });
}
