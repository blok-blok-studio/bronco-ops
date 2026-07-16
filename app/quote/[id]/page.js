"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/lib/useJob";
import { approveQuote, fmtMoney, setCustomerAddOn } from "@/lib/actions";

const itemsTotal = (list) => (list || []).reduce((s, li) => s + Number(li.amount || 0), 0);

export default function QuotePage() {
  const { id } = useParams();
  const { job, loading } = useJob(id);
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState(null);

  if (loading) return <div className="min-h-screen bg-[#0A0A0A]" />;

  if (!job?.quote?.lineItems?.length && !job?.quote?.options?.length) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-500">Quote not found. Call us at (682) 540-5053.</p>
      </div>
    );
  }

  const q = job.quote;
  const tiered = Boolean(q.options?.length);
  const approved = q.status === "approved";
  // Which option is in play: customer's live pick, then the signed choice,
  // then Colton's recommendation.
  const optIdx = tiered
    ? Math.min(
        picked ??
          (Number.isInteger(q.selectedOption)
            ? q.selectedOption
            : Number.isInteger(q.recommended)
              ? q.recommended
              : 0),
        q.options.length - 1
      )
    : null;
  const items = tiered ? q.options[optIdx].lineItems : q.lineItems;
  const subtotal = itemsTotal(items);
  const total = subtotal + (q.addOn?.enabled ? Number(q.addOn.amount) : 0);
  const deposit = q.depositPct ? Math.round((total * q.depositPct) / 100) : 0;

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      {/* brand */}
      <div className="mb-5 flex items-center gap-2.5">
        <img src="/bronco.png" alt="Bronco Plumbing" className="h-10 w-10 rounded-lg shrink-0 bg-white object-contain" />
        <div className="leading-tight">
          <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">Bronco Plumbing</p>
          <p className="text-xs text-slate-500">(682) 540-5053 · Blue Mound, TX · Lic. M-40213</p>
        </div>
      </div>

      <h1 className="font-display text-3xl font-bold">{job.service}</h1>
      <p className="mt-1 text-sm text-slate-400">
        Quote & work authorization for{" "}
        <span className="font-semibold text-white">{job.customer.name}</span> ·{" "}
        {job.customer.address}, {job.customer.city}
      </p>

      {/* good / better / best picker */}
      {tiered && (
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {q.options.map((opt, i) => {
            const active = i === optIdx;
            const rec = i === q.recommended;
            return (
              <button
                key={i}
                disabled={approved}
                onClick={() => setPicked(i)}
                className={`relative rounded-2xl border p-3 text-left transition ${
                  active
                    ? "border-brand bg-brand/10 ring-1 ring-brand/50"
                    : "border-white/10 bg-graphite hover:border-white/25"
                } ${approved && !active ? "opacity-50" : ""}`}
              >
                {rec && (
                  <span className="absolute -top-2 left-3 rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                    Most popular
                  </span>
                )}
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {opt.label}
                </p>
                <p className="font-display text-2xl font-bold text-brand-bright">
                  {fmtMoney(itemsTotal(opt.lineItems))}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  {opt.note || `${opt.lineItems.length} item${opt.lineItems.length === 1 ? "" : "s"}`}
                  {active ? " · shown below" : ""}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* line items */}
      <div className="mt-5 overflow-hidden rounded-2xl border border-white/10">
        {items.map((li, i) => (
          <div
            key={i}
            className="flex items-start justify-between gap-3 border-b border-white/5 bg-graphite px-4 py-3"
          >
            <p className="text-sm text-chrome">{li.desc}</p>
            <p className="shrink-0 text-sm font-semibold">{fmtMoney(li.amount)}</p>
          </div>
        ))}

        {q.addOn && (
          <label
            className={`flex cursor-pointer items-center gap-3 border-b border-white/5 px-4 py-3 transition ${
              q.addOn.enabled ? "bg-brand/10" : "bg-graphite/50"
            } ${approved ? "pointer-events-none" : ""}`}
          >
            <input
              type="checkbox"
              checked={Boolean(q.addOn.enabled)}
              onChange={(e) => setCustomerAddOn(job.id, e.target.checked)}
              className="h-5 w-5 accent-brand"
            />
            <span className="flex-1">
              <span className="block text-sm text-chrome">
                Optional: {q.addOn.desc}
              </span>
              <span className="text-[11px] text-slate-500">
                Recommended while we&rsquo;re already on site
              </span>
            </span>
            <span className="text-sm font-semibold text-brand-bright">
              +{fmtMoney(q.addOn.amount)}
            </span>
          </label>
        )}

        <div className="flex items-center justify-between bg-charcoal px-4 py-3">
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">Total</p>
          <p className="font-display text-2xl font-bold text-brand-bright">{fmtMoney(total)}</p>
        </div>
      </div>

      {deposit > 0 && (
        <div className="mt-3 rounded-xl border border-silver/25 bg-silver/10 p-3 text-sm text-silver">
          A {q.depositPct}% deposit ({fmtMoney(deposit)}) is due at approval to get you on the
          schedule. It&rsquo;s applied to your final invoice, with the balance due on completion.
        </div>
      )}

      {/* terms */}
      <div className="mt-4 rounded-xl border border-white/10 bg-graphite/60 p-3 text-[11px] leading-relaxed text-slate-500">
        <p className="mb-1 font-semibold uppercase tracking-wider text-slate-400">Terms</p>
        Work performed by Bronco Plumbing, licensed & insured (TX Lic. M-40213). Quoted price covers
        the scope above; anything discovered outside that scope is approved by you before work
        continues. 1-year workmanship warranty on all labor. Manufacturer warranty applies to parts
        and fixtures. Payment by card, ACH, or check on completion. This quote is valid for 30
        days{q.sentAtTs ? ` from ${new Date(q.sentAtTs).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""}.
      </div>

      {/* signature */}
      {approved ? (
        <div className="animate-pop mt-5 rounded-2xl border border-brand/40 bg-brand/10 p-5 text-center">
          <p className="animate-check inline-block text-4xl">✅</p>
          <p className="mt-2 font-display text-2xl font-bold text-brand-bright">
            You&rsquo;re on the schedule!
          </p>
          <p className="mt-1 text-sm text-silver">
            Signed by <span className="font-semibold">{q.signedBy}</span> · {q.signedAt}
            {tiered && (
              <span className="ml-1 rounded bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-bright">
                {q.options[optIdx].label} option
              </span>
            )}
          </p>
          {job.scheduledFor && (
            <p className="mt-1 text-sm font-semibold text-brand-bright">
              Arrival window: {job.scheduledFor}
            </p>
          )}
          {job.depositInvoice && (
            <p className="mt-2 text-xs text-slate-400">
              Your deposit invoice ({fmtMoney(job.depositInvoice.amount)}) was just texted to{" "}
              {job.customer.phone}.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-white/10 bg-graphite p-4">
          <label className="flex items-start gap-2.5 text-sm text-silver">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-brand"
            />
            I agree to the terms above and authorize Bronco Plumbing to perform this work.
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Type your full legal name to sign"
            className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base outline-none placeholder:text-slate-600 focus:border-brand/60"
          />
          <button
            disabled={!agree || name.trim().length < 3}
            onClick={() => approveQuote(job.id, name.trim(), tiered ? optIdx : undefined)}
            className="mt-3 w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Approve & sign · {fmtMoney(total)}
          </button>
          <p className="mt-2 text-center text-[10px] text-slate-600">
            Your typed name + timestamp are stored as your work authorization.
          </p>
        </div>
      )}
    </div>
  );
}
