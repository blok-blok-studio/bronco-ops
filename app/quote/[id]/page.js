"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { approveQuote, fmtMoney, setCustomerAddOn } from "@/lib/actions";

export default function QuotePage() {
  const { id } = useParams();
  const state = useStore();
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");

  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;
  const job = state.jobs.find((j) => j.id === id);

  if (!job?.quote?.lineItems?.length) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-zinc-500">Quote not found — call us at (682) 540-5053.</p>
      </div>
    );
  }

  const q = job.quote;
  const subtotal = q.lineItems.reduce((s, li) => s + Number(li.amount || 0), 0);
  const total = subtotal + (q.addOn?.enabled ? Number(q.addOn.amount) : 0);
  const deposit = q.depositPct ? Math.round((total * q.depositPct) / 100) : 0;
  const approved = q.status === "approved";

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      {/* brand */}
      <div className="mb-5 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-600 font-display text-xl font-bold">
          B
        </span>
        <div className="leading-tight">
          <p className="font-display text-xl font-bold uppercase tracking-wider">Bronco Plumbing</p>
          <p className="text-xs text-zinc-500">(682) 540-5053 · Blue Mound, TX · Lic. M-40213</p>
        </div>
      </div>

      <h1 className="font-display text-3xl font-bold">{job.service}</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Quote & work authorization for{" "}
        <span className="font-semibold text-white">{job.customer.name}</span> ·{" "}
        {job.customer.address}, {job.customer.city}
      </p>

      {/* line items */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-white/10">
        {q.lineItems.map((li, i) => (
          <div
            key={i}
            className="flex items-start justify-between gap-3 border-b border-white/5 bg-zinc-900 px-4 py-3"
          >
            <p className="text-sm text-zinc-200">{li.desc}</p>
            <p className="shrink-0 text-sm font-semibold">{fmtMoney(li.amount)}</p>
          </div>
        ))}

        {q.addOn && (
          <label
            className={`flex cursor-pointer items-center gap-3 border-b border-white/5 px-4 py-3 transition ${
              q.addOn.enabled ? "bg-emerald-500/10" : "bg-zinc-900/50"
            } ${approved ? "pointer-events-none" : ""}`}
          >
            <input
              type="checkbox"
              checked={Boolean(q.addOn.enabled)}
              onChange={(e) => setCustomerAddOn(job.id, e.target.checked)}
              className="h-5 w-5 accent-emerald-500"
            />
            <span className="flex-1">
              <span className="block text-sm text-zinc-200">
                Optional: {q.addOn.desc}
              </span>
              <span className="text-[11px] text-zinc-500">
                Recommended while we&rsquo;re already on site
              </span>
            </span>
            <span className="text-sm font-semibold text-emerald-400">
              +{fmtMoney(q.addOn.amount)}
            </span>
          </label>
        )}

        <div className="flex items-center justify-between bg-zinc-950 px-4 py-3">
          <p className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Total</p>
          <p className="font-display text-2xl font-bold text-emerald-400">{fmtMoney(total)}</p>
        </div>
      </div>

      {deposit > 0 && (
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
          A {q.depositPct}% deposit ({fmtMoney(deposit)}) is due at approval to get you on the
          schedule. It&rsquo;s applied to your final invoice — balance due on completion.
        </div>
      )}

      {/* terms */}
      <div className="mt-4 rounded-xl border border-white/10 bg-zinc-900/60 p-3 text-[11px] leading-relaxed text-zinc-500">
        <p className="mb-1 font-semibold uppercase tracking-wider text-zinc-400">Terms</p>
        Work performed by Bronco Plumbing, licensed & insured (TX Lic. M-40213). Quoted price covers
        the scope above; anything discovered outside that scope is approved by you before work
        continues. 1-year workmanship warranty on all labor. Manufacturer warranty applies to parts
        and fixtures. Payment by card, ACH, or check on completion.
      </div>

      {/* signature */}
      {approved ? (
        <div className="animate-pop mt-5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-center">
          <p className="animate-check inline-block text-4xl">✅</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-400">
            You&rsquo;re on the schedule!
          </p>
          <p className="mt-1 text-sm text-zinc-300">
            Signed by <span className="font-semibold">{q.signedBy}</span> · {q.signedAt}
          </p>
          {job.depositInvoice && (
            <p className="mt-2 text-xs text-zinc-400">
              Your deposit invoice ({fmtMoney(job.depositInvoice.amount)}) was just texted to{" "}
              {job.customer.phone}.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-white/10 bg-zinc-900 p-4">
          <label className="flex items-start gap-2.5 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-red-600"
            />
            I agree to the terms above and authorize Bronco Plumbing to perform this work.
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Type your full legal name to sign"
            className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base outline-none placeholder:text-zinc-600 focus:border-red-500/60"
          />
          <button
            disabled={!agree || name.trim().length < 3}
            onClick={() => approveQuote(job.id, name.trim())}
            className="mt-3 w-full rounded-xl bg-red-600 py-3.5 text-base font-bold transition hover:bg-red-500 disabled:opacity-40"
          >
            Approve & sign — {fmtMoney(total)}
          </button>
          <p className="mt-2 text-center text-[10px] text-zinc-600">
            Your typed name + timestamp are stored as your work authorization.
          </p>
        </div>
      )}
    </div>
  );
}
