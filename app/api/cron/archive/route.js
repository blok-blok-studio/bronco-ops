import { NextResponse } from "next/server";
import { archivePaidJobs } from "@/lib/server/ops";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Second Vercel cron target (vercel.json), separate from /api/cron/daily so a
// failure in the overnight texting run can't take the board tidy-up with it,
// and so this one can run at 2am without dragging the SMS automations into
// Texas quiet hours. Same fail-closed auth: no CRON_SECRET, no run.
export async function GET(req) {
  const auth = req.headers.get("authorization") || "";
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const out = await archivePaidJobs();
    return NextResponse.json({ ok: true, ...out });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "failed" }, { status: 500 });
  }
}
