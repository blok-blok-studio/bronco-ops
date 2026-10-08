"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/lib/useJob";
import { approveQuote, bodyBlocks, fmtMoney, setCustomerAddOn, warrantyTermOf } from "@/lib/actions";

const itemsTotal = (list) => (list || []).reduce((s, li) => s + Number(li.amount || 0), 0);

// One option card: title, one big number, everything else behind "See more".
// Line-item prices are never shown — one flat price per option.
function OptionCard({ option, active, recommended, single, onPick, disabled }) {
  const [open, setOpen] = useState(single);
  return (
    <div
      role={single ? undefined : "button"}
      tabIndex={single ? undefined : 0}
      onClick={single || disabled ? undefined : onPick}
      onKeyDown={(e) => !single && !disabled && e.key === "Enter" && onPick()}
      className={`relative rounded-2xl border p-4 text-center transition ${
        active || single
          ? "border-brand bg-brand/10 ring-1 ring-brand/50"
          : "border-white/10 bg-graphite hover:border-white/25"
      } ${disabled && !active ? "opacity-50" : ""} ${single ? "" : "cursor-pointer"}`}
    >
      {recommended && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
          Most popular
        </span>
      )}
      <p className="font-display text-lg font-bold leading-tight">{option.label}</p>
      <p className="mt-2 font-display text-4xl font-bold text-brand-bright">
        {fmtMoney(itemsTotal(option.lineItems))}
      </p>
      {open ? (
        <div className="mt-3 text-left">
          {option.note && (
            <div className="mb-2 text-xs text-silver">
              {bodyBlocks(option.note).map((block, i) =>
                block.type === "list" ? (
                  <ul key={i} className="my-1 list-disc pl-4">
                    {block.items.map((item, j) => (
                      <li key={j}>{item}</li>
                    ))}
                  </ul>
                ) : block.type === "text" ? (
                  <p key={i}>{block.text}</p>
                ) : (
                  <div key={i} className="h-1.5" />
                ),
              )}
            </div>
          )}
          <ul className="space-y-1">
            {(option.lineItems || []).map((li, i) => (
              <li key={i} className="flex gap-1.5 text-xs text-chrome">
                <span className="text-brand-bright">✓</span>
                {li.desc}
              </li>
            ))}
          </ul>
          {!single && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className="mt-2 w-full text-center text-[11px] font-semibold text-slate-500 hover:text-white"
            >
              See less
            </button>
          )}
        </div>
      ) : (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          className="mt-3 rounded-lg bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          See more
        </button>
      )}
    </div>
  );
}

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
  // Every quote renders as options; a legacy flat quote becomes one option.
  const options = q.options?.length
    ? q.options
    : [{ label: job.service, note: null, lineItems: q.lineItems }];
  const multi = options.length > 1;
  const approved = q.status === "approved";
  const optIdx = Math.min(
    picked ??
      (Number.isInteger(q.selectedOption)
        ? q.selectedOption
        : Number.isInteger(q.recommended)
          ? q.recommended
          : 0),
    options.length - 1
  );
  const subtotal = itemsTotal(options[optIdx].lineItems);
  const total = subtotal + (q.addOn?.enabled ? Number(q.addOn.amount) : 0);
  const deposit = q.depositPct ? Math.round((total * q.depositPct) / 100) : 0;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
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

      {/* options: one column each, tap to choose */}
      <div
        className={`mt-5 grid gap-3 ${
          multi ? (options.length === 2 ? "sm:grid-cols-2" : options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2") : ""
        }`}
      >
        {options.map((opt, i) => (
          <OptionCard
            key={i}
            option={opt}
            single={!multi}
            active={i === optIdx}
            recommended={multi && i === q.recommended}
            disabled={approved}
            onPick={() => setPicked(i)}
          />
        ))}
      </div>
      {multi && !approved && (
        <p className="mt-2 text-center text-[11px] text-slate-600">
          Tap the option you&rsquo;d like — your choice is highlighted.
        </p>
      )}

      {/* add-on + total */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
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
              <span className="block text-sm text-chrome">Optional: {q.addOn.desc}</span>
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
          <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            {multi ? `Total · ${options[optIdx].label}` : "Total"}
          </p>
          <p className="font-display text-2xl font-bold text-brand-bright">{fmtMoney(total)}</p>
        </div>
        {/* Said here rather than sprung on the invoice. The customer approves a
            number on this page; if tax gets added later they should know now. */}
        {job.taxable && (
          <p className="bg-charcoal px-4 pb-3 text-[11px] text-slate-500">
            Sales tax is added when this job is invoiced.
          </p>
        )}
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
        continues.{warrantyTermOf(job) ? ` Workmanship warranty on all labor: ${warrantyTermOf(job)}.` : ""}{" "}
        Manufacturer warranty applies to parts and fixtures. Payment by card, ACH, or check on completion. This quote is
        valid for 30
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
            {multi && (
              <span className="ml-1 rounded bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-bright">
                {options[optIdx].label}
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
            onClick={() => approveQuote(job.id, name.trim(), q.options?.length ? optIdx : undefined)}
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
