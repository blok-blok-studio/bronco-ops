"use client";

// Taking a card on site. The tech taps Collect payment, hands the phone over,
// and the customer types their own card into Stripe's own iframe. The card
// number never reaches a Bronco server or a Bronco log, which is what keeps
// this on the same PCI footing the app already had.
//
// It pays the job's existing Stripe invoice, so nothing about how a sale is
// recorded changes: the invoice.paid webhook is still the only thing that
// marks the job paid, and Payment.stripeId still makes a double-count
// impossible if the customer also taps the texted link.

import { useRef, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { fmtMoney } from "@/lib/actions";

// loadStripe pulls Stripe.js from js.stripe.com, which is required — a
// self-hosted or bundled copy is not PCI compliant. Cached per key so
// reopening the sheet does not refetch it.
const stripeCache = new Map();
function stripeFor(key) {
  if (!stripeCache.has(key)) stripeCache.set(key, loadStripe(key));
  return stripeCache.get(key);
}

function PayForm({ amount, returnUrl, onDone }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError("");
    const { error: err } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl },
      // Cards settle without leaving the page, so the tech sees the result
      // instead of the phone bouncing to a receipt screen mid-handover.
      // Anything that genuinely needs a redirect still gets one.
      redirect: "if_required",
    });
    if (err) {
      setError(err.message || "That card did not go through.");
      setBusy(false);
      return;
    }
    // The webhook is what actually marks the job paid; the board catches up on
    // its next poll. This only closes the sheet.
    onDone();
  };

  return (
    <form onSubmit={submit}>
      <PaymentElement options={{ layout: "tabs" }} onReady={() => setReady(true)} />
      {error && <p className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-300">{error}</p>}
      <button
        type="submit"
        disabled={!stripe || !ready || busy}
        className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40"
      >
        {busy ? "Charging…" : `Pay ${fmtMoney(amount)}`}
      </button>
    </form>
  );
}

function CardSheet({ job, intent, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center">
      <div className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-5 sm:rounded-2xl sm:pb-5">
        <div className="mb-1 flex items-start justify-between gap-2">
          <h3 className="font-display text-xl font-bold">Card payment</h3>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-white">
            Close
          </button>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-slate-400">
          Hand the phone to {job.customer.name.split(" ")[0]}. Their card goes straight to Stripe:
          it never touches Bronco&rsquo;s systems and nobody here sees the number.
        </p>
        <Elements
          stripe={stripeFor(intent.publishableKey)}
          options={{
            clientSecret: intent.clientSecret,
            appearance: { theme: "night", variables: { colorPrimary: "#2196f3" } },
          }}
        >
          <PayForm
            amount={intent.amount}
            returnUrl={`${window.location.origin}/pay/${job.publicToken}?paid=1`}
            onDone={onClose}
          />
        </Elements>
      </div>
    </div>
  );
}

// The whole feature as one button. Both the tech's stop card and the office
// job drawer render this, so there is one place that knows how a card gets
// taken and one place to change it.
export default function CardPayment({ job, amount, label = "💳 Take a card now" }) {
  const [status, setStatus] = useState("idle");
  const [intent, setIntent] = useState(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus("loading");
    setError("");
    try {
      const res = await fetch(`/api/stripe/invoice/${encodeURIComponent(job.publicToken)}/intent`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (body.paid) {
        setStatus("paid");
      } else if (!res.ok || !body.clientSecret || !body.publishableKey) {
        setError(body.error || "Stripe could not start the payment.");
        setStatus("idle");
      } else {
        setIntent({ ...body, amount: body.amount ?? amount });
        setStatus("open");
      }
    } catch {
      setError("No connection. Try again.");
      setStatus("idle");
    }
    busy.current = false;
  };

  if (status === "paid") {
    return <p className="text-center text-xs font-semibold text-brand-bright">Already paid ✓</p>;
  }

  return (
    <>
      <button
        onClick={open}
        disabled={status === "loading" || amount <= 0}
        className="w-full rounded-xl border border-brand/40 bg-brand/10 py-2.5 text-sm font-bold text-brand-bright transition hover:bg-brand/20 disabled:opacity-40"
      >
        {status === "loading" ? "Opening card form…" : label}
      </button>
      {error && <p className="mt-1.5 text-center text-[11px] text-red-300">{error}</p>}
      {status === "open" && intent && (
        <CardSheet job={job} intent={intent} onClose={() => setStatus("idle")} />
      )}
    </>
  );
}
