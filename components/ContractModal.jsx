"use client";

import { useState } from "react";
import {
  TECH_NAMES,
  WARRANTY_TERMS,
  contractDefaults,
  contractSections,
  fmtMoney,
  hasSectionText,
  jobTotal,
  saveContract,
  sendContract,
} from "@/lib/actions";

const EMPTY_SECTION = { title: "", body: "" };

// Nothing in here is generated. Colton writes or pastes every section himself
// (2026-10-07 call); the page fills in parties, price, payment and signatures
// from the job.
export default function ContractModal({ job, onClose }) {
  const signed = job.contract?.status === "signed";
  const saved = job.contract || {};
  const [form, setForm] = useState(() => {
    // Old contracts stored scope / exclusions / notes as separate strings;
    // contractSections reads those as sections so they edit the same way.
    const rest = Object.fromEntries(
      Object.entries(saved).filter(([k]) => !["scope", "exclusions", "notes"].includes(k)),
    );
    const sections = contractSections(saved);
    return {
      ...contractDefaults(job),
      ...rest,
      sections: sections.length ? sections : [{ ...EMPTY_SECTION }],
    };
  });
  const [tried, setTried] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setSection = (i, patch) =>
    setForm({
      ...form,
      sections: form.sections.map((s, idx) => (idx === i ? { ...s, ...patch } : s)),
    });
  const addSection = () => setForm({ ...form, sections: [...form.sections, { ...EMPTY_SECTION }] });
  const removeSection = (i) =>
    setForm({
      ...form,
      sections: form.sections.length > 1 ? form.sections.filter((_, idx) => idx !== i) : [{ ...EMPTY_SECTION }],
    });

  const total = jobTotal(job);
  const hasText = hasSectionText(form.sections);
  const field =
    "w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";
  const label = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500";

  // Old contracts keep scope / exclusions / notes in the DB; clearing them on
  // save stops the page falling back to that text once sections exist.
  const payload = () => ({ ...form, scope: "", exclusions: "", notes: "" });

  const send = () => {
    if (!hasText) {
      setTried(true);
      return;
    }
    sendContract(job.id, payload());
    onClose();
  };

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

        {signed ? (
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
              Parties, price
              {total > 0 ? ` (${fmtMoney(total)}${job.quote?.depositPct ? `, ${job.quote.depositPct}% deposit` : ""})` : ""}
              , payment terms and signatures come from the job. The sections below are yours:
              write them or paste them in.
            </p>

            <div className="space-y-2.5">
              <label className="block">
                <span className={label}>Prepared by</span>
                <select value={form.preparedBy} onChange={set("preparedBy")} className={field}>
                  {Object.entries(TECH_NAMES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-3">
                {form.sections.map((s, i) => (
                  <div key={i} className="rounded-xl border border-white/10 bg-graphite p-2.5">
                    <div className="mb-1 flex items-center justify-between">
                      <span className={label + " mb-0"}>Section {i + 1}</span>
                      <button
                        type="button"
                        onClick={() => removeSection(i)}
                        className="text-[11px] font-semibold text-slate-500 hover:text-white"
                        aria-label={`Remove section ${i + 1}`}
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      value={s.title}
                      onChange={(e) => setSection(i, { title: e.target.value })}
                      placeholder="Title, e.g. Full 10-year warranty on all labor and materials"
                      className={field + " font-semibold"}
                    />
                    <textarea
                      value={s.body}
                      onChange={(e) => setSection(i, { body: e.target.value })}
                      rows={6}
                      placeholder={"Paste or type. Lines starting with * become bullets."}
                      className={field + " mt-1.5 leading-snug"}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addSection}
                  className="w-full rounded-lg border border-dashed border-white/15 py-2 text-xs font-bold text-slate-400 hover:border-white/30 hover:text-white"
                >
                  + Add section
                </button>
                {tried && !hasText && (
                  <p className="text-xs font-semibold text-red-400">
                    Write at least one section before texting the contract.
                  </p>
                )}
              </div>

              <div className="flex gap-2.5">
                <label className="block flex-1">
                  <span className={label}>Start</span>
                  <input
                    value={form.startWindow}
                    onChange={set("startWindow")}
                    placeholder="Optional"
                    className={field}
                  />
                </label>
                <label className="block flex-1">
                  <span className={label}>Est. duration</span>
                  <input
                    value={form.duration}
                    onChange={set("duration")}
                    placeholder="Optional"
                    className={field}
                  />
                </label>
              </div>
              <label className="block">
                <span className={label}>Materials</span>
                <select value={form.materials} onChange={set("materials")} className={field}>
                  <option value="bronco">Bronco Plumbing supplies all materials</option>
                  <option value="customer">Customer supplies fixtures, Bronco supplies the rest</option>
                </select>
              </label>
              <label className="block">
                <span className={label}>Workmanship warranty</span>
                <input
                  list="warranty-terms"
                  value={form.warrantyTerm}
                  onChange={set("warrantyTerm")}
                  placeholder="Optional, e.g. 10 years"
                  className={field}
                />
                <datalist id="warranty-terms">
                  {WARRANTY_TERMS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <span className="mt-1 block text-[10px] text-slate-600">
                  Prints on the contract and the quote only when set. Leave blank if your sections
                  already spell out the warranty.
                </span>
              </label>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                onClick={() => {
                  saveContract(job.id, payload());
                  onClose();
                }}
                className="flex-1 rounded-lg bg-white/10 py-2 text-sm font-bold hover:bg-white/20"
              >
                Save draft
              </button>
              <button
                onClick={send}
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
              <p className="text-[10px] text-slate-600">Template agreement, not legal advice.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
