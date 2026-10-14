"use client";

import {
  SCHEDULE_WINDOWS,
  TECH_NAMES,
  fmtMoney,
  jobTotal,
  scheduleDate,
  scheduleDayLabel,
  setSchedule,
} from "@/lib/actions";

const DAY_COUNT = 5;

function ChipJob({ job, onOpen }) {
  const total = jobTotal(job);
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", job.id)}
      onClick={() => onOpen(job.id)}
      onKeyDown={(e) => e.key === "Enter" && onOpen(job.id)}
      className={`cursor-pointer rounded-lg border bg-graphite p-2 text-left transition hover:border-white/25 active:scale-[0.99] ${
        job.enroute ? "animate-enroute border-brand/50" : "border-white/10"
      }`}
    >
      <div className="flex items-baseline justify-between gap-1.5">
        <p className="truncate text-xs font-semibold text-white">{job.customer.name}</p>
        {total > 0 && (
          <span className="shrink-0 text-[10px] font-bold text-brand-bright">{fmtMoney(total)}</span>
        )}
      </div>
      <p className="truncate text-[10px] text-slate-500">
        {job.service} · {job.customer.city}
      </p>
      {job.assignedTo && (
        <span className="mt-1 inline-block rounded bg-white/10 px-1 py-0.5 text-[9px] font-semibold text-chrome">
          {TECH_NAMES[job.assignedTo] || job.assignedTo}
        </span>
      )}
    </div>
  );
}

export default function CalendarView({ state, onOpen }) {
  const days = Array.from({ length: DAY_COUNT }, (_, i) => ({
    label: scheduleDayLabel(i),
    iso: scheduleDate(i),
    date: new Date(Date.now() + i * 86400000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
  }));

  const active = state.jobs.filter((j) => j.status !== "paid" && !j.archivedAt && !j.lostAt);
  const unscheduled = active.filter((j) => !j.scheduledDate && !j.scheduledFor);
  const inWindow = (j, iso, win) => j.scheduledDate === iso && j.scheduledWindow === win;
  const offGrid = (j, iso) =>
    j.scheduledDate === iso && !SCHEDULE_WINDOWS.some((w) => j.scheduledWindow === w);

  const drop = (e, iso, win) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (id) setSchedule(id, { date: iso, window: win });
  };

  return (
    <div>
      {/* unscheduled tray */}
      {unscheduled.length > 0 && (
        <div className="mb-3 rounded-xl border border-white/10 bg-graphite/60 p-3">
          <p className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-slate-400">
            Needs a time <span className="text-slate-600">{unscheduled.length}</span>
            <span className="ml-2 text-[10px] font-normal normal-case tracking-normal text-slate-600">
              <span className="pointer-coarse:hidden">
                drag onto a window below, the customer gets the confirmation text
              </span>
              <span className="hidden pointer-coarse:inline">
                tap a job to pick its time, the customer gets the confirmation text
              </span>
            </span>
          </p>
          <div className="scroll-thin flex gap-2 overflow-x-auto pb-1">
            {unscheduled.map((j) => (
              <div key={j.id} className="w-44 shrink-0">
                <ChipJob job={j} onOpen={onOpen} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* week grid */}
      <div className="scroll-thin -mx-3 flex snap-x snap-mandatory gap-2 overflow-x-auto px-3 pb-4 sm:mx-0 sm:snap-none sm:px-0">
        {days.map(({ label, iso, date }) => (
          <div
            key={iso}
            className="w-[248px] shrink-0 snap-start scroll-ml-3 rounded-xl border border-white/5 bg-white/[0.03] p-2 sm:w-[220px]"
          >
            <p className="mb-2 px-1 font-display text-sm font-semibold uppercase tracking-wider text-silver">
              {label} <span className="text-slate-600">{date}</span>
            </p>
            <div className="flex flex-col gap-2">
              {SCHEDULE_WINDOWS.map((win) => {
                const jobs = active.filter((j) => inWindow(j, iso, win));
                return (
                  <div
                    key={win}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, iso, win)}
                    className="rounded-lg border border-dashed border-white/10 p-1.5"
                  >
                    <p className="mb-1 px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {win}
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {jobs.map((j) => (
                        <ChipJob key={j.id} job={j} onOpen={onOpen} />
                      ))}
                      {!jobs.length && (
                        <p className="rounded-md py-1.5 text-center text-[10px] text-slate-700">
                          Open
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
              {active.filter((j) => offGrid(j, iso)).map((j) => (
                <ChipJob key={j.id} job={j} onOpen={onOpen} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
