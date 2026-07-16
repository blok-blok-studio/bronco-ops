import { NextResponse } from "next/server";

// Stripe webhook. Production flow: verify the signature with
// STRIPE_WEBHOOK_SECRET, then on checkout.session.completed /
// payment_intent.succeeded mark the matching job's deposit or invoice paid in
// the database, fire the review-request text, and log the payout.
export async function POST() {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe is not configured yet. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, then replace the simulated checkout with Stripe Checkout sessions." },
      { status: 503 }
    );
  }
  return NextResponse.json({ received: true });
}
