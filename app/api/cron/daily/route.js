import { NextResponse } from "next/server";
import { runDailyAutomations, stampBookedJobs } from "@/lib/server/ops";
import { matchLsaLeads, matchSearchCalls, uploadBookedConversions } from "@/lib/server/google-ads";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Vercel cron target (vercel.json). Vercel sends Authorization: Bearer
// $CRON_SECRET automatically when the env var is set.
export async function GET(req) {
  const auth = req.headers.get("authorization") || "";
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const origin = process.env.PUBLIC_BASE_URL || `https://${req.headers.get("host")}`;
  try {
    const out = await runDailyAutomations(origin.replace(/\/$/, ""));
    // Ads reporting for booked jobs. Each step is isolated so a Google
    // outage or missing key never stops the customer automations above.
    const ads = {};
    for (const [name, fn] of [
      ["stamped", stampBookedJobs],
      ["lsaMatch", matchLsaLeads],
      ["searchCallMatch", matchSearchCalls],
      ["upload", uploadBookedConversions],
    ]) {
      try {
        ads[name] = await fn();
      } catch (e) {
        ads[name] = { error: e?.message || "failed" };
      }
    }
    return NextResponse.json({ ok: true, ...out, ads });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "failed" }, { status: 500 });
  }
}
