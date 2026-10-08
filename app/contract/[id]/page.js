"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useJob } from "@/lib/useJob";
import {
  TECH_NAMES,
  bodyBlocks,
  contractDefaults,
  contractSections,
  fmtMoney,
  jobTotal,
  quoteItems,
  signContract,
  warrantyPhrase,
} from "@/lib/actions";

function Section({ n, title, children }) {
  return (
    <div className="mt-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
        {n}. {title}
      </p>
      <div className="mt-1 text-[13px] leading-relaxed text-slate-800">{children}</div>
    </div>
  );
}

// A crew-written section body: "* lines" become a real list, other lines are
// paragraphs, blank lines keep paragraphs apart. Nothing is reworded.
function Body({ text }) {
  return bodyBlocks(text).map((block, i) =>
    block.type === "list" ? (
      <ul key={i} className="my-1 list-disc pl-5">
        {block.items.map((item, j) => (
          <li key={j}>{item}</li>
        ))}
      </ul>
    ) : block.type === "text" ? (
      <p key={i}>{block.text}</p>
    ) : (
      <div key={i} className="h-2" />
    ),
  );
}

export default function ContractPage() {
  const { id } = useParams();
  const { job, loading } = useJob(id);
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");

  if (loading) return <div className="min-h-screen bg-[#0A0A0A]" />;

  if (!job) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-500">Contract not found. Call us at (682) 540-5053.</p>
      </div>
    );
  }

  const c = { ...contractDefaults(job), ...(job.contract || {}) };
  const sections = contractSections(c);
  const warranty = warrantyPhrase(job);
  const startWindow = (c.startWindow || "").trim();
  const duration = (c.duration || "").trim();
  // Fixed sections are numbered after however many the crew wrote.
  let n = 1 + sections.length;
  const next = () => ++n;
  const status = job.contract?.status;
  const signed = status === "signed";
  const total = jobTotal(job);
  const depositPct = job.quote?.depositPct || 0;
  const deposit = depositPct ? Math.round((total * depositPct) / 100) : 0;
  const preparedName = c.preparedByName || TECH_NAMES[c.preparedBy] || "Colton";

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      {!status && (
        <p className="no-print mb-3 rounded-xl border border-silver/25 bg-silver/10 p-3 text-xs text-silver">
          Preview. This contract hasn&rsquo;t been saved or sent yet.
        </p>
      )}

      {/* the document */}
      <div className="rounded-2xl bg-white p-6 text-black shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <img src="/bronco.png" alt="Bronco Plumbing" className="h-10 w-10 rounded-lg shrink-0 bg-white object-contain" />
            <div className="leading-tight">
              <p className="font-display text-lg font-bold uppercase tracking-wider">
                Bronco Plumbing
              </p>
              <p className="text-[11px] text-slate-600">
                (682) 540-5053 · Blue Mound, TX · TX Lic. M-40213 · Licensed & insured
              </p>
            </div>
          </div>
          <button
            onClick={() => window.print()}
            className="no-print rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700"
          >
            Print
          </button>
        </div>

        <p className="mt-4 font-display text-2xl font-bold uppercase">
          Residential Plumbing Service Agreement
        </p>

        <Section n={1} title="Parties">
          This agreement is between <b>Bronco Plumbing</b>{" "}
          (the &ldquo;Contractor&rdquo;), TX License M-40213, and <b>{job.customer.name}</b>{" "}
          (the &ldquo;Customer&rdquo;) at{" "}
          {job.customer.address}, {job.customer.city}, TX. Prepared by {preparedName} on behalf of
          the Contractor.
        </Section>

        {sections.map((s, i) => (
          <Section key={i} n={2 + i} title={s.title || "Scope of work"}>
            <Body text={s.body} />
          </Section>
        ))}

        {(startWindow || duration) && (
          <Section n={next()} title="Schedule">
            {startWindow && (
              <>
                Work is set to begin <b>{startWindow}</b>
              </>
            )}
            {startWindow && duration && " and is "}
            {!startWindow && duration && "Work is "}
            {duration && <>estimated to take {duration}</>}. The Contractor will notify the
            Customer of any delay as soon as practical.
          </Section>
        )}

        <Section n={next()} title="Price and payment">
          {total > 0 ? (
            <>
              The total contract price is <b>{fmtMoney(total)}</b>.{" "}
              {deposit > 0
                ? `A ${depositPct}% deposit (${fmtMoney(deposit)}) is due at signing and is applied to the final invoice. The balance is due on completion.`
                : "Payment in full is due on completion."}{" "}
            </>
          ) : (
            <>Price will be confirmed by written quote before work begins. </>
          )}
          Payment is accepted by card, ACH or check.
        </Section>

        <Section n={next()} title="Change orders">
          Any work outside the scope above requires the Customer&rsquo;s approval (written or by
          text) with a price before that work proceeds. Approved changes become part of this
          agreement.
        </Section>

        <Section n={next()} title="Materials and permits">
          {c.materials === "customer"
            ? "The Customer supplies the fixtures. The Contractor supplies all other materials"
            : "The Contractor supplies all materials"}
          , and obtains any permits required by the local authority.
        </Section>

        <Section n={next()} title="Warranty">
          {warranty ? (
            <>
              The Contractor warrants its workmanship <b>{warranty}</b>. Parts and fixtures carry
              the manufacturer&rsquo;s warranty.{" "}
            </>
          ) : (
            <>
              Workmanship is warranted as described in the sections above. Parts and fixtures
              carry the manufacturer&rsquo;s warranty.{" "}
            </>
          )}
          The warranty does not cover damage from misuse, freezing or work performed by others.
        </Section>

        <Section n={next()} title="Cancellation">
          The Customer may cancel without penalty within 3 business days of signing, as provided by
          Texas law. If work has already begun, the Customer owes for the portion completed and
          materials purchased.
        </Section>

        <Section n={next()} title="Liability and disputes">
          The Contractor carries liability insurance and is responsible for damage caused by its
          own work. The Contractor is not responsible for pre-existing conditions or defects hidden
          inside walls, slabs or lines. Both parties agree to resolve disputes in good faith first;
          this agreement is governed by Texas law, venue Tarrant County.
        </Section>

        {/* signatures */}
        <div className="mt-6 border-t border-zinc-200 pt-4">
          <div className="grid grid-cols-2 gap-4 text-[13px]">
            <div>
              <p className="border-b border-zinc-400 pb-1 font-semibold italic">{preparedName}</p>
              <p className="mt-1 text-[11px] text-slate-600">Bronco Plumbing · {preparedName}</p>
            </div>
            <div>
              {signed ? (
                <>
                  <p className="border-b border-zinc-400 pb-1 font-semibold italic">
                    {job.contract.signedBy}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Customer · signed {job.contract.signedAt}
                  </p>
                </>
              ) : (
                <>
                  <p className="border-b border-zinc-400 pb-4" />
                  <p className="mt-1 text-[11px] text-slate-600">Customer · {job.customer.name}</p>
                </>
              )}
            </div>
          </div>
        </div>

        <p className="mt-5 text-[9px] leading-relaxed text-slate-500">
          Template agreement, not legal advice.
        </p>
      </div>

      {/* signing */}
      {signed ? (
        <div className="no-print animate-pop mt-4 rounded-2xl border border-brand/40 bg-brand/10 p-4 text-center">
          <p className="font-display text-xl font-bold text-brand-bright">Agreement signed ✓</p>
          <p className="mt-1 text-sm text-silver">
            Signed by <span className="font-semibold">{job.contract.signedBy}</span> ·{" "}
            {job.contract.signedAt}
          </p>
        </div>
      ) : (
        <div className="no-print mt-4 rounded-2xl border border-white/10 bg-graphite p-4">
          <label className="flex items-start gap-2.5 text-sm text-silver">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-brand"
            />
            I have read this agreement and authorize Bronco Plumbing to perform the work described.
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Type your full legal name to sign"
            className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-base outline-none placeholder:text-slate-600 focus:border-brand/60"
          />
          <button
            disabled={!agree || name.trim().length < 3}
            onClick={() => signContract(job.id, name.trim())}
            className="mt-3 w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Sign agreement
          </button>
          {quoteItems(job.quote).length > 0 && job.quote.status !== "approved" && (
            <p className="mt-2 text-center text-xs text-silver">
              One signature covers everything: signing here also approves your quoted price and
              books your window. Nothing else to sign.
            </p>
          )}
          <p className="mt-2 text-center text-[10px] text-slate-600">
            Your typed name + timestamp are stored as your signature.
          </p>
        </div>
      )}
    </div>
  );
}
