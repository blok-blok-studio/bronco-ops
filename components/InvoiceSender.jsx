"use client";

import { useState } from "react";
import { fmtMoney, jobTotal, sendInvoice } from "@/lib/actions";
import { normalizeEmail } from "@/lib/validation";

export default function InvoiceSender({ job, initialEmail }) {
  const [email, setEmail] = useState(initialEmail || "");
  const [sending, setSending] = useState(false);
  const billingEmail = normalizeEmail(email);
  const hasHostedInvoice = Boolean(job.invoice?.hostedUrl);
  const retrying = job.invoice?.status === "pending" && !hasHostedInvoice;
  const amount =
    job.invoice?.amount ??
    Math.max(
      0,
      jobTotal(job) -
        (job.depositInvoice?.status === "paid" ? job.depositInvoice.amount : 0),
    );

  const submit = async () => {
    if (!billingEmail || sending) return;
    setSending(true);
    await sendInvoice(job.id, billingEmail);
    setSending(false);
  };

  const label = hasHostedInvoice
    ? "Re-text invoice link"
    : retrying
      ? "Retry Stripe invoice"
      : "Send invoice";

  return (
    <div className="rounded-xl border border-white/10 bg-graphite p-3">
      <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Customer billing email
      </label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
          placeholder="customer@email.com"
          aria-invalid={email.length > 0 && !billingEmail}
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
        />
        <button
          disabled={!billingEmail || sending}
          onClick={submit}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-bold transition hover:bg-brand-bright disabled:cursor-not-allowed disabled:opacity-40"
        >
          {sending ? "Creating Stripe invoice…" : `${label} · ${fmtMoney(amount)}`}
        </button>
      </div>
      <p className={`mt-1.5 text-[10px] ${email && !billingEmail ? "text-red-300" : "text-slate-500"}`}>
        {email && !billingEmail
          ? "Enter a valid email address before sending."
          : "Required by Stripe for the hosted invoice and payment instructions. This does not opt the customer into marketing."}
      </p>
    </div>
  );
}
