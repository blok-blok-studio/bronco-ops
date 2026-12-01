import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { billingWindow, chicagoDayStart, summarizeBooked } from "@/lib/booked";
import { jobTotal, chicagoToday } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

// Leads and booked jobs per ads channel (Search, LSA, other) for one ads
// billing window, for the Blok Blok ads tracker sheet. Counts only, no
// customer details.
//
//   GET /api/ads-report?from=2026-11-10&to=2026-12-09
//   GET /api/ads-report            -> the current 10th-to-9th window
// Auth: a signed-in crew session (open it in a browser that is logged in to
// Bronco Ops), "Authorization: Bearer $ADS_REPORT_SECRET", or ?key=.
function keyAuthorized(req) {
  const secret = process.env.ADS_REPORT_SECRET || "";
  if (secret.length < 16) return false;
  const header = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const given = header || new URL(req.url).searchParams.get("key") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function authorized(req) {
  if (keyAuthorized(req)) return true;
  return Boolean(await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value));
}

export async function GET(req) {
  if (!(await authorized(req))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const current = billingWindow(chicagoToday());
  const from = params.get("from") || current.from;
  const to = params.get("to") || current.to;
  if (!chicagoDayStart(from) || !chicagoDayStart(to)) {
    return NextResponse.json({ error: "from/to must be YYYY-MM-DD" }, { status: 400 });
  }
  const start = chicagoDayStart(from);
  const end = new Date(chicagoDayStart(to).getTime() + 2 * 24 * 3600 * 1000);
  const jobs = await prisma.job.findMany({
    where: {
      isTest: false,
      OR: [
        { createdAt: { gte: start, lt: end } },
        { bookedAt: { gte: start, lt: end } },
      ],
    },
    select: {
      id: true, source: true, lsaLeadId: true, gclid: true, gbraid: true, wbraid: true,
      createdAt: true, bookedAt: true, lostAt: true, isTest: true, value: true, quote: true,
      adsUploadedAt: true, adsUploadError: true,
    },
  });
  // Job revenue = the quoted/invoiced total when there is one, else the
  // value typed on the job.
  const summary = summarizeBooked(jobs, from, to, (j) => jobTotal(j) || Number(j.value) || 0);
  const uploads = { sent: 0, pending: 0, errors: 0 };
  for (const j of jobs) {
    if (!j.bookedAt) continue;
    if (j.adsUploadedAt && !j.adsUploadError) uploads.sent++;
    else if (j.adsUploadError) uploads.errors++;
    else uploads.pending++;
  }
  return NextResponse.json({ ...summary, googleAdsUploads: uploads, generatedAt: new Date().toISOString() });
}
