"use client";

import { TECH_NAMES, fmtMoney, jobTotal, moveJob, nudgeRunOrder, optimizeRunOrder } from "@/lib/actions";

// No Quoted column: quotes happen on-site, so a job goes straight from
// booked to worked. New → Scheduled → In Progress → Done → Paid.
const COLS = [
  ["new", "New"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["paid", "Paid"],
];

// "Google" (no suffix) is the label jobs carried before LSA, Search and
// Organic were told apart; it stays styled so history reads the same.
const SOURCE_STYLE = {
  Call: "bg-slate-500/20 text-silver",
  "Missed Call": "bg-brand/20 text-brand-bright",
  "Web Form": "bg-silver/15 text-silver",
  Website: "bg-silver/15 text-silver",
  Google: "bg-brand-deep/40 text-brand-bright",
  "Google LSA": "bg-emerald-500/20 text-emerald-300",
  "Google Search": "bg-brand-deep/40 text-brand-bright",
  "Google Organic": "bg-sky-500/15 text-sky-300",
  "Instagram DM": "bg-chrome/15 text-chrome",
  Referral: "bg-white/10 text-white",
  Membership: "bg-brand/25 text-brand-bright",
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
        <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[10px] font-semibold text-brand-bright ring-1 ring-brand/30">
          AI answered
        </span>
      )}
      {job.isTest && (
        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400/30">
          TEST
        </span>
      )}
      {job.lostAt && (
        <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-300 ring-1 ring-red-400/30">
          LOST
        </span>
      )}
    </span>
  );
}

function JobCard({ job, onOpen }) {
  const total = jobTotal(job);
  const live = job.enroute || (job.status === "in_progress" && job.assignedTo);
  const colIdx = COLS.findIndex(([key]) => key === job.status);
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", job.id)}
      onClick={() => onOpen(job.id)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(job.id)}
      className={`w-full cursor-pointer rounded-xl border border-white/10 bg-graphite p-3 text-left transition hover:border-white/25 active:scale-[0.99] ${
        job.fresh ? "animate-pop ring-1 ring-brand/60" : ""
      } ${live ? "animate-enroute border-brand/50" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{job.customer.name}</p>
          <p className="text-[11px] text-slate-500">{job.customer.city}</p>
        </div>
        {total > 0 && (
          <span className="shrink-0 text-sm font-bold text-brand-bright">{fmtMoney(total)}</span>
        )}
      </div>
      <p className="mt-1 truncate text-xs text-silver">{job.service}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <SourceBadge job={job} />
        {job.assignedTo && (
          <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-chrome">
            {TECH_NAMES[job.assignedTo] || job.assignedTo}
          </span>
        )}
        {job.enroute && (
          <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
            EN ROUTE
          </span>
        )}
        {!job.enroute && live && (
          <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
            ON SITE
          </span>
        )}
        {job.quote?.status === "sent" && (
          <span className="rounded-md bg-silver/15 px-1.5 py-0.5 text-[10px] font-semibold text-silver">
            Quote sent
          </span>
        )}
        {job.quote?.status === "approved" && (
          <span className="rounded-md bg-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-bright">
            Signed ✓
          </span>
        )}
        {job.contract?.status === "sent" && (
          <span className="rounded-md bg-silver/15 px-1.5 py-0.5 text-[10px] font-semibold text-silver">
            Contract sent
          </span>
        )}
        {job.contract?.status === "signed" && (
          <span className="rounded-md bg-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-bright">
            Contract ✓
          </span>
        )}
        {job.depositInvoice && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              job.depositInvoice.status === "paid"
                ? "bg-brand/15 text-brand-bright"
                : "bg-silver/15 text-silver"
            }`}
          >
            Deposit {job.depositInvoice.status === "paid" ? "paid" : "due"}
          </span>
        )}
        {job.invoice && job.status !== "paid" && (
          <span className="rounded-md bg-silver/15 px-1.5 py-0.5 text-[10px] font-semibold text-silver">
            Invoice sent
          </span>
        )}
        {job.scheduledFor && (
          <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-silver">
            📅 {job.scheduledFor}
          </span>
        )}
      </div>
      <a
        href={`/track/${job.publicToken}`}
        target="_blank"
        onClick={(e) => e.stopPropagation()}
        className={`mt-2 flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition ${
          live
            ? "animate-enroute bg-brand text-white hover:bg-brand-bright"
            : "bg-white/5 text-brand-bright hover:bg-white/10"
        }`}
      >
        🛻 Track me{live ? " · LIVE" : ""}
      </a>
      {/* Touch devices never fire HTML5 drag events, so phones and iPads
          move jobs with these buttons instead of drag-and-drop. */}
      <div className="mt-1.5 hidden gap-1.5 pointer-coarse:flex">
        {colIdx > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              moveJob(job.id, COLS[colIdx - 1][0]);
            }}
            className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] font-bold text-slate-400 transition active:bg-white/15"
            aria-label={`Move back to ${COLS[colIdx - 1][1]}`}
          >
            ◀
          </button>
        )}
        {colIdx < COLS.length - 1 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              moveJob(job.id, COLS[colIdx + 1][0]);
            }}
            className="flex-1 rounded-lg bg-white/10 px-2.5 py-2 text-[11px] font-bold text-white transition active:bg-white/20"
          >
            {COLS[colIdx + 1][1]} ▶
          </button>
        )}
      </div>
    </div>
  );
}

