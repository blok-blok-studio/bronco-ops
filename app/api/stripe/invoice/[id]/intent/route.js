import { NextResponse } from "next/server";
import { getInvoicePaymentIntent } from "@/lib/server/ops";
import { cardCollectionConfigured, stripePublishableKey } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

// Hands the in-person card form the client secret of the PaymentIntent behind
// this job's open invoice. Gated the same way as the rest of the public job
// surface: the caller proves nothing but possession of the unguessable token,
// and the amount is always read from the database, never from the request.
//
// The secret is scoped to that one intent, which is exactly what it is for —
// but it stays behind this route rather than riding along in shapePublicJob,
// so it is only ever minted for someone who asked to pay right now.
export async function POST(_req, { params }) {
  const { id } = await params;
  if (!cardCollectionConfigured()) {
    return NextResponse.json({ error: "Card payments are not configured" }, { status: 503 });
  }
  try {
    const out = await getInvoicePaymentIntent(id);
    if (!out) return NextResponse.json({ error: "not found" }, { status: 404 });
    if (out.paid) return NextResponse.json({ paid: true });
    if (!out.clientSecret) {
      return NextResponse.json({ error: "Stripe has no payment intent for this invoice" }, { status: 502 });
    }
    return NextResponse.json({
      paid: false,
      kind: out.kind,
      amount: out.amount,
      clientSecret: out.clientSecret,
      publishableKey: stripePublishableKey(),
    });
  } catch (error) {
    console.error("Stripe payment intent lookup failed", { message: error?.message });
    return NextResponse.json(
      { error: error?.message || "Stripe could not start the payment" },
      { status: 502 },
    );
  }
}
