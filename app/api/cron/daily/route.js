import { NextResponse } from "next/server";
import { runDailyAutomations } from "@/lib/server/ops";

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
    return NextResponse.json({ ok: true, ...out });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "failed" }, { status: 500 });
  }
}
