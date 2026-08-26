import { NextResponse } from "next/server";
import { getOrCreateHostedInvoice } from "@/lib/server/ops";
import { stripeInvoiceConfigured } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";

// Capability-protected fallback for invoices created before Stripe was wired
// or after a transient API failure. The amount and description always come
// from the database; the public caller supplies only the unguessable token.
export async function POST(_req, { params }) {
  const { id } = await params;
  if (!stripeInvoiceConfigured()) {
    return NextResponse.json({ error: "Stripe invoicing is not configured" }, { status: 503 });
  }
  try {
    const invoice = await getOrCreateHostedInvoice(id);
    if (!invoice) return NextResponse.json({ error: "not found" }, { status: 404 });
    if (invoice.paid) return NextResponse.json({ paid: true });
    if (!invoice.url) return NextResponse.json({ error: "invoice unavailable" }, { status: 502 });
    return NextResponse.json(invoice);
  } catch (error) {
    console.error("Stripe hosted invoice fallback failed", { message: error?.message });
    return NextResponse.json({ error: "Stripe invoice is temporarily unavailable" }, { status: 502 });
  }
}