export function DannyRunOrder({ state, tech = "luke" }) {
  const name = TECH_NAMES[tech] || tech;
  const list = state.jobs
    .filter((j) => j.assignedTo === tech && ["scheduled", "in_progress"].includes(j.status))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!list.length) return null;
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-graphite/60 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-display text-sm font-semibold uppercase tracking-wider text-slate-400">
          {name}&rsquo;s run order today
        </p>
        <button
          onClick={() => optimizeRunOrder(tech)}
          className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-brand-bright transition hover:bg-white/10"
        >
          ⚡ Optimize by drive time
        </button>
      </div>
      <div className="scroll-thin flex gap-2 overflow-x-auto pb-1">
        {list.map((j, i) => (
          <div
            key={j.id}
            className="flex shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-graphite px-2.5 py-1.5"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] font-bold">
              {i + 1}
            </span>
            <div className="text-xs">
              <p className="font-semibold">{j.customer.name}</p>
              <p className="text-[10px] text-slate-500">
                {j.service} · {j.customer.city}
              </p>
            </div>
            <div className="ml-1 flex flex-col">
              <button
                onClick={() => nudgeRunOrder(j.id, -1)}
                className="rounded px-2 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white active:bg-white/15"
                aria-label="Move earlier"
              >
                ◀
              </button>
              <button
                onClick={() => nudgeRunOrder(j.id, 1)}
                className="rounded px-2 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white active:bg-white/15"
                aria-label="Move later"
              >
                ▶
              </button>
            </div>
          </div>
        ))}
        <p className="self-center whitespace-nowrap pl-1 text-[11px] text-slate-600">
          Reorder → {name}&rsquo;s phone updates instantly
        </p>
      </div>
    </div>
  );
}

export default function Board({ state, onOpen }) {
  return (
    <div className="scroll-thin -mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-4 sm:mx-0 sm:snap-none sm:px-0 xl:grid xl:grid-cols-5 xl:overflow-visible">
      {COLS.map(([key, label]) => {
        // Archived jobs are filed in the customer history, not gone. The
        // nightly sweep files a job a full day after it was paid, which is
        // the only reason the Paid column stays a readable length. Lost leads
        // leave the same way: counted in Reports, off the board.
        const jobs = state.jobs
          .filter((j) => j.status === key && !j.archivedAt && !j.lostAt)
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
            className="w-[272px] shrink-0 snap-start scroll-ml-3 rounded-xl border border-white/5 bg-white/[0.03] p-2 sm:w-[248px] xl:w-auto"
          >
            <div className="mb-2 flex items-baseline justify-between px-1">
              <p className="font-display text-sm font-semibold uppercase tracking-wider text-silver">
                {label} <span className="text-slate-600">{jobs.length}</span>
              </p>
              {colTotal > 0 && (
                <span className={`text-[11px] font-semibold ${key === "paid" ? "text-brand-bright" : "text-slate-500"}`}>
                  {fmtMoney(colTotal)}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {jobs.map((j) => (
                <JobCard key={j.id} job={j} onOpen={onOpen} />
              ))}
              {!jobs.length && (
                <div className="rounded-lg border border-dashed border-white/10 p-4 text-center text-[11px] text-slate-600">
                  <span className="pointer-coarse:hidden">Drop a job here</span>
                  <span className="hidden pointer-coarse:inline">No jobs here yet</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
