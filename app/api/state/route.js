import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { readState } from "@/lib/server/ops";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Full board state. Crew only.
export async function GET(req) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const user = await verifySessionToken(token);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const knownRev = req.nextUrl.searchParams.get("rev");
    const state = await readState(knownRev);
    if (state.unchanged) return NextResponse.json(state);
    const u = await prisma.user.findUnique({
      where: { username: user },
      select: { username: true, name: true, role: true, onboarded: true },
    });
    // Techs get a field-only view of the data: their own jobs plus the price
    // book (they quote on site). The dispatcher board, money, customer list
    // and notifications never leave the server for a tech session.
    if (u?.role === "tech") {
      const myJobs = state.jobs.filter((j) => j.assignedTo === u.username);
      const myJobIds = new Set(myJobs.map((j) => j.id));
      return NextResponse.json({
        rev: state.rev,
        techs: state.techs,
        jobs: myJobs,
        priceBook: state.priceBook,
        runOrderTs: state.runOrderTs,
        // Only payments on their own jobs: feeds the collected-revenue number
        // on their scoreboard, nothing company-wide.
        payments: state.payments.filter((p) => p.jobId && myJobIds.has(p.jobId)),
        settings: {},
        notifications: [],
        newsletter: [],
        expenses: [],
        customers: [],
        media: [],
        user: u,
      });
    }
    return NextResponse.json({ ...state, user: u || { username: user } });
  } catch (e) {
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
