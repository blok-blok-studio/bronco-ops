"use client";

import { useEffect, useRef, useState } from "react";
import {
  TECH_NAMES,
  WARRANTY_TERMS,
  contractDefaults,
  fmtMoney,
  jobTotal,
  saveContract,
  sendContract,
} from "@/lib/actions";

const GEN_STEPS = [
  "Reading the job details",
  "Filling in the legal structure",
  "Writing the scope of work",
  "Setting payment and warranty terms",
];

export default function ContractModal({ job, onClose }) {
  const hasContract = Boolean(job.contract);
  const signed = job.contract?.status === "signed";
  const [phase, setPhase] = useState(hasContract ? "form" : "generating");
  const [genStep, setGenStep] = useState(0);
  const [form, setForm] = useState({ ...contractDefaults(job), ...(job.contract || {}) });
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (phase !== "generating") return;
    if (genStep < GEN_STEPS.length) {
      later(() => setGenStep((n) => n + 1), 650);
    } else {
      later(() => setPhase("form"), 400);
    }
  }, [phase, genStep]);

  const regenerate = () => {
    setForm({ ...contractDefaults(job) });
    setGenStep(0);
    setPhase("generating");
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const total = jobTotal(job);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl sm:pb-4"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-2xl font-bold">Service agreement</h3>
            <p className="text-sm text-slate-400">
              {job.customer.name} · {job.service}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {phase === "generating" ? (
          <div className="rounded-xl border border-brand/30 bg-graphite p-5">
            <p className="mb-3 text-sm font-semibold text-brand-bright">
              ✦ Drafting your agreement with AI
            </p>
            <ul className="space-y-2">
              {GEN_STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-2 text-sm">
                  {i < genStep ? (
                    <span className="text-brand-bright">✓</span>
                  ) : i === genStep ? (
                    <span className="flex gap-0.5">
                      <span className="typing-dot h-1 w-1 rounded-full bg-brand-bright" />
                      <span className="typing-dot h-1 w-1 rounded-full bg-brand-bright" />
                      <span className="typing-dot h-1 w-1 rounded-full bg-brand-bright" />
                    </span>
                  ) : (
                    <span className="text-slate-700">·</span>
                  )}
                  <span className={i <= genStep ? "text-chrome" : "text-slate-600"}>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : signed ? (
          <div className="rounded-xl border border-brand/30 bg-brand/10 p-4">
            <p className="text-sm font-semibold text-brand-bright">Contract signed ✓</p>
            <p className="mt-1 text-xs text-silver">
              Signed by <span className="font-semibold">{job.contract.signedBy}</span> ·{" "}
              {job.contract.signedAt}. The agreement is locked.
            </p>
            <a
              href={`/contract/${job.publicToken}`}
              target="_blank"
              className="mt-3 inline-block rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              Open signed contract ↗
            </a>
          </div>
        ) : (
          <>
            <p className="mb-3 rounded-lg bg-white/5 p-2.5 text-xs leading-snug text-slate-400">
              The legal structure is already filled out: parties, license, payment
              {total > 0 ? ` (${fmtMoney(total)}${job.quote?.depositPct ? `, ${job.quote.depositPct}% deposit` : ""})` : ""}
              , change orders, warranty, cancellation rights and signatures. Just check the small
              details below.
            </p>

            <div className="space-y-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Prepared by
                </span>
                <select
                  value={form.preparedBy}
                  onChange={set("preparedBy")}
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60"
                >
                  {Object.entries(TECH_NAMES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Scope of work
                </span>
                <textarea
                  value={form.scope}
                  onChange={set("scope")}
                  rows={10}
                  placeholder={"As long as the job needs. Blank lines become paragraphs on the contract."}
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm leading-snug outline-none placeholder:text-slate-600 focus:border-brand/60"
                />
              </label>
              <div className="flex gap-2.5">
                <label className="block flex-1">
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Start
                  </span>
                  <input
                    value={form.startWindow}
                    onChange={set("startWindow")}
                    className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60"
                  />
                </label>
                <label className="block flex-1">
                  <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Est. duration
                  </span>
                  <input
                    value={form.duration}
                    onChange={set("duration")}
                    className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Materials
                </span>
                <select
                  value={form.materials}
                  onChange={set("materials")}
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60"
                >
                  <option value="bronco">Bronco Plumbing supplies all materials</option>
                  <option value="customer">Customer supplies fixtures, Bronco supplies the rest</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Workmanship warranty
                </span>
                <input
                  list="warranty-terms"
                  value={form.warrantyTerm}
                  onChange={set("warrantyTerm")}
                  placeholder="1 year"
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
                />
                <datalist id="warranty-terms">
                  {WARRANTY_TERMS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <span className="mt-1 block text-[10px] text-slate-600">
                  Prints on the contract and the quote. Pick one or type your own.
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Exclusions
                </span>
                <textarea
                  value={form.exclusions}
                  onChange={set("exclusions")}
                  rows={4}
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm leading-snug outline-none focus:border-brand/60"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Extra notes (optional)
                </span>
                <textarea
                  value={form.notes}
                  onChange={set("notes")}
                  rows={4}
                  placeholder="Gate code, dog in the yard, anything job-specific"
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm leading-snug outline-none placeholder:text-slate-600 focus:border-brand/60"
                />
              </label>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={regenerate}
                className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✦ Redraft
              </button>
              <button
                onClick={() => {
                  saveContract(job.id, form);
                  onClose();
                }}
                className="flex-1 rounded-lg bg-white/10 py-2 text-sm font-bold hover:bg-white/20"
              >
                Save draft
              </button>
              <button
                onClick={() => {
                  sendContract(job.id, form);
                  onClose();
                }}
                className="flex-1 rounded-lg bg-brand py-2 text-sm font-bold transition hover:bg-brand-bright"
              >
                Text to customer
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <a
                href={`/contract/${job.publicToken}`}
                target="_blank"
                className="text-xs font-semibold text-brand-bright hover:text-white"
              >
                Preview contract ↗
              </a>
              <p className="text-[10px] text-slate-600">
                Template agreement, not legal advice.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
