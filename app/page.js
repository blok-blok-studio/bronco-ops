"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { fmtMoney, jobTotal } from "@/lib/actions";
import Board, { DannyRunOrder } from "@/components/Board";
import CalendarView from "@/components/CalendarView";
import CustomersView from "@/components/CustomersView";
import MediaView from "@/components/MediaView";
import MoneyView from "@/components/MoneyView";
import DannyView from "@/components/DannyView";
import JobDetail from "@/components/JobDetail";
import NewJobModal from "@/components/NewJobModal";
import ReportsView from "@/components/ReportsView";
import ReviewQrPopup from "@/components/ReviewQrPopup";
import Toasts from "@/components/Toasts";

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/bronco.png" alt="Bronco Plumbing" className="h-9 w-9 rounded-lg shrink-0 bg-white object-contain" />
      <div className="leading-none">
        <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">Bronco Ops</p>
        <p className="hidden text-[10px] tracking-wide text-slate-500 sm:block">Bronco Plumbing · Blue Mound, TX</p>
      </div>
    </div>
  );
}

export default function Home() {
  const state = useStore();
  const [role, setRoleState] = useState("colton");
  const [openJobId, setOpenJobId] = useState(null);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showNewJob, setShowNewJob] = useState(false);
  const [view, setView] = useState("board");

  useEffect(() => {
    const saved = sessionStorage.getItem("bronco-role");
    if (saved) setRoleState(saved === "danny" ? "luke" : saved);
  }, []);

  // Luke's login defaults to his own view.
  useEffect(() => {
    if (state?.user?.username === "luke" && !sessionStorage.getItem("bronco-role")) {
      setRoleState("luke");
    }
  }, [state?.user?.username]);

  const setRole = (r) => {
    setRoleState(r);
    sessionStorage.setItem("bronco-role", r);
    setShowNotifs(false);
  };

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <img src="/bronco.png" alt="Bronco Plumbing" className="h-14 w-14 animate-pulse rounded-xl shrink-0 bg-white object-contain" />
      </div>
    );
  }

  // Techs get the field view only: their own stops, no dispatcher board, no
  // money, no view switcher. The server already filters their data down.
  const isTech = state.user?.role === "tech";
  if (isTech) {
    return (
      <div className="min-h-screen">
        <header className="safe-top sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0A]/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-3 py-2.5">
            <Logo />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-3 py-4">
          <DannyView state={state} tech={state.user.username} />
        </main>
        <Toasts />
      </div>
    );
  }

  // Crew roster comes from the server (User table). The owner's tab doubles
  // as the dispatcher view; every other tech gets their own field-view tab.
  const techs = state.techs?.length
    ? state.techs
    : [
        { username: "colton", name: "Colton", role: "owner" },
        { username: "luke", name: "Luke", role: "tech" },
      ];
  const dispatchKey = (techs.find((t) => t.role === "owner") || techs[0]).username;
  const activeRole = techs.some((t) => t.username === role) ? role : dispatchKey;
  const isDispatch = activeRole === dispatchKey;

  const openJob = state.jobs.find((j) => j.id === openJobId);
  // Header totals skip test records and lost leads: neither is money.
  const counted = state.jobs.filter((j) => !j.isTest && !j.lostAt);
  const collected = counted
    .filter((j) => j.status === "paid")
    .reduce((s, j) => s + jobTotal(j), 0);
  const booked = counted
    .filter((j) => ["scheduled", "in_progress", "done"].includes(j.status))
    .reduce((s, j) => s + jobTotal(j), 0);
  const pipeline = counted
    .filter((j) => j.status === "new")
    .reduce((s, j) => s + jobTotal(j), 0);

  return (
    <div className="min-h-screen">
      {/* header */}
      <header className="safe-top sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0A]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-3 py-2.5">
          <Logo />
          <div className="flex items-center gap-1.5">
            {/* role switcher */}
            <div className="flex rounded-lg bg-white/5 p-0.5">
              {techs.map((t) => (
                <button
                  key={t.username}
                  onClick={() => setRole(t.username)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                    activeRole === t.username ? "bg-white text-black" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {isDispatch && (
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
                  <div className="absolute right-0 top-11 z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-white/10 bg-charcoal p-2 shadow-2xl">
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
              onClick={() => setShowQr(true)}
              className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-silver transition hover:bg-white/10 hover:text-white"
              aria-label="Review QR"
            >
              ★<span className="hidden sm:inline"> Review QR</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-4">
        {isDispatch ? (
          <>
            {/* stat strip */}
            <div className="mb-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Collected
                </p>
                <p className="font-display text-xl font-bold text-brand-bright sm:text-2xl">{fmtMoney(collected)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Booked
                </p>
                <p className="font-display text-xl font-bold sm:text-2xl">{fmtMoney(booked)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  In pipeline
                </p>
                <p className="font-display text-xl font-bold text-silver sm:text-2xl">{fmtMoney(pipeline)}</p>
              </div>
            </div>

            <div className="mb-2 flex items-center justify-between gap-2">
              <h1 className="min-w-0 truncate font-display text-2xl font-bold uppercase tracking-wide">
                {{ board: "Job board", field: "My stops", calendar: "Calendar", reports: "Reports", money: "Money", customers: "Customers", media: "Media" }[view]}
              </h1>
              <button
                onClick={() => setShowNewJob(true)}
                className="shrink-0 rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright"
              >
                + New job
              </button>
            </div>
            <div className="scroll-thin -mx-3 mb-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
              <div className="flex w-max rounded-lg bg-white/5 p-0.5">
                {[
                  ["board", "Board"],
                  ["field", "My stops"],
                  ["calendar", "Calendar"],
                  ["money", "Money"],
                  ["customers", "Customers"],
                  ["media", "Media"],
                  ["reports", "Reports"],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition ${
                      view === v ? "bg-brand text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {view === "board" ? (
              <>
                {techs.map((t) => (
                  <DannyRunOrder key={t.username} state={state} tech={t.username} />
                ))}
                <Board state={state} onOpen={setOpenJobId} />
                <p className="mt-1 text-center text-[11px] text-slate-700">
                  <span className="pointer-coarse:hidden">
                    Drag cards between columns · tap a card for quotes, invoices & texts · open a
                    second tab to see live sync
                  </span>
                  <span className="hidden pointer-coarse:inline">
                    Use ▶ to move a job to its next stage · tap a card for quotes, invoices &
                    texts
                  </span>
                </p>
              </>
            ) : view === "field" ? (
              <DannyView state={state} tech={dispatchKey} />
            ) : view === "calendar" ? (
              <>
                <CalendarView state={state} onOpen={setOpenJobId} />
                <p className="mt-1 text-center text-[11px] text-slate-700">
                  <span className="pointer-coarse:hidden">
                    Drag a job onto a window to schedule or reschedule it · the customer is texted
                    automatically
                  </span>
                  <span className="hidden pointer-coarse:inline">
                    Tap a job to pick or change its window · the customer is texted automatically
                  </span>
                </p>
              </>
            ) : view === "money" ? (
              <MoneyView state={state} />
            ) : view === "customers" ? (
              <CustomersView state={state} onOpen={setOpenJobId} />
            ) : view === "media" ? (
              <MediaView state={state} />
            ) : (
              <ReportsView state={state} />
            )}
          </>
        ) : (
          <DannyView state={state} tech={activeRole} />
        )}
      </main>

      <Toasts />
      {openJob && isDispatch && (
        <JobDetail
          job={openJob}
          priceBook={state.priceBook || []}
          customers={state.customers || []}
          jobs={state.jobs}
          smsLive={Boolean(state.smsLive)}
          taxLive={Boolean(state.taxLive)}
          cardLive={Boolean(state.cardLive)}
          onClose={() => setOpenJobId(null)}
        />
      )}
      {showQr && <ReviewQrPopup onClose={() => setShowQr(false)} />}
      {showNewJob && <NewJobModal jobs={state.jobs} onClose={() => setShowNewJob(false)} />}
    </div>
  );
}
