"use client";

import { useEffect, useState } from "react";
import { resetDemo } from "@/lib/store";
import { SARAH_ID } from "@/lib/actions";
import Qr from "./Qr";

export default function DemoGuide({ state, onClose, onSimulateCall, onOpenJob, setRole }) {
  const [origin, setOrigin] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => setOrigin(location.origin), []);

  const sarahExists = state.jobs.some((j) => j.id === SARAH_ID);

  const steps = [
    {
      title: "Missed call → AI → job on the board",
      body: "Sarah calls, Colton can't pick up. The assistant answers, captures everything, texts her back, and drops a job in New.",
      action: (
        <button
          onClick={() => {
            onClose();
            onSimulateCall();
          }}
          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
        >
          ▶ Simulate missed call
        </button>
      ),
    },
    {
      title: "Colton ↔ Danny, live",
      body: "Assign Sarah's job to Danny, then flip to Danny's view. It's already there. Open a second browser tab side-by-side: moves sync instantly across tabs.",
      action: (
        <div className="flex gap-2">
          {sarahExists && (
            <button
              onClick={() => {
                onClose();
                onOpenJob(SARAH_ID);
              }}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              Open Sarah&rsquo;s job
            </button>
          )}
          <button
            onClick={() => {
              onClose();
              setRole("danny");
            }}
            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            Switch to Danny&rsquo;s phone
          </button>
        </div>
      ),
    },
    {
      title: "Quote → sign → deposit",
      body: "Build the quote on a job, text it, then open the customer link: line items, optional add-on, terms, typed signature. Approval flips the board, auto-creates the deposit invoice, and texts a simulated Stripe checkout link. The customer pays there (demo card, no real charge) and the board marks itself paid.",
      action: (
        <a
          href="/quote/bp-2210"
          target="_blank"
          className="inline-block rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
        >
          Open slab-leak quote ($4,850 · 40% deposit) ↗
        </a>
      ),
    },
    {
      title: "On my way → live GPS tracking",
      body: "Danny taps one button. The customer gets a text with a live map: the Bronco truck moving toward their house with the ETA counting down. One job is pre-loaded mid-route right now.",
      action: (
        <a
          href="/track/bp-3307"
          target="_blank"
          className="inline-block rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
        >
          ▶ Open live tracking (Linda · Keller) ↗
        </a>
      ),
    },
    {
      title: "Google Maps → book online",
      body: "The Google Business Profile appointment link points at /book. Customer describes the job and picks a window, it lands in New with a Google badge, and Colton texts the quote from the board. No sight-unseen pricing.",
      action: (
        <a
          href="/book"
          target="_blank"
          className="inline-block rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
        >
          Open /book ↗
        </a>
      ),
    },
    {
      title: "Paid → review → QR",
      body: "Mark an invoice paid and the review request texts itself. Scan the QR below live off your screen: email capture + straight to Google stars.",
      action: (
        <div className="flex gap-2">
          <a
            href="/review"
            target="_blank"
            className="inline-block rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            Open /review ↗
          </a>
          <a
            href="/truck-card"
            target="_blank"
            className="inline-block rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
          >
            QR code sheet ↗
          </a>
        </div>
      ),
    },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-md overflow-y-auto border-l border-white/10 bg-charcoal p-4"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide">Demo guide</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="rounded-xl border border-white/10 bg-graphite p-3">
              <p className="text-sm font-bold">
                <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px]">
                  {i + 1}
                </span>
                {s.title}
              </p>
              <p className="mt-1.5 text-xs leading-snug text-slate-400">{s.body}</p>
              <div className="mt-2">{s.action}</div>
            </li>
          ))}
        </ol>

        {/* QR */}
        <div className="mt-5 rounded-xl border border-white/10 bg-graphite p-4 text-center">
          <p className="font-display text-lg font-bold uppercase tracking-wide">
            Scan live on the call
          </p>
          <p className="mb-3 text-xs text-slate-500">Points at {origin || "this site"}/review</p>
          <div className="flex justify-center rounded-xl bg-white p-3">
            {origin && <Qr text={`${origin}/review`} size={200} />}
          </div>
          <a
            href="/truck-card"
            target="_blank"
            className="mt-3 inline-block rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            Print truck card version ↗
          </a>
        </div>

        {/* newsletter */}
        <div className="mt-5 rounded-xl border border-white/10 bg-graphite p-4">
          <p className="font-display text-lg font-bold uppercase tracking-wide">
            Newsletter list{" "}
            <span className="text-sm font-normal text-slate-500">
              {(state.newsletter || []).length} subscribers
            </span>
          </p>
          <p className="mb-2 text-xs text-slate-500">Captured from the review page. It becomes Colton&rsquo;s repeat-business list.</p>
          <ul className="space-y-1">
            {(state.newsletter || []).map((e, i) => (
              <li key={i} className="flex justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
                <span className="text-chrome">{e.email}</span>
                <span className="text-slate-600">{e.ts}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* reset */}
        <div className="mt-5 pb-8">
          {confirmReset ? (
            <div className="flex gap-2">
              <button
                onClick={resetDemo}
                className="flex-1 rounded-lg bg-brand py-2 text-xs font-bold hover:bg-brand-bright"
              >
                Yes, wipe demo data & reseed
              </button>
              <button
                onClick={() => setConfirmReset(false)}
                className="flex-1 rounded-lg bg-white/10 py-2 text-xs font-semibold hover:bg-white/20"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmReset(true)}
              className="w-full rounded-lg border border-white/10 py-2 text-xs font-semibold text-slate-500 hover:text-white"
            >
              Reset demo to fresh seed data
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
