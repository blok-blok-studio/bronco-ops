"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import {
  addNewsletterEmail,
  fmtMoney,
  markDepositPaid,
  markPaid,
} from "@/lib/actions";

const DEMO_CARD = { name: "", number: "4242 4242 4242 4242", exp: "12/28", cvc: "123" };

function digits(v) {
  return v.replace(/[^0-9]/g, "");
}

export default function PayPage() {
  const { id } = useParams();
  const state = useStore();
  const [card, setCard] = useState({ name: "", number: "", exp: "", cvc: "" });
  const [processing, setProcessing] = useState(false);
  const [paidKind, setPaidKind] = useState(null);
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);

  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;
  const job = state.jobs.find((j) => j.id === id);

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
    setProcessing(true);
    setTimeout(() => {
      if (due.kind === "deposit") markDepositPaid(job.id);
      else markPaid(job.id);
      setPaidKind(due.kind);
      setProcessing(false);
    }, 1600);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      {/* brand */}
      <div className="mb-6 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand font-display text-xl font-bold">
          B
        </span>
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
            {joined ? (
              <p className="animate-pop py-1 text-center text-sm font-semibold text-brand-bright">
                You&rsquo;re on the list ✓. Seasonal tips & priority scheduling, no spam.
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold">Get seasonal maintenance tips</p>
                <p className="mb-2.5 text-xs text-slate-500">
                  Freeze warnings, water heater flush reminders & priority scheduling.
                </p>
                <div className="flex gap-2">
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    placeholder="you@email.com"
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
                  />
                  <button
                    disabled={!/.+@.+\..+/.test(email)}
                    onClick={() => {
                      addNewsletterEmail(email.trim().toLowerCase());
                      setJoined(true);
                    }}
                    className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
                  >
                    Join
                  </button>
                </div>
              </>
            )}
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
            {processing ? "Processing…" : `Pay ${fmtMoney(due.amount)}`}
          </button>

          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
            Demo checkout. This simulates a Stripe payment, no real card is charged and nothing is
            stored. In production this page is hosted by Stripe.
          </p>
        </>
      )}
    </div>
  );
}
