"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/lib/useJob";
import { fmtMoney } from "@/lib/actions";
import NewsletterSignup from "@/components/NewsletterSignup";

export default function PayPage() {
  const { id } = useParams();
  const { job, loading } = useJob(id);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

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
      ? { ...dep, kind: "deposit", label: `${job.quote?.depositPct || ""}% deposit` }
      : inv?.status === "pending"
        ? { ...inv, kind: "final", label: "final invoice" }
        : null;

  const openStripe = async () => {
    setOpening(true);
    setError("");
    try {
      if (due?.hostedUrl) {
        window.location.assign(due.hostedUrl);
        return;
      }
      const response = await fetch(`/api/stripe/invoice/${encodeURIComponent(id)}`, { method: "POST" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.url) throw new Error(body.error || "Invoice unavailable");
      window.location.assign(body.url);
    } catch {
      setError("Stripe could not open the invoice right now. Please try again or call us.");
      setOpening(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="mb-6 flex items-center gap-2.5">
        <img src="/bronco.png" alt="Bronco Plumbing" className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain" />
        <div className="leading-tight">
          <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">Bronco Plumbing</p>
          <p className="text-xs text-slate-500">(682) 540-5053 · Blue Mound, TX · Lic. M-40213</p>
        </div>
      </div>

      {!due ? (
        <div className="animate-pop rounded-2xl border border-brand/40 bg-brand/10 p-6 text-center">
          <p className="animate-check inline-block text-4xl">✅</p>
          <p className="mt-2 font-display text-2xl font-bold text-brand-bright">Paid in full. Thank you!</p>
          <p className="mt-1 text-sm text-silver">Bronco Ops has recorded your payment.</p>
          <div className="mt-5 rounded-xl border border-white/10 bg-graphite p-4 text-left">
            <NewsletterSignup />
          </div>
        </div>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold">Your invoice is ready</h1>
          <p className="mt-1 text-sm text-slate-400">
            {job.service} · {job.customer.address}, {job.customer.city}
          </p>

          <div className="mt-5 rounded-2xl border border-white/10 bg-graphite p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Due · {due.label}</p>
                <p className="font-display text-3xl font-bold text-brand-bright">{fmtMoney(due.amount)}</p>
                {job.taxable && (
                  <p className="mt-0.5 text-[10px] text-slate-500">plus sales tax, shown on the invoice</p>
                )}
              </div>
              <span className="rounded-lg bg-brand/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-brand-bright">
                Stripe hosted
              </span>
            </div>
            {job.desc && <p className="mt-3 border-t border-white/10 pt-3 text-sm leading-relaxed text-silver">{job.desc}</p>}
            {due.stripeNumber && <p className="mt-2 text-[10px] text-slate-600">Invoice {due.stripeNumber}</p>}
          </div>

          <button
            disabled={opening}
            onClick={openStripe}
            className="mt-4 w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-50"
          >
            {opening ? "Opening secure invoice…" : `View & pay ${fmtMoney(due.amount)} on Stripe`}
          </button>

          {error && (
            <div className="mt-3 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm leading-relaxed text-red-200">
              {error}{" "}
              <a href="tel:+16825405053" className="font-bold text-brand-bright">(682) 540-5053</a>
            </div>
          )}

          <p className="mt-3 text-center text-[10px] leading-relaxed text-slate-600">
            Payment is completed on Stripe&rsquo;s secure Hosted Invoice Page. Bronco Ops never receives or stores your card or bank details.
          </p>
        </>
      )}
    </div>
  );
}
