import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { startCardOnFileSetup } from "@/lib/server/ops";
import { cardCollectionConfigured, stripePublishableKey } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

// Crew only, and keyed on the real job id rather than the public token: the
// card is collected on the tech's own phone while they are standing there, so
// there is no reason for this to be reachable by anyone holding a job link.
export async function POST(req, { params }) {
  const user = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!cardCollectionConfigured()) {
    return NextResponse.json({ error: "Card payments are not configured" }, { status: 503 });
  }

  const { id } = await params;
  try {
    const out = await startCardOnFileSetup(id);
    if (!out) return NextResponse.json({ error: "not found" }, { status: 404 });
    if (out.alreadyOnFile) return NextResponse.json({ alreadyOnFile: true, card: out.card });
    return NextResponse.json({
      alreadyOnFile: false,
      clientSecret: out.clientSecret,
      publishableKey: stripePublishableKey(),
    });
  } catch (error) {
    console.error("Card on file setup failed", { message: error?.message });
    return NextResponse.json(
      { error: error?.message || "Stripe could not start the card setup" },
      { status: 502 },
    );
  }
}
