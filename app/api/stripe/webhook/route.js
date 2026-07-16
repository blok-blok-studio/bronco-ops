import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/webhook-verify";

// Stripe webhook. Production flow: on checkout.session.completed /
// payment_intent.succeeded mark the matching job's deposit or invoice paid in
// the database, fire the review-request text, and log the payout.
export async function POST(req) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe is not configured yet. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, then replace the simulated checkout with Stripe Checkout sessions." },
      { status: 503 }
    );
  }
  const rawBody = await req.text();
  const ok = await verifyStripeSignature(rawBody, req.headers.get("stripe-signature"));
  if (!ok) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  return NextResponse.json({ received: true });
}
