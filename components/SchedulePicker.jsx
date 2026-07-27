"use client";

import { useState } from "react";
import { SCHEDULE_WINDOWS, TECH_NAMES, scheduleDate, scheduleDayLabel } from "@/lib/actions";

const DAY_COUNT = 7;

// Two-hour windows, 8 AM–6 PM, with the booked calendar visible in place:
// every window shows who's already in it, so whoever answers the phone can
// offer a time while typing the customer's info — no jumping to the calendar
// tab and back.
export default function SchedulePicker({
  jobs = [],
  value = null,
  onChange,
  allowNone = true,
  excludeJobId = null,
}) {
  const days = Array.from({ length: DAY_COUNT }, (_, i) => ({
    iso: scheduleDate(i),
    label: scheduleDayLabel(i),
    date: new Date(Date.now() + i * 86400000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
  }));
  const [viewDate, setViewDate] = useState(value?.date || days[0].iso);
  const offGrid = viewDate && !days.some((d) => d.iso === viewDate);

  const booked = (iso, win) =>
    jobs.filter(
      (j) =>
        j.id !== excludeJobId &&
        j.scheduledDate === iso &&
        j.scheduledWindow === win &&
        !["done", "paid"].includes(j.status)
    );

  const dayLoad = (iso) =>
    jobs.filter(
      (j) =>
        j.id !== excludeJobId &&
        j.scheduledDate === iso &&
        !["done", "paid"].includes(j.status)
    ).length;

  const slotLabel = (iso, win) => {
    const day =
      iso === scheduleDate(0)
        ? "Today"
        : iso === scheduleDate(1)
          ? "Tomorrow"
          : new Date(iso + "T12:00:00").toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            });
    return `${day} · ${win}`;
  };

  const pick = (win) => onChange({ date: viewDate, window: win, label: slotLabel(viewDate, win) });

  return (
    <div className="space-y-1.5">
      {/* day strip + calendar date for booking further out */}
      <div className="scroll-thin flex items-center gap-1.5 overflow-x-auto pb-1">
        {allowNone && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
              !value ? "bg-white/15 text-white" : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            Decide later
          </button>
        )}
        {days.map((d) => {
          const load = dayLoad(d.iso);
          return (
            <button
              type="button"
              key={d.iso}
              onClick={() => setViewDate(d.iso)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                viewDate === d.iso
                  ? "bg-brand text-white"
                  : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              {d.label}
              <span className="ml-1 opacity-70">{d.date}</span>
              {load > 0 && (
                <span className="ml-1.5 rounded bg-black/30 px-1 text-[10px]">{load}</span>
              )}
            </button>
          );
        })}
        <input
          type="date"
          min={scheduleDate(0)}
          value={offGrid ? viewDate : ""}
          onChange={(e) => e.target.value && setViewDate(e.target.value)}
          aria-label="Pick a calendar date further out"
          className={`shrink-0 rounded-lg border bg-black/40 px-2 py-1.5 text-xs outline-none [color-scheme:dark] focus:border-brand/60 ${
            offGrid ? "border-brand/60 text-white" : "border-white/10 text-silver"
          }`}
        />
      </div>

      {/* the day's windows with what's already booked in each */}
      <div className="space-y-1.5 rounded-xl border border-white/10 bg-black/20 p-1.5">
        {SCHEDULE_WINDOWS.map((win) => {
          const inWin = booked(viewDate, win);
          const active = value?.date === viewDate && value?.window === win;
          return (
            <button
              type="button"
              key={win}
              onClick={() => pick(win)}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                active
                  ? "bg-brand text-white"
                  : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="w-[5.5rem] shrink-0 font-bold">{win}</span>
              {inWin.length === 0 ? (
                <span className={`font-semibold ${active ? "text-white/90" : "text-brand-bright"}`}>
                  Open
                </span>
              ) : (
                <span className="scroll-thin flex min-w-0 flex-1 gap-1 overflow-x-auto">
                  {inWin.map((j) => (
                    <span
                      key={j.id}
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        active ? "bg-black/25 text-white" : "bg-white/10 text-chrome"
                      }`}
                    >
                      {j.assignedTo ? `${TECH_NAMES[j.assignedTo] || j.assignedTo} · ` : ""}
                      {j.customer.name.split(" ")[0]}
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {value && (
        <p className="text-[11px] font-semibold text-brand-bright">
          📅 {value.label || `${value.date} · ${value.window}`}
        </p>
      )}
    </div>
  );
}
