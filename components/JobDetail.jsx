"use client";

import { useState } from "react";
import {
  assignToDanny,
  fmtMoney,
  jobTotal,
  markDepositPaid,
  markPaid,
  moveJob,
  sendInvoice,
  sendQuote,
} from "@/lib/actions";
import { SourceBadge } from "./Board";

const STATUSES = [
  ["new", "New"],
  ["quoted", "Quoted"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["paid", "Paid"],
];

function QuoteBuilder({ job }) {
  const [items, setItems] = useState(
    job.quote?.lineItems?.length
      ? job.quote.lineItems
      : [{ desc: "", amount: "" }]
  );
  const [addOn, setAddOn] = useState(
    job.quote?.addOn || { desc: "Water softener flush", amount: 99, enabled: false }
  );
  const [offerAddOn, setOfferAddOn] = useState(Boolean(job.quote?.addOn));
  const [depositOn, setDepositOn] = useState(Boolean(job.quote?.depositPct));
  const [depositPct, setDepositPct] = useState(job.quote?.depositPct || 40);

  const subtotal = items.reduce((s, li) => s + Number(li.amount || 0), 0);
  const setItem = (i, patch) =>
    setItems(items.map((li, k) => (k === i ? { ...li, ...patch } : li)));

  const send = () => {
    sendQuote(job.id, {
      lineItems: items.filter((li) => li.desc && Number(li.amount) > 0),
      addOn: offerAddOn ? { ...addOn, enabled: false } : null,
      depositPct: depositOn ? Number(depositPct) : 0,
    });
  };

  if (job.quote?.status === "approved") {
    return (
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
        <p className="text-sm font-semibold text-emerald-400">
          Work authorization signed ✓
        </p>
        <p className="mt-1 text-xs text-zinc-300">
          Signed by <span className="font-semibold">{job.quote.signedBy}</span> ·{" "}
          {job.quote.signedAt}
        </p>
        <p className="mt-1 text-sm font-bold text-emerald-400">{fmtMoney(jobTotal(job))}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((li, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={li.desc}
            onChange={(e) => setItem(i, { desc: e.target.value })}
            placeholder="Line item (e.g. 50-gal gas water heater, installed)"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-zinc-600 focus:border-red-500/50"
          />
          <input
            value={li.amount}
            onChange={(e) => setItem(i, { amount: e.target.value.replace(/[^0-9.]/g, "") })}
            placeholder="$"
            inputMode="decimal"
            className="w-20 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-right text-sm outline-none placeholder:text-zinc-600 focus:border-red-500/50"
          />
          <button
            onClick={() => setItems(items.filter((_, k) => k !== i))}
            className="px-1 text-zinc-600 hover:text-red-400"
            aria-label="Remove line item"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        onClick={() => setItems([...items, { desc: "", amount: "" }])}
        className="text-xs font-semibold text-zinc-400 hover:text-white"
      >
        + Add line item
      </button>

      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm">
        <input
          type="checkbox"
          checked={offerAddOn}
          onChange={(e) => setOfferAddOn(e.target.checked)}
          className="h-4 w-4 accent-red-600"
        />
        <span className="flex-1 text-zinc-300">
          Offer optional add-on:{" "}
          <span className="font-semibold text-white">{addOn.desc}</span>
        </span>
        <span className="text-emerald-400">+{fmtMoney(addOn.amount)}</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm">
        <input
          type="checkbox"
          checked={depositOn}
          onChange={(e) => setDepositOn(e.target.checked)}
          className="h-4 w-4 accent-red-600"
        />
        <span className="flex-1 text-zinc-300">Require deposit at approval</span>
        {depositOn && (
          <span className="flex items-center gap-1">
            <input
              value={depositPct}
              onChange={(e) => setDepositPct(e.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
              className="w-12 rounded-md border border-white/10 bg-black/40 px-1.5 py-1 text-right text-sm outline-none"
            />
            <span className="text-zinc-500">%</span>
            <span className="ml-1 font-semibold text-amber-400">
              {fmtMoney(Math.round((subtotal * Number(depositPct || 0)) / 100))}
            </span>
          </span>
        )}
      </label>

      <div className="flex items-center justify-between pt-1">
        <p className="text-sm text-zinc-400">
          Quote total: <span className="text-base font-bold text-emerald-400">{fmtMoney(subtotal)}</span>
        </p>
        <button
          onClick={send}
          disabled={subtotal <= 0}
          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-500 disabled:opacity-40"
        >
          {job.quote?.status === "sent" ? "Re-send quote" : "Text quote to customer"}
        </button>
      </div>
      {job.quote?.status === "sent" && (
        <p className="text-xs text-amber-400">
          Quote sent — waiting on customer signature.
        </p>
      )}
    </div>
  );
}

export default function JobDetail({ job, onClose }) {
  if (!job) return null;
  const total = jobTotal(job);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-zinc-950 p-4 sm:rounded-2xl"
      >
        {/* header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold">{job.customer.name}</h2>
            <p className="text-sm text-zinc-400">
              {job.customer.address} · {job.customer.city}
            </p>
            <a href={`tel:${job.customer.phone}`} className="text-sm text-red-400">
              {job.customer.phone}
            </a>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <SourceBadge job={job} />
          {job.urgent && (
            <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              URGENT
            </span>
          )}
        </div>

        <div className="mb-3 rounded-xl border border-white/10 bg-zinc-900 p-3">
          <p className="text-sm font-semibold">{job.service}</p>
          <p className="mt-1 text-sm leading-snug text-zinc-400">{job.desc}</p>
        </div>

        {/* status */}
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Status
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map(([key, label]) => (
              <button
                key={key}
                onClick={() => moveJob(job.id, key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  job.status === key
                    ? "bg-red-600 text-white"
                    : "bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* assignment */}
        <div className="mb-3">
          {job.assignedTo === "danny" ? (
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 font-bold">
                D
              </span>
              <span className="text-zinc-300">
                Assigned to <span className="font-semibold text-white">Danny</span>
              </span>
              {job.enroute && (
                <span className="ml-auto rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold">
                  EN ROUTE
                </span>
              )}
            </div>
          ) : (
            <button
              onClick={() => assignToDanny(job.id)}
              className="w-full rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-black transition hover:bg-zinc-200"
            >
              Assign to Danny → texts booking confirmation
            </button>
          )}
        </div>

        {/* quote */}
        <div className="mb-3">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Quote & work authorization
            </p>
            {job.quote?.status === "sent" && (
              <a
                href={`/quote/${job.id}`}
                target="_blank"
                className="text-xs font-semibold text-red-400 hover:text-red-300"
              >
                Open customer link ↗
              </a>
            )}
          </div>
          <QuoteBuilder key={job.quote?.status || "draft"} job={job} />
        </div>

        {/* deposit */}
        {job.depositInvoice && (
          <div className="mb-3 flex items-center justify-between rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm">
            <span className="text-zinc-300">
              Deposit invoice ·{" "}
              <span className="font-bold text-white">{fmtMoney(job.depositInvoice.amount)}</span>
            </span>
            {job.depositInvoice.status === "paid" ? (
              <span className="font-semibold text-emerald-400">Paid ✓</span>
            ) : (
              <button
                onClick={() => markDepositPaid(job.id)}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500"
              >
                Mark paid (Stripe)
              </button>
            )}
          </div>
        )}

        {/* tracking */}
        {job.enroute && (
          <a
            href={`/track/${job.id}`}
            target="_blank"
            className="mb-3 block rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm font-semibold text-red-400 hover:bg-red-500/20"
          >
            Danny is en route — open live customer tracking ↗
          </a>
        )}

        {/* completion */}
        {job.completion && (
          <div className="mb-3 rounded-xl border border-white/10 bg-zinc-900 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Job completion
            </p>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-zinc-700 to-zinc-800 text-[10px] text-zinc-400">
                IMG_4213
              </div>
              <div className="text-sm">
                <p className="text-zinc-300">
                  Signed: <span className="font-semibold text-white">{job.completion.signedBy}</span>
                </p>
                <p className="text-xs text-zinc-500">
                  &ldquo;Work completed as described&rdquo; · {job.completion.ts}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* invoice */}
        {["done", "paid"].includes(job.status) && (
          <div className="mb-3">
            {!job.invoice ? (
              <button
                onClick={() => sendInvoice(job.id)}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold transition hover:bg-emerald-500"
              >
                Send invoice — {fmtMoney(Math.max(0, total - (job.depositInvoice?.status === "paid" ? job.depositInvoice.amount : 0)))}
              </button>
            ) : job.invoice.status === "pending" ? (
              <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                <span className="text-amber-400">
                  Invoice sent · <span className="font-bold">{fmtMoney(job.invoice.amount)}</span> · pending
                </span>
                <button
                  onClick={() => markPaid(job.id)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold hover:bg-emerald-500"
                >
                  Mark paid (Stripe)
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-400">
                Paid {fmtMoney(job.invoice.amount)} ✓ — review request texted automatically
              </div>
            )}
          </div>
        )}

        {/* messages */}
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Text thread · {job.customer.phone}
          </p>
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-zinc-900 p-3">
            {(job.messages || []).length === 0 && (
              <p className="text-xs text-zinc-600">No messages yet.</p>
            )}
            {(job.messages || []).map((m, i) => (
              <div key={i} className={`flex ${m.from === "bronco" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug ${
                    m.from === "bronco" ? "bg-red-600/90 text-white" : "bg-white/10 text-zinc-200"
                  }`}
                >
                  {m.body}
                  <div className={`mt-0.5 text-[9px] ${m.from === "bronco" ? "text-red-200" : "text-zinc-500"}`}>
                    {m.auto ? "Auto · " : ""}
                    {m.ts}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
