import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStripeDashboard, StripeDashboardError } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

// Read-only Stripe account summary for office users. The secret key never
// leaves the server; this route only returns the fields rendered by Money.
export async function GET(req) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const username = await verifySessionToken(token);
  if (!username) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { username },
    select: { role: true },
  });
  if (!user || user.role === "tech") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    const fresh = req.nextUrl.searchParams.get("refresh") === "1";
    return NextResponse.json(await getStripeDashboard({ fresh }));
  } catch (error) {
    if (error instanceof StripeDashboardError) {
      return NextResponse.json({ configured: true, error: error.message }, { status: error.status });
    }
    console.error("Unexpected Stripe dashboard error", error);
    return NextResponse.json(
      { configured: true, error: "Stripe account data is temporarily unavailable" },
      { status: 502 }
    );
  }
}
