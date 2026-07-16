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
    return NextResponse.json({ ...state, user: u || { username: user } });
  } catch (e) {
    return NextResponse.json({ error: "database unavailable" }, { status: 503 });
  }
}
