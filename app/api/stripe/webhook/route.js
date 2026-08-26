import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/webhook-verify";
import { bumpRev, recordStripeInvoicePaid } from "@/lib/server/ops";
import { prisma } from "@/lib/prisma";

const time = () =>
  new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  });

// Stripe Hosted Invoice Page webhook. invoice.paid is the single source of
// truth, so PaymentIntent and charge events cannot double-count the same sale.
export async function POST(req) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe webhooks are not configured. Set STRIPE_WEBHOOK_SECRET." },
      { status: 503 }
    );
  }
  const rawBody = await req.text();
  const ok = await verifyStripeSignature(rawBody, req.headers.get("stripe-signature"));
  if (!ok) {
    return NextResponse.json({ error: "invalid signature" }, { status: 403 });
  }
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const invoice = event?.data?.object;
  if (event?.type === "invoice.paid") {
    const result = await recordStripeInvoicePaid(invoice);
    if (result.applied) {
      await bumpRev();
    } else if (
      ["amount-mismatch", "invoice-mismatch", "currency-mismatch", "amount-invalid"].includes(
        result.reason
      )
    ) {
      await prisma.notification.create({
        data: {
          body: `Stripe invoice ${invoice?.number || invoice?.id || "unknown"} was paid but needs manual reconciliation (${result.reason}).`,
          ts: time(),
        },
      });
      await bumpRev();
    }
  } else if (event?.type === "invoice.payment_failed" && invoice?.metadata?.bronco_job_id) {
    await prisma.notification.create({
      data: {
        body: `Stripe payment failed for invoice ${invoice.number || invoice.id}. Contact the customer or resend the invoice link.`,
        ts: time(),
      },
    });
    await bumpRev();
  }
  return NextResponse.json({ received: true });
}
