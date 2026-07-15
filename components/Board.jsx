"use client";

import { fmtMoney, jobTotal, moveJob, nudgeRunOrder } from "@/lib/actions";

const COLS = [
  ["new", "New"],
  ["quoted", "Quoted"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["paid", "Paid"],
];

const SOURCE_STYLE = {
  Call: "bg-zinc-500/20 text-zinc-300",
  "Missed Call": "bg-red-500/20 text-red-400",
  "Web Form": "bg-sky-500/20 text-sky-400",
  "Instagram DM": "bg-fuchsia-500/20 text-fuchsia-400",
  Referral: "bg-emerald-500/20 text-emerald-400",
};

export function SourceBadge({ job }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span
        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${SOURCE_STYLE[job.source] || SOURCE_STYLE.Call}`}
      >
        {job.source}
      </span>
      {job.aiAnswered && (
        <span className="rounded-md bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-400 ring-1 ring-red-500/30">
          AI answered
        </span>
      )}
    </span>
  );
}

function JobCard({ job, onOpen }) {
  const total = jobTotal(job);
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", job.id)}
      onClick={() => onOpen(job.id)}
      className={`w-full cursor-pointer rounded-xl border border-white/10 bg-zinc-900 p-3 text-left transition hover:border-white/25 active:scale-[0.99] ${
        job.fresh ? "animate-pop ring-1 ring-red-500/60" : ""
      } ${job.enroute ? "animate-enroute border-red-500/50" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{job.customer.name}</p>
          <p className="text-[11px] text-zinc-500">{job.customer.city}</p>
        </div>
        {total > 0 && (
          <span className="shrink-0 text-sm font-bold text-emerald-400">{fmtMoney(total)}</span>
        )}
      </div>
      <p className="mt-1 truncate text-xs text-zinc-300">{job.service}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <SourceBadge job={job} />
        {job.assignedTo === "danny" && (
          <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-200">
            Danny
          </span>
        )}
        {job.enroute && (
          <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
            EN ROUTE
          </span>
        )}
        {job.quote?.status === "sent" && (
          <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
            Quote sent
          </span>
        )}
        {job.quote?.status === "approved" && (
          <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
            Signed ✓
          </span>
        )}
        {job.depositInvoice && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              job.depositInvoice.status === "paid"
                ? "bg-emerald-500/20 text-emerald-400"
                : "bg-amber-500/20 text-amber-400"
            }`}
          >
            Deposit {job.depositInvoice.status === "paid" ? "paid" : "due"}
          </span>
        )}
        {job.invoice && job.status !== "paid" && (
          <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
            Invoice sent
          </span>
        )}
      </div>
    </button>
  );
}

export function DannyRunOrder({ state }) {
  const list = state.jobs
    .filter((j) => j.assignedTo === "danny" && ["scheduled", "in_progress"].includes(j.status))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!list.length) return null;
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-zinc-900/60 p-3">
      <p className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-zinc-400">
        Danny&rsquo;s run order today
      </p>
      <div className="scroll-thin flex gap-2 overflow-x-auto pb-1">
        {list.map((j, i) => (
          <div
            key={j.id}
            className="flex shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[11px] font-bold">
              {i + 1}
            </span>
            <div className="text-xs">
              <p className="font-semibold">{j.customer.name}</p>
              <p className="text-[10px] text-zinc-500">
                {j.service} · {j.customer.city}
              </p>
            </div>
            <div className="ml-1 flex flex-col">
              <button
                onClick={() => nudgeRunOrder(j.id, -1)}
                className="rounded px-1 text-[10px] text-zinc-400 hover:bg-white/10 hover:text-white"
                aria-label="Move earlier"
              >
                ◀
              </button>
              <button
                onClick={() => nudgeRunOrder(j.id, 1)}
                className="rounded px-1 text-[10px] text-zinc-400 hover:bg-white/10 hover:text-white"
                aria-label="Move later"
              >
                ▶
              </button>
            </div>
          </div>
        ))}
        <p className="self-center whitespace-nowrap pl-1 text-[11px] text-zinc-600">
          Reorder → Danny&rsquo;s phone updates instantly
        </p>
      </div>
    </div>
  );
}

export default function Board({ state, onOpen }) {
  return (
    <div className="scroll-thin flex snap-x gap-3 overflow-x-auto pb-4">
      {COLS.map(([key, label]) => {
        const jobs = state.jobs
          .filter((j) => j.status === key)
          .sort((a, b) => (a.order || 99) - (b.order || 99));
        const colTotal = jobs.reduce((s, j) => s + jobTotal(j), 0);
        return (
          <div
            key={key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData("text/plain");
              if (id) moveJob(id, key);
            }}
            className="w-[248px] shrink-0 snap-start rounded-xl border border-white/5 bg-white/[0.03] p-2"
          >
            <div className="mb-2 flex items-baseline justify-between px-1">
              <p className="font-display text-sm font-semibold uppercase tracking-wider text-zinc-300">
                {label} <span className="text-zinc-600">{jobs.length}</span>
              </p>
              {colTotal > 0 && (
                <span className={`text-[11px] font-semibold ${key === "paid" ? "text-emerald-400" : "text-zinc-500"}`}>
                  {fmtMoney(colTotal)}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {jobs.map((j) => (
                <JobCard key={j.id} job={j} onOpen={onOpen} />
              ))}
              {!jobs.length && (
                <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-[11px] text-zinc-600">
                  Drop a job here
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
