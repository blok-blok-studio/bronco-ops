"use client";

import { useEffect, useRef, useState } from "react";
import { SARAH_TRANSCRIPT, confirmSarahLead, createSarahJob } from "@/lib/actions";

export default function MissedCallDemo({ onClose }) {
  // steps: ring → missed → transcript → textback → job → notify → done
  const [step, setStep] = useState("ring");
  const [shown, setShown] = useState(0);
  const created = useRef(false);
  const timers = useRef([]);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (step === "ring") later(() => setStep("missed"), 4500);
    if (step === "missed") later(() => setStep("transcript"), 3000);
    if (step === "transcript") {
      if (shown < SARAH_TRANSCRIPT.length) {
        // hold each bubble long enough to read it: base + per-word time
        const prev = SARAH_TRANSCRIPT[shown - 1];
        const readMs = prev ? 1600 + prev.body.split(" ").length * 150 : 900;
        later(() => setShown((n) => n + 1), readMs);
      } else {
        later(() => setStep("textback"), 3200);
      }
    }
    if (step === "textback") later(() => setStep("job"), 5500);
    if (step === "job") {
      if (!created.current) {
        created.current = true;
        createSarahJob();
      }
      later(() => setStep("notify"), 4000);
    }
  }, [step, shown]);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm">
        {/* skip / close */}
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="font-display font-semibold uppercase tracking-widest">
            Live demo · missed call
          </span>
          <button onClick={onClose} className="rounded-md px-2 py-1 hover:bg-white/10 hover:text-white">
            Close ✕
          </button>
        </div>

        {step === "ring" && (
          <div className="animate-pop rounded-3xl border border-white/10 bg-graphite p-8 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-slate-700 text-3xl font-bold">
              S
            </div>
            <p className="font-display text-3xl font-bold">Sarah M.</p>
            <p className="text-sm text-slate-400">Keller, TX · Mobile</p>
            <p className="mt-2 text-xs text-slate-600">
              Colton&rsquo;s under a house in Saginaw. He can&rsquo;t pick up.
            </p>
            <div className="mt-6 flex justify-center gap-14">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-xl">
                ✕
              </div>
              <div className="animate-ring flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-xl">
                ✆
              </div>
            </div>
          </div>
        )}

        {step === "missed" && (
          <div className="animate-pop rounded-3xl border border-brand/40 bg-graphite p-8 text-center shadow-2xl">
            <p className="text-4xl">📵</p>
            <p className="mt-2 font-display text-2xl font-bold text-brand-bright">Missed call · 2:14 PM</p>
            <p className="mt-1 text-sm text-slate-400">
              For most shops, that lead is gone. Not here.
            </p>
          </div>
        )}

        {step === "transcript" && (
          <div className="animate-pop rounded-3xl border border-white/10 bg-graphite p-4 shadow-2xl">
            <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-bold">
                B
              </span>
              <div>
                <p className="text-sm font-semibold">Bronco assistant picked up</p>
                <p className="text-[10px] text-slate-500">
                  Answers every missed call · never quotes prices
                </p>
              </div>
            </div>
            <div className="scroll-thin flex max-h-[46vh] flex-col gap-1.5 overflow-y-auto">
              {SARAH_TRANSCRIPT.slice(0, shown).map((m, i) => (
                <div
                  key={i}
                  className={`animate-slide-up flex ${m.from === "ai" ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-snug ${
                      m.from === "ai" ? "bg-white/10 text-chrome" : "bg-brand text-white"
                    }`}
                  >
                    {m.body}
                  </div>
                </div>
              ))}
              {shown < SARAH_TRANSCRIPT.length && (
                <div className={`flex ${SARAH_TRANSCRIPT[shown].from === "ai" ? "justify-start" : "justify-end"}`}>
                  <div className="flex gap-1 rounded-2xl bg-white/10 px-3 py-2.5">
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                    <span className="typing-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {step === "textback" && (
          <div className="animate-pop rounded-3xl border border-brand/30 bg-graphite p-5 shadow-2xl">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-brand-bright">
              Instant text-back → Sarah&rsquo;s phone
            </p>
            <div className="rounded-2xl bg-white/10 p-3 text-sm leading-snug text-chrome">
              Hi Sarah, this is Bronco Plumbing&rsquo;s assistant. Sorry we missed you! I&rsquo;ve got
              your info and marked your water heater leak urgent. Colton will follow up ASAP.
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Sent 8 seconds after the missed call. Zero effort from Colton.
            </p>
          </div>
        )}

        {step === "job" && (
          <div className="animate-pop rounded-3xl border border-brand/40 bg-graphite p-8 text-center shadow-2xl">
            <p className="animate-check text-5xl">✅</p>
            <p className="mt-3 font-display text-2xl font-bold">Job created on the board</p>
            <p className="mt-1 text-sm text-slate-400">
              New column · badge: <span className="font-semibold text-brand-bright">Missed Call · AI answered</span>
            </p>
          </div>
        )}

        {(step === "notify" || step === "done") && (
          <div className="animate-pop rounded-3xl border border-white/10 bg-graphite p-5 shadow-2xl">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Colton&rsquo;s phone · lock screen
            </p>
            <div className="rounded-2xl border border-white/10 bg-black/50 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-xs font-bold">
                  B
                </span>
                <p className="text-xs font-semibold text-slate-400">
                  BRONCO OPS <span className="text-slate-600">· now</span>
                </p>
              </div>
              <p className="mt-2 text-sm leading-snug text-chrome">
                New lead: water heater leak, Keller. Wants ASAP. Tap to confirm.
              </p>
            </div>
            {step === "notify" ? (
              <button
                onClick={() => {
                  confirmSarahLead();
                  setStep("done");
                }}
                className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright"
              >
                One tap: confirm & text Sarah
              </button>
            ) : (
              <div className="animate-slide-up mt-3 rounded-xl border border-brand/30 bg-brand/10 p-3">
                <p className="text-sm font-semibold text-brand-bright">Confirmation sent ✓</p>
                <p className="mt-1 text-xs text-slate-400">
                  Missed call → qualified, confirmed lead in under 90 seconds. Colton never left the
                  crawlspace.
                </p>
                <button
                  onClick={onClose}
                  className="mt-3 w-full rounded-lg bg-white py-2.5 text-sm font-bold text-black hover:bg-chrome"
                >
                  See it on the board →
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
