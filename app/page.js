"use client";

import { useEffect, useRef, useState } from "react";
import { resetDemo, useStore } from "@/lib/store";
import { fmtMoney, jobTotal } from "@/lib/actions";
import Board, { DannyRunOrder } from "@/components/Board";
import CalendarView from "@/components/CalendarView";
import DannyView from "@/components/DannyView";
import JobDetail from "@/components/JobDetail";
import MissedCallDemo from "@/components/MissedCallDemo";
import NewJobModal from "@/components/NewJobModal";
import ReportsView from "@/components/ReportsView";
import ReviewQrPopup from "@/components/ReviewQrPopup";
import DemoGuide from "@/components/DemoGuide";
import Toasts from "@/components/Toasts";

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand font-display text-xl font-bold">
        B
      </span>
      <div className="leading-none">
        <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">Bronco Ops</p>
        <p className="text-[10px] tracking-wide text-slate-500">Bronco Plumbing · Blue Mound, TX</p>
      </div>
    </div>
  );
}

export default function Home() {
  const state = useStore();
  const [role, setRoleState] = useState("colton");
  const [openJobId, setOpenJobId] = useState(null);
  const [showCall, setShowCall] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showNewJob, setShowNewJob] = useState(false);
  const [view, setView] = useState("board");
  const [confirmReset, setConfirmReset] = useState(false);
  const resetTimer = useRef(null);

  const onReset = () => {
    if (confirmReset) {
      clearTimeout(resetTimer.current);
      resetDemo();
      return;
    }
    setConfirmReset(true);
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setConfirmReset(false), 3500);
  };

  useEffect(() => {
    const saved = sessionStorage.getItem("bronco-role");
    if (saved) setRoleState(saved);
  }, []);

  const setRole = (r) => {
    setRoleState(r);
    sessionStorage.setItem("bronco-role", r);
    setShowNotifs(false);
  };

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-xl bg-brand font-display text-3xl font-bold">
          B
        </span>
      </div>
    );
  }

  const openJob = state.jobs.find((j) => j.id === openJobId);
  const collected = state.jobs
    .filter((j) => j.status === "paid")
    .reduce((s, j) => s + jobTotal(j), 0);
  const booked = state.jobs
    .filter((j) => ["scheduled", "in_progress", "done"].includes(j.status))
    .reduce((s, j) => s + jobTotal(j), 0);
  const pipeline = state.jobs
    .filter((j) => ["new", "quoted"].includes(j.status))
    .reduce((s, j) => s + jobTotal(j), 0);

  return (
    <div className="min-h-screen">
      {/* header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0A]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5">
          <Logo />
          <div className="flex items-center gap-1.5">
            {/* role switcher */}
            <div className="flex rounded-lg bg-white/5 p-0.5">
              {[
                ["colton", "Colton"],
                ["danny", "Danny"],
              ].map(([r, label]) => (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                    role === r ? "bg-white text-black" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {role === "colton" && (
              <div className="relative">
                <button
                  onClick={() => setShowNotifs((v) => !v)}
                  className="relative rounded-lg bg-white/5 p-2 hover:bg-white/10"
                  aria-label="Notifications"
                >
                  🔔
                  {(state.notifications || []).length > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold">
                      {(state.notifications || []).length}
                    </span>
                  )}
                </button>
                {showNotifs && (
                  <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-white/10 bg-charcoal p-2 shadow-2xl">
                    {(state.notifications || []).slice(0, 8).map((n, i) => (
                      <div key={i} className="rounded-lg p-2 text-xs hover:bg-white/5">
                        <p className="leading-snug text-chrome">{n.body}</p>
                        <p className="mt-0.5 text-[10px] text-slate-600">{n.ts}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <a
              href="/settings"
              className="rounded-lg bg-white/5 px-2.5 py-2 text-xs font-bold text-silver transition hover:bg-white/10 hover:text-white"
              aria-label="Settings"
            >
              ⚙
            </a>
            <button
              onClick={onReset}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                confirmReset
                  ? "bg-white text-black"
                  : "bg-white/5 text-silver hover:bg-white/10 hover:text-white"
              }`}
            >
              {confirmReset ? "Tap again to reset" : "↺ Reset"}
            </button>
            <button
              onClick={() => setShowQr(true)}
              className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-silver transition hover:bg-white/10 hover:text-white"
            >
              ★ Review QR
            </button>
            <button
              onClick={() => setShowGuide(true)}
              className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright"
            >
              Demo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4">
        {role === "colton" ? (
          <>
            {/* stat strip */}
            <div className="mb-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Collected
                </p>
                <p className="font-display text-2xl font-bold text-brand-bright">{fmtMoney(collected)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Booked
                </p>
                <p className="font-display text-2xl font-bold">{fmtMoney(booked)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  In pipeline
                </p>
                <p className="font-display text-2xl font-bold text-silver">{fmtMoney(pipeline)}</p>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h1 className="font-display text-2xl font-bold uppercase tracking-wide">
                  {view === "board" ? "Job board" : view === "calendar" ? "Calendar" : "Reports"}
                </h1>
                <div className="flex rounded-lg bg-white/5 p-0.5">
                  {[
                    ["board", "Board"],
                    ["calendar", "Calendar"],
                    ["reports", "Reports"],
                  ].map(([v, label]) => (
                    <button
                      key={v}
                      onClick={() => setView(v)}
                      className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                        view === v ? "bg-brand text-white" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowNewJob(true)}
                  className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright"
                >
                  + New job
                </button>
                <button
                  onClick={() => setShowCall(true)}
                  className="rounded-lg border border-brand/50 bg-brand/10 px-3 py-2 text-xs font-bold text-brand-bright transition hover:bg-brand/20"
                >
                  ▶ Simulate missed call
                </button>
              </div>
            </div>

            {view === "board" ? (
              <>
                <DannyRunOrder state={state} />
                <Board state={state} onOpen={setOpenJobId} />
                <p className="mt-1 text-center text-[11px] text-slate-700">
                  Drag cards between columns · tap a card for quotes, invoices & texts · open a
                  second tab to see live sync
                </p>
              </>
            ) : view === "calendar" ? (
              <>
                <CalendarView state={state} onOpen={setOpenJobId} />
                <p className="mt-1 text-center text-[11px] text-slate-700">
                  Drag a job onto a window to schedule or reschedule it · the customer is texted
                  automatically
                </p>
              </>
            ) : (
              <ReportsView state={state} />
            )}
          </>
        ) : (
          <DannyView state={state} />
        )}
      </main>

      <Toasts />
      {openJob && role === "colton" && (
        <JobDetail job={openJob} onClose={() => setOpenJobId(null)} />
      )}
      {showCall && <MissedCallDemo onClose={() => setShowCall(false)} />}
      {showQr && <ReviewQrPopup onClose={() => setShowQr(false)} />}
      {showNewJob && (
        <NewJobModal onClose={() => setShowNewJob(false)} onCreated={setOpenJobId} />
      )}
      {showGuide && (
        <DemoGuide
          state={state}
          onClose={() => setShowGuide(false)}
          onSimulateCall={() => setShowCall(true)}
          onOpenJob={setOpenJobId}
          setRole={setRole}
        />
      )}
    </div>
  );
}
