"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/lib/useJob";
import { fmtMoney, markDepositPaid, markPaid } from "@/lib/actions";
import NewsletterSignup from "@/components/NewsletterSignup";

const DEMO_CARD = { name: "", number: "4242 4242 4242 4242", exp: "12/28", cvc: "123" };

function digits(v) {
  return v.replace(/[^0-9]/g, "");
}

export default function PayPage() {
  const { id } = useParams();
  const { job, financingEnabled, loading } = useJob(id);
  const [card, setCard] = useState({ name: "", number: "", exp: "", cvc: "" });
  const [method, setMethod] = useState("card");
  const [processing, setProcessing] = useState(false);
  const [paidKind, setPaidKind] = useState(null);
  const [liveCardBlocked, setLiveCardBlocked] = useState(false);

  if (loading) return <div className="min-h-screen bg-[#0A0A0A]" />;

  if (!job) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-500">Payment link not found. Call us at (682) 540-5053.</p>
      </div>
    );
  }

  const dep = job.depositInvoice;
  const inv = job.invoice;
  const due =
    dep?.status === "pending"
      ? { kind: "deposit", amount: dep.amount, label: `${job.quote?.depositPct || ""}% deposit` }
      : inv?.status === "pending"
        ? { kind: "invoice", amount: inv.amount, label: "final invoice" }
        : null;

  const cardOk =
    card.name.trim().length >= 3 &&
    digits(card.number).length >= 15 &&
    digits(card.exp).length >= 4 &&
    digits(card.cvc).length >= 3;

  const pay = () => {
    // Live card processing is off until the real Stripe account is connected.
    // Only the documented demo test card runs, so no real card number is ever
    // accepted by this simulated form.
    if (digits(card.number) !== "4242424242424242") {
      setLiveCardBlocked(true);
      return;
    }
    setLiveCardBlocked(false);
    setProcessing(true);
    setTimeout(() => {
      const payMethod = method === "financing" ? "financing" : "card";
      if (due.kind === "deposit") markDepositPaid(job.id, payMethod);
      else markPaid(job.id, payMethod);
      setPaidKind(due.kind);
      setProcessing(false);
    }, 1600);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      {/* brand */}
      <div className="mb-6 flex items-center gap-2.5">
        <img src="/bronco.png" alt="Bronco Plumbing" className="h-10 w-10 rounded-lg shrink-0 bg-white object-contain" />
        <div className="leading-tight">
          <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">
            Bronco Plumbing
          </p>
          <p className="text-xs text-slate-500">(682) 540-5053 · Blue Mound, TX · Lic. M-40213</p>
        </div>
      </div>

      {paidKind || !due ? (
        <div className="animate-pop rounded-2xl border border-brand/40 bg-brand/10 p-6 text-center">
          <p className="animate-check inline-block text-4xl">✅</p>
          <p className="mt-2 font-display text-2xl font-bold text-brand-bright">
            {paidKind === "deposit"
              ? "Deposit paid, you're locked in!"
              : paidKind === "invoice"
                ? "Paid in full. Thank you!"
                : "Nothing due right now."}
          </p>
          {paidKind && (
            <p className="mt-1 text-sm text-silver">
              A receipt was texted to {job.customer.phone}. Colton&rsquo;s board just updated
              automatically.
            </p>
          )}

          {/* newsletter capture */}
          <div className="mt-5 rounded-xl border border-white/10 bg-graphite p-4 text-left">
            <NewsletterSignup />
          </div>
        </div>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold">Secure checkout</h1>
          <p className="mt-1 text-sm text-slate-400">
            {job.service} · {job.customer.address}, {job.customer.city}
          </p>

          {/* amount */}
          <div className="mt-5 flex items-center justify-between rounded-2xl border border-white/10 bg-graphite p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Due today · {due.label}
              </p>
              <p className="font-display text-3xl font-bold text-brand-bright">
                {fmtMoney(due.amount)}
              </p>
            </div>
            <span className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Stripe · simulated
            </span>
          </div>

          {/* payment method */}
          {financingEnabled && due.amount >= 500 && (
            <div className="mt-4 flex gap-1.5 rounded-xl bg-white/5 p-1">
              {[
                ["card", "Pay in full"],
                ["financing", `4 payments of ${fmtMoney(Math.ceil(due.amount / 4))}`],
              ].map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold transition ${
                    method === m ? "bg-brand text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {method === "financing" && (
            <div className="mt-2 rounded-xl border border-white/10 bg-graphite p-3 text-xs leading-relaxed text-silver">
              Interest-free financing: {fmtMoney(Math.ceil(due.amount / 4))} today, then 3 more
              payments every 2 weeks. No fees when you pay on time. Provided through our payment
              partner, decision in seconds.
            </div>
          )}

          {/* card form */}
          <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-graphite p-4">
            <input
              value={card.name}
              onChange={(e) => setCard({ ...card, name: e.target.value })}
              placeholder="Name on card"
              autoComplete="off"
              className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
            />
            <input
              value={card.number}
              onChange={(e) => setCard({ ...card, number: e.target.value })}
              placeholder="Card number"
              inputMode="numeric"
              autoComplete="off"
              className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
            />
            <div className="flex gap-2.5">
              <input
                value={card.exp}
                onChange={(e) => setCard({ ...card, exp: e.target.value })}
                placeholder="MM/YY"
                inputMode="numeric"
                autoComplete="off"
                className="w-1/2 rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
              />
              <input
                value={card.cvc}
                onChange={(e) => setCard({ ...card, cvc: e.target.value })}
                placeholder="CVC"
                inputMode="numeric"
                autoComplete="off"
                className="w-1/2 rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
              />
            </div>
            <button
              onClick={() => setCard({ ...DEMO_CARD, name: job.customer.name })}
              className="text-xs font-semibold text-slate-400 hover:text-white"
            >
              Use demo test card (4242…)
            </button>
          </div>

          <button
            disabled={!cardOk || processing}
            onClick={pay}
            className="mt-4 w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            {processing
              ? "Processing…"
              : method === "financing"
                ? `Start plan · ${fmtMoney(Math.ceil(due.amount / 4))} today`
                : `Pay ${fmtMoney(due.amount)}`}
          </button>

          {liveCardBlocked && (
            <div className="mt-3 rounded-xl border border-silver/25 bg-silver/10 p-3 text-sm leading-relaxed text-silver">
              Online card payments switch on shortly. To pay today, call{" "}
              <a href="tel:+16825405053" className="font-bold text-brand-bright">
                (682) 540-5053
              </a>{" "}
              and Colton will take your payment over the phone, or wait for your secure Stripe
              payment link by text. Please don&rsquo;t enter a real card here yet.
            </div>
          )}
          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
            No real card is charged or stored on this page. Live checkout is hosted by Stripe once
            payments are switched on.
          </p>
        </>
      )}
    </div>
  );
}
